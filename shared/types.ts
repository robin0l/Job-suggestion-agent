export type WorkArrangement = 'Remote' | 'Hybrid' | 'Onsite' | 'Not specified';

export type PostingDateStatus = 'verified' | 'unavailable';

export type ListingStatus =
  | 'live_verified'
  | 'previously_discovered'
  | 'expired'
  | 'sample_reference';

export type PriorityTier =
  | 'Excellent Match'
  | 'High Priority'
  | 'Good Match'
  | 'Moderate Match'
  | 'Low Priority'
  | 'Pending Analysis';

export type ApplicationStatus =
  | 'New'
  | 'Interested'
  | 'Shortlisted'
  | 'Applied'
  | 'Recruiter Contacted'
  | 'Interview Scheduled'
  | 'Technical Interview'
  | 'HR Interview'
  | 'Offer Received'
  | 'Rejected'
  | 'Not Interested';

export const APPLICATION_STATUSES: ApplicationStatus[] = [
  'New',
  'Interested',
  'Shortlisted',
  'Applied',
  'Recruiter Contacted',
  'Interview Scheduled',
  'Technical Interview',
  'HR Interview',
  'Offer Received',
  'Rejected',
  'Not Interested',
];

export interface MatchingWeights {
  technicalSkills: number;
  relevantExperience: number;
  responsibilities: number;
  industryDomain: number;
  experienceLevel: number;
  locationCompensation: number;
}

export interface CandidateProfileData {
  ownerId: string;
  fullName: string;
  location: string;
  currentCtcLpa: number;
  experienceYears: number;
  targetCtcMinLpa: number;
  targetCtcMaxLpa: number;
  currentRole: string;
  previousRole: string;
  summary: string;
  previousHighlights: string[];
  currentHighlights: string[];
  technicalSkills: string[];
  careerInterests: string[];
  preferredIndustries: string[];
  matchingWeights: MatchingWeights;
}

export interface JobRecord {
  id: string;
  ownerId: string;
  dedupKey: string;
  title: string;
  companyName: string;
  companyId: string;
  location: string;
  workArrangement: WorkArrangement;
  experienceRequired: string;
  requiredSkills: string[];
  preferredSkills: string[];
  responsibilities: string[];
  employmentType: string;
  description: string;
  salaryMinLpa?: number;
  salaryMaxLpa?: number;
  salaryCurrency: string;
  salaryPeriod: string;
  salarySource: string;
  salaryDisclosed: boolean;
  postedAt: string;
  postingDateStatus: PostingDateStatus;
  discoveredAt: string;
  lastVerifiedAt: string;
  sourcePlatform: string;
  sourceUrl: string;
  applyUrl: string;
  companyInfoSource?: string;
  listingStatus: ListingStatus;
  matchScore: number;
  priorityTier: PriorityTier;
}

export interface JobMatchBreakdown {
  technicalSkills: number;
  relevantExperience: number;
  responsibilities: number;
  industryDomain: number;
  experienceLevel: number;
  locationCompensation: number;
}

export interface JobMatchRecord {
  id: string;
  ownerId: string;
  jobId: string;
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

export interface CompanyRecord {
  id: string;
  ownerId: string;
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
}

export interface JobSourceRecord {
  id: string;
  ownerId: string;
  name: string;
  connectorType: string;
  status: 'active' | 'unavailable' | 'limited' | 'error';
  coverageNote: string;
  jobsFoundCount: number;
  lastCheckedAt: string;
  lastError: string;
  enabled: boolean;
}

export interface ApplicationRecord {
  id: string;
  ownerId: string;
  jobId: string;
  jobTitle: string;
  companyName: string;
  sourceUrl: string;
  status: ApplicationStatus;
  appliedDate: string;
  interviewDate: string;
  followUpDate: string;
  salaryDiscussion: string;
  recruiterName: string;
  recruiterContact: string;
  notes: string;
  history: string[];
}

export interface RecruiterContactRecord {
  id: string;
  ownerId: string;
  companyName: string;
  jobId: string;
  recruiterName: string;
  designation: string;
  linkedinUrl: string;
  publicEmail: string;
  sourceUrl: string;
  verificationStatus: 'verified_public' | 'search_link_only' | 'unavailable';
  notes: string;
}

export interface NotificationRecord {
  id: string;
  ownerId: string;
  title: string;
  message: string;
  type: 'excellent_match' | 'follow_up_due' | 'interview_upcoming' | 'scan_summary';
  jobId: string;
  read: boolean;
}

export interface ScanHistoryRecord {
  id: string;
  ownerId: string;
  triggerType: 'manual' | 'scheduled';
  status: 'completed' | 'partial' | 'failed';
  sourcesScanned: number;
  jobsDiscovered: number;
  newJobsAdded: number;
  duplicatesSkipped: number;
  errorSummary: string;
  startedAt: string;
  completedAt: string;
}

export interface DiscoveredJobPayload {
  dedupKey: string;
  title: string;
  companyName: string;
  location: string;
  workArrangement: WorkArrangement;
  experienceRequired: string;
  requiredSkills: string[];
  preferredSkills: string[];
  responsibilities: string[];
  employmentType: string;
  description: string;
  salaryMinLpa?: number;
  salaryMaxLpa?: number;
  salaryCurrency: string;
  salaryPeriod: string;
  salarySource: string;
  salaryDisclosed: boolean;
  postedAt: string;
  postingDateStatus: PostingDateStatus;
  discoveredAt: string;
  lastVerifiedAt: string;
  sourcePlatform: string;
  sourceUrl: string;
  applyUrl: string;
  companyInfoSource?: string;
  listingStatus: ListingStatus;
}

export interface SourceScanResult {
  sourceId: string;
  sourceName: string;
  connectorType: string;
  status: 'active' | 'unavailable' | 'limited' | 'error';
  coverageNote: string;
  jobsFound: number;
  error: string;
}

export interface SchedulerStatus {
  intervalHours: number;
  lastScanAt: string | null;
  nextScheduledScanAt: string;
  isScanning: boolean;
  cachedJobsCount: number;
  lastScanSummary: string | null;
}

export function buildLinkedInSearchLinks(companyName: string, jobTitle: string) {
  const enc = encodeURIComponent;
  return [
    {
      label: `Talent Acquisition / Recruiters at ${companyName}`,
      url: `https://www.linkedin.com/search/results/people/?keywords=${enc(`${companyName} Talent Acquisition Recruiter India`)}`,
    },
    {
      label: `Analytics / BI Hiring Managers at ${companyName}`,
      url: `https://www.linkedin.com/search/results/people/?keywords=${enc(`${companyName} Head of Analytics Data Manager`)}`,
    },
    {
      label: `Related Role Peers (${jobTitle}) at ${companyName}`,
      url: `https://www.linkedin.com/search/results/people/?keywords=${enc(`${companyName} Data Analyst Bengaluru`)}`,
    },
  ];
}
