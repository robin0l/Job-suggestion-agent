import { ArrowUpRight, Bookmark, Check, Cpu, ExternalLink } from 'lucide-react';
import type { ApplicationRecord, JobRecord } from '../../shared/types';
import { formatDisplayDate, formatSalaryText, getSafeExternalUrl } from '../lib/dateUtils';

interface JobCardProps {
  job: JobRecord;
  application?: ApplicationRecord;
  onViewDetails: (job: JobRecord) => void;
  onAnalyze: (job: JobRecord) => void;
  onQuickTrack: (job: JobRecord) => void;
  isAnalyzing?: boolean;
}

function getScoreTone(score: number, tier: JobRecord['priorityTier']): {
  text: string;
  bar: string;
} {
  if (tier === 'Pending Analysis') {
    return { text: 'text-slate-600', bar: 'bg-slate-300' };
  }
  if (score >= 90) return { text: 'text-teal-700', bar: 'bg-teal-600' };
  if (score >= 80) return { text: 'text-blue-700', bar: 'bg-blue-600' };
  if (score >= 70) return { text: 'text-slate-800', bar: 'bg-slate-700' };
  if (score >= 60) return { text: 'text-amber-700', bar: 'bg-amber-500' };
  return { text: 'text-slate-500', bar: 'bg-slate-400' };
}

function getStatusLabel(status: JobRecord['listingStatus']): string {
  switch (status) {
    case 'live_verified':
      return 'Live Verified';
    case 'previously_discovered':
      return 'Previously Discovered';
    case 'expired':
      return 'Expired';
    case 'sample_reference':
      return 'Sample Reference';
  }
}

export function JobCard({
  job,
  application,
  onViewDetails,
  onAnalyze,
  onQuickTrack,
  isAnalyzing,
}: JobCardProps) {
  const tone = getScoreTone(job.matchScore, job.priorityTier);
  const safeSourceUrl = getSafeExternalUrl(job.sourceUrl);
  const postingDisplay =
    job.postingDateStatus === 'verified' && job.postedAt
      ? `Posted ${formatDisplayDate(job.postedAt)}`
      : 'Posting date unavailable';

  return (
    <article className="bg-white border border-slate-200 rounded-xl p-5 hover:border-slate-300 transition-colors flex flex-col justify-between gap-4">
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 space-y-1">
            <button
              type="button"
              onClick={() => onViewDetails(job)}
              className="text-left font-display text-base font-semibold text-slate-900 hover:text-blue-700 transition-colors line-clamp-2 cursor-pointer"
            >
              {job.title}
            </button>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm text-slate-600">
              <span className="font-medium text-slate-800">{job.companyName}</span>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span>{job.location}</span>
              {job.workArrangement !== 'Not specified' && (
                <>
                  <span aria-hidden="true" className="text-slate-300">·</span>
                  <span>{job.workArrangement}</span>
                </>
              )}
            </div>
          </div>

          <div className="text-right shrink-0 space-y-0.5">
            {job.priorityTier === 'Pending Analysis' ? (
              <span className="text-xs font-medium text-slate-500">Unscored</span>
            ) : (
              <>
                <div className={`font-mono-num text-xl font-bold leading-none ${tone.text}`}>
                  {job.matchScore}%
                </div>
                <div className="text-[11px] font-medium text-slate-500">{job.priorityTier}</div>
              </>
            )}
          </div>
        </div>

        <div className="h-1 w-full bg-slate-100 rounded-full overflow-hidden">
          <div
            className={`h-full transition-all duration-300 ${tone.bar}`}
            style={{ width: `${job.priorityTier === 'Pending Analysis' ? 0 : job.matchScore}%` }}
          />
        </div>

        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500">
          <span className="font-mono-num text-slate-700 font-medium">
            {formatSalaryText(job)}
          </span>
          <span aria-hidden="true" className="text-slate-300">·</span>
          <span>Salary: {job.salarySource}</span>
          <span aria-hidden="true" className="text-slate-300">·</span>
          <span>Exp: {job.experienceRequired || 'Not specified'}</span>
          <span aria-hidden="true" className="text-slate-300">·</span>
          <span>{postingDisplay}</span>
        </div>

        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
          <span>Source: {job.sourcePlatform}</span>
          <span aria-hidden="true" className="text-slate-300">·</span>
          <span>Company info: {job.companyInfoSource || job.sourcePlatform}</span>
          <span aria-hidden="true" className="text-slate-300">·</span>
          <span>Verified {formatDisplayDate(job.lastVerifiedAt)}</span>
          <span aria-hidden="true" className="text-slate-300">·</span>
          <span>{getStatusLabel(job.listingStatus)}</span>
          {safeSourceUrl && (
            <>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <a
                href={safeSourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-700 hover:underline truncate max-w-[200px]"
              >
                Original posting
              </a>
            </>
          )}
        </div>
        {job.requiredSkills.length > 0 && (
          <div className="text-xs text-slate-600 truncate">
            Skills: {job.requiredSkills.slice(0, 5).join(', ')}
          </div>
        )}
      </div>

      <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onViewDetails(job)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#0B1324] hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>View Details</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>

          {job.priorityTier === 'Pending Analysis' && (
            <button
              type="button"
              onClick={() => onAnalyze(job)}
              disabled={isAnalyzing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Cpu className="w-3.5 h-3.5" />
              <span>{isAnalyzing ? 'Analyzing...' : 'Score Fit'}</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onQuickTrack(job)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              application
                ? 'border-teal-200 bg-teal-50/70 text-teal-800'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {application ? (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>{application.status}</span>
              </>
            ) : (
              <>
                <Bookmark className="w-3.5 h-3.5" />
                <span>Shortlist</span>
              </>
            )}
          </button>

          {safeSourceUrl && (
            <a
              href={safeSourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              title="Open original job posting"
              className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg border border-slate-200 hover:bg-slate-50 transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>
      </div>
    </article>
  );
}
