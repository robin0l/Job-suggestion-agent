import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  Briefcase,
  Building2,
  Clock,
  Compass,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Radar,
  Search,
  Settings as SettingsIcon,
  Sparkles,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  ApplicationRecord,
  ApplicationStatus,
  CandidateProfileData,
  CompanyRecord,
  JobMatchRecord,
  JobRecord,
  JobSourceRecord,
  NotificationRecord,
  RecruiterContactRecord,
  ScanHistoryRecord,
  SchedulerStatus,
} from '../shared/types';
import { ApplicationsView } from './components/ApplicationsView';
import { AuthGate } from './components/AuthGate';
import { CandidateProfileView } from './components/CandidateProfileView';
import { CareerAssistantView } from './components/CareerAssistantView';
import { CompanyExplorerView } from './components/CompanyExplorerView';
import { DashboardView } from './components/DashboardView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { JobDetailModal } from './components/JobDetailModal';
import { JobDiscoveryView } from './components/JobDiscoveryView';
import { SettingsView } from './components/SettingsView';
import {
  analyzeJobWithGemini,
  dispatchNotificationWebhook,
  fetchDiscoveryStatus,
  lookupCompanyRecruiterIntel,
  triggerDiscoveryScan,
} from './lib/apiClient';
import { formatDisplayDateTime } from './lib/dateUtils';
import { auth, googleProvider } from './lib/firebase';
import {
  type UserPreferencesDoc,
  createNotificationInFirestore,
  ensureUserAndProfileInitialized,
  loadUserWorkspaceData,
  logSearchHistory,
  markNotificationRead,
  recordScanHistoryAndSources,
  removeApplicationRecord,
  saveApplicationRecord,
  saveCompanyAndRecruiterIntel,
  saveDiscoveredJobsBatch,
  saveJobMatchAnalysis,
  updateCandidateProfileInFirestore,
  updateMatchingWeightsInFirestore,
  updateUserSettingsInFirestore,
} from './lib/firestoreStore';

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

function CareerRadarWorkspace() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [userPrefs, setUserPrefs] = useState<UserPreferencesDoc | null>(null);
  const [profile, setProfile] = useState<CandidateProfileData | null>(null);
  const [jobs, setJobs] = useState<JobRecord[]>([]);
  const [matches, setMatches] = useState<Record<string, JobMatchRecord>>({});
  const [companies, setCompanies] = useState<Record<string, CompanyRecord>>({});
  const [sources, setSources] = useState<JobSourceRecord[]>([]);
  const [applications, setApplications] = useState<ApplicationRecord[]>([]);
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

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const hydrateWorkspace = useCallback(async (currentUser: User) => {
    setLoadingWorkspace(true);
    setBannerError(null);
    try {
      const [{ userPrefs: prefs, profile: prof }, data] = await Promise.all([
        ensureUserAndProfileInitialized(currentUser),
        loadUserWorkspaceData(currentUser.uid),
      ]);
      setUserPrefs(prefs);
      setProfile(prof);
      setJobs(data.jobs);
      setMatches(data.matches);
      setCompanies(data.companies);
      setSources(data.sources);
      setApplications(data.applications);
      setRecruiters(data.recruiters);
      setNotifications(data.notifications);
      setScans(data.scans);

      // Fetch backend scheduler & any cached background discoveries
      const statusRes = await fetchDiscoveryStatus();
      setScheduler(statusRes.scheduler);
      setIntegrations(statusRes.integrations);

      if (statusRes.cachedDiscovery.jobs.length > 0) {
        const batchResult = await saveDiscoveredJobsBatch(
          currentUser.uid,
          statusRes.cachedDiscovery.jobs,
          data.jobs,
        );
        if (batchResult.newJobsAdded > 0) {
          const refreshed = await loadUserWorkspaceData(currentUser.uid);
          setJobs(refreshed.jobs);
          setCompanies(refreshed.companies);
        }
      }
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Failed to load workspace data.');
    } finally {
      setLoadingWorkspace(false);
    }
  }, []);

  useEffect(() => {
    if (authReady && user) {
      void hydrateWorkspace(user);
    }
  }, [authReady, user, hydrateWorkspace]);

  const handleSignIn = async () => {
    setIsSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setUserPrefs(null);
    setProfile(null);
    setJobs([]);
  };

  const handleAnalyzeSingleJob = useCallback(
    async (job: JobRecord) => {
      if (!user || !profile) return;
      setAnalyzingJobId(job.id);
      setBannerError(null);
      try {
        const result = await analyzeJobWithGemini(job, profile);
        const savedMatch = await saveJobMatchAnalysis(user.uid, job.id, result);

        setMatches((prev) => ({ ...prev, [job.id]: savedMatch }));
        setJobs((prev) =>
          prev.map((j) =>
            j.id === job.id
              ? {
                  ...j,
                  matchScore: result.overallScore,
                  priorityTier: result.priorityCategory,
                }
              : j,
          ),
        );

        if (result.overallScore >= 90) {
          const notif = await createNotificationInFirestore(user.uid, {
            title: `Excellent Match (${result.overallScore}%): ${job.title}`,
            message: `${job.companyName} · ${job.location} (${job.sourcePlatform})`,
            type: 'excellent_match',
            jobId: job.id,
            read: false,
          });
          setNotifications((prev) => [notif, ...prev]);
        }
      } catch (err) {
        setBannerError(err instanceof Error ? err.message : 'AI analysis failed.');
      } finally {
        setAnalyzingJobId(null);
      }
    },
    [user, profile],
  );

  const handleBatchAnalyze = useCallback(
    async (targetJobs: JobRecord[]) => {
      if (!user || !profile || targetJobs.length === 0) return;
      setIsBatchAnalyzing(true);
      setBannerError(null);
      try {
        for (const job of targetJobs) {
          await handleAnalyzeSingleJob(job);
        }
      } finally {
        setIsBatchAnalyzing(false);
      }
    },
    [user, profile, handleAnalyzeSingleJob],
  );

  const handleScanNow = async () => {
    if (!user || !profile || isScanning) return;
    setIsScanning(true);
    setBannerError(null);
    setBannerNotice(null);

    try {
      const scanRes = await triggerDiscoveryScan({
        roles: profile.careerInterests.slice(0, 8),
        locations: ['Bengaluru', 'Bangalore', 'Remote India'],
        keywords: profile.technicalSkills.slice(0, 10),
        includeGroundedSearch: true,
      });

      setScheduler(scanRes.scheduler);

      const batchRes = await saveDiscoveredJobsBatch(user.uid, scanRes.jobs, jobs);
      const scanRecord = await recordScanHistoryAndSources(user.uid, {
        triggerType: 'manual',
        status: scanRes.status,
        sourcesScanned: scanRes.sourceResults.length,
        jobsDiscovered: scanRes.jobs.length,
        newJobsAdded: batchRes.newJobsAdded,
        duplicatesSkipped: batchRes.duplicatesSkipped + scanRes.duplicatesRemovedWithinBatch,
        errorSummary: scanRes.errorSummary,
        startedAt: scanRes.startedAt,
        completedAt: scanRes.completedAt,
        sourceResults: scanRes.sourceResults,
      });

      const refreshed = await loadUserWorkspaceData(user.uid);
      setJobs(refreshed.jobs);
      setCompanies(refreshed.companies);
      setSources(refreshed.sources);
      setScans((prev) => [scanRecord, ...prev]);

      setBannerNotice(
        `Scan complete: ${batchRes.newJobsAdded} new listings added, ${batchRes.duplicatesSkipped} existing duplicates updated.`,
      );

      // Automatically score up to 4 newly added jobs so Morning Briefing is populated immediately
      const newUnscored = refreshed.jobs
        .filter((j) => j.priorityTier === 'Pending Analysis')
        .slice(0, 4);
      if (newUnscored.length > 0 && integrations?.geminiConfigured !== false) {
        await handleBatchAnalyze(newUnscored);
      }

      if (userPrefs?.emailNotificationsEnabled && userPrefs.notificationEmail) {
        const highMatches = refreshed.jobs.filter((j) => j.matchScore >= 90).slice(0, 5);
        if (highMatches.length > 0) {
          void dispatchNotificationWebhook({
            recipientEmail: userPrefs.notificationEmail,
            subject: 'CareerRadar AI — New Excellent Matches Discovered',
            matches: highMatches.map((m) => ({
              title: m.title,
              companyName: m.companyName,
              matchScore: m.matchScore,
              sourceUrl: m.sourceUrl,
            })),
          }).catch(() => {});
        }
      }
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Discovery scan failed.');
    } finally {
      setIsScanning(false);
    }
  };

  const handleRefreshIntel = async (job: JobRecord) => {
    if (!user) return;
    setRefreshingIntelJobId(job.id);
    setBannerError(null);
    try {
      const intel = await lookupCompanyRecruiterIntel({
        companyName: job.companyName,
        jobTitle: job.title,
        sourceUrl: job.sourceUrl,
      });
      const saved = await saveCompanyAndRecruiterIntel(
        user.uid,
        job,
        intel.company,
        intel.recruiter,
      );
      setCompanies((prev) => ({ ...prev, [saved.company.id]: saved.company }));
      setRecruiters((prev) => ({ ...prev, [job.id]: saved.recruiter }));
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
    if (!user) return;
    const saved = await saveApplicationRecord(user.uid, job, status, updates);
    setApplications((prev) => {
      const exists = prev.some((a) => a.id === saved.id);
      if (exists) {
        return prev.map((a) => (a.id === saved.id ? saved : a));
      }
      return [saved, ...prev];
    });
  };

  const handleQuickTrack = async (job: JobRecord) => {
    if (!user) return;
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
    await removeApplicationRecord(appId);
    setApplications((prev) => prev.filter((a) => a.id !== appId));
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (user && searchQuery.trim()) {
      void logSearchHistory(user.uid, searchQuery, `tab:${activeTab}`, jobs.length);
      if (activeTab === 'dashboard') {
        setActiveTab('latest');
      }
    }
  };

  const selectedJob = useMemo(
    () => jobs.find((j) => j.id === selectedJobId) || null,
    [jobs, selectedJobId],
  );

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#0B1324] flex items-center justify-center text-sm text-slate-300">
        Initializing CareerRadar AI...
      </div>
    );
  }

  if (!user) {
    return <AuthGate onSignIn={handleSignIn} isSigningIn={isSigningIn} error={authError} />;
  }

  const lastScanDisplay = formatDisplayDateTime(
    scheduler?.lastScanAt || scans[0]?.completedAt || null,
  );
  const nextScanDisplay = formatDisplayDateTime(scheduler?.nextScheduledScanAt || null);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-[#0B1324] text-slate-200 border-r border-slate-800">
        <div className="px-5 py-5 border-b border-slate-800/80">
          <div className="font-display text-lg font-bold text-white tracking-tight">
            CareerRadar AI
          </div>
          <div className="text-xs text-slate-400 mt-0.5 truncate">
            {profile?.location || 'Bengaluru, India'}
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

        <div className="p-4 border-t border-slate-800/80 space-y-3 text-xs">
          <div className="text-slate-400 space-y-0.5">
            <div className="truncate text-slate-200 font-medium">{user.displayName || user.email}</div>
            <div className="truncate">{user.email}</div>
          </div>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-300 hover:text-white bg-slate-800/70 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign out</span>
          </button>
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
            <div className="p-4 border-t border-slate-800">
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-300 bg-slate-800 rounded-lg"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign out</span>
              </button>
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
              <div>Next scheduled: {nextScanDisplay}</div>
            </div>
            <button
              type="button"
              onClick={() => void handleScanNow()}
              disabled={isScanning}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#0B1324] hover:bg-slate-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Radar className="w-4 h-4 text-teal-400" />
              <span>{isScanning ? 'Scanning...' : 'Scan for New Jobs'}</span>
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
          {loadingWorkspace || !profile || !userPrefs ? (
            <div className="space-y-4">
              <div className="h-32 bg-white border border-slate-200 rounded-xl animate-pulse" />
              <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-24 bg-white border border-slate-200 rounded-xl animate-pulse"
                  />
                ))}
              </div>
            </div>
          ) : (
            <>
              {activeTab === 'dashboard' && (
                <DashboardView
                  jobs={jobs}
                  applications={applications}
                  notifications={notifications}
                  isScanning={isScanning}
                  onScanNow={() => void handleScanNow()}
                  onViewJob={(job) => setSelectedJobId(job.id)}
                  onAnalyzeJob={(job) => void handleAnalyzeSingleJob(job)}
                  onQuickTrack={(job) => void handleQuickTrack(job)}
                  onNavigate={(tab) => setActiveTab(tab as NavTabId)}
                  onMarkNotifRead={(id) => {
                    void markNotificationRead(id);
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
                    await updateCandidateProfileInFirestore(user.uid, updated);
                    setProfile(updated);
                  }}
                  onSaveWeights={async (weights) => {
                    await updateMatchingWeightsInFirestore(user.uid, weights);
                    setProfile((prev) => (prev ? { ...prev, matchingWeights: weights } : prev));
                  }}
                />
              )}

              {activeTab === 'settings' && (
                <SettingsView
                  userPrefs={userPrefs}
                  sources={sources}
                  scans={scans}
                  jobs={jobs}
                  scheduler={scheduler}
                  integrations={integrations}
                  onSaveSettings={async (settings) => {
                    await updateUserSettingsInFirestore(user.uid, settings);
                    setUserPrefs((prev) => (prev ? { ...prev, ...settings } : prev));
                  }}
                  onScanNow={() => void handleScanNow()}
                  isScanning={isScanning}
                />
              )}
            </>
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
