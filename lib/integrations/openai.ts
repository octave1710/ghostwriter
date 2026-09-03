import OpenAI from 'openai';
import { serviceModes } from '@/lib/mode';

// The client is built on first use, never at import time. Constructing it with
// no key throws inside the SDK, and because that happened while the module
// graph was loading, /api/deploy-agent answered a 500 with an empty body: no
// route handler had run yet, so its own try/catch never saw anything.
let _client: OpenAI | null = null;

export function getOpenAI(): OpenAI {
  if (!_client) {
    _client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  }
  return _client;
}

export function hasOpenAI(): boolean {
  return serviceModes.openai === 'live';
}

export const MODELS = {
  planner: 'gpt-4o-mini',
  gapReasoning: 'gpt-4o',
} as const;
