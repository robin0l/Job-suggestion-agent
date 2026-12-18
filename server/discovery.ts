import type { DiscoveredJobPayload, SchedulerStatus, SourceScanResult } from '../shared/types.ts';
import { ALL_CONNECTORS } from './connectors/publicConnectors.ts';
import type { DiscoveryQuery } from './connectors/types.ts';

const DEFAULT_INTERVAL_HOURS = 4;

interface DiscoveryCache {
  intervalHours: number;
  lastScanAt: string | null;
  nextScheduledScanAt: string;
  isScanning: boolean;
  lastScanSummary: string | null;
  jobs: DiscoveredJobPayload[];
  sourceResults: SourceScanResult[];
}

const cache: DiscoveryCache = {
  intervalHours: DEFAULT_INTERVAL_HOURS,
  lastScanAt: null,
  nextScheduledScanAt: new Date(Date.now() + DEFAULT_INTERVAL_HOURS * 60 * 60 * 1000).toISOString(),
  isScanning: false,
  lastScanSummary: null,
  jobs: [],
  sourceResults: [],
};

let schedulerTimer: ReturnType<typeof setInterval> | null = null;

export interface ScanExecutionResponse {
  jobs: DiscoveredJobPayload[];
  sourceResults: SourceScanResult[];
  startedAt: string;
  completedAt: string;
  duplicatesRemovedWithinBatch: number;
  status: 'completed' | 'partial' | 'failed';
  errorSummary: string;
}

export async function runDiscoveryScan(
  query: DiscoveryQuery,
  options?: { includeGroundedSearch?: boolean; triggerType?: 'manual' | 'scheduled' },
): Promise<ScanExecutionResponse> {
  const startedAt = new Date().toISOString();
  cache.isScanning = true;

  try {
    const includeGrounded = options?.includeGroundedSearch ?? true;
    const connectors = includeGrounded
      ? ALL_CONNECTORS
      : ALL_CONNECTORS.filter((c) => c.id !== 'src_gemini_web_index');

    const settled = await Promise.allSettled(connectors.map((c) => c.discover(query)));

    const rawJobs: DiscoveredJobPayload[] = [];
    const sourceResults: SourceScanResult[] = [];
    const errors: string[] = [];

    settled.forEach((outcome, index) => {
      const connector = connectors[index];
      if (outcome.status === 'fulfilled') {
        rawJobs.push(...outcome.value.jobs);
        sourceResults.push(outcome.value.sourceResult);
        if (outcome.value.sourceResult.error) {
          errors.push(`${connector.name}: ${outcome.value.sourceResult.error}`);
        }
      } else {
        const msg = outcome.reason instanceof Error ? outcome.reason.message : 'Connector failed';
        errors.push(`${connector.name}: ${msg}`);
        sourceResults.push({
          sourceId: connector.id,
          sourceName: connector.name,
          connectorType: connector.connectorType,
          status: 'error',
          coverageNote: 'Connector execution failed.',
          jobsFound: 0,
          error: msg,
        });
      }
    });

    // Deduplicate across all connectors by dedupKey and sourceUrl
    const seenKeys = new Set<string>();
    const seenUrls = new Set<string>();
    const uniqueJobs: DiscoveredJobPayload[] = [];
    let duplicatesRemovedWithinBatch = 0;

    for (const job of rawJobs) {
      const normUrl = job.sourceUrl.toLowerCase().split('?')[0];
      if (seenKeys.has(job.dedupKey) || seenUrls.has(normUrl)) {
        duplicatesRemovedWithinBatch += 1;
        continue;
      }
      seenKeys.add(job.dedupKey);
      seenUrls.add(normUrl);
      uniqueJobs.push(job);
    }

    const completedAt = new Date().toISOString();
    const activeSources = sourceResults.filter((s) => s.status === 'active').length;
    const status: 'completed' | 'partial' | 'failed' =
      activeSources === 0 && uniqueJobs.length === 0
        ? 'failed'
        : errors.length > 0
          ? 'partial'
          : 'completed';

    cache.lastScanAt = completedAt;
    cache.nextScheduledScanAt = new Date(
      Date.now() + cache.intervalHours * 60 * 60 * 1000,
    ).toISOString();
    cache.jobs = uniqueJobs;
    cache.sourceResults = sourceResults;
    cache.lastScanSummary = `${uniqueJobs.length} unique listings across ${activeSources} active sources (${options?.triggerType || 'manual'})`;

    return {
      jobs: uniqueJobs,
      sourceResults,
      startedAt,
      completedAt,
      duplicatesRemovedWithinBatch,
      status,
      errorSummary: errors.join(' | ').slice(0, 950),
    };
  } finally {
    cache.isScanning = false;
  }
}

export function getSchedulerStatus(): SchedulerStatus {
  return {
    intervalHours: cache.intervalHours,
    lastScanAt: cache.lastScanAt,
    nextScheduledScanAt: cache.nextScheduledScanAt,
    isScanning: cache.isScanning,
    cachedJobsCount: cache.jobs.length,
    lastScanSummary: cache.lastScanSummary,
  };
}

export function getCachedScheduledDiscovery(): {
  jobs: DiscoveredJobPayload[];
  sourceResults: SourceScanResult[];
  lastScanAt: string | null;
} {
  return {
    jobs: cache.jobs,
    sourceResults: cache.sourceResults,
    lastScanAt: cache.lastScanAt,
  };
}

export function startBackendDiscoveryScheduler(intervalHours = DEFAULT_INTERVAL_HOURS): void {
  const safeHours = Math.max(4, Math.min(6, intervalHours));
  cache.intervalHours = safeHours;

  if (schedulerTimer) {
    clearInterval(schedulerTimer);
  }

  const defaultQuery: DiscoveryQuery = {
    roles: [
      'Data Analyst',
      'Senior Data Analyst',
      'Business Intelligence Analyst',
      'Marketing Data Analyst',
      'ETL Analyst',
      'Product Data Analyst',
    ],
    locations: ['Bengaluru', 'Bangalore', 'Remote India'],
    keywords: ['SQL', 'Python', 'Power BI', 'Excel', 'E-commerce', 'Automotive'],
  };

  cache.nextScheduledScanAt = new Date(Date.now() + safeHours * 60 * 60 * 1000).toISOString();

  schedulerTimer = setInterval(() => {
    void runDiscoveryScan(defaultQuery, {
      includeGroundedSearch: Boolean(process.env.GEMINI_API_KEY),
      triggerType: 'scheduled',
    }).catch((err) => {
      console.error('Scheduled discovery scan failed:', err);
    });
  }, safeHours * 60 * 60 * 1000);
}
