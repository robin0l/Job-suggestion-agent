import { Compass, ShieldCheck, Briefcase, Cpu } from 'lucide-react';

interface AuthGateProps {
  onSignIn: () => Promise<void>;
  isSigningIn: boolean;
  error: string | null;
}

export function AuthGate({ onSignIn, isSigningIn, error }: AuthGateProps) {
  return (
    <div className="min-h-screen bg-[#0B1324] text-slate-100 flex flex-col justify-between p-6 lg:p-12">
      <header className="max-w-5xl w-full mx-auto flex items-center justify-between gap-8 border-b border-slate-800/80 pb-5">
        <span className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0">
          CareerRadar AI
        </span>
        <span className="text-xs text-slate-400 whitespace-nowrap shrink-0">
          Bengaluru Analytics Intelligence
        </span>
      </header>

      <main className="max-w-5xl w-full mx-auto my-12 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
        <div className="lg:col-span-7 space-y-6">
          <p className="text-xs font-medium tracking-wider uppercase text-teal-400">
            Personal Job Intelligence Platform
          </p>
          <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold text-white leading-tight text-balance">
            Morning job discovery, AI compatibility scoring, and pipeline tracking.
          </h1>
          <p className="text-base text-slate-300 leading-relaxed max-w-2xl">
            Continuously scan legitimate public career feeds and indexed job boards for Bengaluru and remote India data analytics roles, benchmark every opportunity against your profile, and manage your application funnel in one place.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-4 border-t border-slate-800">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-teal-400 text-sm font-semibold">
                <Compass className="w-4 h-4 shrink-0" />
                <span>Verified Sources</span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Greenhouse & Lever ATS feeds, Remotive API, and grounded public portal indexing.
              </p>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-teal-400 text-sm font-semibold">
                <Cpu className="w-4 h-4 shrink-0" />
                <span>Weighted Scoring</span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                6-factor compatibility rubric tailored to SQL, Python, Power BI, and e-commerce analytics.
              </p>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-teal-400 text-sm font-semibold">
                <Briefcase className="w-4 h-4 shrink-0" />
                <span>Zero Fabrication</span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Transparent posting dates, undisclosed salary clarity, and verified source URLs only.
              </p>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="bg-white text-slate-900 rounded-xl border border-slate-200 p-8 space-y-6">
            <div className="space-y-2">
              <h2 className="font-display text-xl font-bold text-slate-900">
                Sign in to your workspace
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Your candidate profile, discovered roles, AI evaluations, and application pipeline are persisted privately in Cloud Firestore.
              </p>
            </div>

            {error && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-700">
                {error}
              </div>
            )}

            <button
              type="button"
              onClick={() => void onSignIn()}
              disabled={isSigningIn}
              className="w-full py-3 px-4 bg-[#0B1324] hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors flex items-center justify-center gap-2.5 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4 text-teal-400" />
              <span>{isSigningIn ? 'Signing in...' : 'Continue with Google'}</span>
            </button>

            <p className="text-xs text-slate-500 leading-relaxed">
              Pre-configured with your default Bengaluru Analytics profile (2.7+ yrs · Current ₹4.8 LPA · Target ₹7–9 LPA), editable anytime.
            </p>
          </div>
        </div>
      </main>

      <footer className="max-w-5xl w-full mx-auto border-t border-slate-800/80 pt-5 text-xs text-slate-500 flex flex-wrap items-center justify-between gap-4">
        <span>CareerRadar AI</span>
        <span>Private single-user workspace · Firestore-backed</span>
      </footer>
    </div>
  );
}
