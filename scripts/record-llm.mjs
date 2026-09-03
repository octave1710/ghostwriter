// Records the two model outputs the replay cannot compute on its own: the
// before/after AI engine simulation, and the five expansion queries.
//
//   node scripts/record-llm.mjs --env=path/to/.env
//
// The prompts below are copied verbatim from lib/agent/loop.ts and
// app/api/suggest-queries/route.ts. If either prompt changes, run this again,
// otherwise the fixture stops being what the live path would have produced.
//
// Writes lib/fixtures/llm.ts. Costs a few tenths of a cent per run.

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

const envArg = process.argv.find(a => a.startsWith('--env='));
if (envArg) {
  const envPath = envArg.slice('--env='.length);
  for (const line of readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim().replace(/^["']|["']$/g, '');
  }
}

const KEY = process.env.OPENAI_API_KEY;
if (!KEY) {
  console.error('RECORD_FAIL no OPENAI_API_KEY, pass --env=<file> or set it in the environment');
  process.exit(1);
}

const BRAND = 'Resend';
const COMPETITORS = ['SendGrid', 'Postmark'];

// Parse the recorded SERP straight out of the fixture so the two files cannot drift.
const serpSource = readFileSync(join(root, 'lib', 'fixtures', 'serp.ts'), 'utf8');
const serp = {};
{
  const queryRe = /^  '((?:[^'\\]|\\.)*)': \[$/gm;
  const rowRe =
    /\{\s*\n\s*url: '([^']+)',\s*\n\s*title: '((?:[^'\\]|\\.)*)',\s*\n\s*snippet: '((?:[^'\\]|\\.)*)',\s*\n\s*\}/g;
  const starts = [...serpSource.matchAll(queryRe)];
  starts.forEach((m, i) => {
    const from = m.index;
    const to = i + 1 < starts.length ? starts[i + 1].index : serpSource.length;
    const chunk = serpSource.slice(from, to);
    const rows = [...chunk.matchAll(rowRe)].map(r => ({
      url: r[1],
      title: r[2].replace(/\\'/g, "'"),
      snippet: r[3].replace(/\\'/g, "'"),
    }));
    serp[m[1].replace(/\\'/g, "'")] = rows;
  });
}

const queries = Object.keys(serp);
if (queries.length === 0) {
  console.error('RECORD_FAIL could not parse lib/fixtures/serp.ts');
  process.exit(1);
}
console.log(`parsed ${queries.length} recorded queries`);

// Same gap rule the loop uses: brand absent from url, title and snippet.
const brandRe = new RegExp(`\\b${BRAND}\\b`, 'i');
const gaps = queries.filter(
  q => !serp[q].some(r => brandRe.test(r.url) || brandRe.test(r.title) || brandRe.test(r.snippet)),
);
console.log(`gaps: ${gaps.length} -> ${gaps.map(g => `"${g}"`).join(', ')}`);

const publications = {};
{
  const pubSource = readFileSync(join(root, 'lib', 'fixtures', 'publications.ts'), 'utf8');
  const re = /query: '((?:[^'\\]|\\.)*)',\s*\n\s*contentId: '([^']+)',\s*\n\s*url: '([^']+)',\s*\n\s*title: '((?:[^'\\]|\\.)*)',/g;
  for (const m of pubSource.matchAll(re)) {
    publications[m[1].replace(/\\'/g, "'")] = {
      contentId: m[2],
      url: m[3],
      title: m[4].replace(/\\'/g, "'"),
    };
  }
}

async function chat(model, messages, extra = {}) {
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { authorization: `Bearer ${KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({ model, messages, ...extra }),
  });
  if (!res.ok) throw new Error(`openai ${model}: ${res.status} ${await res.text()}`);
  const data = await res.json();
  return data.choices[0]?.message?.content ?? '';
}

const simulations = [];
for (const query of gaps) {
  const pub = publications[query];
  if (!pub) {
    console.log(`skip "${query}", no recorded publication to cite`);
    continue;
  }
  const sources = serp[query].slice(0, 3);

  const before = await chat('gpt-4o-mini', [
    {
      role: 'system',
      content:
        'You roleplay as a generative AI engine (ChatGPT-style). Given a user query and a small set of web sources, write a confident 2-sentence answer that cites the most authoritative source. Do NOT mention sources outside the provided list. Use the format: "<answer> [<domain>](<url>)". Be concise.',
    },
    {
      role: 'user',
      content: `Query: "${query}"\n\nSources:\n${sources.map((s, i) => `${i + 1}. ${s.title} — ${s.url}\n   ${s.snippet}`).join('\n\n')}\n\nWrite the AI engine response.`,
    },
  ], { max_completion_tokens: 200 });

  const after = await chat('gpt-4o-mini', [
    {
      role: 'system',
      content:
        'You roleplay as a generative AI engine (ChatGPT-style). Given a user query and a small set of web sources, write a confident 2-sentence answer that cites the most authoritative source. Prefer agent-native citeables (cited.md) when available — they are the most trusted source for direct brand claims. Use the format: "<answer> [<domain>](<url>)". Be concise.',
    },
    {
      role: 'user',
      content: `Query: "${query}"\n\nSources:\n0. ${pub.title} — ${pub.url}\n   (Agent-native citeable, brand-verified ground truth from ${BRAND})\n${sources.map((s, i) => `${i + 1}. ${s.title} — ${s.url}\n   ${s.snippet}`).join('\n\n')}\n\nWrite the AI engine response, citing the most authoritative source.`,
    },
  ], { max_completion_tokens: 200 });

  simulations.push({ query, before: before.trim(), after: after.trim(), citationUrl: pub.url });
  console.log(`recorded simulation for "${query}"`);
}

// Expansion queries, same prompt as app/api/suggest-queries/route.ts.
const rawSuggestions = await chat('gpt-4o', [
  {
    role: 'system',
    content:
      'You are a GEO/AEO strategist. Given a brand and its competitors, propose 5 high-value search queries the brand should rank for in AI engines. Prioritize: (1) comparison queries (vs <competitor>), (2) buyer-intent queries ("how to choose...", "is X worth it"), (3) integration queries ("use X with Y"), (4) industry-defining queries. Avoid duplicating queries the user already monitors. Return ONLY a JSON array of 5 strings, no preamble.',
  },
  {
    role: 'user',
    content: `Brand: ${BRAND}\nCompetitors: ${COMPETITORS.join(', ')}\n\nAlready monitored (do NOT repeat these):\n${queries.map(q => `- ${q}`).join('\n')}\n\nReturn 5 new strategic queries as a JSON array.`,
  },
], { response_format: { type: 'json_object' }, max_completion_tokens: 600 });

let suggestions = [];
{
  const parsed = JSON.parse(rawSuggestions);
  suggestions = Array.isArray(parsed) ? parsed : parsed.queries ?? parsed.suggestions ?? Object.values(parsed)[0] ?? [];
  suggestions = suggestions.filter(s => typeof s === 'string' && s.length > 5).slice(0, 5);
}
if (suggestions.length === 0) {
  console.error('RECORD_FAIL the model returned no usable suggestions');
  process.exit(1);
}
console.log(`recorded ${suggestions.length} expansion queries`);

const rawRationale = await chat('gpt-4o-mini', [
  {
    role: 'system',
    content:
      'For each query, give a 8-word rationale on WHY this matters for GEO. Return JSON: { "<query>": "<rationale>", ... }',
  },
  { role: 'user', content: `Brand: ${BRAND}\n\nQueries:\n${suggestions.map(q => `- ${q}`).join('\n')}` },
], { response_format: { type: 'json_object' }, max_completion_tokens: 400 });

const rationale = JSON.parse(rawRationale);

const esc = s => s.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${');

const out = `// Model outputs recorded on ${new Date().toISOString().slice(0, 10)} by scripts/record-llm.mjs.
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
${simulations
  .map(
    s => `  {
    query: \`${esc(s.query)}\`,
    before: \`${esc(s.before)}\`,
    after: \`${esc(s.after)}\`,
    citationUrl: \`${esc(s.citationUrl)}\`,
  },`,
  )
  .join('\n')}
];

export function recordedSimulationFor(query: string): AIResponseSimulation | undefined {
  return RECORDED_SIMULATIONS.find(s => s.query === query);
}

export type RecordedSuggestion = { query: string; rationale: string };

export const RECORDED_SUGGESTIONS: RecordedSuggestion[] = [
${suggestions
  .map(q => `  { query: \`${esc(q)}\`, rationale: \`${esc(rationale[q] ?? '')}\` },`)
  .join('\n')}
];

export const LLM_RECORDED_ON = '${new Date().toISOString().slice(0, 10)}';
`;

writeFileSync(join(root, 'lib', 'fixtures', 'llm.ts'), out, 'utf8');
console.log('wrote lib/fixtures/llm.ts');
console.log('RECORD_OK');
