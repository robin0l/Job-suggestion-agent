import { useState } from 'react';
import { Send, Sparkles } from 'lucide-react';
import type { ApplicationRecord, CandidateProfileData, JobRecord } from '../../shared/types';
import { queryCareerAssistant } from '../lib/apiClient';

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

interface CareerAssistantViewProps {
  profile: CandidateProfileData;
  jobs: JobRecord[];
  applications: ApplicationRecord[];
}

const STARTER_PROMPTS = [
  "Find today's best 10 opportunities.",
  'Show automotive or e-commerce data analyst openings.',
  'Find jobs offering more than ₹7 LPA.',
  'Which companies are best suited to my experience?',
  'Find companies hiring SQL and Python analysts.',
  'Which jobs should I apply for first?',
  'Compare my top three job opportunities.',
  'Draft a recruiter outreach message for my highest-scoring match.',
];

export function CareerAssistantView({
  profile,
  jobs,
  applications,
}: CareerAssistantViewProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'assistant',
      content: `Hello ${profile.fullName.split(' ')[0]}! I am grounded in your saved Bengaluru Analytics profile (${profile.experienceYears}+ yrs, target ₹${profile.targetCtcMinLpa}–${profile.targetCtcMaxLpa} LPA), your ${jobs.length} discovered job listings, and ${applications.length} tracked applications. Ask me to prioritize openings, compare roles, prepare interview questions, or draft recruiter outreach.`,
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    const nextMessages: ChatMessage[] = [...messages, { role: 'user', content: trimmed }];
    setMessages(nextMessages);
    setInput('');
    setLoading(true);
    setError(null);

    try {
      const res = await queryCareerAssistant({
        messages: nextMessages,
        profile,
        jobs,
        applications,
      });
      setMessages([...nextMessages, { role: 'assistant', content: res.reply }]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Assistant request failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">AI Career Assistant</h1>
        <p className="text-sm text-slate-600 mt-1">
          Powered by Gemini and grounded strictly in your stored jobs ({jobs.length}), candidate profile, and application pipeline—never inventing listings.
        </p>
      </div>

      {/* Prompt Starters */}
      <div className="flex flex-wrap gap-2">
        {STARTER_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            onClick={() => void sendMessage(prompt)}
            disabled={loading}
            className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer disabled:opacity-60"
          >
            {prompt}
          </button>
        ))}
      </div>

      {/* Chat Thread */}
      <div className="bg-white border border-slate-200 rounded-xl flex flex-col h-[520px]">
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {messages.map((msg, idx) => (
            <div
              key={idx}
              className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-3xl rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                  msg.role === 'user'
                    ? 'bg-[#0B1324] text-white'
                    : 'bg-slate-50 border border-slate-200 text-slate-800'
                }`}
              >
                {msg.role === 'assistant' && (
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-teal-700 mb-1">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>CareerRadar Assistant</span>
                  </div>
                )}
                {msg.content}
              </div>
            </div>
          ))}

          {loading && (
            <div className="flex justify-start">
              <div className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-xs text-slate-500">
                Analyzing your stored opportunities...
              </div>
            </div>
          )}
        </div>

        {error && (
          <div className="mx-5 mb-2 p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-700">
            {error}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage(input);
          }}
          className="border-t border-slate-200 p-4 flex items-center gap-3"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about your stored jobs, skill gaps, interview prep, or recruiter messages..."
            className="flex-1 px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg text-slate-900"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#0B1324] hover:bg-slate-800 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
          >
            <Send className="w-4 h-4" />
            <span>Send</span>
          </button>
        </form>
      </div>
    </div>
  );
}
