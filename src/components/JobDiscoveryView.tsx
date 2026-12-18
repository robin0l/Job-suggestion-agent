import { useMemo, useState } from 'react';
import { Cpu, Filter, Radar } from 'lucide-react';
import type { ApplicationRecord, JobRecord } from '../../shared/types';
import { type FreshnessFilter, matchesFreshnessFilter } from '../lib/dateUtils';
import { JobCard } from './JobCard';

interface JobDiscoveryViewProps {
  mode: 'today' | 'latest' | 'recommended';
  jobs: JobRecord[];
  applications: ApplicationRecord[];
  searchQuery: string;
  onViewJob: (job: JobRecord) => void;
  onAnalyzeJob: (job: JobRecord) => void;
  onBatchAnalyze: (unscoredJobs: JobRecord[]) => Promise<void>;
  onQuickTrack: (job: JobRecord) => void;
  onScanNow: () => void;
  analyzingJobId: string | null;
  isBatchAnalyzing: boolean;
  isScanning: boolean;
}

const FRESHNESS_OPTIONS: Array<{ id: FreshnessFilter; label: string }> = [
  { id: 'all', label: 'All Dates' },
  { id: 'today', label: 'Posted Today' },
  { id: '24h', label: 'Last 24 Hours' },
  { id: '3d', label: 'Last 3 Days' },
  { id: '7d', label: 'Last 7 Days' },
  { id: '30d', label: 'Last 30 Days' },
];

export function JobDiscoveryView({
  mode,
  jobs,
  applications,
  searchQuery,
  onViewJob,
  onAnalyzeJob,
  onBatchAnalyze,
  onQuickTrack,
  onScanNow,
  analyzingJobId,
  isBatchAnalyzing,
  isScanning,
}: JobDiscoveryViewProps) {
  const [freshness, setFreshness] = useState<FreshnessFilter>(
    mode === 'today' ? '24h' : 'all',
  );
  const [locationFilter, setLocationFilter] = useState<'all' | 'bengaluru' | 'remote'>('all');
  const [arrangement, setArrangement] = useState<string>('all');
  const [priorityFilter, setPriorityFilter] = useState<string>('all');
  const [sourceFilter, setSourceFilter] = useState<string>('all');
  const [onlyDisclosedSalary, setOnlyDisclosedSalary] = useState<boolean>(false);

  const appsByJobId = useMemo(
    () => new Map(applications.map((a) => [a.jobId, a])),
    [applications],
  );

  const uniqueSources = useMemo(
    () => Array.from(new Set(jobs.map((j) => j.sourcePlatform))).sort(),
    [jobs],
  );

  const filteredJobs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = jobs.filter((job) => {
      if (!matchesFreshnessFilter(job, freshness)) return false;
      if (locationFilter === 'bengaluru') {
        const loc = job.location.toLowerCase();
        if (!loc.includes('bengaluru') && !loc.includes('bangalore')) return false;
      } else if (locationFilter === 'remote') {
        const loc = `${job.location} ${job.workArrangement}`.toLowerCase();
        if (!loc.includes('remote')) return false;
      }
      if (arrangement !== 'all' && job.workArrangement !== arrangement) return false;
      if (sourceFilter !== 'all' && job.sourcePlatform !== sourceFilter) return false;
      if (onlyDisclosedSalary && !job.salaryDisclosed) return false;

      if (priorityFilter === '90' && job.matchScore < 90) return false;
      if (priorityFilter === '80' && job.matchScore < 80) return false;
      if (priorityFilter === '70' && job.matchScore < 70) return false;
      if (priorityFilter === '60' && job.matchScore < 60) return false;

      if (q) {
        const hay = `${job.title} ${job.companyName} ${job.location} ${job.requiredSkills.join(' ')} ${job.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (mode === 'recommended') {
      return [...list].sort((a, b) => b.matchScore - a.matchScore);
    }
    return [...list].sort((a, b) => {
      const tA = new Date(a.postedAt || a.discoveredAt).getTime();
      const tB = new Date(b.postedAt || b.discoveredAt).getTime();
      return tB - tA;
    });
  }, [jobs, freshness, locationFilter, arrangement, sourceFilter, onlyDisclosedSalary, priorityFilter, searchQuery, mode]);

  const unscoredInView = filteredJobs.filter((j) => j.priorityTier === 'Pending Analysis');

  const headings: Record<JobDiscoveryViewProps['mode'], { title: string; desc: string }> = {
    today: {
      title: "Today's Jobs & Fresh Discoveries",
      desc: 'Filter strictly by verified posting windows. Listings without a verified posting date are clearly labeled unavailable.',
    },
    latest: {
      title: 'Latest Opportunities',
      desc: 'All discovered openings ordered newest-first across ATS career feeds, public APIs, and indexed portals.',
    },
    recommended: {
      title: 'AI Recommended Opportunities',
      desc: 'Ranked strictly by your weighted 6-factor compatibility rubric without score inflation.',
    },
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            {headings[mode].title}
          </h1>
          <p className="text-sm text-slate-600 mt-1">{headings[mode].desc}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {unscoredInView.length > 0 && (
            <button
              type="button"
              onClick={() => void onBatchAnalyze(unscoredInView.slice(0, 6))}
              disabled={isBatchAnalyzing}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-teal-900 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg transition-colors cursor-pointer disabled:opacity-60"
            >
              <Cpu className="w-3.5 h-3.5" />
              <span>
                {isBatchAnalyzing
                  ? 'Scoring Jobs...'
                  : `Analyze Next ${Math.min(6, unscoredInView.length)} Unscored`}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={onScanNow}
            disabled={isScanning}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0B1324] hover:bg-slate-800 rounded-lg transition-colors cursor-pointer disabled:opacity-60"
          >
            <Radar className="w-3.5 h-3.5 text-teal-400" />
            <span>{isScanning ? 'Scanning...' : "SCAN TODAY'S JOBS"}</span>
          </button>
        </div>
      </div>

      {/* Freshness Segmented Controls */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
        <div className="flex flex-wrap items-center gap-1.5">
          {FRESHNESS_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setFreshness(opt.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                freshness === opt.id
                  ? 'bg-[#0B1324] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100 text-xs">
          <span className="inline-flex items-center gap-1.5 text-slate-500 font-medium">
            <Filter className="w-3.5 h-3.5" />
            <span>Filters:</span>
          </span>

          <select
            value={locationFilter}
            onChange={(e) => setLocationFilter(e.target.value as 'all' | 'bengaluru' | 'remote')}
            aria-label="Filter by location"
            className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-slate-800"
          >
            <option value="all">All Locations (India / Remote)</option>
            <option value="bengaluru">Bengaluru Only</option>
            <option value="remote">Remote Openings</option>
          </select>

          <select
            value={arrangement}
            onChange={(e) => setArrangement(e.target.value)}
            aria-label="Filter by work arrangement"
            className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-slate-800"
          >
            <option value="all">All Arrangements</option>
            <option value="Remote">Remote</option>
            <option value="Hybrid">Hybrid</option>
            <option value="Onsite">Onsite</option>
          </select>

          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            aria-label="Filter by AI match tier"
            className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-slate-800"
          >
            <option value="all">All Match Scores</option>
            <option value="90">90–100 Excellent Match</option>
            <option value="80">80+ High Priority</option>
            <option value="70">70+ Good Match</option>
            <option value="60">60+ Moderate Match</option>
          </select>

          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            aria-label="Filter by source platform"
            className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-slate-800"
          >
            <option value="all">All Sources</option>
            {uniqueSources.map((src) => (
              <option key={src} value={src}>
                {src}
              </option>
            ))}
          </select>

          <label className="inline-flex items-center gap-1.5 text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={onlyDisclosedSalary}
              onChange={(e) => setOnlyDisclosedSalary(e.target.checked)}
              className="rounded border-slate-300"
            />
            <span>Disclosed CTC only</span>
          </label>

          <span className="ml-auto font-mono-num text-slate-500">
            {filteredJobs.length} of {jobs.length} jobs
          </span>
        </div>
      </div>

      {filteredJobs.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
          <p className="text-sm font-medium text-slate-900">
            No jobs match the selected date window or filters.
          </p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Remember: CareerRadar AI never labels an undated listing as &ldquo;Posted Today&rdquo; just because it was discovered today. Try expanding to &ldquo;All Dates&rdquo; or run a new scan.
          </p>
          {freshness !== 'all' && (
            <button
              type="button"
              onClick={() => setFreshness('all')}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#0B1324] rounded-lg cursor-pointer"
            >
              Show All Dates
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredJobs.map((job) => (
            <JobCard
              key={job.id}
              job={job}
              application={appsByJobId.get(job.id)}
              onViewDetails={onViewJob}
              onAnalyze={onAnalyzeJob}
              onQuickTrack={onQuickTrack}
              isAnalyzing={analyzingJobId === job.id}
            />
          ))}
        </div>
      )}
    </div>
  );
}
