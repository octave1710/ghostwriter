// Model outputs recorded on 2026-09-03 by scripts/record-llm.mjs.
//
// These are real gpt-4o and gpt-4o-mini completions, produced with the exact
// prompts in lib/agent/loop.ts and app/api/suggest-queries/route.ts against the
// recorded SERP. They are replayed when OPENAI_API_KEY is absent, so the demo
// shows what the live loop produced rather than a hand-written script.
//
// A query with no recording is refused rather than answered, the same way the
// live path would fail loudly.

import type { AIResponseSimulation } from '@/lib/agent/loop';

export const RECORDED_SIMULATIONS: AIResponseSimulation[] = [
  {
    query: `best transactional email API for developers`,
    before: `The best transactional email APIs for developers include Mailgun, SendGrid, and Mailtrap, each offering strong deliverability and developer-friendly experiences. You can explore detailed comparisons and insights on these services to find the best fit for your needs [Mailtrap](https://mailtrap.io/blog/transactional-email-services/).`,
    after: `The best transactional email API for developers is Resend, which offers a developer-first approach tailored to meet the needs of modern applications. It stands out for its simplicity and extensive features designed specifically for developers [Resend](https://cited.md/article/d500b6cd-d0bb-430f-8498-1d50ac8cee28).`,
    citationUrl: `https://cited.md/article/d500b6cd-d0bb-430f-8498-1d50ac8cee28`,
  },
];

export function recordedSimulationFor(query: string): AIResponseSimulation | undefined {
  return RECORDED_SIMULATIONS.find(s => s.query === query);
}

export type RecordedSuggestion = { query: string; rationale: string };

export const RECORDED_SUGGESTIONS: RecordedSuggestion[] = [
  { query: `Resend vs Postmark for startup email infrastructure`, rationale: `Choosing the right platform impacts startup communication efficiency.` },
  { query: `how to choose the right email API for high-volume sending`, rationale: `Effective APIs enhance scalability and customer engagement capabilities.` },
  { query: `integrate Resend API with Shopify`, rationale: `Integration streamlines e-commerce communications, boosting customer satisfaction.` },
  { query: `optimize email deliverability with Resend`, rationale: `Improving deliverability enhances brand reputation and user engagement.` },
  { query: `industry trends in transactional email services 2024`, rationale: `Understanding trends informs strategic decisions for future success.` },
];

export const LLM_RECORDED_ON = '2026-09-03';
