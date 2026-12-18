import { useState } from 'react';
import {
  Building2,
  Cpu,
  ExternalLink,
  Linkedin,
  Mail,
  Search,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
import {
  APPLICATION_STATUSES,
  buildLinkedInSearchLinks,
  type ApplicationRecord,
  type ApplicationStatus,
  type CompanyRecord,
  type JobMatchRecord,
  type JobRecord,
  type RecruiterContactRecord,
} from '../../shared/types';
import { formatDisplayDate, formatDisplayDateTime, formatSalaryText, getSafeExternalUrl } from '../lib/dateUtils';

interface JobDetailModalProps {
  job: JobRecord;
  match?: JobMatchRecord;
  company?: CompanyRecord;
  recruiter?: RecruiterContactRecord;
  application?: ApplicationRecord;
  onClose: () => void;
  onAnalyzeJob: (job: JobRecord) => Promise<void>;
  onRefreshIntel: (job: JobRecord) => Promise<void>;
  onSaveApplication: (
    job: JobRecord,
    status: ApplicationStatus,
    updates?: Partial<ApplicationRecord>,
  ) => Promise<void>;
  isAnalyzing: boolean;
  isRefreshingIntel: boolean;
}

export function JobDetailModal({
  job,
  match,
  company,
  recruiter,
  application,
  onClose,
  onAnalyzeJob,
  onRefreshIntel,
  onSaveApplication,
  isAnalyzing,
  isRefreshingIntel,
}: JobDetailModalProps) {
  const [status, setStatus] = useState<ApplicationStatus>(application?.status || 'Shortlisted');
  const [notes, setNotes] = useState(application?.notes || '');
  const [appliedDate, setAppliedDate] = useState(application?.appliedDate || '');
  const [interviewDate, setInterviewDate] = useState(application?.interviewDate || '');
  const [followUpDate, setFollowUpDate] = useState(application?.followUpDate || '');
  const [salaryDiscussion, setSalaryDiscussion] = useState(application?.salaryDiscussion || '');
  const [recruiterName, setRecruiterName] = useState(
    application?.recruiterName || recruiter?.recruiterName || '',
  );
  const [recruiterContact, setRecruiterContact] = useState(
    application?.recruiterContact || recruiter?.linkedinUrl || recruiter?.publicEmail || '',
  );
  const [savingApp, setSavingApp] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');

  const safeApplyUrl = getSafeExternalUrl(job.applyUrl) || getSafeExternalUrl(job.sourceUrl);
  const safeSourceUrl = getSafeExternalUrl(job.sourceUrl);
  const safeCompanyWebsite = getSafeExternalUrl(company?.website);
  const safeCompanyLinkedIn =
    getSafeExternalUrl(company?.linkedinUrl) ||
    `https://www.linkedin.com/search/results/companies/?keywords=${encodeURIComponent(job.companyName)}`;
  const safeCareersUrl = getSafeExternalUrl(company?.careersUrl) || safeSourceUrl;
  const linkedInSearchLinks = buildLinkedInSearchLinks(job.companyName, job.title);

  const handleTrackSave = async () => {
    setSavingApp(true);
    setSavedNotice('');
    try {
      await onSaveApplication(job, status, {
        notes,
        appliedDate,
        interviewDate,
        followUpDate,
        salaryDiscussion,
        recruiterName,
        recruiterContact,
      });
      setSavedNotice('Application details saved locally.');
    } finally {
      setSavingApp(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={`Job details for ${job.title}`}
    >
      <div className="bg-white w-full max-w-4xl h-full overflow-y-auto border-l border-slate-200 flex flex-col">
        {/* Sticky Header */}
        <div className="sticky top-0 z-10 bg-white border-b border-slate-200 px-6 py-4 flex items-start justify-between gap-4">
          <div className="min-w-0 space-y-1">
            <h2 className="font-display text-xl font-bold text-slate-900">{job.title}</h2>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-slate-600">
              <span className="font-semibold text-slate-800">{job.companyName}</span>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span>{job.location}</span>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span>{job.workArrangement}</span>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span>{job.sourcePlatform}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {job.priorityTier !== 'Pending Analysis' && (
              <div className="text-right">
                <div className="font-mono-num text-xl font-bold text-teal-700">{job.matchScore}%</div>
                <div className="text-[11px] font-medium text-slate-500">{job.priorityTier}</div>
              </div>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close details"
              className="p-2 text-slate-500 hover:text-slate-900 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 space-y-8">
          {/* Primary Action Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-5 border-b border-slate-200">
            <div className="flex flex-wrap items-center gap-2">
              {safeApplyUrl && (
                <a
                  href={safeApplyUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#0B1324] hover:bg-slate-800 rounded-lg transition-colors"
                >
                  <span>Apply on Official Source</span>
                  <ExternalLink className="w-4 h-4" />
                </a>
              )}
              {safeSourceUrl && safeSourceUrl !== safeApplyUrl && (
                <a
                  href={safeSourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors"
                >
                  <span>Original Posting</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void onAnalyzeJob(job)}
                disabled={isAnalyzing}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-teal-900 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg transition-colors cursor-pointer disabled:opacity-60"
              >
                <Cpu className="w-3.5 h-3.5" />
                <span>{isAnalyzing ? 'Analyzing with Gemini...' : match ? 'Re-run AI Match' : 'Analyze with Gemini'}</span>
              </button>

              <button
                type="button"
                onClick={() => void onRefreshIntel(job)}
                disabled={isRefreshingIntel}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-blue-900 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors cursor-pointer disabled:opacity-60"
              >
                <Building2 className="w-3.5 h-3.5" />
                <span>{isRefreshingIntel ? 'Researching...' : 'Research Company & Recruiter'}</span>
              </button>
            </div>
          </div>

          {/* 1. AI Analysis */}
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-teal-600" />
                <span>AI Compatibility Analysis</span>
              </h3>
              {match && (
                <span className="text-xs text-slate-500">
                  Analyzed {formatDisplayDateTime(match.analyzedAt)}
                </span>
              )}
            </div>

            {match ? (
              <div className="space-y-5 border border-slate-200 rounded-xl p-5 bg-slate-50/50">
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
                  {[
                    { label: 'Tech Skills', val: match.breakdown.technicalSkills },
                    { label: 'Experience', val: match.breakdown.relevantExperience },
                    { label: 'Responsibilities', val: match.breakdown.responsibilities },
                    { label: 'Industry', val: match.breakdown.industryDomain },
                    { label: 'Seniority', val: match.breakdown.experienceLevel },
                    { label: 'Loc & CTC', val: match.breakdown.locationCompensation },
                  ].map((item) => (
                    <div key={item.label} className="space-y-1">
                      <div className="text-xs text-slate-500">{item.label}</div>
                      <div className="font-mono-num text-base font-bold text-slate-900">{item.val}%</div>
                      <div className="h-1 bg-slate-200 rounded-full overflow-hidden">
                        <div className="h-full bg-teal-600" style={{ width: `${item.val}%` }} />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-3 border-t border-slate-200 text-sm">
                  <div className="space-y-1.5">
                    <div className="font-semibold text-slate-900">Why this job matches your profile</div>
                    <p className="text-slate-600 leading-relaxed">{match.whyMatches}</p>
                  </div>
                  <div className="space-y-1.5">
                    <div className="font-semibold text-slate-900">Why you should apply</div>
                    <p className="text-slate-600 leading-relaxed">{match.whyApply}</p>
                  </div>
                  <div className="space-y-1.5">
                    <div className="font-semibold text-slate-900">Skills you already have</div>
                    <p className="text-teal-800 leading-relaxed">
                      {match.matchingSkills.length > 0 ? match.matchingSkills.join(' · ') : 'None highlighted'}
                    </p>
                  </div>
                  <div className="space-y-1.5">
                    <div className="font-semibold text-slate-900">Skills you need to improve</div>
                    <p className="text-amber-800 leading-relaxed">
                      {match.missingSkills.length > 0 ? match.missingSkills.join(' · ') : 'No major skill gaps detected'}
                    </p>
                  </div>
                  <div className="space-y-1.5">
                    <div className="font-semibold text-slate-900">Potential concerns</div>
                    <p className="text-slate-600 leading-relaxed">{match.potentialConcerns}</p>
                  </div>
                  <div className="space-y-1.5">
                    <div className="font-semibold text-slate-900">Suggested interview preparation</div>
                    <p className="text-slate-600 leading-relaxed">{match.interviewPrep}</p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-3 border-t border-slate-200 text-xs text-slate-600">
                  <span>
                    <strong className="text-slate-900">Seniority Fit:</strong> {match.seniorityAssessment}
                  </span>
                  <span>
                    <strong className="text-slate-900">Interview Difficulty:</strong> {match.interviewDifficulty}
                  </span>
                  <span>
                    <strong className="text-slate-900">Suggested CTC Ask:</strong> {match.suggestedSalaryExpectation}
                  </span>
                </div>
              </div>
            ) : (
              <div className="border border-slate-200 rounded-xl p-5 text-sm text-slate-600 flex items-center justify-between gap-4">
                <span>
                  This listing has not been scored by Gemini yet. Click &ldquo;Analyze with Gemini&rdquo; to generate a structured 6-criteria compatibility breakdown.
                </span>
              </div>
            )}
          </section>

          {/* 2. Job Information & Compensation */}
          <section className="grid grid-cols-1 lg:grid-cols-3 gap-6 pt-2 border-t border-slate-200">
            <div className="lg:col-span-2 space-y-3">
              <h3 className="font-display text-base font-bold text-slate-900">Job Information</h3>
              <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-slate-600">
                <span>Experience: <strong className="text-slate-900">{job.experienceRequired}</strong></span>
                <span aria-hidden="true" className="text-slate-300">·</span>
                <span>Type: <strong className="text-slate-900">{job.employmentType}</strong></span>
                <span aria-hidden="true" className="text-slate-300">·</span>
                <span>
                  Posting Date:{' '}
                  <strong className="text-slate-900">
                    {job.postingDateStatus === 'verified' ? formatDisplayDate(job.postedAt) : 'Posting date unavailable'}
                  </strong>
                </span>
                <span aria-hidden="true" className="text-slate-300">·</span>
                <span>Discovered: <strong className="text-slate-900">{formatDisplayDateTime(job.discoveredAt)}</strong></span>
                <span aria-hidden="true" className="text-slate-300">·</span>
                <div>
                  <strong className="text-slate-900">Verified:</strong> {formatDisplayDateTime(job.lastVerifiedAt)}
                </div>
                {safeSourceUrl && (
                  <div className="truncate">
                    <strong className="text-slate-900">Original Posting URL:</strong>{' '}
                    <a
                      href={safeSourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-700 hover:underline"
                    >
                      {safeSourceUrl}
                    </a>
                  </div>
                )}
              </div>

              <div className="text-sm text-slate-700 leading-relaxed whitespace-pre-line max-h-72 overflow-y-auto pr-2">
                {job.description || 'Full job description not provided by source feed. Open the official posting link above to view the complete listing.'}
              </div>
            </div>

            <div className="space-y-4 border border-slate-200 rounded-xl p-4 h-fit">
              <h3 className="font-display text-sm font-bold text-slate-900">Compensation Details</h3>
              <dl className="space-y-2 text-xs">
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">CTC Range</dt>
                  <dd className="font-mono-num font-semibold text-slate-900">{formatSalaryText(job)}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Currency / Period</dt>
                  <dd className="text-slate-800">{job.salaryCurrency} · {job.salaryPeriod}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Disclosure</dt>
                  <dd className="text-slate-800">
                    {job.salaryDisclosed ? 'Officially disclosed' : 'Not disclosed'}
                  </dd>
                </div>
                <div className="pt-2 border-t border-slate-100">
                  <dt className="text-slate-500 mb-0.5">Salary Source</dt>
                  <dd className="text-slate-700">{job.salarySource}</dd>
                </div>
              </dl>
            </div>
          </section>

          {/* 3. Company Intelligence & LinkedIn Recruiter Intelligence */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-4 border-t border-slate-200">
            <div className="space-y-3">
              <h3 className="font-display text-base font-bold text-slate-900">Company Intelligence</h3>
              <div className="text-xs text-slate-600 space-y-1">
                <div><strong className="text-slate-900">Industry:</strong> {company?.industry || 'Not verified'}</div>
                <div><strong className="text-slate-900">Bengaluru Office:</strong> {company?.bengaluruOffice || 'Run research to verify'}</div>
                <div><strong className="text-slate-900">Company Size:</strong> {company?.companySize || 'Not disclosed'}</div>
                <div>
                  <strong className="text-slate-900">Company Info Source:</strong>{' '}
                  {company?.verifiedSourceUrl || job.companyInfoSource || job.sourcePlatform}
                </div>
              </div>
              <p className="text-sm text-slate-700 leading-relaxed">
                {company?.overview || 'Click "Research Company & Recruiter" above to fetch verified public company overview and Bengaluru office intelligence.'}
              </p>
              {company?.analyticsOperations && (
                <p className="text-xs text-slate-600 leading-relaxed">
                  <strong className="text-slate-900">Analytics & Data Operations: </strong>
                  {company.analyticsOperations}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-3 pt-1 text-xs font-medium">
                {safeCompanyWebsite && (
                  <a
                    href={safeCompanyWebsite}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-blue-700 hover:underline"
                  >
                    <span>Website</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
                <a
                  href={safeCompanyLinkedIn}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-blue-700 hover:underline"
                >
                  <Linkedin className="w-3.5 h-3.5" />
                  <span>Company LinkedIn</span>
                </a>
                {safeCareersUrl && (
                  <a
                    href={safeCareersUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-blue-700 hover:underline"
                  >
                    <span>Careers Page</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            </div>

            <div className="space-y-3">
              <h3 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-blue-700" />
                <span>LinkedIn & Recruiter Intelligence</span>
              </h3>

              {recruiter && recruiter.verificationStatus === 'verified_public' && recruiter.recruiterName ? (
                <div className="border border-slate-200 rounded-lg p-3.5 space-y-1.5 text-xs">
                  <div className="font-semibold text-slate-900 text-sm">{recruiter.recruiterName}</div>
                  {recruiter.designation && <div className="text-slate-600">{recruiter.designation}</div>}
                  {recruiter.publicEmail && (
                    <div className="flex items-center gap-1.5 text-slate-700">
                      <Mail className="w-3.5 h-3.5" />
                      <span>{recruiter.publicEmail}</span>
                    </div>
                  )}
                  {getSafeExternalUrl(recruiter.linkedinUrl) && (
                    <a
                      href={getSafeExternalUrl(recruiter.linkedinUrl)!}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-blue-700 hover:underline font-medium"
                    >
                      <Linkedin className="w-3.5 h-3.5" />
                      <span>Verified Recruiter Profile</span>
                    </a>
                  )}
                </div>
              ) : (
                <p className="text-xs text-slate-600 leading-relaxed">
                  {recruiter?.notes ||
                    'Direct recruiter contact details were not publicly listed on this posting. No personal details are fabricated—use the targeted LinkedIn search links below to find the relevant Talent Acquisition lead or Analytics Hiring Manager.'}
                </p>
              )}

              <div className="space-y-2 pt-1">
                <div className="text-xs font-semibold text-slate-900">Find Recruiter on LinkedIn</div>
                <div className="flex flex-col gap-1.5">
                  {linkedInSearchLinks.map((lnk) => (
                    <a
                      key={lnk.label}
                      href={lnk.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-between gap-2 px-3 py-2 text-xs font-medium text-slate-800 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors"
                    >
                      <span className="inline-flex items-center gap-2 truncate">
                        <Search className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                        <span className="truncate">{lnk.label}</span>
                      </span>
                      <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    </a>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* 4. Application Tracker Quick Update */}
          <section className="pt-4 border-t border-slate-200 space-y-4">
            <h3 className="font-display text-base font-bold text-slate-900">Application Tracker</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <label className="space-y-1 text-xs">
                <span className="font-medium text-slate-700">Pipeline Stage</span>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as ApplicationStatus)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-900"
                >
                  {APPLICATION_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1 text-xs">
                <span className="font-medium text-slate-700">Applied Date</span>
                <input
                  type="date"
                  value={appliedDate}
                  onChange={(e) => setAppliedDate(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-900"
                />
              </label>

              <label className="space-y-1 text-xs">
                <span className="font-medium text-slate-700">Interview Date</span>
                <input
                  type="date"
                  value={interviewDate}
                  onChange={(e) => setInterviewDate(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-900"
                />
              </label>

              <label className="space-y-1 text-xs">
                <span className="font-medium text-slate-700">Follow-up Reminder</span>
                <input
                  type="date"
                  value={followUpDate}
                  onChange={(e) => setFollowUpDate(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-900"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <label className="space-y-1 text-xs">
                <span className="font-medium text-slate-700">Recruiter Name</span>
                <input
                  type="text"
                  value={recruiterName}
                  onChange={(e) => setRecruiterName(e.target.value)}
                  placeholder="Optional"
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-900"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="font-medium text-slate-700">Recruiter LinkedIn / Contact</span>
                <input
                  type="text"
                  value={recruiterContact}
                  onChange={(e) => setRecruiterContact(e.target.value)}
                  placeholder="Optional URL or email"
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-900"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="font-medium text-slate-700">Salary Discussion</span>
                <input
                  type="text"
                  value={salaryDiscussion}
                  onChange={(e) => setSalaryDiscussion(e.target.value)}
                  placeholder="e.g., Discussed ₹8.5 LPA fixed"
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-900"
                />
              </label>
            </div>

            <label className="block space-y-1 text-xs">
              <span className="font-medium text-slate-700">Application Notes</span>
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Key requirements, referral outreach, or interview prep notes..."
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-900"
              />
            </label>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => void handleTrackSave()}
                disabled={savingApp}
                className="px-4 py-2 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors cursor-pointer disabled:opacity-60"
              >
                {savingApp ? 'Saving...' : application ? 'Update Application' : 'Save to My Applications'}
              </button>
              {savedNotice && <span className="text-xs font-medium text-teal-700">{savedNotice}</span>}
            </div>

            {application && application.history.length > 0 && (
              <div className="pt-2 space-y-1">
                <div className="text-xs font-semibold text-slate-700">History</div>
                <ul className="text-xs text-slate-500 space-y-1 max-h-28 overflow-y-auto">
                  {application.history.map((entry, idx) => (
                    <li key={idx}>{entry}</li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
