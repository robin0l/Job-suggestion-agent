import { useState } from 'react';
import { Building2, ExternalLink, Linkedin, MapPin, Search } from 'lucide-react';
import type { CompanyRecord, JobRecord } from '../../shared/types';
import { getSafeExternalUrl } from '../lib/dateUtils';

interface CompanyExplorerViewProps {
  companies: Record<string, CompanyRecord>;
  jobs: JobRecord[];
  onRefreshIntel: (job: JobRecord) => Promise<void>;
  onViewJob: (job: JobRecord) => void;
  refreshingJobId: string | null;
}

export function CompanyExplorerView({
  companies,
  jobs,
  onRefreshIntel,
  onViewJob,
  refreshingJobId,
}: CompanyExplorerViewProps) {
  const [filter, setFilter] = useState('');

  const jobsByCompanyId = new Map<string, JobRecord[]>();
  for (const j of jobs) {
    const arr = jobsByCompanyId.get(j.companyId) || [];
    arr.push(j);
    jobsByCompanyId.set(j.companyId, arr);
  }

  const companyList = Object.values(companies)
    .filter((c) => {
      if (!filter.trim()) return true;
      const q = filter.toLowerCase();
      return (
        c.name.toLowerCase().includes(q) ||
        c.industry.toLowerCase().includes(q) ||
        c.bengaluruOffice.toLowerCase().includes(q)
      );
    })
    .sort((a, b) => {
      const countA = jobsByCompanyId.get(a.id)?.length || 0;
      const countB = jobsByCompanyId.get(b.id)?.length || 0;
      return countB - countA;
    });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Company Explorer</h1>
          <p className="text-sm text-slate-600 mt-1">
            Verified employer profiles, Bengaluru office presence, analytics operations, and LinkedIn connections.
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter companies or industries..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900"
          />
        </div>
      </div>

      {companyList.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-600">
          No companies discovered yet. Run a job scan on the Dashboard to populate employers automatically.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {companyList.map((company) => {
            const companyJobs = jobsByCompanyId.get(company.id) || [];
            const primaryJob = companyJobs[0];
            const safeSite = getSafeExternalUrl(company.website);
            const safeLinkedIn = getSafeExternalUrl(company.linkedinUrl);
            const safeCareers = getSafeExternalUrl(company.careersUrl);

            return (
              <div
                key={company.id}
                className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 flex flex-col justify-between"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="font-display text-lg font-bold text-slate-900">
                        {company.name}
                      </h2>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {company.industry} · {company.companySize}
                      </div>
                    </div>
                    <span className="font-mono-num text-xs font-semibold text-teal-800 bg-teal-50 px-2.5 py-1 rounded-md">
                      {companyJobs.length} {companyJobs.length === 1 ? 'role' : 'roles'}
                    </span>
                  </div>

                  <div className="flex items-start gap-2 text-xs text-slate-600">
                    <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                    <span>{company.bengaluruOffice}</span>
                  </div>

                  <p className="text-sm text-slate-700 leading-relaxed line-clamp-3">
                    {company.overview}
                  </p>

                  {companyJobs.length > 0 && (
                    <div className="pt-2 border-t border-slate-100 space-y-1.5">
                      <div className="text-xs font-semibold text-slate-700">Openings tracked</div>
                      {companyJobs.slice(0, 3).map((j) => (
                        <button
                          key={j.id}
                          type="button"
                          onClick={() => onViewJob(j)}
                          className="w-full text-left flex items-center justify-between text-xs text-blue-700 hover:underline py-0.5 cursor-pointer"
                        >
                          <span className="truncate pr-2">{j.title}</span>
                          <span className="font-mono-num text-slate-600 shrink-0">
                            {j.priorityTier === 'Pending Analysis' ? 'Unscored' : `${j.matchScore}%`}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-3">
                    {safeSite && (
                      <a
                        href={safeSite}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-blue-700 hover:underline font-medium"
                      >
                        <span>Website</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                    {safeLinkedIn && (
                      <a
                        href={safeLinkedIn}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-blue-700 hover:underline font-medium"
                      >
                        <Linkedin className="w-3.5 h-3.5" />
                        <span>LinkedIn</span>
                      </a>
                    )}
                    {safeCareers && (
                      <a
                        href={safeCareers}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-slate-700 hover:underline font-medium"
                      >
                        <span>Careers</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>

                  {primaryJob && (
                    <button
                      type="button"
                      onClick={() => void onRefreshIntel(primaryJob)}
                      disabled={refreshingJobId === primaryJob.id}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer disabled:opacity-60"
                    >
                      <Building2 className="w-3.5 h-3.5" />
                      <span>
                        {refreshingJobId === primaryJob.id ? 'Researching...' : 'Refresh Intel'}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
