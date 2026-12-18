import { useState } from 'react';
import { CheckCircle2, Save } from 'lucide-react';
import type { CandidateProfileData } from '../../shared/types';

interface CandidateProfileViewProps {
  profile: CandidateProfileData;
  onSaveProfile: (updated: CandidateProfileData) => Promise<void>;
  onSaveWeights: (weights: CandidateProfileData['matchingWeights']) => Promise<void>;
}

export function CandidateProfileView({
  profile,
  onSaveProfile,
  onSaveWeights,
}: CandidateProfileViewProps) {
  const [draft, setDraft] = useState<CandidateProfileData>(profile);
  const [skillsText, setSkillsText] = useState(profile.technicalSkills.join(', '));
  const [interestsText, setInterestsText] = useState(profile.careerInterests.join(', '));
  const [prevText, setPrevText] = useState(profile.previousHighlights.join('\n'));
  const [currText, setCurrText] = useState(profile.currentHighlights.join('\n'));
  const [industriesText, setIndustriesText] = useState(profile.preferredIndustries.join(', '));
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingWeights, setSavingWeights] = useState(false);
  const [avatarError, setAvatarError] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const weights = draft.matchingWeights;
  const totalWeight =
    weights.technicalSkills +
    weights.relevantExperience +
    weights.responsibilities +
    weights.industryDomain +
    weights.experienceLevel +
    weights.locationCompensation;

  const parseList = (text: string, sep: RegExp, max: number) =>
    text
      .split(sep)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, max);

  const handleProfileSave = async () => {
    setSavingProfile(true);
    setFeedback(null);
    try {
      const next: CandidateProfileData = {
        ...draft,
        technicalSkills: parseList(skillsText, /,|\n/, 40),
        careerInterests: parseList(interestsText, /,|\n/, 30),
        previousHighlights: parseList(prevText, /\n/, 25),
        currentHighlights: parseList(currText, /\n/, 25),
        preferredIndustries: parseList(industriesText, /,|\n/, 20),
      };
      setDraft(next);
      await onSaveProfile(next);
      setFeedback('Candidate profile saved to Firestore.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleWeightsSave = async () => {
    setSavingWeights(true);
    setFeedback(null);
    try {
      await onSaveWeights(draft.matchingWeights);
      setFeedback('AI matching weights saved.');
    } finally {
      setSavingWeights(false);
    }
  };

  const weightFields: Array<{
    key: keyof CandidateProfileData['matchingWeights'];
    label: string;
  }> = [
    { key: 'technicalSkills', label: 'Technical Skills Match' },
    { key: 'relevantExperience', label: 'Relevant Work Experience' },
    { key: 'responsibilities', label: 'Job Responsibilities Match' },
    { key: 'industryDomain', label: 'Industry / Domain Experience' },
    { key: 'experienceLevel', label: 'Experience-Level Match' },
    { key: 'locationCompensation', label: 'Location & Compensation Match' },
  ];

  return (
    <div className="space-y-8 max-w-5xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-xl overflow-hidden border border-slate-200 bg-slate-800 shrink-0 flex items-center justify-center">
            {!avatarError ? (
              <img
                src="/src/assets/images/candidate_avatar_1797582867076.jpg"
                alt={draft.fullName}
                referrerPolicy="no-referrer"
                onError={() => setAvatarError(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="font-display text-lg font-bold text-white">
                {draft.fullName
                  .split(' ')
                  .map((p) => p[0])
                  .join('')
                  .slice(0, 2)
                  .toUpperCase()}
              </span>
            )}
          </div>
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900">Candidate Profile</h1>
            <p className="text-sm text-slate-600">
              Your profile and matching weights directly govern Gemini&apos;s compatibility scoring across all jobs.
            </p>
          </div>
        </div>

        {feedback && (
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 px-3 py-2 rounded-lg">
            <CheckCircle2 className="w-4 h-4" />
            <span>{feedback}</span>
          </div>
        )}
      </div>

      {/* Core Profile Form */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
        <h2 className="font-display text-base font-bold text-slate-900">
          Professional Summary & Targets
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <label className="space-y-1 text-xs">
            <span className="font-medium text-slate-700">Full Name</span>
            <input
              type="text"
              value={draft.fullName}
              onChange={(e) => setDraft({ ...draft, fullName: e.target.value })}
              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-900"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="font-medium text-slate-700">Location</span>
            <input
              type="text"
              value={draft.location}
              onChange={(e) => setDraft({ ...draft, location: e.target.value })}
              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-900"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="font-medium text-slate-700">Experience (Years)</span>
            <input
              type="number"
              step="0.1"
              value={draft.experienceYears}
              onChange={(e) =>
                setDraft({ ...draft, experienceYears: Number(e.target.value) || 0 })
              }
              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm font-mono-num text-slate-900"
            />
          </label>

          <label className="space-y-1 text-xs">
            <span className="font-medium text-slate-700">Current CTC (₹ LPA)</span>
            <input
              type="number"
              step="0.1"
              value={draft.currentCtcLpa}
              onChange={(e) =>
                setDraft({ ...draft, currentCtcLpa: Number(e.target.value) || 0 })
              }
              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm font-mono-num text-slate-900"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="font-medium text-slate-700">Target CTC Min (₹ LPA)</span>
            <input
              type="number"
              step="0.5"
              value={draft.targetCtcMinLpa}
              onChange={(e) =>
                setDraft({ ...draft, targetCtcMinLpa: Number(e.target.value) || 0 })
              }
              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm font-mono-num text-slate-900"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="font-medium text-slate-700">Target CTC Max (₹ LPA)</span>
            <input
              type="number"
              step="0.5"
              value={draft.targetCtcMaxLpa}
              onChange={(e) =>
                setDraft({ ...draft, targetCtcMaxLpa: Number(e.target.value) || 0 })
              }
              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm font-mono-num text-slate-900"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="space-y-1 text-xs">
            <span className="font-medium text-slate-700">Current Role</span>
            <input
              type="text"
              value={draft.currentRole}
              onChange={(e) => setDraft({ ...draft, currentRole: e.target.value })}
              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-900"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="font-medium text-slate-700">Previous Role</span>
            <input
              type="text"
              value={draft.previousRole}
              onChange={(e) => setDraft({ ...draft, previousRole: e.target.value })}
              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-900"
            />
          </label>
        </div>

        <label className="block space-y-1 text-xs">
          <span className="font-medium text-slate-700">Profile Summary</span>
          <textarea
            rows={3}
            value={draft.summary}
            onChange={(e) => setDraft({ ...draft, summary: e.target.value })}
            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-900"
          />
        </label>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="space-y-1 text-xs">
            <span className="font-medium text-slate-700">
              Current Employment Experience (one per line)
            </span>
            <textarea
              rows={6}
              value={currText}
              onChange={(e) => setCurrText(e.target.value)}
              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-900"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="font-medium text-slate-700">
              Previous Employment Experience (one per line)
            </span>
            <textarea
              rows={6}
              value={prevText}
              onChange={(e) => setPrevText(e.target.value)}
              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-900"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <label className="space-y-1 text-xs">
            <span className="font-medium text-slate-700">Technical Skills (comma-separated)</span>
            <textarea
              rows={4}
              value={skillsText}
              onChange={(e) => setSkillsText(e.target.value)}
              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-900"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="font-medium text-slate-700">Target Roles (comma-separated)</span>
            <textarea
              rows={4}
              value={interestsText}
              onChange={(e) => setInterestsText(e.target.value)}
              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-900"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="font-medium text-slate-700">Preferred Industries</span>
            <textarea
              rows={4}
              value={industriesText}
              onChange={(e) => setIndustriesText(e.target.value)}
              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-900"
            />
          </label>
        </div>

        <button
          type="button"
          onClick={() => void handleProfileSave()}
          disabled={savingProfile}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#0B1324] hover:bg-slate-800 rounded-lg transition-colors cursor-pointer disabled:opacity-60"
        >
          <Save className="w-4 h-4" />
          <span>{savingProfile ? 'Saving Profile...' : 'Save Candidate Profile'}</span>
        </button>
      </section>

      {/* AI Matching Weights */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              AI Matching Criteria Weights
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Customize how CareerRadar AI computes the weighted 0–100 score. Recommended total: 100%.
            </p>
          </div>
          <span
            className={`font-mono-num text-sm font-bold ${
              totalWeight === 100 ? 'text-teal-700' : 'text-amber-700'
            }`}
          >
            Total: {totalWeight}%
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {weightFields.map((wf) => (
            <label key={wf.key} className="space-y-1.5 text-xs border border-slate-200 rounded-lg p-3.5">
              <div className="flex justify-between font-medium text-slate-700">
                <span>{wf.label}</span>
                <span className="font-mono-num font-bold text-slate-900">
                  {draft.matchingWeights[wf.key]}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={60}
                step={5}
                value={draft.matchingWeights[wf.key]}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    matchingWeights: {
                      ...draft.matchingWeights,
                      [wf.key]: Number(e.target.value),
                    },
                  })
                }
                className="w-full accent-teal-700"
              />
            </label>
          ))}
        </div>

        <button
          type="button"
          onClick={() => void handleWeightsSave()}
          disabled={savingWeights || totalWeight === 0}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors cursor-pointer disabled:opacity-60"
        >
          <Save className="w-4 h-4" />
          <span>{savingWeights ? 'Saving Weights...' : 'Save Matching Weights'}</span>
        </button>
      </section>
    </div>
  );
}
