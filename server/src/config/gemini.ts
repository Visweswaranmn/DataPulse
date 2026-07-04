import { GoogleGenAI } from '@google/genai';

let geminiClient: GoogleGenAI | null = null;

export const getGemini = (): GoogleGenAI => {
  if (geminiClient) return geminiClient;

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('GEMINI_API_KEY is not defined in environment variables');

  geminiClient = new GoogleGenAI({ apiKey });
  return geminiClient;
};

export const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-2.0-flash';
export const GEMINI_MAX_OUTPUT_TOKENS = 2048;

export default getGemini;
