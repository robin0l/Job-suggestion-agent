import type {
  ApplicationRecord,
  CandidateProfileData,
  DiscoveredJobPayload,
  JobMatchBreakdown,
  JobRecord,
  PriorityTier,
  SchedulerStatus,
  SourceScanResult,
} from '../../shared/types';
import type { AssistantChatMessage } from '../../server/ai';

const JSON_HEADERS: HeadersInit = {
  'Content-Type': 'application/json',
};

async function handleApiResponse<T>(res: Response): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(data.error || `Request failed with status ${res.status}`);
  }
  return data;
}

export interface DiscoveryScanApiResponse {
  jobs: DiscoveredJobPayload[];
  sourceResults: SourceScanResult[];
  startedAt: string;
  completedAt: string;
  duplicatesRemovedWithinBatch: number;
  status: 'completed' | 'partial' | 'failed';
  errorSummary: string;
  scheduler: SchedulerStatus;
}

export interface DiscoveryStatusApiResponse {
  scheduler: SchedulerStatus;
  cachedDiscovery: {
    jobs: DiscoveredJobPayload[];
    sourceResults: SourceScanResult[];
    lastScanAt: string | null;
  };
  integrations: {
    geminiConfigured: boolean;
    googleCseConfigured: boolean;
    adzunaConfigured: boolean;
    notificationWebhookConfigured: boolean;
  };
}

export async function fetchDiscoveryStatus(): Promise<DiscoveryStatusApiResponse> {
  const res = await fetch('/api/discovery/status');
  return handleApiResponse<DiscoveryStatusApiResponse>(res);
}

export async function triggerDiscoveryScan(params: {
  roles: string[];
  locations: string[];
  keywords: string[];
  includeGroundedSearch: boolean;
}): Promise<DiscoveryScanApiResponse> {
  const res = await fetch('/api/discovery/scan', {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify(params),
  });
  return handleApiResponse<DiscoveryScanApiResponse>(res);
}

export interface AnalyzeJobApiResponse {
  overallScore: number;
  priorityCategory: Exclude<PriorityTier, 'Pending Analysis'>;
  breakdown: JobMatchBreakdown;
  whyMatches: string;
  whyApply: string;
  matchingSkills: string[];
  missingSkills: string[];
  interviewPrep: string;
  suggestedSalaryExpectation: string;
  potentialConcerns: string;
  seniorityAssessment: string;
  interviewDifficulty: string;
  analyzedAt: string;
}

function serializeJobForAnalysis(job: JobRecord) {
  return {
    id: job.id,
    title: job.title,
    companyName: job.companyName,
    location: job.location,
    workArrangement: job.workArrangement,
    experienceRequired: job.experienceRequired,
    requiredSkills: job.requiredSkills,
    description: job.description,
    salaryDisclosed: job.salaryDisclosed,
    salaryMinLpa: job.salaryMinLpa,
    salaryMaxLpa: job.salaryMaxLpa,
    sourcePlatform: job.sourcePlatform,
  };
}

export async function analyzeJobWithGemini(
  job: JobRecord,
  profile: CandidateProfileData,
): Promise<AnalyzeJobApiResponse> {
  const res = await fetch('/api/ai/analyze-job', {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify({
      job: serializeJobForAnalysis(job),
      profile,
    }),
  });
  return handleApiResponse<AnalyzeJobApiResponse>(res);
}

export async function analyzeJobsBatchWithGemini(
  jobs: JobRecord[],
  profile: CandidateProfileData,
): Promise<{
  results: Array<{
    jobId: string;
    analysis?: AnalyzeJobApiResponse;
    error?: string;
  }>;
}> {
  const res = await fetch('/api/ai/analyze-batch', {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify({
      jobs: jobs.map(serializeJobForAnalysis),
      profile,
    }),
  });
  return handleApiResponse(res);
}

export async function queryCareerAssistant(params: {
  messages: AssistantChatMessage[];
  profile: CandidateProfileData;
  jobs: JobRecord[];
  applications: ApplicationRecord[];
}): Promise<{ reply: string }> {
  const res = await fetch('/api/ai/assistant', {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify(params),
  });
  return handleApiResponse<{ reply: string }>(res);
}

export interface CompanyRecruiterIntelResponse {
  company: {
    name: string;
    industry: string;
    website: string;
    linkedinUrl: string;
    careersUrl: string;
    bengaluruOffice: string;
    companySize: string;
    overview: string;
    productsAndServices: string;
    analyticsOperations: string;
    verifiedSourceUrl: string;
  };
  recruiter: {
    recruiterName: string;
    designation: string;
    linkedinUrl: string;
    publicEmail: string;
    sourceUrl: string;
    verificationStatus: 'verified_public' | 'search_link_only' | 'unavailable';
    notes: string;
    linkedinSearchLinks: Array<{ label: string; url: string }>;
  };
}

export async function lookupCompanyRecruiterIntel(params: {
  companyName: string;
  jobTitle: string;
  sourceUrl: string;
}): Promise<CompanyRecruiterIntelResponse> {
  const res = await fetch('/api/intelligence/company-recruiter', {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify(params),
  });
  return handleApiResponse<CompanyRecruiterIntelResponse>(res);
}

export async function dispatchNotificationWebhook(params: {
  recipientEmail: string;
  subject: string;
  matches: Array<{
    title: string;
    companyName: string;
    matchScore: number;
    sourceUrl: string;
  }>;
}): Promise<{ sent: boolean; reason?: string; error?: string }> {
  const res = await fetch('/api/notifications/dispatch', {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify(params),
  });
  return handleApiResponse<{ sent: boolean; reason?: string; error?: string }>(res);
}
