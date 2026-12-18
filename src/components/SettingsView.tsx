import { useState } from 'react';
import { Bell, CheckCircle2, Clock, Database, Radar, Save } from 'lucide-react';
import type {
  JobRecord,
  JobSourceRecord,
  ScanHistoryRecord,
  SchedulerStatus,
} from '../../shared/types';
import { dispatchNotificationWebhook } from '../lib/apiClient';
import { formatDisplayDateTime } from '../lib/dateUtils';
import type { UserPreferencesDoc } from '../lib/firestoreStore';

interface SettingsViewProps {
  userPrefs: UserPreferencesDoc;
  sources: JobSourceRecord[];
  scans: ScanHistoryRecord[];
  jobs: JobRecord[];
  scheduler: SchedulerStatus | null;
  integrations: {
    geminiConfigured: boolean;
    googleCseConfigured: boolean;
    adzunaConfigured: boolean;
    notificationWebhookConfigured: boolean;
  } | null;
  onSaveSettings: (settings: Pick<
    UserPreferencesDoc,
    'displayName' | 'emailNotificationsEnabled' | 'notificationEmail' | 'scanIntervalHours'
  >) => Promise<void>;
  onScanNow: () => void;
  isScanning: boolean;
}

export function SettingsView({
  userPrefs,
  sources,
  scans,
  jobs,
  scheduler,
  integrations,
  onSaveSettings,
  onScanNow,
  isScanning,
}: SettingsViewProps) {
  const [displayName, setDisplayName] = useState(userPrefs.displayName);
  const [emailEnabled, setEmailEnabled] = useState(userPrefs.emailNotificationsEnabled);
  const [notifEmail, setNotifEmail] = useState(userPrefs.notificationEmail || userPrefs.email);
  const [intervalHours, setIntervalHours] = useState(userPrefs.scanIntervalHours || 4);
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [testingNotif, setTestingNotif] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    setStatusMessage(null);
    try {
      await onSaveSettings({
        displayName,
        emailNotificationsEnabled: emailEnabled,
        notificationEmail: notifEmail,
        scanIntervalHours: intervalHours,
      });
      setStatusMessage('Settings saved to Firestore.');
    } finally {
      setSaving(false);
    }
  };

  const handleTestNotification = async () => {
    setTestingNotif(true);
    setStatusMessage(null);
    try {
      const topMatches = jobs
        .filter((j) => j.matchScore >= 80)
        .slice(0, 5)
        .map((j) => ({
          title: j.title,
          companyName: j.companyName,
          matchScore: j.matchScore,
          sourceUrl: j.sourceUrl,
        }));
      const res = await dispatchNotificationWebhook({
        recipientEmail: notifEmail || userPrefs.email,
        subject: 'CareerRadar AI — Excellent Match Alert',
        matches: topMatches,
      });
      setStatusMessage(
        res.sent
          ? 'Notification webhook dispatched successfully.'
          : res.reason || res.error || 'External webhook not configured.',
      );
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Notification dispatch failed.');
    } finally {
      setTestingNotif(false);
    }
  };

  return (
    <div className="space-y-8 max-w-5xl">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">
          Settings & Source Coverage
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Transparent connector coverage, backend scheduler cadence, and optional notification preferences.
        </p>
      </div>

      {/* Scheduler & Preferences */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div className="space-y-1">
            <h2 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
              <Clock className="w-4 h-4 text-teal-600" />
              <span>Discovery Scheduler & Notifications</span>
            </h2>
            <p className="text-xs text-slate-500">
              Last server scan: {formatDisplayDateTime(scheduler?.lastScanAt)} · Next scheduled scan:{' '}
              {formatDisplayDateTime(scheduler?.nextScheduledScanAt)}
            </p>
          </div>
          <button
            type="button"
            onClick={onScanNow}
            disabled={isScanning}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-[#0B1324] hover:bg-slate-800 rounded-lg cursor-pointer disabled:opacity-60"
          >
            <Radar className="w-3.5 h-3.5 text-teal-400" />
            <span>{isScanning ? 'Scanning...' : 'Run Manual Scan'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="space-y-1 text-xs">
            <span className="font-medium text-slate-700">Account Display Name</span>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-900"
            />
          </label>

          <label className="space-y-1 text-xs">
            <span className="font-medium text-slate-700">Automated Discovery Interval</span>
            <select
              value={intervalHours}
              onChange={(e) => setIntervalHours(Number(e.target.value))}
              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-900"
            >
              <option value={4}>Every 4 hours</option>
              <option value={5}>Every 5 hours</option>
              <option value={6}>Every 6 hours</option>
            </select>
          </label>
        </div>

        <div className="pt-2 space-y-3 border-t border-slate-100">
          <label className="inline-flex items-center gap-2.5 text-sm text-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={emailEnabled}
              onChange={(e) => setEmailEnabled(e.target.checked)}
              className="rounded border-slate-300"
            />
            <span>Enable optional external alerts for Excellent Matches (90+)</span>
          </label>

          <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-end">
            <label className="flex-1 w-full space-y-1 text-xs">
              <span className="font-medium text-slate-700">Alert Email Address</span>
              <input
                type="email"
                value={notifEmail}
                onChange={(e) => setNotifEmail(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-900"
              />
            </label>

            <button
              type="button"
              onClick={() => void handleTestNotification()}
              disabled={testingNotif}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
            >
              <Bell className="w-3.5 h-3.5" />
              <span>{testingNotif ? 'Checking...' : 'Test Alert Webhook'}</span>
            </button>
          </div>
          <p className="text-xs text-slate-500">
            Webhook Status:{' '}
            {integrations?.notificationWebhookConfigured
              ? 'NOTIFICATION_WEBHOOK_URL configured on server.'
              : 'Optional NOTIFICATION_WEBHOOK_URL not set in server Secrets — in-app Morning Briefing notifications remain active.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={saving}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saving...' : 'Save Settings'}</span>
          </button>

          {statusMessage && (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-800">
              <CheckCircle2 className="w-4 h-4" />
              <span>{statusMessage}</span>
            </span>
          )}
        </div>
      </section>

      {/* Modular Source Connector Coverage */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="space-y-1">
          <h2 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
            <Database className="w-4 h-4 text-blue-700" />
            <span>Job Source Connector Coverage</span>
          </h2>
          <p className="text-xs text-slate-600">
            CareerRadar AI strictly uses legitimate public APIs, official ATS JSON feeds, and grounded search indexes. No logins, CAPTCHAs, or terms of service are bypassed. Optional search credentials (`GOOGLE_CSE_API_KEY`, `GOOGLE_CSE_CX`, `ADZUNA_APP_ID`, `ADZUNA_APP_KEY`) can be added in your server Secrets panel.
          </p>
        </div>

        <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
          {sources.map((src) => (
            <div key={src.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="space-y-1">
                <div className="font-semibold text-slate-900 text-sm">{src.name}</div>
                <p className="text-slate-600">{src.coverageNote}</p>
                {src.lastError && <p className="text-rose-700">Last error: {src.lastError}</p>}
              </div>
              <div className="text-left sm:text-right shrink-0 space-y-0.5">
                <div className="font-semibold text-slate-800 capitalize">
                  {src.status.replace('_', ' ')}
                </div>
                <div className="font-mono-num text-slate-500">
                  {src.jobsFoundCount} found · Checked {formatDisplayDateTime(src.lastCheckedAt)}
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Scan Audit History */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h2 className="font-display text-base font-bold text-slate-900">Recent Scan History</h2>
        {scans.length === 0 ? (
          <p className="text-xs text-slate-500">No discovery scans recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-4">Completed</th>
                  <th className="py-2 pr-4">Trigger</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 pr-4">Found</th>
                  <th className="py-2 pr-4">New Added</th>
                  <th className="py-2 pr-4">Duplicates Skipped</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {scans.map((sc) => (
                  <tr key={sc.id}>
                    <td className="py-2.5 pr-4 font-mono-num text-slate-700">
                      {formatDisplayDateTime(sc.completedAt)}
                    </td>
                    <td className="py-2.5 pr-4 capitalize text-slate-700">{sc.triggerType}</td>
                    <td className="py-2.5 pr-4 capitalize font-medium text-slate-900">{sc.status}</td>
                    <td className="py-2.5 pr-4 font-mono-num">{sc.jobsDiscovered}</td>
                    <td className="py-2.5 pr-4 font-mono-num text-teal-700 font-semibold">
                      +{sc.newJobsAdded}
                    </td>
                    <td className="py-2.5 pr-4 font-mono-num text-slate-500">
                      {sc.duplicatesSkipped}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
