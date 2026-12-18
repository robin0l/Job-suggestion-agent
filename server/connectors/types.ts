import type { DiscoveredJobPayload, SourceScanResult, WorkArrangement } from '../../shared/types.ts';

export interface DiscoveryQuery {
  roles: string[];
  locations: string[];
  keywords: string[];
}

export interface ConnectorOutput {
  jobs: DiscoveredJobPayload[];
  sourceResult: SourceScanResult;
}

export interface JobConnector {
  id: string;
  name: string;
  connectorType: string;
  discover: (query: DiscoveryQuery) => Promise<ConnectorOutput>;
}

export function buildDedupKey(companyName: string, title: string): string {
  const clean = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim()
      .replace(/\s+/g, '-');
  return `${clean(companyName)}::${clean(title)}`.slice(0, 240);
}

export function slugifyId(input: string): string {
  const slug = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 100);
  return slug || 'unknown_entity';
}

export function stripHtml(html: string): string {
  return html
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

const KNOWN_SKILLS = [
  'SQL',
  'SQL Server',
  'PostgreSQL',
  'MySQL',
  'Python',
  'Pandas',
  'NumPy',
  'Excel',
  'Advanced Excel',
  'VBA',
  'Power Query',
  'Power BI',
  'Tableau',
  'Looker',
  'ETL',
  'Google Analytics',
  'GA4',
  'Google Ads',
  'Performance Max',
  'ROAS',
  'GMV',
  'Selenium',
  'BeautifulSoup',
  'Web Scraping',
  'Data Cleaning',
  'Data Automation',
  'Gemini API',
  'LLM',
  'AI',
  'Airflow',
  'dbt',
  'Snowflake',
  'BigQuery',
  'Spark',
  'A/B Testing',
  'Statistics',
  'R',
  'DAX',
  'Marketplace Analytics',
  'Amazon',
  'eBay',
  'Automotive Data',
  'OEM Mapping',
];

export function extractSkillsFromText(text: string): string[] {
  const found: string[] = [];
  const lower = text.toLowerCase();
  for (const skill of KNOWN_SKILLS) {
    const escaped = skill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`(^|[^a-z0-9])${escaped.toLowerCase()}([^a-z0-9]|$)`);
    if (regex.test(lower) && !found.includes(skill)) {
      found.push(skill);
    }
    if (found.length >= 16) break;
  }
  return found;
}

export function inferWorkArrangement(location: string, text: string): WorkArrangement {
  const combined = `${location} ${text}`.toLowerCase();
  if (combined.includes('hybrid')) return 'Hybrid';
  if (combined.includes('remote') || combined.includes('work from home') || combined.includes('wfh')) {
    return 'Remote';
  }
  if (combined.includes('onsite') || combined.includes('on-site') || combined.includes('in-office')) {
    return 'Onsite';
  }
  return 'Not specified';
}

export function isAnalyticsRelevant(title: string, description: string): boolean {
  const t = title.toLowerCase();
  const titleSignals = [
    'data analyst',
    'analytics',
    'business intelligence',
    'bi analyst',
    'etl',
    'product data',
    'marketing analyst',
    'data automation',
    'insight',
    'reporting analyst',
    'decision scientist',
    'growth analyst',
    'catalog',
    'ecommerce analyst',
    'e-commerce analyst',
    'mis analyst',
    'operations analyst',
    'automotive data',
  ];
  if (titleSignals.some((sig) => t.includes(sig))) return true;
  if ((t.includes('analyst') || t.includes('bi ') || t.includes('data ')) && description.length > 50) {
    const d = description.toLowerCase();
    return (
      d.includes('sql') ||
      d.includes('python') ||
      d.includes('power bi') ||
      d.includes('excel') ||
      d.includes('etl') ||
      d.includes('analytics')
    );
  }
  return false;
}

export function isIndiaOrRemoteRelevant(location: string, description: string): boolean {
  const loc = location.toLowerCase();
  if (
    loc.includes('bengaluru') ||
    loc.includes('bangalore') ||
    loc.includes('india') ||
    loc.includes('karnataka') ||
    loc.includes('mumbai') ||
    loc.includes('hyderabad') ||
    loc.includes('pune') ||
    loc.includes('gurugram') ||
    loc.includes('gurgaon') ||
    loc.includes('noida') ||
    loc.includes('chennai') ||
    loc.includes('delhi') ||
    loc.includes('remote') ||
    loc.includes('anywhere')
  ) {
    return true;
  }
  const desc = description.slice(0, 600).toLowerCase();
  return desc.includes('bengaluru') || desc.includes('bangalore') || desc.includes('india');
}

export function extractExperienceFromText(text: string): string {
  const match = text.match(/(\d+\s*[-–to]+\s*\d+\s*\+?\s*years?|\d+\+\s*years?)/i);
  return match ? match[0].trim() : 'Not specified';
}

export function extractSalaryInrFromText(text: string): {
  disclosed: boolean;
  minLpa?: number;
  maxLpa?: number;
  source: string;
} {
  const lpaRange = text.match(/(\d+(?:\.\d+)?)\s*[-–to]+\s*(\d+(?:\.\d+)?)\s*(?:lpa|lakhs?|lac)/i);
  if (lpaRange) {
    const min = Number.parseFloat(lpaRange[1]);
    const max = Number.parseFloat(lpaRange[2]);
    if (!Number.isNaN(min) && !Number.isNaN(max) && max <= 200) {
      return {
        disclosed: true,
        minLpa: min,
        maxLpa: max,
        source: 'Disclosed in job description',
      };
    }
  }
  const singleLpa = text.match(/(?:up\s*to|ctc|salary)\s*(?:rs\.?|inr|₹)?\s*(\d+(?:\.\d+)?)\s*(?:lpa|lakhs?)/i);
  if (singleLpa) {
    const val = Number.parseFloat(singleLpa[1]);
    if (!Number.isNaN(val) && val <= 200) {
      return {
        disclosed: true,
        minLpa: val,
        maxLpa: val,
        source: 'Disclosed in job description',
      };
    }
  }
  return {
    disclosed: false,
    source: 'Not disclosed',
  };
}
