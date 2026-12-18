import type {
  ApplicationRecord,
  CandidateProfileData,
  JobMatchRecord,
  JobRecord,
} from '../../shared/types';
import { buildDefaultCandidateProfile } from './defaultProfile';

const KEYS = {
  PROFILE: 'careerradar_profile_v1',
  APPLICATIONS: 'careerradar_applications_v1',
  SHORTLISTED_JOBS: 'careerradar_shortlisted_jobs_v1',
  MATCHES: 'careerradar_matches_v1',
  SETTINGS: 'careerradar_settings_v1',
} as const;

export interface LocalUserSettings {
  displayName: string;
  emailNotificationsEnabled: boolean;
  notificationEmail: string;
}

const memoryFallback = new Map<string, string>();

function safeGet(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return memoryFallback.get(key) ?? null;
  }
}

function safeSet(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    memoryFallback.set(key, value);
  }
}

export function isLocalStorageAvailable(): boolean {
  try {
    const testKey = '__careerradar_test__';
    window.localStorage.setItem(testKey, '1');
    window.localStorage.removeItem(testKey);
    return true;
  } catch {
    return false;
  }
}

export function loadLocalProfile(): CandidateProfileData {
  const raw = safeGet(KEYS.PROFILE);
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as CandidateProfileData;
      if (parsed && parsed.fullName && parsed.matchingWeights) {
        return parsed;
      }
    } catch {
      // fall through to default
    }
  }
  return buildDefaultCandidateProfile('local', 'Robin Thomas');
}

export function saveLocalProfile(profile: CandidateProfileData): void {
  safeSet(KEYS.PROFILE, JSON.stringify(profile));
}

export function loadLocalApplications(): ApplicationRecord[] {
  const raw = safeGet(KEYS.APPLICATIONS);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as ApplicationRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalApplications(apps: ApplicationRecord[]): void {
  safeSet(KEYS.APPLICATIONS, JSON.stringify(apps));
}

export function loadLocalShortlistedJobs(): Record<string, JobRecord> {
  const raw = safeGet(KEYS.SHORTLISTED_JOBS);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as Record<string, JobRecord>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveLocalShortlistedJobs(jobsMap: Record<string, JobRecord>): void {
  safeSet(KEYS.SHORTLISTED_JOBS, JSON.stringify(jobsMap));
}

export function loadLocalMatches(): Record<string, JobMatchRecord> {
  const raw = safeGet(KEYS.MATCHES);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as Record<string, JobMatchRecord>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveLocalMatches(matches: Record<string, JobMatchRecord>): void {
  safeSet(KEYS.MATCHES, JSON.stringify(matches));
}

export function loadLocalSettings(): LocalUserSettings {
  const raw = safeGet(KEYS.SETTINGS);
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as LocalUserSettings;
      if (parsed && typeof parsed.displayName === 'string') {
        return parsed;
      }
    } catch {
      // fall through
    }
  }
  return {
    displayName: 'Robin Thomas',
    emailNotificationsEnabled: false,
    notificationEmail: '',
  };
}

export function saveLocalSettings(settings: LocalUserSettings): void {
  safeSet(KEYS.SETTINGS, JSON.stringify(settings));
}

export function shortHash(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

export function makeJobId(dedupKey: string): string {
  return `job_${shortHash(dedupKey)}`;
}

export function makeCompanyId(companyName: string): string {
  const clean = companyName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
  return `comp_${clean || 'org'}_${shortHash(companyName.toLowerCase())}`;
}
