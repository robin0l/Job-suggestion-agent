import {
  Briefcase,
  Building2,
  Clock,
  Compass,
  LayoutDashboard,
  Loader2,
  Menu,
  MessageSquare,
  Radar,
  Search,
  Settings as SettingsIcon,
  Sparkles,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  type ApplicationRecord,
  type ApplicationStatus,
  type CandidateProfileData,
  type CompanyRecord,
  type DiscoveredJobPayload,
  type JobMatchRecord,
  type JobRecord,
  type JobSourceRecord,
  type NotificationRecord,
  type RecruiterContactRecord,
  type ScanHistoryRecord,
  type SchedulerStatus,
} from '../shared/types';
import { ApplicationsView } from './components/ApplicationsView';
import { CandidateProfileView } from './components/CandidateProfileView';
import { CareerAssistantView } from './components/CareerAssistantView';
import { CompanyExplorerView } from './components/CompanyExplorerView';
import { DashboardView } from './components/DashboardView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { JobDetailModal } from './components/JobDetailModal';
import { JobDiscoveryView } from './components/JobDiscoveryView';
import { SettingsView } from './components/SettingsView';
import {
  type AnalyzeJobApiResponse,
  analyzeJobsBatchWithGemini,
  analyzeJobWithGemini,
  dispatchNotificationWebhook,
  fetchDiscoveryStatus,
  lookupCompanyRecruiterIntel,
  triggerDiscoveryScan,
} from './lib/apiClient';
import { formatDisplayDateTime } from './lib/dateUtils';
import { buildDefaultJobSources } from './lib/defaultProfile';
import {
  type LocalUserSettings,
  isLocalStorageAvailable,
  loadLocalApplications,
  loadLocalMatches,
  loadLocalProfile,
  loadLocalSettings,
  loadLocalShortlistedJobs,
  makeCompanyId,
  makeJobId,
  saveLocalApplications,
  saveLocalMatches,
  saveLocalProfile,
  saveLocalSettings,
  saveLocalShortlistedJobs,
} from './lib/localStore';

type NavTabId =
  | 'dashboard'
  | 'today'
  | 'latest'
  | 'recommended'
  | 'companies'
  | 'applications'
  | 'assistant'
  | 'profile'
  | 'settings';

const NAV_ITEMS: Array<{ id: NavTabId; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'today', label: "Today's Jobs", icon: Clock },
  { id: 'latest', label: 'Latest Opportunities', icon: Compass },
  { id: 'recommended', label: 'AI Recommended', icon: Sparkles },
  { id: 'companies', label: 'Company Explorer', icon: Building2 },
  { id: 'applications', label: 'My Applications', icon: Briefcase },
  { id: 'assistant', label: 'Career Assistant', icon: MessageSquare },
  { id: 'profile', label: 'Candidate Profile', icon: UserIcon },
  { id: 'settings', label: 'Settings', icon: SettingsIcon },
];

const DEFAULT_BENGALURU_SCAN_ROLES = [
  'Data Analyst',
  'Senior Data Analyst',
  'BI Analyst',
  'Business Intelligence Analyst',
  'SQL Analyst',
  'Python Analyst',
  'ETL Analyst',
  'Product Data Analyst',
  'Automotive Data Analyst',
  'Analytics Consultant',
];

function payloadToJobRecord(
  payload: DiscoveredJobPayload,
  existingMatch?: JobMatchRecord,
  existingJob?: JobRecord,
): JobRecord {
  const id = existingJob?.id || makeJobId(payload.dedupKey);
  const companyId = existingJob?.companyId || makeCompanyId(payload.companyName);
  return {
    id,
    ownerId: 'local',
    dedupKey: payload.dedupKey,
    title: payload.title,
    companyName: payload.companyName,
    companyId,
    location: payload.location,
    workArrangement: payload.workArrangement,
    experienceRequired: payload.experienceRequired,
    requiredSkills: payload.requiredSkills,
    preferredSkills: payload.preferredSkills,
    responsibilities: payload.responsibilities,
    employmentType: payload.employmentType,
    description: payload.description,
    salaryMinLpa: payload.salaryMinLpa,
    salaryMaxLpa: payload.salaryMaxLpa,
    salaryCurrency: payload.salaryCurrency,
    salaryPeriod: payload.salaryPeriod,
    salarySource: payload.salarySource,
    salaryDisclosed: payload.salaryDisclosed,
    postedAt: payload.postedAt,
    postingDateStatus: payload.postingDateStatus,
    discoveredAt: existingJob?.discoveredAt || payload.discoveredAt,
    lastVerifiedAt: payload.lastVerifiedAt,
    sourcePlatform: payload.sourcePlatform,
    sourceUrl: payload.sourceUrl,
    applyUrl: payload.applyUrl,
    companyInfoSource: payload.companyInfoSource || payload.sourcePlatform,
    listingStatus: payload.listingStatus,
    matchScore: existingMatch?.overallScore ?? existingJob?.matchScore ?? 0,
    priorityTier: existingMatch?.priorityCategory ?? existingJob?.priorityTier ?? 'Pending Analysis',
  };
}

function buildInitialSources(): JobSourceRecord[] {
  return buildDefaultJobSources('local').map((src, index) => ({
    ...src,
    id: `source_${index}_${src.connectorType}`,
  }));
}

function CareerRadarWorkspace() {
  const storageAvailable = useMemo(() => isLocalStorageAvailable(), []);
  const [userSettings, setUserSettings] = useState<LocalUserSettings>(() => loadLocalSettings());
  const [profile, setProfile] = useState<CandidateProfileData>(() => loadLocalProfile());
  const [applications, setApplications] = useState<ApplicationRecord[]>(() => loadLocalApplications());
  const [shortlistedJobs, setShortlistedJobs] = useState<Record<string, JobRecord>>(() =>
    loadLocalShortlistedJobs(),
  );
  const [matches, setMatches] = useState<Record<string, JobMatchRecord>>(() => loadLocalMatches());

  // Stateless session discoveries (held in React state during the session)
  const [discoveredJobs, setDiscoveredJobs] = useState<JobRecord[]>([]);
  const [companies, setCompanies] = useState<Record<string, CompanyRecord>>({});
  const [sources, setSources] = useState<JobSourceRecord[]>(() => buildInitialSources());
  const [recruiters, setRecruiters] = useState<Record<string, RecruiterContactRecord>>({});
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [scans, setScans] = useState<ScanHistoryRecord[]>([]);

  const [scheduler, setScheduler] = useState<SchedulerStatus | null>(null);
  const [integrations, setIntegrations] = useState<{
    geminiConfigured: boolean;
    googleCseConfigured: boolean;
    adzunaConfigured: boolean;
    notificationWebhookConfigured: boolean;
  } | null>(null);

  const [activeTab, setActiveTab] = useState<NavTabId>('dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);

  const [isScanning, setIsScanning] = useState(false);
  const [analyzingJobId, setAnalyzingJobId] = useState<string | null>(null);
  const [isBatchAnalyzing, setIsBatchAnalyzing] = useState(false);
  const [refreshingIntelJobId, setRefreshingIntelJobId] = useState<string | null>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [bannerNotice, setBannerNotice] = useState<string | null>(null);

  const initialScanTriggeredRef = useRef(false);
  const scanningLockRef = useRef(false);

  // Merge session discoveries + locally retained shortlisted/tracked jobs
  const jobs = useMemo(() => {
    const byId = new Map<string, JobRecord>();
    for (const savedJob of Object.values(shortlistedJobs)) {
      const m = matches[savedJob.id];
      byId.set(
        savedJob.id,
        m
          ? {
              ...savedJob,
              matchScore: m.overallScore,
              priorityTier: m.priorityCategory,
            }
          : savedJob,
      );
    }
    for (const sessionJob of discoveredJobs) {
      const m = matches[sessionJob.id];
      byId.set(
        sessionJob.id,
        m
          ? {
              ...sessionJob,
              matchScore: m.overallScore,
              priorityTier: m.priorityCategory,
            }
          : sessionJob,
      );
    }
    return Array.from(byId.values());
  }, [discoveredJobs, shortlistedJobs, matches]);

  const applyMatchResult = useCallback(
    (jobId: string, result: AnalyzeJobApiResponse, jobMeta?: JobRecord) => {
      const matchRecord: JobMatchRecord = {
        id: jobId,
        ownerId: 'local',
        jobId,
        ...result,
      };

      setMatches((prev) => {
        const next = { ...prev, [jobId]: matchRecord };
        saveLocalMatches(next);
        return next;
      });

      setDiscoveredJobs((prev) =>
        prev.map((j) =>
          j.id === jobId
            ? {
                ...j,
                matchScore: result.overallScore,
                priorityTier: result.priorityCategory,
              }
            : j,
        ),
      );

      setShortlistedJobs((prev) => {
        if (!prev[jobId]) return prev;
        const next = {
          ...prev,
          [jobId]: {
            ...prev[jobId],
            matchScore: result.overallScore,
            priorityTier: result.priorityCategory,
          },
        };
        saveLocalShortlistedJobs(next);
        return next;
      });

      if (result.overallScore >= 90 && jobMeta) {
        setNotifications((prev) => {
          if (prev.some((n) => n.jobId === jobId && n.type === 'excellent_match')) {
            return prev;
          }
          const notif: NotificationRecord = {
            id: `notif_${jobId}`,
            ownerId: 'local',
            title: `Excellent Match (${result.overallScore}%): ${jobMeta.title}`,
            message: `${jobMeta.companyName} · ${jobMeta.location} (${jobMeta.sourcePlatform})`,
            type: 'excellent_match',
            jobId,
            read: false,
          };
          return [notif, ...prev];
        });
      }
    },
    [],
  );

  const handleAnalyzeSingleJob = useCallback(
    async (job: JobRecord) => {
      setAnalyzingJobId(job.id);
      setBannerError(null);
      try {
        const result = await analyzeJobWithGemini(job, profile);
        applyMatchResult(job.id, result, job);
      } catch (err) {
        setBannerError(err instanceof Error ? err.message : 'AI analysis failed.');
      } finally {
        setAnalyzingJobId(null);
      }
    },
    [profile, applyMatchResult],
  );

  const handleBatchAnalyze = useCallback(
    async (targetJobs: JobRecord[]) => {
      if (targetJobs.length === 0) return;
      setIsBatchAnalyzing(true);
      setBannerError(null);
      try {
        const { results } = await analyzeJobsBatchWithGemini(targetJobs, profile);
        const jobsById = new Map(targetJobs.map((j) => [j.id, j]));
        for (const item of results) {
          if (item.analysis) {
            applyMatchResult(item.jobId, item.analysis, jobsById.get(item.jobId));
          }
        }
      } catch (err) {
        setBannerError(err instanceof Error ? err.message : 'Batch AI analysis failed.');
      } finally {
        setIsBatchAnalyzing(false);
      }
    },
    [profile, applyMatchResult],
  );

  const handleScanNow = useCallback(async () => {
    if (scanningLockRef.current) return;
    scanningLockRef.current = true;
    setIsScanning(true);
    setBannerError(null);
    setBannerNotice(null);

    try {
      const mergedRoles = Array.from(
        new Set([...DEFAULT_BENGALURU_SCAN_ROLES, ...profile.careerInterests]),
      ).slice(0, 12);

      const scanRes = await triggerDiscoveryScan({
        roles: mergedRoles,
        locations: ['Bengaluru', 'Bangalore', 'Remote India'],
        keywords: profile.technicalSkills.slice(0, 12),
        includeGroundedSearch: true,
      });

      setScheduler(scanRes.scheduler);

      // Update source coverage statuses directly from backend connector results
      const nowIso = scanRes.completedAt || new Date().toISOString();
      setSources(
        scanRes.sourceResults.map((sr) => ({
          id: sr.sourceId,
          ownerId: 'local',
          name: sr.sourceName,
          connectorType: sr.connectorType,
          status: sr.status,
          coverageNote: sr.coverageNote,
          jobsFoundCount: sr.jobsFound,
          lastCheckedAt: nowIso,
          lastError: sr.error,
          enabled: sr.status !== 'unavailable',
        })),
      );

      const nextJobs = scanRes.jobs.map((payload) => {
        const id = makeJobId(payload.dedupKey);
        return payloadToJobRecord(payload, matches[id]);
      });

      setDiscoveredJobs((prev) => {
        const byDedup = new Map(prev.map((j) => [j.dedupKey, j]));
        for (const item of nextJobs) {
          const existing = byDedup.get(item.dedupKey);
          byDedup.set(
            item.dedupKey,
            existing
              ? {
                  ...item,
                  matchScore: existing.matchScore || item.matchScore,
                  priorityTier:
                    existing.priorityTier !== 'Pending Analysis'
                      ? existing.priorityTier
                      : item.priorityTier,
                }
              : item,
          );
        }
        return Array.from(byDedup.values());
      });

      // Seed lightweight company entries from discovered jobs so Company Explorer is immediately useful
      setCompanies((prev) => {
        const next = { ...prev };
        for (const job of nextJobs) {
          if (!next[job.companyId]) {
            next[job.companyId] = {
              id: job.companyId,
              ownerId: 'local',
              name: job.companyName,
              industry: '',
              website: '',
              linkedinUrl: `https://www.linkedin.com/search/results/companies/?keywords=${encodeURIComponent(job.companyName)}`,
              careersUrl: job.sourceUrl,
              bengaluruOffice: job.location,
              companySize: '',
              overview: '',
              productsAndServices: '',
              analyticsOperations: '',
              verifiedSourceUrl: job.companyInfoSource || job.sourceUrl,
            };
          }
        }
        return next;
      });

      const scanRecord: ScanHistoryRecord = {
        id: `scan_${Date.now()}`,
        ownerId: 'local',
        triggerType: 'manual',
        status: scanRes.status,
        sourcesScanned: scanRes.sourceResults.length,
        jobsDiscovered: scanRes.jobs.length,
        newJobsAdded: nextJobs.length,
        duplicatesSkipped: scanRes.duplicatesRemovedWithinBatch,
        errorSummary: scanRes.errorSummary,
        startedAt: scanRes.startedAt,
        completedAt: scanRes.completedAt,
      };
      setScans((prev) => [scanRecord, ...prev]);

      setBannerNotice(
        `Scan complete: ${nextJobs.length} live openings discovered across ${scanRes.sourceResults.filter((s) => s.status === 'active').length} active public sources.`,
      );

      // Automatically score newly discovered unscored jobs against candidate profile
      const unscored = nextJobs.filter((j) => j.priorityTier === 'Pending Analysis').slice(0, 12);
      if (unscored.length > 0 && integrations?.geminiConfigured !== false) {
        setIsScanning(false);
        scanningLockRef.current = false;
        await handleBatchAnalyze(unscored);
        return;
      }
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Discovery scan failed.');
    } finally {
      setIsScanning(false);
      scanningLockRef.current = false;
    }
  }, [profile, matches, integrations, handleBatchAnalyze]);

  // On initial app open: check backend integration status and immediately run fresh discovery scan
  useEffect(() => {
    if (initialScanTriggeredRef.current) return;
    initialScanTriggeredRef.current = true;

    void (async () => {
      try {
        const statusRes = await fetchDiscoveryStatus();
        setScheduler(statusRes.scheduler);
        setIntegrations(statusRes.integrations);
        if (statusRes.cachedDiscovery.sourceResults.length > 0) {
          const ts = statusRes.cachedDiscovery.lastScanAt || new Date().toISOString();
          setSources(
            statusRes.cachedDiscovery.sourceResults.map((sr) => ({
              id: sr.sourceId,
              ownerId: 'local',
              name: sr.sourceName,
              connectorType: sr.connectorType,
              status: sr.status,
              coverageNote: sr.coverageNote,
              jobsFoundCount: sr.jobsFound,
              lastCheckedAt: ts,
              lastError: sr.error,
              enabled: sr.status !== 'unavailable',
            })),
          );
        }
      } catch {
        // ignore status pre-check errors; proceed directly to fresh scan
      }

      await handleScanNow();
    })();
  }, [handleScanNow]);

  const handleRefreshIntel = async (job: JobRecord) => {
    setRefreshingIntelJobId(job.id);
    setBannerError(null);
    try {
      const intel = await lookupCompanyRecruiterIntel({
        companyName: job.companyName,
        jobTitle: job.title,
        sourceUrl: job.sourceUrl,
      });

      const companyRecord: CompanyRecord = {
        id: job.companyId,
        ownerId: 'local',
        name: intel.company.name || job.companyName,
        industry: intel.company.industry,
        website: intel.company.website,
        linkedinUrl: intel.company.linkedinUrl,
        careersUrl: intel.company.careersUrl,
        bengaluruOffice: intel.company.bengaluruOffice,
        companySize: intel.company.companySize,
        overview: intel.company.overview,
        productsAndServices: intel.company.productsAndServices,
        analyticsOperations: intel.company.analyticsOperations,
        verifiedSourceUrl: intel.company.verifiedSourceUrl || job.sourceUrl,
      };

      const recruiterRecord: RecruiterContactRecord = {
        id: job.id,
        ownerId: 'local',
        companyName: job.companyName,
        jobId: job.id,
        recruiterName: intel.recruiter.recruiterName,
        designation: intel.recruiter.designation,
        linkedinUrl: intel.recruiter.linkedinUrl,
        publicEmail: intel.recruiter.publicEmail,
        sourceUrl: intel.recruiter.sourceUrl || job.sourceUrl,
        verificationStatus: intel.recruiter.verificationStatus,
        notes: intel.recruiter.notes,
      };

      setCompanies((prev) => ({ ...prev, [companyRecord.id]: companyRecord }));
      setRecruiters((prev) => ({ ...prev, [job.id]: recruiterRecord }));
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Company intelligence lookup failed.');
    } finally {
      setRefreshingIntelJobId(null);
    }
  };

  const handleSaveApplication = async (
    job: JobRecord,
    status: ApplicationStatus,
    updates?: Partial<ApplicationRecord>,
  ) => {
    const existing = applications.find((a) => a.jobId === job.id);
    const nowLabel = new Date().toLocaleDateString('en-IN');
    const historyEntry = `${nowLabel}: Status set to ${status}`;
    const nextRecord: ApplicationRecord = {
      id: existing?.id || `app_${job.id}`,
      ownerId: 'local',
      jobId: job.id,
      jobTitle: job.title,
      companyName: job.companyName,
      sourceUrl: job.sourceUrl,
      status,
      appliedDate: updates?.appliedDate ?? existing?.appliedDate ?? '',
      interviewDate: updates?.interviewDate ?? existing?.interviewDate ?? '',
      followUpDate: updates?.followUpDate ?? existing?.followUpDate ?? '',
      salaryDiscussion: updates?.salaryDiscussion ?? existing?.salaryDiscussion ?? '',
      recruiterName: updates?.recruiterName ?? existing?.recruiterName ?? '',
      recruiterContact: updates?.recruiterContact ?? existing?.recruiterContact ?? '',
      notes: updates?.notes ?? existing?.notes ?? '',
      history: existing
        ? existing.status === status
          ? existing.history
          : [historyEntry, ...existing.history]
        : [historyEntry],
    };

    setApplications((prev) => {
      const next = prev.some((a) => a.id === nextRecord.id)
        ? prev.map((a) => (a.id === nextRecord.id ? nextRecord : a))
        : [nextRecord, ...prev];
      saveLocalApplications(next);
      return next;
    });

    // Retain shortlisted/tracked job record locally so My Applications remains complete across reloads
    setShortlistedJobs((prev) => {
      const next = { ...prev, [job.id]: job };
      saveLocalShortlistedJobs(next);
      return next;
    });
  };

  const handleQuickTrack = async (job: JobRecord) => {
    const existing = applications.find((a) => a.jobId === job.id);
    if (existing) {
      setSelectedJobId(job.id);
      return;
    }
    await handleSaveApplication(job, 'Shortlisted');
    setBannerNotice(`Shortlisted "${job.title}" at ${job.companyName}.`);
  };

  const handleUpdateApplicationStatus = async (
    app: ApplicationRecord,
    status: ApplicationStatus,
  ) => {
    const job = jobs.find((j) => j.id === app.jobId);
    if (!job) return;
    await handleSaveApplication(job, status);
  };

  const handleDeleteApplication = async (appId: string) => {
    const removed = applications.find((a) => a.id === appId);
    setApplications((prev) => {
      const next = prev.filter((a) => a.id !== appId);
      saveLocalApplications(next);
      return next;
    });
    if (removed) {
      setShortlistedJobs((prev) => {
        if (!prev[removed.jobId]) return prev;
        const next = { ...prev };
        delete next[removed.jobId];
        saveLocalShortlistedJobs(next);
        return next;
      });
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim() && activeTab === 'dashboard') {
      setActiveTab('latest');
    }
  };

  const handleTestWebhook = () => {
    if (!userSettings.emailNotificationsEnabled || !userSettings.notificationEmail) return;
    const highMatches = jobs.filter((j) => j.matchScore >= 90).slice(0, 5);
    if (highMatches.length > 0) {
      void dispatchNotificationWebhook({
        recipientEmail: userSettings.notificationEmail,
        subject: 'CareerRadar AI — New Excellent Matches Discovered',
        matches: highMatches.map((m) => ({
          title: m.title,
          companyName: m.companyName,
          matchScore: m.matchScore,
          sourceUrl: m.sourceUrl,
        })),
      }).catch(() => {});
    }
  };

  useEffect(() => {
    if (notifications.some((n) => !n.read && n.type === 'excellent_match')) {
      handleTestWebhook();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notifications.length]);

  const selectedJob = useMemo(
    () => jobs.find((j) => j.id === selectedJobId) || null,
    [jobs, selectedJobId],
  );

  const lastScanDisplay = formatDisplayDateTime(
    scheduler?.lastScanAt || scans[0]?.completedAt || null,
  );
  const busyScan = isScanning || isBatchAnalyzing;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-[#0B1324] text-slate-200 border-r border-slate-800">
        <div className="px-5 py-5 border-b border-slate-800/80">
          <div className="font-display text-lg font-bold text-white tracking-tight">
            CareerRadar AI
          </div>
          <div className="text-xs text-slate-400 mt-0.5 truncate">
            {profile.location || 'Bengaluru, India'}
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-teal-500/15 text-teal-300'
                    : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800/80 space-y-1 text-xs text-slate-400">
          <div className="truncate text-slate-200 font-medium">{profile.fullName}</div>
          <div className="truncate">
            Target: ₹{profile.targetCtcMinLpa}–{profile.targetCtcMaxLpa} LPA · {profile.experienceYears} yrs
          </div>
          <div className="text-[11px] text-slate-500">
            {storageAvailable ? 'Saved in browser storage' : 'Session-only mode'}
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative w-64 max-w-full bg-[#0B1324] text-slate-200 flex flex-col h-full z-10">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <span className="font-display text-lg font-bold text-white">CareerRadar AI</span>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="p-1 text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg ${
                      active ? 'bg-teal-500/15 text-teal-300' : 'text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-800 text-xs text-slate-400">
              <div className="truncate text-slate-200 font-medium">{profile.fullName}</div>
              <div className="text-[11px] text-slate-500">
                {storageAvailable ? 'Saved in browser storage' : 'Session-only mode'}
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Header */}
        <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 text-slate-700 hover:bg-slate-100 rounded-lg"
            >
              <Menu className="w-5 h-5" />
            </button>

            <form onSubmit={handleSearchSubmit} className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search roles, companies, SQL, Python, Power BI..."
                className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:bg-white focus:outline-none focus:border-slate-400"
              />
            </form>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <div className="hidden md:block text-right text-xs text-slate-500">
              <div>Last scan: {lastScanDisplay}</div>
              <div>{jobs.length} openings in session</div>
            </div>
            <button
              type="button"
              onClick={() => void handleScanNow()}
              disabled={busyScan}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#0B1324] hover:bg-slate-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {busyScan ? (
                <Loader2 className="w-4 h-4 text-teal-400 animate-spin" />
              ) : (
                <Radar className="w-4 h-4 text-teal-400" />
              )}
              <span>
                {isScanning
                  ? 'Scanning...'
                  : isBatchAnalyzing
                    ? 'Analyzing...'
                    : "SCAN TODAY'S JOBS"}
              </span>
            </button>
          </div>
        </header>

        {/* Status Banners */}
        <div className="px-4 sm:px-6 lg:px-8 pt-4 space-y-2">
          {bannerError && (
            <div className="bg-rose-50 border border-rose-200 rounded-lg px-4 py-2.5 text-xs text-rose-800 flex items-center justify-between gap-4">
              <span>{bannerError}</span>
              <button
                type="button"
                onClick={() => setBannerError(null)}
                className="font-semibold hover:underline cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}
          {bannerNotice && (
            <div className="bg-teal-50 border border-teal-200 rounded-lg px-4 py-2.5 text-xs text-teal-900 flex items-center justify-between gap-4">
              <span>{bannerNotice}</span>
              <button
                type="button"
                onClick={() => setBannerNotice(null)}
                className="font-semibold hover:underline cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}
        </div>

        {/* Page Viewport */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6">
          {activeTab === 'dashboard' && (
            <DashboardView
              jobs={jobs}
              applications={applications}
              notifications={notifications}
              sources={sources}
              isScanning={isScanning}
              isBatchAnalyzing={isBatchAnalyzing}
              onScanNow={() => void handleScanNow()}
              onViewJob={(job) => setSelectedJobId(job.id)}
              onAnalyzeJob={(job) => void handleAnalyzeSingleJob(job)}
              onQuickTrack={(job) => void handleQuickTrack(job)}
              onNavigate={(tab) => setActiveTab(tab as NavTabId)}
              onMarkNotifRead={(id) => {
                setNotifications((prev) =>
                  prev.map((n) => (n.id === id ? { ...n, read: true } : n)),
                );
              }}
              analyzingJobId={analyzingJobId}
            />
          )}

          {(activeTab === 'today' || activeTab === 'latest' || activeTab === 'recommended') && (
            <JobDiscoveryView
              mode={activeTab}
              jobs={jobs}
              applications={applications}
              searchQuery={searchQuery}
              onViewJob={(job) => setSelectedJobId(job.id)}
              onAnalyzeJob={(job) => void handleAnalyzeSingleJob(job)}
              onBatchAnalyze={handleBatchAnalyze}
              onQuickTrack={(job) => void handleQuickTrack(job)}
              onScanNow={() => void handleScanNow()}
              analyzingJobId={analyzingJobId}
              isBatchAnalyzing={isBatchAnalyzing}
              isScanning={isScanning}
            />
          )}

          {activeTab === 'companies' && (
            <CompanyExplorerView
              companies={companies}
              jobs={jobs}
              onRefreshIntel={handleRefreshIntel}
              onViewJob={(job) => setSelectedJobId(job.id)}
              refreshingJobId={refreshingIntelJobId}
            />
          )}

          {activeTab === 'applications' && (
            <ApplicationsView
              applications={applications}
              jobs={jobs}
              onUpdateStatus={handleUpdateApplicationStatus}
              onDeleteApplication={handleDeleteApplication}
              onOpenJobById={(jobId) => setSelectedJobId(jobId)}
            />
          )}

          {activeTab === 'assistant' && (
            <CareerAssistantView
              profile={profile}
              jobs={jobs}
              applications={applications}
            />
          )}

          {activeTab === 'profile' && (
            <CandidateProfileView
              profile={profile}
              onSaveProfile={async (updated) => {
                setProfile(updated);
                saveLocalProfile(updated);
              }}
              onSaveWeights={async (weights) => {
                const updated = { ...profile, matchingWeights: weights };
                setProfile(updated);
                saveLocalProfile(updated);
              }}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              userSettings={userSettings}
              sources={sources}
              scans={scans}
              jobs={jobs}
              scheduler={scheduler}
              integrations={integrations}
              onSaveSettings={(settings) => {
                setUserSettings(settings);
                saveLocalSettings(settings);
              }}
              onScanNow={() => void handleScanNow()}
              isScanning={isScanning}
              storageAvailable={storageAvailable}
            />
          )}
        </main>
      </div>

      {/* Detailed Job Profile Drawer */}
      {selectedJob && (
        <JobDetailModal
          job={selectedJob}
          match={matches[selectedJob.id]}
          company={companies[selectedJob.companyId]}
          recruiter={recruiters[selectedJob.id]}
          application={applications.find((a) => a.jobId === selectedJob.id)}
          onClose={() => setSelectedJobId(null)}
          onAnalyzeJob={handleAnalyzeSingleJob}
          onRefreshIntel={handleRefreshIntel}
          onSaveApplication={handleSaveApplication}
          isAnalyzing={analyzingJobId === selectedJob.id}
          isRefreshingIntel={refreshingIntelJobId === selectedJob.id}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <CareerRadarWorkspace />
    </ErrorBoundary>
  );
}
