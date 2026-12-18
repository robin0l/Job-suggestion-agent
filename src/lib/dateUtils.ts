import type { JobRecord } from '../../shared/types';

export type FreshnessFilter =
  | 'all'
  | 'today'
  | '24h'
  | '3d'
  | '7d'
  | '30d';

export function formatDisplayDate(iso: string | null | undefined): string {
  if (!iso) return 'Unavailable';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Unavailable';
  return d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDisplayDateTime(iso: string | null | undefined): string {
  if (!iso) return 'Not yet run';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Unavailable';
  return d.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatSalaryText(job: Pick<JobRecord, 'salaryDisclosed' | 'salaryMinLpa' | 'salaryMaxLpa' | 'salaryCurrency' | 'salarySource'>): string {
  if (!job.salaryDisclosed) {
    return 'Not disclosed';
  }
  if (typeof job.salaryMinLpa === 'number' && typeof job.salaryMaxLpa === 'number') {
    if (job.salaryMinLpa === job.salaryMaxLpa) {
      return `₹${job.salaryMinLpa} LPA`;
    }
    return `₹${job.salaryMinLpa}–${job.salaryMaxLpa} LPA`;
  }
  if (typeof job.salaryMinLpa === 'number') {
    return `₹${job.salaryMinLpa}+ LPA`;
  }
  return job.salarySource || 'Disclosed on source';
}

export function matchesFreshnessFilter(job: JobRecord, filter: FreshnessFilter): boolean {
  if (filter === 'all') return true;
  if (job.postingDateStatus !== 'verified' || !job.postedAt) return false;

  const posted = new Date(job.postedAt);
  if (Number.isNaN(posted.getTime())) return false;

  const now = new Date();
  const diffMs = now.getTime() - posted.getTime();
  const diffHours = diffMs / (1000 * 60 * 60);

  if (filter === 'today') {
    return (
      posted.getFullYear() === now.getFullYear() &&
      posted.getMonth() === now.getMonth() &&
      posted.getDate() === now.getDate()
    );
  }
  if (filter === '24h') return diffHours <= 24;
  if (filter === '3d') return diffHours <= 72;
  if (filter === '7d') return diffHours <= 24 * 7;
  if (filter === '30d') return diffHours <= 24 * 30;
  return true;
}

export function isDiscoveredToday(job: JobRecord): boolean {
  if (!job.discoveredAt) return false;
  const d = new Date(job.discoveredAt);
  if (Number.isNaN(d.getTime())) return false;
  const now = new Date();
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
}

export function isWithinLast7Days(job: JobRecord): boolean {
  const dateStr = job.postingDateStatus === 'verified' && job.postedAt ? job.postedAt : job.discoveredAt;
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return false;
  return Date.now() - d.getTime() <= 7 * 24 * 60 * 60 * 1000;
}

export function getSafeExternalUrl(url: string | undefined | null): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}
