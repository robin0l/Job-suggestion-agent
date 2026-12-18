import type {
  ApplicationRecord,
  CandidateProfileData,
  JobMatchBreakdown,
  JobRecord,
  PriorityTier,
} from '../shared/types.ts';
import { getGeminiClient } from './geminiClient.ts';

export interface AnalyzedJobResult {
  overallScore: number;
  priorityCategory: Exclude<PriorityTier, 'Pending Analysis'>;
  breakdown: JobMatchBreakdown;
  whyMatches: string;
  whyApply: string;
  matchingSkills: string[];
  missingSkills: string[];
  interviewPrep: string;
  suggestedSalaryExpectation: string;
  potentialConcerns: string;
  seniorityAssessment: string;
  interviewDifficulty: string;
  analyzedAt: string;
}

export function getPriorityCategory(score: number): Exclude<PriorityTier, 'Pending Analysis'> {
  if (score >= 90) return 'Excellent Match';
  if (score >= 80) return 'High Priority';
  if (score >= 70) return 'Good Match';
  if (score >= 60) return 'Moderate Match';
  return 'Low Priority';
}

export function computeWeightedScore(
  breakdown: JobMatchBreakdown,
  weights: CandidateProfileData['matchingWeights'],
): number {
  const totalWeight =
    weights.technicalSkills +
    weights.relevantExperience +
    weights.responsibilities +
    weights.industryDomain +
    weights.experienceLevel +
    weights.locationCompensation;

  if (totalWeight <= 0) return 0;

  const weightedSum =
    breakdown.technicalSkills * weights.technicalSkills +
    breakdown.relevantExperience * weights.relevantExperience +
    breakdown.responsibilities * weights.responsibilities +
    breakdown.industryDomain * weights.industryDomain +
    breakdown.experienceLevel * weights.experienceLevel +
    breakdown.locationCompensation * weights.locationCompensation;

  return Math.max(0, Math.min(100, Math.round(weightedSum / totalWeight)));
}

export async function analyzeJobAgainstProfile(
  job: Pick<
    JobRecord,
    | 'title'
    | 'companyName'
    | 'location'
    | 'workArrangement'
    | 'experienceRequired'
    | 'requiredSkills'
    | 'description'
    | 'salaryDisclosed'
    | 'salaryMinLpa'
    | 'salaryMaxLpa'
    | 'sourcePlatform'
  >,
  profile: CandidateProfileData,
): Promise<AnalyzedJobResult> {
  const ai = getGeminiClient();

  const salaryText = job.salaryDisclosed
    ? `₹${job.salaryMinLpa ?? '?'}–${job.salaryMaxLpa ?? '?'} LPA`
    : 'Not disclosed';

  const prompt = `Evaluate this job opportunity strictly and honestly against the candidate profile. Do NOT inflate scores to make the job look attractive. If there are seniority mismatches (e.g., role asks for 6+ years when candidate has ${profile.experienceYears} years), missing core stack (e.g., Snowflake/Airflow/Spark not in candidate profile), or location/salary gaps, reflect them accurately in the sub-scores and potential concerns.

CANDIDATE PROFILE:
- Location: ${profile.location}
- Experience: ${profile.experienceYears} years
- Current CTC: ₹${profile.currentCtcLpa} LPA | Target CTC: ₹${profile.targetCtcMinLpa}–${profile.targetCtcMaxLpa} LPA
- Current Role: ${profile.currentRole}
- Previous Role: ${profile.previousRole}
- Summary: ${profile.summary}
- Previous Highlights: ${profile.previousHighlights.join('; ')}
- Current Highlights: ${profile.currentHighlights.join('; ')}
- Technical Skills: ${profile.technicalSkills.join(', ')}
- Career Interests: ${profile.careerInterests.join(', ')}
- Preferred Industries: ${profile.preferredIndustries.join(', ')}

JOB LISTING:
- Title: ${job.title}
- Company: ${job.companyName}
- Location: ${job.location} (${job.workArrangement})
- Experience Required: ${job.experienceRequired}
- Disclosed Salary: ${salaryText}
- Source: ${job.sourcePlatform}
- Listed Skills: ${job.requiredSkills.join(', ')}
- Description:
${job.description.slice(0, 6000)}

Score each of the 6 criteria from 0 to 100 independently:
1. technicalSkills (overlap between candidate's Excel/Power Query/SQL Server/Python/Pandas/Power BI/VBA/Selenium/BeautifulSoup/Gemini API and job requirements)
2. relevantExperience (overlap with e-commerce catalog/automotive/marketing/ROAS/GMV/ETL analytics)
3. responsibilities (day-to-day alignment)
4. industryDomain (e-commerce, automotive, consulting, BI, AI-enabled analytics)
5. experienceLevel (fit for ~${profile.experienceYears} years experience)
6. locationCompensation (Bengaluru/India-Remote fit and ₹${profile.targetCtcMinLpa}–${profile.targetCtcMaxLpa} LPA suitability; give neutral 65 if salary is undisclosed and location fits)`;

  const interaction = await ai.interactions.create({
    model: 'gemini-4-hydrogen',
    input: prompt,
    system_instruction:
      'You are an objective senior technical career analyst. Score rigorously without inflation. Keep explanations concise, concrete, and grounded strictly in the candidate profile and job description.',
    store: false,
    generation_config: { thinking_level: 'low' },
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          breakdown: {
            type: 'object',
            properties: {
              technicalSkills: { type: 'number' },
              relevantExperience: { type: 'number' },
              responsibilities: { type: 'number' },
              industryDomain: { type: 'number' },
              experienceLevel: { type: 'number' },
              locationCompensation: { type: 'number' },
            },
            required: [
              'technicalSkills',
              'relevantExperience',
              'responsibilities',
              'industryDomain',
              'experienceLevel',
              'locationCompensation',
            ],
          },
          whyMatches: { type: 'string' },
          whyApply: { type: 'string' },
          matchingSkills: { type: 'array', items: { type: 'string' } },
          missingSkills: { type: 'array', items: { type: 'string' } },
          interviewPrep: { type: 'string' },
          suggestedSalaryExpectation: { type: 'string' },
          potentialConcerns: { type: 'string' },
          seniorityAssessment: { type: 'string' },
          interviewDifficulty: { type: 'string' },
        },
        required: [
          'breakdown',
          'whyMatches',
          'whyApply',
          'matchingSkills',
          'missingSkills',
          'interviewPrep',
          'suggestedSalaryExpectation',
          'potentialConcerns',
          'seniorityAssessment',
          'interviewDifficulty',
        ],
      },
    },
  });

  const parsed = JSON.parse(interaction.output_text?.trim() || '{}') as Omit<
    AnalyzedJobResult,
    'overallScore' | 'priorityCategory' | 'analyzedAt'
  >;

  const clamp = (n: unknown) =>
    typeof n === 'number' && !Number.isNaN(n) ? Math.max(0, Math.min(100, Math.round(n))) : 50;

  const breakdown: JobMatchBreakdown = {
    technicalSkills: clamp(parsed.breakdown?.technicalSkills),
    relevantExperience: clamp(parsed.breakdown?.relevantExperience),
    responsibilities: clamp(parsed.breakdown?.responsibilities),
    industryDomain: clamp(parsed.breakdown?.industryDomain),
    experienceLevel: clamp(parsed.breakdown?.experienceLevel),
    locationCompensation: clamp(parsed.breakdown?.locationCompensation),
  };

  const overallScore = computeWeightedScore(breakdown, profile.matchingWeights);
  const priorityCategory = getPriorityCategory(overallScore);

  return {
    overallScore,
    priorityCategory,
    breakdown,
    whyMatches: (parsed.whyMatches || 'Evaluated against candidate profile.').slice(0, 1450),
    whyApply: (parsed.whyApply || 'Review responsibilities and apply if aligned with career targets.').slice(0, 1450),
    matchingSkills: (Array.isArray(parsed.matchingSkills) ? parsed.matchingSkills : []).slice(0, 25),
    missingSkills: (Array.isArray(parsed.missingSkills) ? parsed.missingSkills : []).slice(0, 25),
    interviewPrep: (parsed.interviewPrep || 'Focus on SQL queries, Python/Pandas transformations, and Power BI/Excel business metrics.').slice(0, 1950),
    suggestedSalaryExpectation: (parsed.suggestedSalaryExpectation || `₹${profile.targetCtcMinLpa}–${profile.targetCtcMaxLpa} LPA`).slice(0, 280),
    potentialConcerns: (parsed.potentialConcerns || 'Verify exact seniority expectations and compensation band during recruiter screen.').slice(0, 1450),
    seniorityAssessment: (parsed.seniorityAssessment || 'Mid-level analyst fit (~2.7+ yrs)').slice(0, 280),
    interviewDifficulty: (parsed.interviewDifficulty || 'Moderate').slice(0, 90),
    analyzedAt: new Date().toISOString(),
  };
}

export interface AssistantChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export async function runCareerAssistant(
  messages: AssistantChatMessage[],
  profile: CandidateProfileData,
  jobs: JobRecord[],
  applications: ApplicationRecord[],
): Promise<string> {
  const ai = getGeminiClient();

  const compactJobs = jobs.slice(0, 45).map((j) => ({
    id: j.id,
    title: j.title,
    company: j.companyName,
    location: j.location,
    workArrangement: j.workArrangement,
    experience: j.experienceRequired,
    salary: j.salaryDisclosed
      ? `₹${j.salaryMinLpa ?? '?'}–${j.salaryMaxLpa ?? '?'} LPA (${j.salarySource})`
      : 'Not disclosed',
    postedAt: j.postingDateStatus === 'verified' ? j.postedAt : 'Posting date unavailable',
    discoveredAt: j.discoveredAt,
    source: j.sourcePlatform,
    sourceUrl: j.sourceUrl,
    listingStatus: j.listingStatus,
    matchScore: j.matchScore,
    priorityTier: j.priorityTier,
    skills: j.requiredSkills.slice(0, 10),
    descriptionSnippet: j.description.slice(0, 350),
  }));

  const compactApps = applications.slice(0, 30).map((a) => ({
    jobTitle: a.jobTitle,
    companyName: a.companyName,
    status: a.status,
    appliedDate: a.appliedDate,
    interviewDate: a.interviewDate,
    followUpDate: a.followUpDate,
    salaryDiscussion: a.salaryDiscussion,
  }));

  const systemInstruction = `You are CareerRadar AI Assistant, a personal career intelligence advisor.
STRICT GROUNDING RULES:
1. You must ONLY cite job opportunities that exist in the STORED JOBS dataset below. NEVER invent, fabricate, or hallucinate job openings, salaries, companies, or recruiter emails.
2. If the user asks for something not currently in the stored jobs (e.g. "automotive data analyst openings" when none are stored yet), explicitly tell them what is or isn't in their current stored discoveries and suggest running a targeted scan.
3. Reference concrete details: Job Title, Company, Match Score, CTC (or "Not disclosed"), Posting Date, Source Platform, and direct Source URL.
4. Help draft tailored recruiter outreach messages, interview preparation questions grounded in actual job descriptions, 3-way job comparisons, and skill-gap action plans.
5. Current timestamp: ${new Date().toISOString()}.

CANDIDATE PROFILE:
${JSON.stringify({
  name: profile.fullName,
  location: profile.location,
  experienceYears: profile.experienceYears,
  currentCtcLpa: profile.currentCtcLpa,
  targetCtc: `${profile.targetCtcMinLpa}-${profile.targetCtcMaxLpa} LPA`,
  currentRole: profile.currentRole,
  previousRole: profile.previousRole,
  technicalSkills: profile.technicalSkills,
  careerInterests: profile.careerInterests,
})}

STORED JOBS (${compactJobs.length} total):
${JSON.stringify(compactJobs)}

TRACKED APPLICATIONS (${compactApps.length} total):
${JSON.stringify(compactApps)}`;

  const conversationTranscript = messages
    .slice(-10)
    .map((m) => `${m.role === 'user' ? 'Candidate' : 'Assistant'}: ${m.content}`)
    .join('\n\n');

  const interaction = await ai.interactions.create({
    model: 'gemini-4-hydrogen',
    input: conversationTranscript,
    system_instruction: systemInstruction,
    store: false,
  });

  return interaction.output_text?.trim() || 'I could not generate a response right now. Please try again.';
}
