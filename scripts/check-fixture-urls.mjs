// Every url the recorded run shows a visitor has to still resolve.
//
//   node scripts/check-fixture-urls.mjs
//
// The two cited.md articles are the proof the agent published something, so a
// dead one turns the whole demo into a claim. The SERP rows are checked too,
// with a softer rule: a 403 from a site that blocks robots is not a broken
// link, a 404 is.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const root = dirname(here);
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36';

function urlsIn(relPath) {
  const text = readFileSync(join(root, relPath), 'utf8');
  return [...text.matchAll(/url: '(https:\/\/[^']+)'/g)].map(m => m[1]);
}

async function status(url) {
  try {
    const res = await fetch(url, {
      headers: { 'user-agent': UA },
      redirect: 'follow',
      signal: AbortSignal.timeout(25000),
    });
    return res.status;
  } catch (err) {
    return `ERR ${err.message}`;
  }
}

const failures = [];

console.log('citeables (must be 200):');
for (const url of urlsIn('lib/fixtures/publications.ts')) {
  const s = await status(url);
  const ok = s === 200;
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${s}  ${url}`);
  if (!ok) failures.push(url);
}

console.log('\nrecorded SERP rows (404 fails, a block does not):');
for (const url of urlsIn('lib/fixtures/serp.ts')) {
  const s = await status(url);
  const dead = s === 404 || s === 410;
  console.log(`  ${dead ? 'FAIL' : 'ok  '} ${s}  ${url}`);
  if (dead) failures.push(url);
}

if (failures.length) {
  console.log(`\n${failures.length} dead url(s)`);
  console.log('URLS_FAIL');
  process.exit(1);
}
console.log('\nURLS_OK');
