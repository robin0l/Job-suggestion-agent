import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { z } from 'zod';
import { analyzeJobAgainstProfile, runCareerAssistant } from './server/ai.ts';
import {
  getCachedScheduledDiscovery,
  getSchedulerStatus,
  runDiscoveryScan,
} from './server/discovery.ts';
import { lookupCompanyAndRecruiterIntelligence } from './server/intelligence.ts';

const PORT = 3000;

const scanRequestSchema = z.object({
  roles: z.array(z.string().max(100)).min(1).max(15),
  locations: z.array(z.string().max(100)).max(6).default(['Bengaluru']),
  keywords: z.array(z.string().max(80)).max(20).default(['SQL', 'Python', 'Power BI']),
  includeGroundedSearch: z.boolean().default(true),
});

const jobInputSchema = z.object({
  id: z.string().max(128).optional(),
  title: z.string().min(1).max(220),
  companyName: z.string().min(1).max(180),
  location: z.string().max(160),
  workArrangement: z.enum(['Remote', 'Hybrid', 'Onsite', 'Not specified']),
  experienceRequired: z.string().max(120),
  requiredSkills: z.array(z.string().max(80)).max(30),
  description: z.string().max(15000),
  salaryDisclosed: z.boolean(),
  salaryMinLpa: z.number().optional(),
  salaryMaxLpa: z.number().optional(),
  sourcePlatform: z.string().max(80),
});

const profileInputSchema = z.object({
  ownerId: z.string().max(128),
  fullName: z.string().max(120),
  location: z.string().max(160),
  currentCtcLpa: z.number(),
  experienceYears: z.number(),
  targetCtcMinLpa: z.number(),
  targetCtcMaxLpa: z.number(),
  currentRole: z.string().max(200),
  previousRole: z.string().max(200),
  summary: z.string().max(2000),
  previousHighlights: z.array(z.string().max(300)).max(25),
  currentHighlights: z.array(z.string().max(300)).max(25),
  technicalSkills: z.array(z.string().max(100)).max(40),
  careerInterests: z.array(z.string().max(120)).max(30),
  preferredIndustries: z.array(z.string().max(120)).max(20),
  matchingWeights: z.object({
    technicalSkills: z.number().min(0).max(100),
    relevantExperience: z.number().min(0).max(100),
    responsibilities: z.number().min(0).max(100),
    industryDomain: z.number().min(0).max(100),
    experienceLevel: z.number().min(0).max(100),
    locationCompensation: z.number().min(0).max(100),
  }),
});

const analyzeJobSchema = z.object({
  job: jobInputSchema,
  profile: profileInputSchema,
});

const analyzeBatchSchema = z.object({
  jobs: z.array(jobInputSchema).max(20),
  profile: profileInputSchema,
});

const assistantSchema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().min(1).max(4000),
      }),
    )
    .min(1)
    .max(20),
  profile: profileInputSchema,
  jobs: z.array(z.any()).max(60),
  applications: z.array(z.any()).max(40),
});

const intelligenceSchema = z.object({
  companyName: z.string().min(1).max(180),
  jobTitle: z.string().min(1).max(220),
  sourceUrl: z.string().max(1000),
});

const notificationSchema = z.object({
  recipientEmail: z.string().email().max(254),
  subject: z.string().min(1).max(200),
  matches: z
    .array(
      z.object({
        title: z.string().max(220),
        companyName: z.string().max(180),
        matchScore: z.number(),
        sourceUrl: z.string().max(1000),
      }),
    )
    .max(10),
});

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      googleCseConfigured: Boolean(process.env.GOOGLE_CSE_API_KEY && process.env.GOOGLE_CSE_CX),
      adzunaConfigured: Boolean(process.env.ADZUNA_APP_ID && process.env.ADZUNA_APP_KEY),
      notificationWebhookConfigured: Boolean(process.env.NOTIFICATION_WEBHOOK_URL),
    });
  });

  // Stateless discovery status & optional integrations overview
  app.get('/api/discovery/status', (_req, res) => {
    res.json({
      scheduler: getSchedulerStatus(),
      cachedDiscovery: getCachedScheduledDiscovery(),
      integrations: {
        geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
        googleCseConfigured: Boolean(process.env.GOOGLE_CSE_API_KEY && process.env.GOOGLE_CSE_CX),
        adzunaConfigured: Boolean(process.env.ADZUNA_APP_ID && process.env.ADZUNA_APP_KEY),
        notificationWebhookConfigured: Boolean(process.env.NOTIFICATION_WEBHOOK_URL),
      },
    });
  });

  // Stateless fresh job discovery scan
  app.post('/api/discovery/scan', async (req, res) => {
    const parsed = scanRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid scan parameters.', details: parsed.error.flatten() });
      return;
    }

    try {
      const result = await runDiscoveryScan(
        {
          roles: parsed.data.roles,
          locations: parsed.data.locations,
          keywords: parsed.data.keywords,
        },
        {
          includeGroundedSearch: parsed.data.includeGroundedSearch,
          triggerType: 'manual',
        },
      );
      res.json({
        ...result,
        scheduler: getSchedulerStatus(),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Discovery scan failed';
      res.status(500).json({ error: message });
    }
  });

  // Single-job Gemini AI Match Analysis
  app.post('/api/ai/analyze-job', async (req, res) => {
    const parsed = analyzeJobSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid job analysis payload.', details: parsed.error.flatten() });
      return;
    }

    try {
      const analysis = await analyzeJobAgainstProfile(parsed.data.job, parsed.data.profile);
      res.json(analysis);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'AI analysis failed';
      res.status(500).json({ error: message });
    }
  });

  // Batch Gemini AI Match Analysis for fresh scan results
  app.post('/api/ai/analyze-batch', async (req, res) => {
    const parsed = analyzeBatchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid batch analysis payload.', details: parsed.error.flatten() });
      return;
    }

    const results: Array<{ jobId: string; analysis?: Awaited<ReturnType<typeof analyzeJobAgainstProfile>>; error?: string }> = [];
    const batch = parsed.data.jobs;
    const concurrency = 4;

    for (let i = 0; i < batch.length; i += concurrency) {
      const slice = batch.slice(i, i + concurrency);
      const settled = await Promise.allSettled(
        slice.map(async (job) => {
          const analysis = await analyzeJobAgainstProfile(job, parsed.data.profile);
          return { jobId: job.id || `${job.companyName}::${job.title}`, analysis };
        }),
      );
      settled.forEach((outcome, idx) => {
        const fallbackId = slice[idx].id || `${slice[idx].companyName}::${slice[idx].title}`;
        if (outcome.status === 'fulfilled') {
          results.push(outcome.value);
        } else {
          results.push({
            jobId: fallbackId,
            error: outcome.reason instanceof Error ? outcome.reason.message : 'Analysis failed',
          });
        }
      });
    }

    res.json({ results });
  });

  // Gemini AI Career Assistant
  app.post('/api/ai/assistant', async (req, res) => {
    const parsed = assistantSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid assistant request payload.', details: parsed.error.flatten() });
      return;
    }

    try {
      const reply = await runCareerAssistant(
        parsed.data.messages,
        parsed.data.profile,
        parsed.data.jobs,
        parsed.data.applications,
      );
      res.json({ reply });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Career Assistant failed';
      res.status(500).json({ error: message });
    }
  });

  // Grounded Company & LinkedIn Recruiter Intelligence
  app.post('/api/intelligence/company-recruiter', async (req, res) => {
    const parsed = intelligenceSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid company intelligence payload.' });
      return;
    }

    try {
      const intel = await lookupCompanyAndRecruiterIntelligence(
        parsed.data.companyName,
        parsed.data.jobTitle,
        parsed.data.sourceUrl,
      );
      res.json(intel);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Intelligence lookup failed';
      res.status(500).json({ error: message });
    }
  });

  // Optional Notification Webhook Dispatcher
  app.post('/api/notifications/dispatch', async (req, res) => {
    const parsed = notificationSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid notification payload.' });
      return;
    }

    const webhookUrl = process.env.NOTIFICATION_WEBHOOK_URL;
    if (!webhookUrl) {
      res.json({
        sent: false,
        reason:
          'Optional NOTIFICATION_WEBHOOK_URL is not configured. In-app alerts remain active.',
      });
      return;
    }

    try {
      const parsedUrl = new URL(webhookUrl);
      if (parsedUrl.protocol !== 'https:') {
        res.status(400).json({ error: 'NOTIFICATION_WEBHOOK_URL must use https://' });
        return;
      }

      const hookRes = await fetch(parsedUrl.toString(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recipientEmail: parsed.data.recipientEmail,
          subject: parsed.data.subject,
          matches: parsed.data.matches,
          sentAt: new Date().toISOString(),
        }),
      });

      if (!hookRes.ok) {
        throw new Error(`Webhook responded with HTTP ${hookRes.status}`);
      }

      res.json({ sent: true });
    } catch (err) {
      res.status(502).json({
        sent: false,
        error: err instanceof Error ? err.message : 'Failed to dispatch notification webhook',
      });
    }
  });

  // Serve Vite middleware in development or static dist in production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CareerRadar AI server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start CareerRadar AI server:', err);
  process.exit(1);
});
