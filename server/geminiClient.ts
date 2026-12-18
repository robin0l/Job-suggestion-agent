import { GoogleGenAI } from '@google/genai';

let cachedClient: GoogleGenAI | null = null;

export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in server environment secrets.');
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedClient;
}

export async function createInteractionWithFallback(params: {
  model: string;
  input: string;
  system_instruction?: string;
  tools?: Array<{ type: 'google_search' }>;
  store?: false;
  response_format?: {
    type: 'text';
    mime_type: 'application/json';
    schema: Record<string, unknown>;
  };
}) {
  const ai = getGeminiClient();
  try {
    return await ai.interactions.create({
      ...params,
      stream: false,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const isTransientLimit =
      msg.includes('429') ||
      msg.includes('503') ||
      msg.toLowerCase().includes('quota') ||
      msg.toLowerCase().includes('high demand');

    if (isTransientLimit && params.model === 'gemini-4-hydrogen') {
      return await ai.interactions.create({
        ...params,
        model: 'gemini-3.5-flash-lite',
        stream: false,
      });
    }
    throw err;
  }
}
