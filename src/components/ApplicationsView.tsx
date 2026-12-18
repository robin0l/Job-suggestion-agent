import { useMemo, useState } from 'react';
import { Calendar, ExternalLink, Trash2 } from 'lucide-react';
import {
  APPLICATION_STATUSES,
  type ApplicationRecord,
  type ApplicationStatus,
  type JobRecord,
} from '../../shared/types';
import { formatDisplayDate, getSafeExternalUrl } from '../lib/dateUtils';

interface ApplicationsViewProps {
  applications: ApplicationRecord[];
  jobs: JobRecord[];
  onUpdateStatus: (app: ApplicationRecord, status: ApplicationStatus) => Promise<void>;
  onDeleteApplication: (appId: string) => Promise<void>;
  onOpenJobById: (jobId: string) => void;
}

export function ApplicationsView({
  applications,
  jobs,
  onUpdateStatus,
  onDeleteApplication,
  onOpenJobById,
}: ApplicationsViewProps) {
  const [stageFilter, setStageFilter] = useState<'ALL' | ApplicationStatus>('ALL');
  const jobsMap = useMemo(() => new Map(jobs.map((j) => [j.id, j])), [jobs]);

  const filtered = useMemo(() => {
    if (stageFilter === 'ALL') return applications;
    return applications.filter((a) => a.status === stageFilter);
  }, [applications, stageFilter]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">My Applications</h1>
        <p className="text-sm text-slate-600 mt-1">
          Track shortlisted roles, outreach, interviews, salary discussions, and follow-up dates. Duplicate entries per job are automatically prevented.
        </p>
      </div>

      {/* Stage Filter Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 bg-white border border-slate-200 rounded-xl p-3">
        <button
          type="button"
          onClick={() => setStageFilter('ALL')}
          className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
            stageFilter === 'ALL'
              ? 'bg-[#0B1324] text-white'
              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          }`}
        >
          All ({applications.length})
        </button>
        {APPLICATION_STATUSES.map((st) => {
          const count = applications.filter((a) => a.status === st).length;
          return (
            <button
              key={st}
              type="button"
              onClick={() => setStageFilter(st)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                stageFilter === st
                  ? 'bg-[#0B1324] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {st} ({count})
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-600">
          No applications in this stage yet. Click &ldquo;Shortlist&rdquo; or &ldquo;View Details&rdquo; on any discovered job to start tracking.
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Role & Company</th>
                  <th className="py-3 px-4">Stage</th>
                  <th className="py-3 px-4">Applied</th>
                  <th className="py-3 px-4">Interview / Follow-up</th>
                  <th className="py-3 px-4">Salary / Notes</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((app) => {
                  const linkedJob = jobsMap.get(app.jobId);
                  const safeUrl = getSafeExternalUrl(app.sourceUrl);
                  return (
                    <tr key={app.id} className="hover:bg-slate-50/70">
                      <td className="py-3.5 px-4 align-top">
                        <button
                          type="button"
                          onClick={() => onOpenJobById(app.jobId)}
                          className="font-semibold text-slate-900 hover:text-blue-700 text-left cursor-pointer"
                        >
                          {app.jobTitle}
                        </button>
                        <div className="text-xs text-slate-500 mt-0.5">
                          {app.companyName}
                          {linkedJob && linkedJob.priorityTier !== 'Pending Analysis'
                            ? ` · ${linkedJob.matchScore}% match`
                            : ''}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 align-top">
                        <select
                          value={app.status}
                          onChange={(e) =>
                            void onUpdateStatus(app, e.target.value as ApplicationStatus)
                          }
                          aria-label={`Change status for ${app.jobTitle}`}
                          className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-800"
                        >
                          {APPLICATION_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </td>

                      <td className="py-3.5 px-4 align-top font-mono-num text-xs text-slate-600 whitespace-nowrap">
                        {app.appliedDate ? formatDisplayDate(app.appliedDate) : '—'}
                      </td>

                      <td className="py-3.5 px-4 align-top text-xs text-slate-600 space-y-1">
                        {app.interviewDate && (
                          <div className="inline-flex items-center gap-1 text-teal-800 font-medium">
                            <Calendar className="w-3.5 h-3.5" />
                            <span>Interview: {formatDisplayDate(app.interviewDate)}</span>
                          </div>
                        )}
                        {app.followUpDate && (
                          <div className="text-slate-600">
                            Follow-up: {formatDisplayDate(app.followUpDate)}
                          </div>
                        )}
                        {!app.interviewDate && !app.followUpDate && <span>—</span>}
                      </td>

                      <td className="py-3.5 px-4 align-top text-xs text-slate-600 max-w-xs">
                        {app.salaryDiscussion && (
                          <div className="font-medium text-slate-800">{app.salaryDiscussion}</div>
                        )}
                        {app.notes && <div className="truncate text-slate-500">{app.notes}</div>}
                        {!app.salaryDiscussion && !app.notes && <span>—</span>}
                      </td>

                      <td className="py-3.5 px-4 align-top text-right whitespace-nowrap space-x-2">
                        <button
                          type="button"
                          onClick={() => onOpenJobById(app.jobId)}
                          className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
                        >
                          Edit
                        </button>
                        {safeUrl && (
                          <a
                            href={safeUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label="Open job link"
                            className="inline-flex items-center text-slate-400 hover:text-slate-800 align-middle"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => void onDeleteApplication(app.id)}
                          aria-label={`Remove ${app.jobTitle} from tracker`}
                          className="inline-flex items-center text-slate-400 hover:text-rose-600 align-middle cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
