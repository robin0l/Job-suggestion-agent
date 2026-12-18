import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import type {
  ApplicationRecord,
  ApplicationStatus,
  CandidateProfileData,
  CompanyRecord,
  DiscoveredJobPayload,
  JobMatchRecord,
  JobRecord,
  JobSourceRecord,
  NotificationRecord,
  RecruiterContactRecord,
  ScanHistoryRecord,
  SourceScanResult,
} from '../../shared/types';
import { buildDefaultCandidateProfile, buildDefaultJobSources } from './defaultProfile';
import { OperationType, db, handleFirestoreError } from './firebase';

function shortHash(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

export function makeCompanyDocId(uid: string, companyName: string): string {
  const clean = companyName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
  return `comp_${uid.slice(0, 8)}_${clean || 'org'}_${shortHash(companyName.toLowerCase())}`.slice(
    0,
    120,
  );
}

export function makeJobDocId(uid: string, dedupKey: string): string {
  return `job_${uid.slice(0, 8)}_${shortHash(dedupKey)}`.slice(0, 120);
}

export function makeSourceDocId(uid: string, sourceId: string): string {
  const safeSrc = sourceId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 60);
  return `${uid.slice(0, 8)}_${safeSrc}`.slice(0, 120);
}

export interface UserPreferencesDoc {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  emailNotificationsEnabled: boolean;
  notificationEmail?: string;
  scanIntervalHours: number;
}

export async function ensureUserAndProfileInitialized(user: User): Promise<{
  userPrefs: UserPreferencesDoc;
  profile: CandidateProfileData;
}> {
  const userPath = `users/${user.uid}`;
  let userPrefs: UserPreferencesDoc;

  try {
    const userRef = doc(db, 'users', user.uid);
    const userSnap = await getDoc(userRef);

    if (!userSnap.exists()) {
      const payload: Record<string, unknown> = {
        uid: user.uid,
        email: (user.email || 'user@example.com').slice(0, 254),
        displayName: (user.displayName || 'Robin Thomas').slice(0, 120),
        emailNotificationsEnabled: false,
        notificationEmail: (user.email || '').slice(0, 254),
        scanIntervalHours: 4,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (user.photoURL) {
        payload.photoURL = user.photoURL.slice(0, 500);
      }
      await setDoc(userRef, payload);
      userPrefs = {
        uid: user.uid,
        email: payload.email as string,
        displayName: payload.displayName as string,
        photoURL: user.photoURL || undefined,
        emailNotificationsEnabled: false,
        notificationEmail: payload.notificationEmail as string,
        scanIntervalHours: 4,
      };
    } else {
      const d = userSnap.data();
      userPrefs = {
        uid: d.uid,
        email: d.email,
        displayName: d.displayName,
        photoURL: d.photoURL,
        emailNotificationsEnabled: Boolean(d.emailNotificationsEnabled),
        notificationEmail: d.notificationEmail || d.email,
        scanIntervalHours: Number(d.scanIntervalHours) || 4,
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  const profilePath = `candidate_profiles/${user.uid}`;
  let profile: CandidateProfileData;

  try {
    const profRef = doc(db, 'candidate_profiles', user.uid);
    const profSnap = await getDoc(profRef);
    if (!profSnap.exists()) {
      profile = buildDefaultCandidateProfile(user.uid, user.displayName);
      await setDoc(profRef, {
        ...profile,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      profile = profSnap.data() as CandidateProfileData;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, profilePath);
  }

  // Initialize job_sources if none exist yet
  try {
    const sourcesQ = query(
      collection(db, 'job_sources'),
      where('ownerId', '==', user.uid),
      limit(20),
    );
    const existingSources = await getDocs(sourcesQ);
    if (existingSources.empty) {
      const defaults = buildDefaultJobSources(user.uid);
      await Promise.all(
        defaults.map((src, idx) => {
          const docId = makeSourceDocId(user.uid, `default_${idx}_${src.connectorType}`);
          return setDoc(doc(db, 'job_sources', docId), {
            ...src,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }),
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'job_sources');
  }

  return { userPrefs, profile };
}

export async function loadUserWorkspaceData(uid: string): Promise<{
  jobs: JobRecord[];
  matches: Record<string, JobMatchRecord>;
  companies: Record<string, CompanyRecord>;
  sources: JobSourceRecord[];
  applications: ApplicationRecord[];
  recruiters: Record<string, RecruiterContactRecord>;
  notifications: NotificationRecord[];
  scans: ScanHistoryRecord[];
}> {
  const fetchCollection = async <T>(colName: string, maxRows = 120): Promise<Array<T & { id: string }>> => {
    try {
      const q = query(collection(db, colName), where('ownerId', '==', uid), limit(maxRows));
      const snap = await getDocs(q);
      return snap.docs.map((d) => ({ id: d.id, ...(d.data() as T) }));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, colName);
    }
  };

  const [
    jobsList,
    matchesList,
    companiesList,
    sourcesList,
    applicationsList,
    recruitersList,
    notificationsList,
    scansList,
  ] = await Promise.all([
    fetchCollection<Omit<JobRecord, 'id'>>('jobs', 150),
    fetchCollection<Omit<JobMatchRecord, 'id'>>('job_matches', 150),
    fetchCollection<Omit<CompanyRecord, 'id'>>('companies', 100),
    fetchCollection<Omit<JobSourceRecord, 'id'>>('job_sources', 25),
    fetchCollection<Omit<ApplicationRecord, 'id'>>('applications', 100),
    fetchCollection<Omit<RecruiterContactRecord, 'id'>>('recruiter_contacts', 100),
    fetchCollection<Omit<NotificationRecord, 'id'>>('notifications', 40),
    fetchCollection<Omit<ScanHistoryRecord, 'id'>>('scan_history', 25),
  ]);

  const matches: Record<string, JobMatchRecord> = {};
  for (const m of matchesList) {
    matches[m.jobId] = m;
  }

  const companies: Record<string, CompanyRecord> = {};
  for (const c of companiesList) {
    companies[c.id] = c;
  }

  const recruiters: Record<string, RecruiterContactRecord> = {};
  for (const r of recruitersList) {
    recruiters[r.jobId] = r;
  }

  jobsList.sort((a, b) => {
    const da = new Date(a.postedAt || a.discoveredAt).getTime();
    const dbTime = new Date(b.postedAt || b.discoveredAt).getTime();
    return dbTime - da;
  });

  scansList.sort((a, b) => new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime());

  return {
    jobs: jobsList,
    matches,
    companies,
    sources: sourcesList,
    applications: applicationsList,
    recruiters,
    notifications: notificationsList,
    scans: scansList,
  };
}

export async function saveDiscoveredJobsBatch(
  uid: string,
  discoveredJobs: DiscoveredJobPayload[],
  existingJobs: JobRecord[],
): Promise<{
  savedJobs: JobRecord[];
  newJobsAdded: number;
  duplicatesSkipped: number;
}> {
  const existingByDedup = new Map(existingJobs.map((j) => [j.dedupKey, j]));
  const savedJobs: JobRecord[] = [];
  let newJobsAdded = 0;
  let duplicatesSkipped = 0;

  for (const item of discoveredJobs) {
    const existing = existingByDedup.get(item.dedupKey);
    const jobId = makeJobDocId(uid, item.dedupKey);
    const companyId = makeCompanyDocId(uid, item.companyName);

    if (existing) {
      duplicatesSkipped += 1;
      try {
        await updateDoc(doc(db, 'jobs', existing.id), {
          lastVerifiedAt: item.lastVerifiedAt,
          listingStatus: item.listingStatus,
          postedAt: item.postedAt || existing.postedAt,
          postingDateStatus: item.postedAt ? 'verified' : existing.postingDateStatus,
          updatedAt: serverTimestamp(),
        });
        savedJobs.push({
          ...existing,
          lastVerifiedAt: item.lastVerifiedAt,
          listingStatus: item.listingStatus,
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `jobs/${existing.id}`);
      }
      continue;
    }

    // Ensure Company record exists
    try {
      const compRef = doc(db, 'companies', companyId);
      const compSnap = await getDoc(compRef);
      if (!compSnap.exists()) {
        await setDoc(compRef, {
          ownerId: uid,
          name: item.companyName.slice(0, 180),
          industry: 'Technology & Analytics',
          website: '',
          linkedinUrl: `https://www.linkedin.com/search/results/companies/?keywords=${encodeURIComponent(item.companyName)}`,
          careersUrl: item.sourceUrl.slice(0, 500),
          bengaluruOffice: item.location.toLowerCase().includes('bengaluru') || item.location.toLowerCase().includes('bangalore')
            ? item.location.slice(0, 300)
            : 'Check company profile intelligence',
          companySize: 'Not disclosed',
          overview: `Discovered via ${item.sourcePlatform}. Click "Research Company & Recruiter" inside any job card to fetch verified company intelligence.`,
          productsAndServices: 'Click Research Company to populate from live web index.',
          analyticsOperations: 'Click Research Company to populate analytics team context.',
          verifiedSourceUrl: item.sourceUrl.slice(0, 500),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `companies/${companyId}`);
    }

    const jobPayload: Record<string, unknown> = {
      ownerId: uid,
      dedupKey: item.dedupKey.slice(0, 256),
      title: item.title.slice(0, 220),
      companyName: item.companyName.slice(0, 180),
      companyId,
      location: item.location.slice(0, 160),
      workArrangement: item.workArrangement,
      experienceRequired: item.experienceRequired.slice(0, 120),
      requiredSkills: item.requiredSkills.slice(0, 30),
      preferredSkills: item.preferredSkills.slice(0, 30),
      responsibilities: item.responsibilities.slice(0, 25),
      employmentType: item.employmentType.slice(0, 80),
      description: item.description.slice(0, 15000),
      salaryCurrency: item.salaryCurrency.slice(0, 16),
      salaryPeriod: item.salaryPeriod.slice(0, 32),
      salarySource: item.salarySource.slice(0, 200),
      salaryDisclosed: Boolean(item.salaryDisclosed),
      postedAt: item.postedAt.slice(0, 64),
      postingDateStatus: item.postingDateStatus,
      discoveredAt: item.discoveredAt.slice(0, 64),
      lastVerifiedAt: item.lastVerifiedAt.slice(0, 64),
      sourcePlatform: item.sourcePlatform.slice(0, 80),
      sourceUrl: item.sourceUrl.slice(0, 1000),
      applyUrl: item.applyUrl.slice(0, 1000),
      listingStatus: item.listingStatus,
      matchScore: 0,
      priorityTier: 'Pending Analysis',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    if (typeof item.salaryMinLpa === 'number' && !Number.isNaN(item.salaryMinLpa)) {
      jobPayload.salaryMinLpa = item.salaryMinLpa;
    }
    if (typeof item.salaryMaxLpa === 'number' && !Number.isNaN(item.salaryMaxLpa)) {
      jobPayload.salaryMaxLpa = item.salaryMaxLpa;
    }

    try {
      await setDoc(doc(db, 'jobs', jobId), jobPayload);
      newJobsAdded += 1;
      savedJobs.push({
        id: jobId,
        ownerId: uid,
        dedupKey: item.dedupKey,
        title: item.title,
        companyName: item.companyName,
        companyId,
        location: item.location,
        workArrangement: item.workArrangement,
        experienceRequired: item.experienceRequired,
        requiredSkills: item.requiredSkills,
        preferredSkills: item.preferredSkills,
        responsibilities: item.responsibilities,
        employmentType: item.employmentType,
        description: item.description,
        salaryMinLpa: item.salaryMinLpa,
        salaryMaxLpa: item.salaryMaxLpa,
        salaryCurrency: item.salaryCurrency,
        salaryPeriod: item.salaryPeriod,
        salarySource: item.salarySource,
        salaryDisclosed: item.salaryDisclosed,
        postedAt: item.postedAt,
        postingDateStatus: item.postingDateStatus,
        discoveredAt: item.discoveredAt,
        lastVerifiedAt: item.lastVerifiedAt,
        sourcePlatform: item.sourcePlatform,
        sourceUrl: item.sourceUrl,
        applyUrl: item.applyUrl,
        listingStatus: item.listingStatus,
        matchScore: 0,
        priorityTier: 'Pending Analysis',
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `jobs/${jobId}`);
    }
  }

  return { savedJobs, newJobsAdded, duplicatesSkipped };
}

export async function saveJobMatchAnalysis(
  uid: string,
  jobId: string,
  match: Omit<JobMatchRecord, 'id' | 'ownerId' | 'jobId'>,
): Promise<JobMatchRecord> {
  const matchId = `match_${jobId}`.slice(0, 120);
  const fullRecord: Omit<JobMatchRecord, 'id'> = {
    ownerId: uid,
    jobId,
    overallScore: match.overallScore,
    priorityCategory: match.priorityCategory,
    breakdown: match.breakdown,
    whyMatches: match.whyMatches.slice(0, 1500),
    whyApply: match.whyApply.slice(0, 1500),
    matchingSkills: match.matchingSkills.slice(0, 30),
    missingSkills: match.missingSkills.slice(0, 30),
    interviewPrep: match.interviewPrep.slice(0, 2000),
    suggestedSalaryExpectation: match.suggestedSalaryExpectation.slice(0, 300),
    potentialConcerns: match.potentialConcerns.slice(0, 1500),
    seniorityAssessment: match.seniorityAssessment.slice(0, 300),
    interviewDifficulty: match.interviewDifficulty.slice(0, 100),
    analyzedAt: match.analyzedAt.slice(0, 64),
  };

  try {
    const matchRef = doc(db, 'job_matches', matchId);
    const existing = await getDoc(matchRef);
    if (existing.exists()) {
      await updateDoc(matchRef, {
        ...fullRecord,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(matchRef, {
        ...fullRecord,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await updateDoc(doc(db, 'jobs', jobId), {
      matchScore: match.overallScore,
      priorityTier: match.priorityCategory,
      updatedAt: serverTimestamp(),
    });

    return { id: matchId, ...fullRecord };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `job_matches/${matchId}`);
  }
}

export async function saveApplicationRecord(
  uid: string,
  job: JobRecord,
  status: ApplicationStatus,
  updates?: Partial<
    Pick<
      ApplicationRecord,
      | 'appliedDate'
      | 'interviewDate'
      | 'followUpDate'
      | 'salaryDiscussion'
      | 'recruiterName'
      | 'recruiterContact'
      | 'notes'
    >
  >,
): Promise<ApplicationRecord> {
  const appId = `app_${job.id}`.slice(0, 120);
  const appRef = doc(db, 'applications', appId);
  const nowStr = new Date().toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  try {
    const snap = await getDoc(appRef);
    if (!snap.exists()) {
      const record: Omit<ApplicationRecord, 'id'> = {
        ownerId: uid,
        jobId: job.id,
        jobTitle: job.title.slice(0, 220),
        companyName: job.companyName.slice(0, 180),
        sourceUrl: job.sourceUrl.slice(0, 1000),
        status,
        appliedDate: (updates?.appliedDate ?? (status === 'Applied' ? new Date().toISOString().slice(0, 10) : '')).slice(0, 64),
        interviewDate: (updates?.interviewDate ?? '').slice(0, 64),
        followUpDate: (updates?.followUpDate ?? '').slice(0, 64),
        salaryDiscussion: (updates?.salaryDiscussion ?? '').slice(0, 500),
        recruiterName: (updates?.recruiterName ?? '').slice(0, 120),
        recruiterContact: (updates?.recruiterContact ?? '').slice(0, 300),
        notes: (updates?.notes ?? '').slice(0, 4000),
        history: [`${nowStr} — Added as ${status}`],
      };

      await setDoc(appRef, {
        ...record,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return { id: appId, ...record };
    } else {
      const prev = snap.data() as ApplicationRecord;
      const historyList = Array.isArray(prev.history) ? [...prev.history] : [];
      if (prev.status !== status) {
        historyList.unshift(`${nowStr} — Stage changed from ${prev.status} to ${status}`);
      } else {
        historyList.unshift(`${nowStr} — Details updated`);
      }

      const patch = {
        status,
        appliedDate: (updates?.appliedDate ?? prev.appliedDate ?? '').slice(0, 64),
        interviewDate: (updates?.interviewDate ?? prev.interviewDate ?? '').slice(0, 64),
        followUpDate: (updates?.followUpDate ?? prev.followUpDate ?? '').slice(0, 64),
        salaryDiscussion: (updates?.salaryDiscussion ?? prev.salaryDiscussion ?? '').slice(0, 500),
        recruiterName: (updates?.recruiterName ?? prev.recruiterName ?? '').slice(0, 120),
        recruiterContact: (updates?.recruiterContact ?? prev.recruiterContact ?? '').slice(0, 300),
        notes: (updates?.notes ?? prev.notes ?? '').slice(0, 4000),
        history: historyList.slice(0, 50),
        updatedAt: serverTimestamp(),
      };

      await updateDoc(appRef, patch);
      return {
        ...prev,
        ...patch,
        id: appId,
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `applications/${appId}`);
  }
}

export async function removeApplicationRecord(appId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'applications', appId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `applications/${appId}`);
  }
}

export async function saveCompanyAndRecruiterIntel(
  uid: string,
  job: JobRecord,
  companyIntel: Omit<CompanyRecord, 'id' | 'ownerId'>,
  recruiterIntel: Omit<RecruiterContactRecord, 'id' | 'ownerId' | 'companyName' | 'jobId'>,
): Promise<{ company: CompanyRecord; recruiter: RecruiterContactRecord }> {
  const compRef = doc(db, 'companies', job.companyId);
  const recId = `rec_${job.id}`.slice(0, 120);
  const recRef = doc(db, 'recruiter_contacts', recId);

  try {
    const compSnap = await getDoc(compRef);
    const compPayload: Omit<CompanyRecord, 'id'> = {
      ownerId: uid,
      name: companyIntel.name.slice(0, 180),
      industry: companyIntel.industry.slice(0, 160),
      website: companyIntel.website.slice(0, 500),
      linkedinUrl: companyIntel.linkedinUrl.slice(0, 500),
      careersUrl: companyIntel.careersUrl.slice(0, 500),
      bengaluruOffice: companyIntel.bengaluruOffice.slice(0, 300),
      companySize: companyIntel.companySize.slice(0, 100),
      overview: companyIntel.overview.slice(0, 2000),
      productsAndServices: companyIntel.productsAndServices.slice(0, 1500),
      analyticsOperations: companyIntel.analyticsOperations.slice(0, 1500),
      verifiedSourceUrl: companyIntel.verifiedSourceUrl.slice(0, 500),
    };

    if (compSnap.exists()) {
      await updateDoc(compRef, {
        ...compPayload,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(compRef, {
        ...compPayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const recSnap = await getDoc(recRef);
    const recPayload: Omit<RecruiterContactRecord, 'id'> = {
      ownerId: uid,
      companyName: job.companyName.slice(0, 180),
      jobId: job.id,
      recruiterName: recruiterIntel.recruiterName.slice(0, 120),
      designation: recruiterIntel.designation.slice(0, 160),
      linkedinUrl: recruiterIntel.linkedinUrl.slice(0, 600),
      publicEmail: recruiterIntel.publicEmail.slice(0, 254),
      sourceUrl: recruiterIntel.sourceUrl.slice(0, 600),
      verificationStatus: recruiterIntel.verificationStatus,
      notes: recruiterIntel.notes.slice(0, 1000),
    };

    if (recSnap.exists()) {
      await updateDoc(recRef, {
        ...recPayload,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(recRef, {
        ...recPayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    return {
      company: { id: job.companyId, ...compPayload },
      recruiter: { id: recId, ...recPayload },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `companies/${job.companyId}`);
  }
}

export async function updateCandidateProfileInFirestore(
  uid: string,
  profile: CandidateProfileData,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'candidate_profiles', uid), {
      fullName: profile.fullName.slice(0, 120),
      location: profile.location.slice(0, 160),
      currentCtcLpa: Number(profile.currentCtcLpa) || 0,
      experienceYears: Number(profile.experienceYears) || 0,
      targetCtcMinLpa: Number(profile.targetCtcMinLpa) || 0,
      targetCtcMaxLpa: Number(profile.targetCtcMaxLpa) || 0,
      currentRole: profile.currentRole.slice(0, 200),
      previousRole: profile.previousRole.slice(0, 200),
      summary: profile.summary.slice(0, 2000),
      previousHighlights: profile.previousHighlights.slice(0, 25),
      currentHighlights: profile.currentHighlights.slice(0, 25),
      technicalSkills: profile.technicalSkills.slice(0, 40),
      careerInterests: profile.careerInterests.slice(0, 30),
      preferredIndustries: profile.preferredIndustries.slice(0, 20),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `candidate_profiles/${uid}`);
  }
}

export async function updateMatchingWeightsInFirestore(
  uid: string,
  weights: CandidateProfileData['matchingWeights'],
): Promise<void> {
  try {
    await updateDoc(doc(db, 'candidate_profiles', uid), {
      matchingWeights: weights,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `candidate_profiles/${uid}`);
  }
}

export async function recordScanHistoryAndSources(
  uid: string,
  params: {
    triggerType: 'manual' | 'scheduled';
    status: 'completed' | 'partial' | 'failed';
    sourcesScanned: number;
    jobsDiscovered: number;
    newJobsAdded: number;
    duplicatesSkipped: number;
    errorSummary: string;
    startedAt: string;
    completedAt: string;
    sourceResults: SourceScanResult[];
  },
): Promise<ScanHistoryRecord> {
  const scanId = `scan_${uid.slice(0, 8)}_${Date.now()}`.slice(0, 120);
  const scanData: Omit<ScanHistoryRecord, 'id'> = {
    ownerId: uid,
    triggerType: params.triggerType,
    status: params.status,
    sourcesScanned: params.sourcesScanned,
    jobsDiscovered: params.jobsDiscovered,
    newJobsAdded: params.newJobsAdded,
    duplicatesSkipped: params.duplicatesSkipped,
    errorSummary: params.errorSummary.slice(0, 1000),
    startedAt: params.startedAt.slice(0, 64),
    completedAt: params.completedAt.slice(0, 64),
  };

  try {
    await setDoc(doc(db, 'scan_history', scanId), {
      ...scanData,
      createdAt: serverTimestamp(),
    });

    for (const s of params.sourceResults) {
      const srcDocId = makeSourceDocId(uid, s.sourceId);
      const ref = doc(db, 'job_sources', srcDocId);
      const snap = await getDoc(ref);
      if (snap.exists()) {
        await updateDoc(ref, {
          status: s.status,
          coverageNote: s.coverageNote.slice(0, 500),
          jobsFoundCount: s.jobsFound,
          lastCheckedAt: params.completedAt.slice(0, 64),
          lastError: s.error.slice(0, 500),
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          ownerId: uid,
          name: s.sourceName.slice(0, 120),
          connectorType: s.connectorType.slice(0, 80),
          status: s.status,
          coverageNote: s.coverageNote.slice(0, 500),
          jobsFoundCount: s.jobsFound,
          lastCheckedAt: params.completedAt.slice(0, 64),
          lastError: s.error.slice(0, 500),
          enabled: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }

    return { id: scanId, ...scanData };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `scan_history/${scanId}`);
  }
}

export async function createNotificationInFirestore(
  uid: string,
  notif: Omit<NotificationRecord, 'id' | 'ownerId'>,
): Promise<NotificationRecord> {
  const notifId = `notif_${uid.slice(0, 8)}_${Date.now()}_${shortHash(notif.title)}`.slice(0, 120);
  try {
    await setDoc(doc(db, 'notifications', notifId), {
      ownerId: uid,
      title: notif.title.slice(0, 180),
      message: notif.message.slice(0, 600),
      type: notif.type,
      jobId: notif.jobId.slice(0, 128),
      read: notif.read,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { id: notifId, ownerId: uid, ...notif };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `notifications/${notifId}`);
  }
}

export async function markNotificationRead(notifId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notifId), {
      read: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `notifications/${notifId}`);
  }
}

export async function logSearchHistory(
  uid: string,
  searchQuery: string,
  filtersSummary: string,
  resultsCount: number,
): Promise<void> {
  if (!searchQuery.trim()) return;
  const searchId = `srch_${uid.slice(0, 8)}_${Date.now()}`.slice(0, 120);
  try {
    await setDoc(doc(db, 'search_history', searchId), {
      ownerId: uid,
      query: searchQuery.trim().slice(0, 300),
      filtersSummary: filtersSummary.slice(0, 400),
      resultsCount,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `search_history/${searchId}`);
  }
}

export async function updateUserSettingsInFirestore(
  uid: string,
  settings: Pick<
    UserPreferencesDoc,
    'displayName' | 'emailNotificationsEnabled' | 'notificationEmail' | 'scanIntervalHours'
  >,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: settings.displayName.slice(0, 120),
      emailNotificationsEnabled: Boolean(settings.emailNotificationsEnabled),
      notificationEmail: (settings.notificationEmail || '').slice(0, 254),
      scanIntervalHours: Math.max(4, Math.min(24, Number(settings.scanIntervalHours) || 4)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}
