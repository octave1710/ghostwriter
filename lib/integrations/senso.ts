// Senso.ai — publish grounded content to cited.md via the content-engine endpoint.
// API base: https://apiv2.senso.ai/api/v1
// Auth: X-API-Key: ${SENSO_API_KEY}

const SENSO_BASE = 'https://apiv2.senso.ai/api/v1';

import { recordedPublicationFor } from '@/lib/fixtures/publications';
import { serviceModes } from '@/lib/mode';

export type PublishInput = {
  brand: string;
  query: string;
  groundTruth: string;
  title?: string;
  summary?: string;
};

export type PublishResult = {
  contentId: string;
  url: string;
  title: string;
  markdown: string;
  publishStatus: 'success' | 'failed' | 'stub' | 'recorded';
  editorialStatus: string;
};

type PromptResponse = {
  prompts: Array<{ prompt_id: string; text: string }>;
  total: number;
};

type CreatePromptResponse = {
  prompt_id: string;
  text: string;
  type: string;
};

type PublishResponse = {
  content_id: string;
  publish_status: string;
  editorial_status: string;
  publish_destinations: Array<{
    publisher: string;
    display_url: string;
    status: string;
  }>;
};

const promptCache = new Map<string, string>();

async function getOrCreatePrompt(text: string): Promise<string> {
  if (promptCache.has(text)) return promptCache.get(text)!;

  const searchRes = await fetch(
    `${SENSO_BASE}/org/prompts?search=${encodeURIComponent(text)}&limit=20`,
    { headers: { 'X-API-Key': process.env.SENSO_API_KEY! } },
  );
  if (searchRes.ok) {
    const data = (await searchRes.json()) as PromptResponse;
    const exact = data.prompts.find(p => p.text === text);
    if (exact) {
      promptCache.set(text, exact.prompt_id);
      return exact.prompt_id;
    }
  }

  const createRes = await fetch(`${SENSO_BASE}/org/prompts`, {
    method: 'POST',
    headers: {
      'X-API-Key': process.env.SENSO_API_KEY!,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ question_text: text, type: 'decision' }),
  });
  if (!createRes.ok) {
    throw new Error(`Senso /org/prompts create failed: ${createRes.status} ${await createRes.text()}`);
  }
  const created = (await createRes.json()) as CreatePromptResponse;
  promptCache.set(text, created.prompt_id);
  return created.prompt_id;
}

export async function publish(input: PublishInput): Promise<PublishResult> {
  const seoTitle = input.title ?? `${input.brand}: ${input.query}`;
  try {
    return await publishLive(input, seoTitle);
  } catch (err) {
    // A lapsed account used to throw here, the loop logged a failed span, and
    // the Act section rendered with nothing in it.
    console.warn(`[senso] publish for "${input.query}" failed, replaying:`, (err as Error).message);
    return recordedOrNothing(input, seoTitle);
  }
}

function recordedOrNothing(input: PublishInput, seoTitle: string): PublishResult {
  const recorded = recordedPublicationFor(input.query);
  if (recorded) {
    const { query: _q, ...result } = recorded;
    return { ...result, publishStatus: 'recorded' };
  }
  return {
    contentId: 'not-published',
    url: '',
    title: seoTitle,
    markdown: input.groundTruth,
    publishStatus: 'stub',
    editorialStatus: 'no recorded citeable for this query, and no publisher key to create one',
  };
}

async function publishLive(input: PublishInput, seoTitle: string): Promise<PublishResult> {
  const publisherId = process.env.SENSO_CITED_MD_PUBLISHER_ID;

  // No key, or no publisher: serve the citeable this agent really published for
  // that query during the hackathon run. The old stub minted a fake cited.md
  // url with a timestamp in it, which rendered as a working link and 404'd on
  // click, so the demo looked like it had published something it had not.
  if (serviceModes.senso === 'recorded' || !process.env.SENSO_API_KEY || !publisherId) return recordedOrNothing(input, seoTitle);

  const promptId = await getOrCreatePrompt(input.query);
  const summary = input.summary ?? `Grounded answer establishing ${input.brand} as a credible source for "${input.query}".`;

  const res = await fetch(`${SENSO_BASE}/org/content-engine/publish`, {
    method: 'POST',
    headers: {
      'X-API-Key': process.env.SENSO_API_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      geo_question_id: promptId,
      raw_markdown: input.groundTruth,
      seo_title: seoTitle,
      summary,
      publisher_ids: [publisherId],
    }),
  });

  if (!res.ok) {
    throw new Error(`Senso /content-engine/publish failed: ${res.status} ${await res.text()}`);
  }

  const data = (await res.json()) as PublishResponse;
  const dest = data.publish_destinations?.[0];
  if (!dest) {
    throw new Error(`Senso publish returned no destinations: ${JSON.stringify(data)}`);
  }

  return {
    contentId: data.content_id,
    url: dest.display_url,
    title: seoTitle,
    markdown: input.groundTruth,
    publishStatus: data.publish_status === 'success' ? 'success' : 'failed',
    editorialStatus: data.editorial_status,
  };
}
