// Nimble — query open web for brand citation signal.
// API ref: https://docs.nimbleway.com/api-reference/introduction
// Auth: Authorization: Bearer ${NIMBLE_API_KEY}
//
// With no key, or with a key the account no longer honours, the monitor replays
// the SERP recorded in lib/fixtures/serp.ts instead of returning an empty set.

import { RECORDED_SERP } from '@/lib/fixtures/serp';
import { serviceModes } from '@/lib/mode';

const NIMBLE_BASE = 'https://sdk.nimbleway.com/v1';

export type NimbleSearchResult = {
  url: string;
  title: string;
  snippet: string;
  content?: string;
};

export type MonitorResult = {
  query: string;
  results: NimbleSearchResult[];
  brandCited: boolean;
  competitorsCited: string[];
  topCitedSource: string | null; // hostname of the top result, useful for the demo card
  source: 'live' | 'recorded' | 'unavailable';
};

// One scoring function for both paths. The recorded run cannot claim a citation
// the sources do not carry, because it goes through the same code the live call
// does: only the rows differ.
function score(
  query: string,
  rows: NimbleSearchResult[],
  brand: string,
  competitors: string[],
  source: MonitorResult['source'],
): MonitorResult {
  const brandRe = new RegExp(`\\b${escapeRegex(brand)}\\b`, 'i');
  const brandCited = rows.some(r => brandRe.test(r.url) || brandRe.test(r.title) || brandRe.test(r.snippet));

  const competitorsCited = competitors.filter(c => {
    const re = new RegExp(`\\b${escapeRegex(c)}\\b`, 'i');
    return rows.some(r => re.test(r.url) || re.test(r.title) || re.test(r.snippet));
  });

  return {
    query,
    results: rows,
    brandCited,
    competitorsCited,
    topCitedSource: rows[0] ? safeHostname(rows[0].url) : null,
    source,
  };
}

export async function monitor(
  query: string,
  brand: string,
  competitors: string[],
): Promise<MonitorResult> {
  if (serviceModes.nimble === 'recorded') {
    const recorded = RECORDED_SERP[query];
    // A query nobody recorded is reported as unavailable rather than answered
    // with an empty result set that would read as "nobody cites you".
    if (!recorded) return { query, results: [], brandCited: false, competitorsCited: [], topCitedSource: null, source: 'unavailable' };
    return score(query, recorded, brand, competitors, 'recorded');
  }

  try {
    const res = await fetch(`${NIMBLE_BASE}/search`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${process.env.NIMBLE_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ query, limit: 10 }),
    });

    if (!res.ok) {
      console.warn(`[nimble] search "${query}" failed: ${res.status}, falling back to the recorded run`);
      return fallback(query, brand, competitors);
    }

    const data = (await res.json()) as { results: NimbleSearchResult[] };
    const top = (data.results ?? []).slice(0, 10);
    if (top.length === 0) return fallback(query, brand, competitors);

    return score(query, top, brand, competitors, 'live');
  } catch (err) {
    console.warn(`[nimble] monitor "${query}" exception:`, (err as Error).message);
    return fallback(query, brand, competitors);
  }
}

// A key that is present but no longer works is the failure that shipped: the
// account lapsed, every call came back empty, and the page reported zero
// citations as if it had measured them.
function fallback(query: string, brand: string, competitors: string[]): MonitorResult {
  const recorded = RECORDED_SERP[query];
  if (!recorded) return { query, results: [], brandCited: false, competitorsCited: [], topCitedSource: null, source: 'unavailable' };
  return score(query, recorded, brand, competitors, 'recorded');
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function safeHostname(url: string): string {
  try { return new URL(url).hostname.replace(/^www\./, ''); }
  catch { return url.slice(0, 40); }
}
