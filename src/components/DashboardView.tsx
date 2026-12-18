import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Bell, CalendarClock, Loader2, Radar, Sparkles } from 'lucide-react';
import type {
  ApplicationRecord,
  JobRecord,
  JobSourceRecord,
  NotificationRecord,
} from '../../shared/types';
import {
  formatDisplayDate,
  formatDisplayDateTime,
  isDiscoveredToday,
  isWithinLast7Days,
  matchesFreshnessFilter,
} from '../lib/dateUtils';
import { JobCard } from './JobCard';

interface DashboardViewProps {
  jobs: JobRecord[];
  applications: ApplicationRecord[];
  notifications: NotificationRecord[];
  sources?: JobSourceRecord[];
  isScanning: boolean;
  isBatchAnalyzing?: boolean;
  onScanNow: () => void;
  onViewJob: (job: JobRecord) => void;
  onAnalyzeJob: (job: JobRecord) => void;
  onQuickTrack: (job: JobRecord) => void;
  onNavigate: (tab: string) => void;
  onMarkNotifRead: (id: string) => void;
  analyzingJobId: string | null;
}

export function DashboardView({
  jobs,
  applications,
  notifications,
  sources = [],
  isScanning,
  isBatchAnalyzing = false,
  onScanNow,
  onViewJob,
  onAnalyzeJob,
  onQuickTrack,
  onNavigate,
  onMarkNotifRead,
  analyzingJobId,
}: DashboardViewProps) {
  const appsByJobId = new Map(applications.map((a) => [a.jobId, a]));

  const discoveredToday = jobs.filter(isDiscoveredToday);
  const postedToday = jobs.filter((j) => matchesFreshnessFilter(j, 'today'));
  const highPriority = jobs.filter((j) => j.matchScore >= 80);
  const last7Days = jobs.filter(isWithinLast7Days);

  const shortlistedCount = applications.filter((a) => a.status === 'Shortlisted').length;
  const submittedCount = applications.filter((a) =>
    ['Applied', 'Recruiter Contacted', 'Interview Scheduled', 'Technical Interview', 'HR Interview', 'Offer Received'].includes(
      a.status,
    ),
  ).length;
  const interviewCount = applications.filter((a) =>
    ['Interview Scheduled', 'Technical Interview', 'HR Interview'].includes(a.status),
  ).length;

  const todayIso = new Date().toISOString().slice(0, 10);
  const dueFollowUps = applications.filter(
    (a) => a.followUpDate && a.followUpDate <= todayIso && !['Rejected', 'Not Interested', 'Offer Received'].includes(a.status),
  );
  const upcomingInterviews = applications.filter(
    (a) => a.interviewDate && a.interviewDate >= todayIso,
  );

  // Section A: Today's Best Opportunities (fresh + highest score)
  const todaysBest = [...jobs]
    .sort((a, b) => {
      const aFresh = matchesFreshnessFilter(a, '3d') || isDiscoveredToday(a) ? 1 : 0;
      const bFresh = matchesFreshnessFilter(b, '3d') || isDiscoveredToday(b) ? 1 : 0;
      if (aFresh !== bFresh) return bFresh - aFresh;
      return b.matchScore - a.matchScore;
    })
    .slice(0, 4);

  // Section B: Latest Job Discoveries
  const latestDiscoveries = [...jobs]
    .sort((a, b) => {
      const tA = new Date(a.postedAt || a.discoveredAt).getTime();
      const tB = new Date(b.postedAt || b.discoveredAt).getTime();
      return tB - tA;
    })
    .slice(0, 4);

  // Section C: Recommended For You (ranked by AI compatibility)
  const recommendedTop = [...jobs]
    .filter((j) => j.priorityTier !== 'Pending Analysis')
    .sort((a, b) => b.matchScore - a.matchScore)
    .slice(0, 4);

  // Section D: Pipeline counts
  const pipelineStages = [
    { label: 'Shortlisted', count: shortlistedCount },
    { label: 'Applied', count: applications.filter((a) => a.status === 'Applied').length },
    { label: 'Interviewing', count: interviewCount },
    { label: 'Offers', count: applications.filter((a) => a.status === 'Offer Received').length },
    { label: 'Rejected', count: applications.filter((a) => a.status === 'Rejected').length },
  ];

  // Section E: Source activity data for bar chart
  const sourceCountsMap = new Map<string, number>();
  for (const j of jobs) {
    const label = j.sourcePlatform.replace('Company Career Page ', '').slice(0, 18);
    sourceCountsMap.set(label, (sourceCountsMap.get(label) || 0) + 1);
  }
  const sourceChartData = Array.from(sourceCountsMap.entries())
    .map(([source, count]) => ({ source, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  // Match tier distribution for bar chart
  const matchDistribution = [
    { tier: '90+ Exc', count: jobs.filter((j) => j.matchScore >= 90).length },
    { tier: '80-89 High', count: jobs.filter((j) => j.matchScore >= 80 && j.matchScore < 90).length },
    { tier: '70-79 Good', count: jobs.filter((j) => j.matchScore >= 70 && j.matchScore < 80).length },
    { tier: '60-69 Mod', count: jobs.filter((j) => j.matchScore >= 60 && j.matchScore < 70).length },
    { tier: '<60 Low', count: jobs.filter((j) => j.priorityTier !== 'Pending Analysis' && j.matchScore < 60).length },
  ];

  const unreadNotifs = notifications.filter((n) => !n.read).slice(0, 3);
  const busyScan = isScanning || isBatchAnalyzing;

  return (
    <div className="space-y-8">
      {/* Morning Briefing Banner */}
      <section className="bg-[#0B1324] text-white rounded-xl p-6 lg:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <div className="text-xs font-medium text-teal-400">
            Daily Morning Briefing · {formatDisplayDate(new Date().toISOString())}
          </div>
          <h1 className="font-display text-2xl lg:text-3xl font-bold text-balance">
            Good Morning! Let&apos;s find your next opportunity.
          </h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            <span className="font-mono-num text-white font-semibold">{discoveredToday.length}</span> discovered this session ·{' '}
            <span className="font-mono-num text-white font-semibold">{postedToday.length}</span> verified posted today ·{' '}
            <span className="font-mono-num text-white font-semibold">{highPriority.length}</span> high-priority matches ·{' '}
            <span className="font-mono-num text-white font-semibold">{dueFollowUps.length}</span> follow-ups due ·{' '}
            <span className="font-mono-num text-white font-semibold">{upcomingInterviews.length}</span> upcoming interviews
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onScanNow}
            disabled={busyScan}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#0B1324] bg-teal-400 hover:bg-teal-300 disabled:opacity-70 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            {busyScan ? <Loader2 className="w-4 h-4 animate-spin" /> : <Radar className="w-4 h-4" />}
            <span>
              {isScanning
                ? 'Scanning Sources...'
                : isBatchAnalyzing
                  ? 'Analyzing Matches...'
                  : "SCAN TODAY'S JOBS"}
            </span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('assistant')}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white border border-slate-700 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="w-4 h-4 text-teal-400" />
            <span>Ask Career Assistant</span>
          </button>
        </div>
      </section>

      {/* Live Scan / Analysis Progress Banner */}
      {(isScanning || isBatchAnalyzing) && (
        <section className="bg-teal-50 border border-teal-200 rounded-xl px-5 py-3.5 flex items-center gap-3 text-sm text-teal-950">
          <Loader2 className="w-4 h-4 text-teal-700 animate-spin shrink-0" />
          <span>
            {isScanning
              ? 'Searching Bengaluru Data Analyst, BI, SQL, Python, ETL, Product & Automotive openings across permitted public sources...'
              : 'Analyzing discovered openings against your candidate profile and ranking relevance...'}
          </span>
        </section>
      )}

      {/* Morning Alerts (Follow-ups, Upcoming Interviews, Excellent Matches) */}
      {(unreadNotifs.length > 0 || dueFollowUps.length > 0 || upcomingInterviews.length > 0) && (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {dueFollowUps.slice(0, 2).map((app) => (
            <div
              key={app.id}
              className="bg-amber-50/70 border border-amber-200 rounded-xl p-4 flex items-start justify-between gap-3"
            >
              <div className="space-y-1 text-xs">
                <div className="font-semibold text-amber-900 flex items-center gap-1.5">
                  <CalendarClock className="w-4 h-4" />
                  <span>Follow-up Due: {app.jobTitle}</span>
                </div>
                <p className="text-amber-800">
                  {app.companyName} · Scheduled reminder {formatDisplayDate(app.followUpDate)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('applications')}
                className="text-xs font-semibold text-amber-900 hover:underline whitespace-nowrap cursor-pointer"
              >
                Open Tracker
              </button>
            </div>
          ))}

          {unreadNotifs.map((n) => (
            <div
              key={n.id}
              className="bg-white border border-slate-200 rounded-xl p-4 flex items-start justify-between gap-3"
            >
              <div className="space-y-1 text-xs">
                <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                  <Bell className="w-4 h-4 text-teal-600" />
                  <span>{n.title}</span>
                </div>
                <p className="text-slate-600">{n.message}</p>
              </div>
              <button
                type="button"
                onClick={() => onMarkNotifRead(n.id)}
                className="text-xs font-medium text-slate-500 hover:text-slate-900 whitespace-nowrap cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          ))}
        </section>
      )}

      {/* Top 6 Summary Cards */}
      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        {[
          { label: 'Discovered Today', value: discoveredToday.length, sub: 'Fresh scans' },
          { label: 'High Priority (80+)', value: highPriority.length, sub: 'Strong fit' },
          { label: 'New Last 7 Days', value: last7Days.length, sub: 'Recent window' },
          { label: 'Shortlisted', value: shortlistedCount, sub: 'Saved locally' },
          { label: 'Applied', value: submittedCount, sub: 'Active funnel' },
          { label: 'Interviews', value: interviewCount, sub: 'Scheduled / active' },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="bg-white border border-slate-200 rounded-xl p-4 space-y-1"
          >
            <div className="text-xs font-medium text-slate-500 truncate">{kpi.label}</div>
            <div className="font-mono-num text-2xl font-bold text-slate-900">{kpi.value}</div>
            <div className="text-[11px] text-slate-400">{kpi.sub}</div>
          </div>
        ))}
      </section>

      {jobs.length === 0 ? (
        <section className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-4">
          <div className="mx-auto w-12 h-12 rounded-xl bg-slate-100 flex items-center justify-center text-slate-700">
            {isScanning ? <Loader2 className="w-6 h-6 animate-spin text-teal-600" /> : <Radar className="w-6 h-6" />}
          </div>
          <div className="space-y-1.5 max-w-lg mx-auto">
            <h2 className="font-display text-lg font-bold text-slate-900">
              {isScanning ? "Scanning Today's Bengaluru Opportunities..." : 'Ready to discover today’s openings'}
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              {isScanning
                ? 'Fetching live postings from official ATS career feeds, public APIs, and grounded web search for Bengaluru analytics roles.'
                : "Click SCAN TODAY'S JOBS to fetch live Bengaluru openings across Data Analyst, BI, SQL, Python, ETL, Product & Automotive Analytics roles."}
            </p>
          </div>
          <button
            type="button"
            onClick={onScanNow}
            disabled={busyScan}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0B1324] hover:bg-slate-800 rounded-lg transition-colors cursor-pointer disabled:opacity-60"
          >
            {busyScan ? <Loader2 className="w-4 h-4 animate-spin text-teal-400" /> : <Radar className="w-4 h-4 text-teal-400" />}
            <span>{isScanning ? 'Scanning Sources...' : "SCAN TODAY'S JOBS"}</span>
          </button>
        </section>
      ) : (
        <>
          {/* Section A: Today's Best Opportunities */}
          <section className="space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Today&apos;s Best Opportunities
                </h2>
                <p className="text-xs text-slate-500">
                  Highest-scoring fresh listings prioritized by recency and compatibility
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('today')}
                className="text-xs font-semibold text-blue-700 hover:underline whitespace-nowrap cursor-pointer"
              >
                View all today&apos;s jobs
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {todaysBest.map((job) => (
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
          </section>

          {/* Section B & C: Latest Discoveries & Recommended */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-8">
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Latest Job Discoveries
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('latest')}
                  className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
                >
                  See latest
                </button>
              </div>
              <div className="space-y-3">
                {latestDiscoveries.map((job) => (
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
            </section>

            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Recommended For You
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('recommended')}
                  className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
                >
                  Full AI ranking
                </button>
              </div>
              {recommendedTop.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-xl p-6 text-sm text-slate-600">
                  Click &ldquo;Score Fit&rdquo; on any job card or visit <strong>AI Recommended</strong> to run Gemini compatibility analysis across your discoveries.
                </div>
              ) : (
                <div className="space-y-3">
                  {recommendedTop.map((job) => (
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
            </section>
          </div>

          {/* Section D & E: Application Pipeline & Daily Discovery Activity Charts */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-bold text-slate-900">
                  Application Pipeline
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('applications')}
                  className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
                >
                  Manage
                </button>
              </div>
              <div className="space-y-3">
                {pipelineStages.map((stage) => (
                  <div
                    key={stage.label}
                    className="flex items-center justify-between py-2 border-b border-slate-100 last:border-b-0 text-sm"
                  >
                    <span className="text-slate-700">{stage.label}</span>
                    <span className="font-mono-num font-semibold text-slate-900">
                      {stage.count}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h2 className="font-display text-base font-bold text-slate-900">
                Discovery Activity by Source
              </h2>
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={sourceChartData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="source" tick={{ fontSize: 11, fill: '#64748b' }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#0f172a" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h2 className="font-display text-base font-bold text-slate-900">
                AI Match Score Distribution
              </h2>
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={matchDistribution} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="tier" tick={{ fontSize: 11, fill: '#64748b' }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#0d9488" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </section>
        </>
      )}

      {/* Source Status Overview */}
      {sources.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                Source Status & Transparency
              </h2>
              <p className="text-xs text-slate-500">
                Public feeds run directly; sources requiring optional API keys are skipped and marked unavailable when unconfigured.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="text-xs font-semibold text-blue-700 hover:underline whitespace-nowrap cursor-pointer"
            >
              Source Details
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {sources.map((src) => (
              <div
                key={src.id}
                className="border border-slate-200 rounded-lg p-3.5 space-y-1 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900 truncate">{src.name}</span>
                  <span
                    className={`font-semibold capitalize shrink-0 ${
                      src.status === 'active'
                        ? 'text-teal-700'
                        : src.status === 'unavailable'
                          ? 'text-slate-500'
                          : src.status === 'limited'
                            ? 'text-amber-700'
                            : 'text-rose-700'
                    }`}
                  >
                    {src.status}
                  </span>
                </div>
                <p className="text-slate-600 line-clamp-2">{src.coverageNote}</p>
                <div className="font-mono-num text-[11px] text-slate-400">
                  {src.jobsFoundCount} found · Checked {formatDisplayDateTime(src.lastCheckedAt)}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
