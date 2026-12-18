import type { DiscoveredJobPayload } from '../../shared/types.ts';
import { createInteractionWithFallback } from '../geminiClient.ts';
import {
  buildDedupKey,
  type ConnectorOutput,
  type DiscoveryQuery,
  extractExperienceFromText,
  extractSalaryInrFromText,
  extractSkillsFromText,
  inferWorkArrangement,
  isAnalyticsRelevant,
  isIndiaOrRemoteRelevant,
  type JobConnector,
  stripHtml,
} from './types.ts';

async function fetchWithTimeout(url: string, timeoutMs = 6500): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'CareerRadar-AI-JobDiscovery/1.0',
        Accept: 'application/json',
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

const GREENHOUSE_BOARDS = [
  { token: 'glance', name: 'Glance' },
  { token: 'inmobi', name: 'InMobi' },
  { token: 'commerceiq', name: 'CommerceIQ' },
  { token: 'groww', name: 'Groww' },
  { token: 'slice', name: 'Slice' },
  { token: 'porter', name: 'Porter' },
  { token: 'browserstack', name: 'BrowserStack' },
  { token: 'chargebee', name: 'Chargebee' },
  { token: 'postman', name: 'Postman' },
];

export const greenhouseConnector: JobConnector = {
  id: 'src_greenhouse',
  name: 'Company Career Pages (Greenhouse ATS)',
  connectorType: 'official_ats_api',
  async discover(): Promise<ConnectorOutput> {
    const nowIso = new Date().toISOString();
    const discovered: DiscoveredJobPayload[] = [];
    let boardsSucceeded = 0;

    await Promise.allSettled(
      GREENHOUSE_BOARDS.map(async (board) => {
        try {
          const res = await fetchWithTimeout(
            `https://boards-api.greenhouse.io/v1/boards/${board.token}/jobs?content=true`,
          );
          if (!res.ok) return;
          boardsSucceeded += 1;
          const json = (await res.json()) as {
            jobs?: Array<{
              id: number;
              title?: string;
              location?: { name?: string };
              absolute_url?: string;
              updated_at?: string;
              content?: string;
            }>;
          };

          for (const item of json.jobs ?? []) {
            const title = (item.title || '').trim();
            const location = (item.location?.name || 'India').trim();
            const description = stripHtml(item.content || '');
            if (!title || !item.absolute_url) continue;
            if (!isAnalyticsRelevant(title, description)) continue;
            if (!isIndiaOrRemoteRelevant(location, description)) continue;

            const salary = extractSalaryInrFromText(description);
            const skills = extractSkillsFromText(`${title} ${description}`);
            const postedAt = item.updated_at ? new Date(item.updated_at).toISOString() : '';

            discovered.push({
              dedupKey: buildDedupKey(board.name, title),
              title: title.slice(0, 220),
              companyName: board.name,
              location: location.slice(0, 160),
              workArrangement: inferWorkArrangement(location, description),
              experienceRequired: extractExperienceFromText(description),
              requiredSkills: skills,
              preferredSkills: [],
              responsibilities: [],
              employmentType: 'Full-time',
              description: description.slice(0, 14000),
              ...(salary.disclosed && salary.minLpa !== undefined ? { salaryMinLpa: salary.minLpa } : {}),
              ...(salary.disclosed && salary.maxLpa !== undefined ? { salaryMaxLpa: salary.maxLpa } : {}),
              salaryCurrency: 'INR',
              salaryPeriod: 'Annual',
              salarySource: salary.source,
              salaryDisclosed: salary.disclosed,
              postedAt,
              postingDateStatus: postedAt ? 'verified' : 'unavailable',
              discoveredAt: nowIso,
              lastVerifiedAt: nowIso,
              sourcePlatform: 'Company Career Page (Greenhouse)',
              sourceUrl: item.absolute_url.slice(0, 1000),
              applyUrl: item.absolute_url.slice(0, 1000),
              companyInfoSource: `Official Greenhouse Board (${board.name})`,
              listingStatus: 'live_verified',
            });
          }
        } catch {
          // Individual board timeouts or 404s are skipped cleanly
        }
      }),
    );

    return {
      jobs: discovered,
      sourceResult: {
        sourceId: 'src_greenhouse',
        sourceName: 'Company Career Pages (Greenhouse ATS)',
        connectorType: 'official_ats_api',
        status: boardsSucceeded > 0 ? 'active' : 'limited',
        coverageNote: `Official public Greenhouse JSON feeds (${boardsSucceeded}/${GREENHOUSE_BOARDS.length} career boards reachable).`,
        jobsFound: discovered.length,
        error: boardsSucceeded === 0 ? 'No Greenhouse boards responded within timeout.' : '',
      },
    };
  },
};

const LEVER_BOARDS = [
  { slug: 'meesho', name: 'Meesho' },
  { slug: 'cred', name: 'CRED' },
  { slug: 'paytm', name: 'Paytm' },
  { slug: 'zeta', name: 'Zeta' },
  { slug: 'porter', name: 'Porter' },
  { slug: 'moengage', name: 'MoEngage' },
  { slug: 'acko', name: 'ACKO' },
];

export const leverConnector: JobConnector = {
  id: 'src_lever',
  name: 'Company Career Pages (Lever ATS)',
  connectorType: 'official_ats_api',
  async discover(): Promise<ConnectorOutput> {
    const nowIso = new Date().toISOString();
    const discovered: DiscoveredJobPayload[] = [];
    let boardsSucceeded = 0;

    await Promise.allSettled(
      LEVER_BOARDS.map(async (board) => {
        try {
          const res = await fetchWithTimeout(
            `https://api.lever.co/v0/postings/${board.slug}?mode=json`,
          );
          if (!res.ok) return;
          boardsSucceeded += 1;
          const items = (await res.json()) as Array<{
            text?: string;
            categories?: { location?: string; commitment?: string };
            hostedUrl?: string;
            applyUrl?: string;
            descriptionPlain?: string;
            createdAt?: number;
          }>;

          if (!Array.isArray(items)) return;

          for (const item of items) {
            const title = (item.text || '').trim();
            const location = (item.categories?.location || 'India').trim();
            const description = (item.descriptionPlain || '').trim();
            const sourceUrl = item.hostedUrl || '';
            if (!title || !sourceUrl) continue;
            if (!isAnalyticsRelevant(title, description)) continue;
            if (!isIndiaOrRemoteRelevant(location, description)) continue;

            const salary = extractSalaryInrFromText(description);
            const skills = extractSkillsFromText(`${title} ${description}`);
            const postedAt = item.createdAt ? new Date(item.createdAt).toISOString() : '';

            discovered.push({
              dedupKey: buildDedupKey(board.name, title),
              title: title.slice(0, 220),
              companyName: board.name,
              location: location.slice(0, 160),
              workArrangement: inferWorkArrangement(location, description),
              experienceRequired: extractExperienceFromText(description),
              requiredSkills: skills,
              preferredSkills: [],
              responsibilities: [],
              employmentType: item.categories?.commitment || 'Full-time',
              description: description.slice(0, 14000),
              ...(salary.disclosed && salary.minLpa !== undefined ? { salaryMinLpa: salary.minLpa } : {}),
              ...(salary.disclosed && salary.maxLpa !== undefined ? { salaryMaxLpa: salary.maxLpa } : {}),
              salaryCurrency: 'INR',
              salaryPeriod: 'Annual',
              salarySource: salary.source,
              salaryDisclosed: salary.disclosed,
              postedAt,
              postingDateStatus: postedAt ? 'verified' : 'unavailable',
              discoveredAt: nowIso,
              lastVerifiedAt: nowIso,
              sourcePlatform: 'Company Career Page (Lever)',
              sourceUrl: sourceUrl.slice(0, 1000),
              applyUrl: (item.applyUrl || sourceUrl).slice(0, 1000),
              companyInfoSource: `Official Lever Board (${board.name})`,
              listingStatus: 'live_verified',
            });
          }
        } catch {
          // Individual board timeouts skipped
        }
      }),
    );

    return {
      jobs: discovered,
      sourceResult: {
        sourceId: 'src_lever',
        sourceName: 'Company Career Pages (Lever ATS)',
        connectorType: 'official_ats_api',
        status: boardsSucceeded > 0 ? 'active' : 'limited',
        coverageNote: `Official public Lever JSON postings (${boardsSucceeded}/${LEVER_BOARDS.length} career boards reachable).`,
        jobsFound: discovered.length,
        error: '',
      },
    };
  },
};

export const remotiveConnector: JobConnector = {
  id: 'src_remotive',
  name: 'Remotive Data Feed',
  connectorType: 'official_public_api',
  async discover(): Promise<ConnectorOutput> {
    const nowIso = new Date().toISOString();
    const discovered: DiscoveredJobPayload[] = [];
    try {
      const res = await fetchWithTimeout('https://remotive.com/api/remote-jobs?category=data&limit=25', 6000);
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const json = (await res.json()) as {
        jobs?: Array<{
          title?: string;
          company_name?: string;
          candidate_required_location?: string;
          publication_date?: string;
          job_type?: string;
          salary?: string;
          url?: string;
          description?: string;
          tags?: string[];
        }>;
      };

      for (const item of json.jobs ?? []) {
        const title = (item.title || '').trim();
        const company = (item.company_name || '').trim();
        const loc = (item.candidate_required_location || 'Remote').trim();
        const desc = stripHtml(item.description || '');
        if (!title || !company || !item.url) continue;
        if (!isAnalyticsRelevant(title, desc)) continue;
        const locLower = loc.toLowerCase();
        if (
          !locLower.includes('worldwide') &&
          !locLower.includes('anywhere') &&
          !locLower.includes('india') &&
          !locLower.includes('apac') &&
          !locLower.includes('asia')
        ) {
          continue;
        }

        const postedAt = item.publication_date ? new Date(item.publication_date).toISOString() : '';
        const skills = Array.from(
          new Set([...(item.tags || []).slice(0, 8), ...extractSkillsFromText(`${title} ${desc}`)]),
        ).slice(0, 16);

        discovered.push({
          dedupKey: buildDedupKey(company, title),
          title: title.slice(0, 220),
          companyName: company.slice(0, 180),
          location: loc.slice(0, 160),
          workArrangement: 'Remote',
          experienceRequired: extractExperienceFromText(desc),
          requiredSkills: skills,
          preferredSkills: [],
          responsibilities: [],
          employmentType: item.job_type || 'Full-time',
          description: desc.slice(0, 14000),
          salaryCurrency: 'USD',
          salaryPeriod: 'Annual',
          salarySource: item.salary ? `Listed on Remotive: ${item.salary}` : 'Not disclosed',
          salaryDisclosed: Boolean(item.salary && item.salary.trim().length > 0),
          postedAt,
          postingDateStatus: postedAt ? 'verified' : 'unavailable',
          discoveredAt: nowIso,
          lastVerifiedAt: nowIso,
          sourcePlatform: 'Remotive',
          sourceUrl: item.url.slice(0, 1000),
          applyUrl: item.url.slice(0, 1000),
          companyInfoSource: 'Remotive Public Job Feed',
          listingStatus: 'live_verified',
        });
      }

      return {
        jobs: discovered,
        sourceResult: {
          sourceId: 'src_remotive',
          sourceName: 'Remotive Data Feed',
          connectorType: 'official_public_api',
          status: 'active',
          coverageNote: 'Official Remotive public API filtered to Worldwide/India/APAC Data & BI openings.',
          jobsFound: discovered.length,
          error: '',
        },
      };
    } catch (err) {
      return {
        jobs: [],
        sourceResult: {
          sourceId: 'src_remotive',
          sourceName: 'Remotive Data Feed',
          connectorType: 'official_public_api',
          status: 'error',
          coverageNote: 'Official Remotive public JSON API.',
          jobsFound: 0,
          error: err instanceof Error ? err.message : 'Failed to fetch Remotive feed',
        },
      };
    }
  },
};

export const arbeitnowConnector: JobConnector = {
  id: 'src_arbeitnow',
  name: 'Arbeitnow Public Job Board',
  connectorType: 'official_public_api',
  async discover(): Promise<ConnectorOutput> {
    const nowIso = new Date().toISOString();
    const discovered: DiscoveredJobPayload[] = [];
    try {
      const res = await fetchWithTimeout('https://www.arbeitnow.com/api/job-board-api', 6000);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as {
        data?: Array<{
          title?: string;
          company_name?: string;
          location?: string;
          remote?: boolean;
          url?: string;
          description?: string;
          created_at?: number;
          tags?: string[];
        }>;
      };

      for (const item of json.data ?? []) {
        const title = (item.title || '').trim();
        const company = (item.company_name || '').trim();
        const loc = (item.location || (item.remote ? 'Remote' : '')).trim();
        const desc = stripHtml(item.description || '');
        if (!title || !company || !item.url) continue;
        if (!isAnalyticsRelevant(title, desc)) continue;
        if (!item.remote && !isIndiaOrRemoteRelevant(loc, desc)) continue;

        const postedAt =
          typeof item.created_at === 'number'
            ? new Date(item.created_at * 1000).toISOString()
            : '';
        const skills = Array.from(
          new Set([...(item.tags || []).slice(0, 6), ...extractSkillsFromText(`${title} ${desc}`)]),
        ).slice(0, 16);

        discovered.push({
          dedupKey: buildDedupKey(company, title),
          title: title.slice(0, 220),
          companyName: company.slice(0, 180),
          location: (loc || 'Remote').slice(0, 160),
          workArrangement: item.remote ? 'Remote' : inferWorkArrangement(loc, desc),
          experienceRequired: extractExperienceFromText(desc),
          requiredSkills: skills,
          preferredSkills: [],
          responsibilities: [],
          employmentType: 'Full-time',
          description: desc.slice(0, 14000),
          salaryCurrency: 'INR',
          salaryPeriod: 'Annual',
          salarySource: 'Not disclosed',
          salaryDisclosed: false,
          postedAt,
          postingDateStatus: postedAt ? 'verified' : 'unavailable',
          discoveredAt: nowIso,
          lastVerifiedAt: nowIso,
          sourcePlatform: 'Arbeitnow',
          sourceUrl: item.url.slice(0, 1000),
          applyUrl: item.url.slice(0, 1000),
          companyInfoSource: 'Arbeitnow Public Job Board',
          listingStatus: 'live_verified',
        });
      }

      return {
        jobs: discovered,
        sourceResult: {
          sourceId: 'src_arbeitnow',
          sourceName: 'Arbeitnow Public Job Board',
          connectorType: 'official_public_api',
          status: 'active',
          coverageNote: 'Official Arbeitnow public JSON feed filtered to remote/India analytics openings.',
          jobsFound: discovered.length,
          error: '',
        },
      };
    } catch (err) {
      return {
        jobs: [],
        sourceResult: {
          sourceId: 'src_arbeitnow',
          sourceName: 'Arbeitnow Public Job Board',
          connectorType: 'official_public_api',
          status: 'error',
          coverageNote: 'Official Arbeitnow public JSON feed.',
          jobsFound: 0,
          error: err instanceof Error ? err.message : 'Failed to fetch Arbeitnow feed',
        },
      };
    }
  },
};

export const googleCseConnector: JobConnector = {
  id: 'src_google_cse',
  name: 'Google Programmable Search (Optional)',
  connectorType: 'configurable_search_api',
  async discover(query: DiscoveryQuery): Promise<ConnectorOutput> {
    const apiKey = process.env.GOOGLE_CSE_API_KEY;
    const cx = process.env.GOOGLE_CSE_CX;
    const nowIso = new Date().toISOString();

    if (!apiKey || !cx) {
      return {
        jobs: [],
        sourceResult: {
          sourceId: 'src_google_cse',
          sourceName: 'Google Programmable Search (Optional)',
          connectorType: 'configurable_search_api',
          status: 'unavailable',
          coverageNote:
            'Unavailable — optional GOOGLE_CSE_API_KEY / GOOGLE_CSE_CX not configured. Skipped cleanly without blocking discovery.',
          jobsFound: 0,
          error: '',
        },
      };
    }

    try {
      const roleQuery = query.roles.slice(0, 3).map((r) => `"${r}"`).join(' OR ');
      const searchQuery = `(${roleQuery}) ("Bengaluru" OR "Bangalore") (site:linkedin.com/jobs OR site:naukri.com OR site:in.indeed.com OR site:foundit.in OR site:wellfound.com OR site:instahyre.com OR site:cutshort.io OR site:hirist.tech OR site:iimjobs.com)`;
      const url = `https://www.googleapis.com/customsearch/v1?key=${encodeURIComponent(apiKey)}&cx=${encodeURIComponent(cx)}&q=${encodeURIComponent(searchQuery)}&dateRestrict=d7&num=10`;
      const res = await fetchWithTimeout(url, 6000);
      if (!res.ok) {
        throw new Error(`Google CSE HTTP ${res.status}`);
      }
      const data = (await res.json()) as {
        items?: Array<{ title?: string; link?: string; snippet?: string; displayLink?: string }>;
      };

      const discovered: DiscoveredJobPayload[] = [];
      for (const item of data.items ?? []) {
        if (!item.link || !item.title) continue;
        const portal = detectPortalName(item.link);
        const parts = item.title.split(/\s[-|–]\s/);
        const title = parts[0]?.trim() || item.title.trim();
        const companyName = parts[1]?.trim() || item.displayLink || 'Hiring Company';
        const snippet = item.snippet || '';
        const salary = extractSalaryInrFromText(snippet);

        discovered.push({
          dedupKey: buildDedupKey(companyName, title),
          title: title.slice(0, 220),
          companyName: companyName.slice(0, 180),
          location: 'Bengaluru, Karnataka',
          workArrangement: inferWorkArrangement('Bengaluru', snippet),
          experienceRequired: extractExperienceFromText(snippet),
          requiredSkills: extractSkillsFromText(`${title} ${snippet}`),
          preferredSkills: [],
          responsibilities: [],
          employmentType: 'Full-time',
          description: snippet.slice(0, 14000),
          ...(salary.disclosed && salary.minLpa !== undefined ? { salaryMinLpa: salary.minLpa } : {}),
          ...(salary.disclosed && salary.maxLpa !== undefined ? { salaryMaxLpa: salary.maxLpa } : {}),
          salaryCurrency: 'INR',
          salaryPeriod: 'Annual',
          salarySource: salary.source,
          salaryDisclosed: salary.disclosed,
          postedAt: '',
          postingDateStatus: 'unavailable',
          discoveredAt: nowIso,
          lastVerifiedAt: nowIso,
          sourcePlatform: portal,
          sourceUrl: item.link.slice(0, 1000),
          applyUrl: item.link.slice(0, 1000),
          companyInfoSource: `Google Programmable Search (${portal})`,
          listingStatus: 'live_verified',
        });
      }

      return {
        jobs: discovered,
        sourceResult: {
          sourceId: 'src_google_cse',
          sourceName: 'Google Programmable Search (Optional)',
          connectorType: 'configurable_search_api',
          status: 'active',
          coverageNote: 'Active Programmable Search across LinkedIn, Naukri, Indeed India, Foundit, Wellfound, Instahyre, Cutshort, iimjobs, Hirist.',
          jobsFound: discovered.length,
          error: '',
        },
      };
    } catch (err) {
      return {
        jobs: [],
        sourceResult: {
          sourceId: 'src_google_cse',
          sourceName: 'Google Programmable Search (Optional)',
          connectorType: 'configurable_search_api',
          status: 'error',
          coverageNote: 'Programmable Search API call failed.',
          jobsFound: 0,
          error: err instanceof Error ? err.message : 'Google CSE error',
        },
      };
    }
  },
};

export const adzunaConnector: JobConnector = {
  id: 'src_adzuna',
  name: 'Adzuna India Jobs API (Optional)',
  connectorType: 'official_search_api',
  async discover(query: DiscoveryQuery): Promise<ConnectorOutput> {
    const appId = process.env.ADZUNA_APP_ID;
    const appKey = process.env.ADZUNA_APP_KEY;
    const nowIso = new Date().toISOString();

    if (!appId || !appKey) {
      return {
        jobs: [],
        sourceResult: {
          sourceId: 'src_adzuna',
          sourceName: 'Adzuna India Jobs API (Optional)',
          connectorType: 'official_search_api',
          status: 'unavailable',
          coverageNote:
            'Unavailable — optional ADZUNA_APP_ID / ADZUNA_APP_KEY not configured. Skipped cleanly without blocking discovery.',
          jobsFound: 0,
          error: '',
        },
      };
    }

    try {
      const what = encodeURIComponent(query.roles[0] || 'Data Analyst');
      const where = encodeURIComponent('Bangalore');
      const url = `https://api.adzuna.com/v1/api/jobs/in/search/1?app_id=${encodeURIComponent(appId)}&app_key=${encodeURIComponent(appKey)}&results_per_page=15&what=${what}&where=${where}&sort_by=date`;
      const res = await fetchWithTimeout(url, 6000);
      if (!res.ok) throw new Error(`Adzuna HTTP ${res.status}`);
      const json = (await res.json()) as {
        results?: Array<{
          title?: string;
          company?: { display_name?: string };
          location?: { display_name?: string };
          description?: string;
          redirect_url?: string;
          created?: string;
          salary_min?: number;
          salary_max?: number;
          salary_is_predicted?: string;
          contract_type?: string;
        }>;
      };

      const discovered: DiscoveredJobPayload[] = [];
      for (const item of json.results ?? []) {
        const title = stripHtml(item.title || '');
        const company = (item.company?.display_name || '').trim();
        const urlStr = item.redirect_url || '';
        if (!title || !company || !urlStr) continue;
        const desc = stripHtml(item.description || '');
        const postedAt = item.created ? new Date(item.created).toISOString() : '';
        const hasRealSalary =
          typeof item.salary_min === 'number' &&
          item.salary_min > 0 &&
          item.salary_is_predicted !== '1';
        const minLpa = hasRealSalary ? Number((item.salary_min! / 100000).toFixed(2)) : undefined;
        const maxLpa =
          hasRealSalary && item.salary_max
            ? Number((item.salary_max / 100000).toFixed(2))
            : minLpa;

        discovered.push({
          dedupKey: buildDedupKey(company, title),
          title: title.slice(0, 220),
          companyName: company.slice(0, 180),
          location: (item.location?.display_name || 'Bengaluru, Karnataka').slice(0, 160),
          workArrangement: inferWorkArrangement(item.location?.display_name || '', desc),
          experienceRequired: extractExperienceFromText(desc),
          requiredSkills: extractSkillsFromText(`${title} ${desc}`),
          preferredSkills: [],
          responsibilities: [],
          employmentType: item.contract_type || 'Full-time',
          description: desc.slice(0, 14000),
          ...(minLpa !== undefined ? { salaryMinLpa: minLpa } : {}),
          ...(maxLpa !== undefined ? { salaryMaxLpa: maxLpa } : {}),
          salaryCurrency: 'INR',
          salaryPeriod: 'Annual',
          salarySource: hasRealSalary ? 'Adzuna disclosed listing salary' : 'Not disclosed',
          salaryDisclosed: hasRealSalary,
          postedAt,
          postingDateStatus: postedAt ? 'verified' : 'unavailable',
          discoveredAt: nowIso,
          lastVerifiedAt: nowIso,
          sourcePlatform: 'Adzuna India',
          sourceUrl: urlStr.slice(0, 1000),
          applyUrl: urlStr.slice(0, 1000),
          companyInfoSource: 'Adzuna India Listing Feed',
          listingStatus: 'live_verified',
        });
      }

      return {
        jobs: discovered,
        sourceResult: {
          sourceId: 'src_adzuna',
          sourceName: 'Adzuna India Jobs API (Optional)',
          connectorType: 'official_search_api',
          status: 'active',
          coverageNote: 'Official Adzuna India API active for Bengaluru analytics roles.',
          jobsFound: discovered.length,
          error: '',
        },
      };
    } catch (err) {
      return {
        jobs: [],
        sourceResult: {
          sourceId: 'src_adzuna',
          sourceName: 'Adzuna India Jobs API (Optional)',
          connectorType: 'official_search_api',
          status: 'error',
          coverageNote: 'Official Adzuna India API.',
          jobsFound: 0,
          error: err instanceof Error ? err.message : 'Adzuna API error',
        },
      };
    }
  },
};

export const geminiGroundedPortalConnector: JobConnector = {
  id: 'src_gemini_web_index',
  name: 'Public Portal Web Index (LinkedIn, Naukri, Indeed, Wellfound, Instahyre)',
  connectorType: 'grounded_public_search',
  async discover(query: DiscoveryQuery): Promise<ConnectorOutput> {
    const nowIso = new Date().toISOString();
    if (!process.env.GEMINI_API_KEY) {
      return {
        jobs: [],
        sourceResult: {
          sourceId: 'src_gemini_web_index',
          sourceName: 'Public Portal Web Index (LinkedIn, Naukri, Indeed, Wellfound, Instahyre)',
          connectorType: 'grounded_public_search',
          status: 'unavailable',
          coverageNote: 'Unavailable — GEMINI_API_KEY not configured on server.',
          jobsFound: 0,
          error: '',
        },
      };
    }

    try {
      const targetRoles = query.roles.slice(0, 9).join(', ');
      const prompt = `Search the live public web for real, currently open job postings in Bengaluru (Bangalore), India (and India-Remote) posted today or most recently matching: ${targetRoles}.
Prioritize public listings indexed on LinkedIn Jobs, Naukri, Indeed India, Foundit, Wellfound, Instahyre, Cutshort, iimjobs, Hirist, and official company career pages, especially in e-commerce, automotive data, business intelligence, marketing analytics, SQL/Python/Power BI, ETL, and data automation.

CRITICAL RULES:
1. Only include real job listings found in your Google Search results right now.
2. Every listing MUST include its real source URL from the search results. Do NOT invent or guess URLs.
3. For postedAt: provide an ISO-8601 date string ONLY if the posting date or "X days ago" is explicitly visible in the search snippet/source; otherwise leave postedAt as "" so it is marked unavailable.
4. For salary: NEVER invent CTC figures. Set salaryDisclosed to false unless a concrete salary/CTC range is explicitly stated in the search result.
5. Return a JSON array of up to 12 verified jobs matching the schema.`;

      const interaction = await createInteractionWithFallback({
        model: 'gemini-4-hydrogen',
        input: prompt,
        tools: [{ type: 'google_search' }],
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                companyName: { type: 'string' },
                location: { type: 'string' },
                workArrangement: { type: 'string', enum: ['Remote', 'Hybrid', 'Onsite', 'Not specified'] },
                experienceRequired: { type: 'string' },
                requiredSkills: { type: 'array', items: { type: 'string' } },
                description: { type: 'string' },
                salaryDisclosed: { type: 'boolean' },
                salaryMinLpa: { type: 'number' },
                salaryMaxLpa: { type: 'number' },
                salarySource: { type: 'string' },
                postedAt: { type: 'string' },
                sourcePlatform: { type: 'string' },
                sourceUrl: { type: 'string' },
              },
              required: [
                'title',
                'companyName',
                'location',
                'workArrangement',
                'experienceRequired',
                'requiredSkills',
                'description',
                'salaryDisclosed',
                'salarySource',
                'postedAt',
                'sourcePlatform',
                'sourceUrl',
              ],
            },
          },
        },
      });

      const groundedUrls = new Set<string>();
      for (const step of interaction.steps ?? []) {
        if (step.type === 'model_output') {
          for (const block of step.content ?? []) {
            if (block.type === 'text') {
              for (const ann of block.annotations ?? []) {
                if (ann.type === 'url_citation' && ann.url) {
                  groundedUrls.add(ann.url);
                }
              }
            }
          }
        }
      }

      const rawText = interaction.output_text?.trim() || '[]';
      const parsed = JSON.parse(rawText) as Array<{
        title?: string;
        companyName?: string;
        location?: string;
        workArrangement?: 'Remote' | 'Hybrid' | 'Onsite' | 'Not specified';
        experienceRequired?: string;
        requiredSkills?: string[];
        description?: string;
        salaryDisclosed?: boolean;
        salaryMinLpa?: number;
        salaryMaxLpa?: number;
        salarySource?: string;
        postedAt?: string;
        sourcePlatform?: string;
        sourceUrl?: string;
      }>;

      const discovered: DiscoveredJobPayload[] = [];
      for (const item of Array.isArray(parsed) ? parsed : []) {
        const title = (item.title || '').trim();
        const companyName = (item.companyName || '').trim();
        const sourceUrl = (item.sourceUrl || '').trim();

        if (!title || !companyName || !sourceUrl.startsWith('https://')) continue;

        let validDate = '';
        if (item.postedAt && item.postedAt.trim().length >= 8) {
          const dt = new Date(item.postedAt);
          if (!Number.isNaN(dt.getTime()) && dt.getFullYear() >= 2024) {
            validDate = dt.toISOString();
          }
        }

        const hasValidSalary =
          Boolean(item.salaryDisclosed) &&
          typeof item.salaryMinLpa === 'number' &&
          item.salaryMinLpa > 0 &&
          item.salaryMinLpa <= 200;

        const portalName = detectPortalName(sourceUrl, item.sourcePlatform);
        const skills = Array.isArray(item.requiredSkills)
          ? item.requiredSkills.filter((s) => typeof s === 'string' && s.trim().length > 0).slice(0, 15)
          : extractSkillsFromText(`${title} ${item.description || ''}`);

        discovered.push({
          dedupKey: buildDedupKey(companyName, title),
          title: title.slice(0, 220),
          companyName: companyName.slice(0, 180),
          location: (item.location || 'Bengaluru, Karnataka').slice(0, 160),
          workArrangement: item.workArrangement || 'Not specified',
          experienceRequired: (item.experienceRequired || 'Not specified').slice(0, 120),
          requiredSkills: skills,
          preferredSkills: [],
          responsibilities: [],
          employmentType: 'Full-time',
          description: (item.description || '').slice(0, 14000),
          ...(hasValidSalary ? { salaryMinLpa: item.salaryMinLpa } : {}),
          ...(hasValidSalary
            ? {
                salaryMaxLpa:
                  typeof item.salaryMaxLpa === 'number' && item.salaryMaxLpa >= item.salaryMinLpa!
                    ? item.salaryMaxLpa
                    : item.salaryMinLpa,
              }
            : {}),
          salaryCurrency: 'INR',
          salaryPeriod: 'Annual',
          salarySource: hasValidSalary
            ? (item.salarySource || `Disclosed on ${portalName}`).slice(0, 200)
            : 'Not disclosed',
          salaryDisclosed: hasValidSalary,
          postedAt: validDate,
          postingDateStatus: validDate ? 'verified' : 'unavailable',
          discoveredAt: nowIso,
          lastVerifiedAt: nowIso,
          sourcePlatform: portalName,
          sourceUrl: sourceUrl.slice(0, 1000),
          applyUrl: sourceUrl.slice(0, 1000),
          companyInfoSource: `Google Search Grounding (${portalName})`,
          listingStatus: groundedUrls.size > 0 ? 'live_verified' : 'previously_discovered',
        });
      }

      return {
        jobs: discovered,
        sourceResult: {
          sourceId: 'src_gemini_web_index',
          sourceName: 'Public Portal Web Index (LinkedIn, Naukri, Indeed, Wellfound, Instahyre)',
          connectorType: 'grounded_public_search',
          status: 'active',
          coverageNote:
            'Compliant Google Search grounding over publicly indexed listings across LinkedIn Jobs, Naukri, Indeed India, Foundit, Wellfound, Instahyre, Cutshort, iimjobs, Hirist, and company career pages.',
          jobsFound: discovered.length,
          error: '',
        },
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Grounded search failed';
      const isQuota = msg.includes('429') || msg.includes('503') || msg.toLowerCase().includes('quota');
      return {
        jobs: [],
        sourceResult: {
          sourceId: 'src_gemini_web_index',
          sourceName: 'Public Portal Web Index (LinkedIn, Naukri, Indeed, Wellfound, Instahyre)',
          connectorType: 'grounded_public_search',
          status: isQuota ? 'limited' : 'error',
          coverageNote: isQuota
            ? 'Temporarily rate-limited on grounded web search quota; direct ATS & public feeds remain active.'
            : 'Grounded public web search failed.',
          jobsFound: 0,
          error: isQuota ? '' : msg,
        },
      };
    }
  },
};

function detectPortalName(url: string, fallback?: string): string {
  const u = url.toLowerCase();
  if (u.includes('linkedin.com')) return 'LinkedIn Jobs';
  if (u.includes('naukri.com')) return 'Naukri';
  if (u.includes('indeed.')) return 'Indeed India';
  if (u.includes('foundit.')) return 'Foundit';
  if (u.includes('wellfound.com') || u.includes('angel.co')) return 'Wellfound';
  if (u.includes('instahyre.com')) return 'Instahyre';
  if (u.includes('cutshort.io')) return 'Cutshort';
  if (u.includes('iimjobs.com')) return 'iimjobs';
  if (u.includes('hirist.')) return 'Hirist';
  if (u.includes('greenhouse.io')) return 'Company Career Page (Greenhouse)';
  if (u.includes('lever.co')) return 'Company Career Page (Lever)';
  return (fallback || 'Company Career Page').slice(0, 80);
}

export const ALL_CONNECTORS: JobConnector[] = [
  greenhouseConnector,
  leverConnector,
  remotiveConnector,
  arbeitnowConnector,
  googleCseConnector,
  adzunaConnector,
  geminiGroundedPortalConnector,
];
