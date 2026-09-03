// Fills the empty snippet fields in lib/fixtures/serp.ts with the meta
// description each page actually serves. Run it again whenever a url is added.
//
//   node scripts/fill-snippets.mjs
//
// A page that blocks the fetch or carries no description keeps an empty
// snippet. Nothing is written by hand and nothing is guessed: an empty
// snippet is an honest "we could not read one", and the UI hides it.

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const SERP_FILE = join(here, '..', 'lib', 'fixtures', 'serp.ts');

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36';

function decodeEntities(s) {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&mdash;/g, ', ')
    .replace(/&ndash;/g, ', ')
    .replace(/&hellip;/g, '...')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
}

async function metaDescription(url) {
  try {
    const res = await fetch(url, {
      headers: { 'user-agent': UA, accept: 'text/html' },
      signal: AbortSignal.timeout(20000),
      redirect: 'follow',
    });
    if (!res.ok) return '';
    const html = await res.text();
    const patterns = [
      /<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i,
      /<meta[^>]+content=["']([^"']+)["'][^>]+name=["']description["']/i,
      /<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i,
    ];
    for (const re of patterns) {
      const m = html.match(re);
      if (m) {
        const text = decodeEntities(m[1]).replace(/\s+/g, ' ').trim();
        // An em dash never ships in Octave's copy, and these strings render on screen.
        return text.replace(/\s*[—–]\s*/g, ', ').slice(0, 260);
      }
    }
    return '';
  } catch {
    return '';
  }
}

const source = readFileSync(SERP_FILE, 'utf8');

// Pull every { url, title, snippet } block in file order.
const blockRe =
  /\{\s*url:\s*'([^']+)',\s*\n\s*title:\s*'((?:[^'\\]|\\.)*)',\s*\n\s*snippet:\s*'((?:[^'\\]|\\.)*)',\s*\n\s*\}/g;

const blocks = [...source.matchAll(blockRe)];
if (blocks.length === 0) {
  console.error('FILL_FAIL no result blocks matched, the fixture format changed');
  process.exit(1);
}

const urls = [...new Set(blocks.map(b => b[1]))];
console.log(`fetching ${urls.length} distinct urls for ${blocks.length} result rows`);

const descriptions = new Map();
for (const url of urls) {
  const d = await metaDescription(url);
  descriptions.set(url, d);
  console.log(`${d ? 'ok  ' : 'none'} ${url}`);
}

let filled = 0;
const out = source.replace(blockRe, (whole, url, title, snippet) => {
  const desc = descriptions.get(url) ?? '';
  if (!desc) return whole;
  filled++;
  const escaped = desc.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  return whole.replace(`snippet: '${snippet}',`, `snippet: '${escaped}',`);
});

writeFileSync(SERP_FILE, out, 'utf8');
console.log(`\nfilled ${filled} of ${blocks.length} rows`);
console.log('FILL_OK');
