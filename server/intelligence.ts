import { buildLinkedInSearchLinks } from '../shared/types.ts';
import { getGeminiClient } from './geminiClient.ts';

export interface CompanyAndRecruiterIntelligence {
  company: {
    name: string;
    industry: string;
    website: string;
    linkedinUrl: string;
    careersUrl: string;
    bengaluruOffice: string;
    companySize: string;
    overview: string;
    productsAndServices: string;
    analyticsOperations: string;
    verifiedSourceUrl: string;
  };
  recruiter: {
    recruiterName: string;
    designation: string;
    linkedinUrl: string;
    publicEmail: string;
    sourceUrl: string;
    verificationStatus: 'verified_public' | 'search_link_only' | 'unavailable';
    notes: string;
    linkedinSearchLinks: Array<{
      label: string;
      url: string;
    }>;
  };
}

export async function lookupCompanyAndRecruiterIntelligence(
  companyName: string,
  jobTitle: string,
  sourceUrl: string,
): Promise<CompanyAndRecruiterIntelligence> {
  const ai = getGeminiClient();
  const searchLinks = buildLinkedInSearchLinks(companyName, jobTitle);

  const prompt = `Research public information about the company "${companyName}" (especially its Bengaluru / India presence, official website, LinkedIn company page, careers page, industry, company size, products/services, and data/analytics operations) and check if any official public recruiter or hiring manager is explicitly associated with the job "${jobTitle}" (${sourceUrl}).

STRICT ANTI-FABRICATION RULES:
1. NEVER invent or guess personal email addresses, phone numbers, recruiter names, or personal LinkedIn profile URLs.
2. Only include recruiterName / recruiter linkedinUrl / publicEmail if explicitly present in verified public search results or the official job posting. Otherwise leave them as "" (empty string) and explain in notes that direct recruiter details were not publicly disclosed.
3. Only include URLs (website, linkedinUrl, careersUrl, verifiedSourceUrl) that come from real search results or official company domains.`;

  const interaction = await ai.interactions.create({
    model: 'gemini-4-hydrogen',
    input: prompt,
    tools: [{ type: 'google_search' }],
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          industry: { type: 'string' },
          website: { type: 'string' },
          linkedinUrl: { type: 'string' },
          careersUrl: { type: 'string' },
          bengaluruOffice: { type: 'string' },
          companySize: { type: 'string' },
          overview: { type: 'string' },
          productsAndServices: { type: 'string' },
          analyticsOperations: { type: 'string' },
          verifiedSourceUrl: { type: 'string' },
          recruiterName: { type: 'string' },
          recruiterDesignation: { type: 'string' },
          recruiterLinkedinUrl: { type: 'string' },
          publicBusinessEmail: { type: 'string' },
          recruiterSourceUrl: { type: 'string' },
          recruiterFound: { type: 'boolean' },
          recruiterNotes: { type: 'string' },
        },
        required: [
          'industry',
          'website',
          'linkedinUrl',
          'careersUrl',
          'bengaluruOffice',
          'companySize',
          'overview',
          'productsAndServices',
          'analyticsOperations',
          'verifiedSourceUrl',
          'recruiterName',
          'recruiterDesignation',
          'recruiterLinkedinUrl',
          'publicBusinessEmail',
          'recruiterSourceUrl',
          'recruiterFound',
          'recruiterNotes',
        ],
      },
    },
  });

  const citations: string[] = [];
  for (const step of interaction.steps ?? []) {
    if (step.type === 'model_output') {
      for (const block of step.content ?? []) {
        if (block.type === 'text') {
          for (const ann of block.annotations ?? []) {
            if (ann.type === 'url_citation' && ann.url) {
              citations.push(ann.url);
            }
          }
        }
      }
    }
  }

  const parsed = JSON.parse(interaction.output_text?.trim() || '{}') as {
    industry?: string;
    website?: string;
    linkedinUrl?: string;
    careersUrl?: string;
    bengaluruOffice?: string;
    companySize?: string;
    overview?: string;
    productsAndServices?: string;
    analyticsOperations?: string;
    verifiedSourceUrl?: string;
    recruiterName?: string;
    recruiterDesignation?: string;
    recruiterLinkedinUrl?: string;
    publicBusinessEmail?: string;
    recruiterSourceUrl?: string;
    recruiterFound?: boolean;
    recruiterNotes?: string;
  };

  const safeUrl = (u?: string) => (u && u.startsWith('https://') ? u.slice(0, 500) : '');
  const companyLinkedInFallback = `https://www.linkedin.com/search/results/companies/?keywords=${encodeURIComponent(companyName)}`;

  const hasVerifiedRecruiter =
    Boolean(parsed.recruiterFound) &&
    Boolean(parsed.recruiterName?.trim()) &&
    Boolean(safeUrl(parsed.recruiterSourceUrl || sourceUrl));

  return {
    company: {
      name: companyName.slice(0, 180),
      industry: (parsed.industry || 'Not verified').slice(0, 160),
      website: safeUrl(parsed.website),
      linkedinUrl: safeUrl(parsed.linkedinUrl) || companyLinkedInFallback,
      careersUrl: safeUrl(parsed.careersUrl) || safeUrl(sourceUrl),
      bengaluruOffice: (parsed.bengaluruOffice || 'Bengaluru presence not confirmed in public records').slice(0, 300),
      companySize: (parsed.companySize || 'Not disclosed').slice(0, 100),
      overview: (parsed.overview || 'Company overview retrieved from public web index.').slice(0, 1950),
      productsAndServices: (parsed.productsAndServices || 'Details unavailable').slice(0, 1450),
      analyticsOperations: (parsed.analyticsOperations || 'Analytics team details not publicly detailed.').slice(0, 1450),
      verifiedSourceUrl: safeUrl(parsed.verifiedSourceUrl) || citations[0] || safeUrl(sourceUrl),
    },
    recruiter: {
      recruiterName: hasVerifiedRecruiter ? (parsed.recruiterName || '').trim().slice(0, 120) : '',
      designation: hasVerifiedRecruiter ? (parsed.recruiterDesignation || '').trim().slice(0, 160) : '',
      linkedinUrl: hasVerifiedRecruiter ? safeUrl(parsed.recruiterLinkedinUrl) : '',
      publicEmail: (parsed.publicBusinessEmail || '').includes('@')
        ? (parsed.publicBusinessEmail || '').trim().slice(0, 254)
        : '',
      sourceUrl: hasVerifiedRecruiter ? safeUrl(parsed.recruiterSourceUrl || sourceUrl) : '',
      verificationStatus: hasVerifiedRecruiter ? 'verified_public' : 'search_link_only',
      notes: (
        parsed.recruiterNotes ||
        'Direct recruiter contact was not publicly disclosed on this posting. Use the verified LinkedIn search links below to locate Talent Acquisition or Analytics hiring leads.'
      ).slice(0, 950),
      linkedinSearchLinks: searchLinks,
    },
  };
}
