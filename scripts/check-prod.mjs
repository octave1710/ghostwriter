// Checks the deployed app, not the working copy.
//
//   node scripts/check-prod.mjs [--url=https://...] [--only=title]
//
// A green local run says nothing about production: the deployed build can be
// weeks old, and the variables set on Vercel are not the ones on this machine.
// A key that is present but expired is exactly how this app broke, so the
// checks below accept either a live answer or a recorded one, and reject the
// 500 that used to come back.

const urlArg = process.argv.find(a => a.startsWith('--url='));
const BASE = (urlArg ? urlArg.slice('--url='.length) : 'https://ghostwriter-taupe-omega.vercel.app').replace(/\/$/, '');
const onlyArg = process.argv.find(a => a.startsWith('--only='));
const only = onlyArg ? onlyArg.slice('--only='.length) : 'all';

const failures = [];
function check(name, ok, detail = '') {
  if (ok) console.log(`  ok    ${name}`);
  else {
    console.log(`  FAIL  ${name}${detail ? ` :: ${detail}` : ''}`);
    failures.push(name);
  }
}

console.log(`checking ${BASE}`);

const homeRes = await fetch(BASE, { signal: AbortSignal.timeout(45000) });
const html = await homeRes.text();

if (only === 'title') {
  check('tab title is not the Next.js default', !/<title>\s*Create Next App\s*<\/title>/.test(html), 'still Create Next App');
  check('tab title names the product', /<title>[^<]*GhostWriter/.test(html), (html.match(/<title>[^<]*<\/title>/) ?? ['no title'])[0]);
  console.log(failures.length ? 'TITLE_FAIL' : 'TITLE_OK');
} else {
  await fullCheck();
}

// process.exit() crashed node on Windows with a libuv assertion while a fetch
// keep-alive socket was still open, so a passing check reported a crash code
// the gate checker had to fail on. Setting exitCode lets the loop drain first.
process.exitCode = failures.length ? 1 : 0;

async function fullCheck() {
  console.log('home page:');
  check('responds 200', homeRes.status === 200, `got ${homeRes.status}`);
  check('tab title is not the Next.js default', !/<title>\s*Create Next App\s*<\/title>/.test(html), 'still Create Next App');
  check('no em dash in the markup', !html.includes('—'), 'an em dash reached the rendered page');

  // Before a run, the badge may only say the keys are set. Claiming "live" on
  // first paint is the thing that made the broken build look healthy, so that
  // exact string must not be there until a run has proved it.
  const claimsLive = html.includes('live · base-sepolia');
  const claimsRecorded = html.includes('recorded run');
  const claimsConfigured = html.includes('keys configured');
  check('does not claim to be live before a run has proved it', !claimsLive, 'the live badge is painted on first load');
  check('states exactly one starting mode', [claimsRecorded, claimsConfigured].filter(Boolean).length === 1, `recorded=${claimsRecorded} configured=${claimsConfigured}`);

  console.log('deploy-agent:');
  const deployRes = await fetch(`${BASE}/api/deploy-agent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      brand: 'Resend',
      queries: [
        'best transactional email API for developers',
        'send emails from a Next.js app',
        'Resend vs SendGrid comparison',
        'transactional email API with React templates',
        'email API with the best developer experience',
      ],
      competitors: ['SendGrid', 'Postmark'],
    }),
    signal: AbortSignal.timeout(120000),
  });
  const deploy = await deployRes.json().catch(() => ({}));
  check('responds 200', deployRes.status === 200, `got ${deployRes.status} ${JSON.stringify(deploy).slice(0, 200)}`);
  check('monitored all five queries', deploy.monitorResults?.length === 5, `got ${deploy.monitorResults?.length}`);
  check('no query came back empty', deploy.monitorResults?.every(m => m.results?.length > 0), 'a query returned no sources, which reads as "nobody cites you"');
  check('published a citeable per gap', deploy.published?.length === deploy.gaps?.length, `published=${deploy.published?.length} gaps=${deploy.gaps?.length}`);
  check('every published url is a real cited.md article', (deploy.published ?? []).every(p => /^https:\/\/cited\.md\/article\/[0-9a-f-]{36}$/.test(p.url)), JSON.stringify((deploy.published ?? []).map(p => p.url)));
  check('no step of the run failed', (deploy.trace ?? []).every(t => t.status === 'success'), JSON.stringify((deploy.trace ?? []).filter(t => t.status !== 'success')));
  check('the starting badge matches the configuration', claimsConfigured === (deploy.mode?.overall === 'live'), `configured badge=${claimsConfigured} run=${deploy.mode?.overall}`);

  console.log('narrative-control:');
  const seriesRes = await fetch(`${BASE}/api/narrative-control?brand=Resend`, { signal: AbortSignal.timeout(45000) });
  const series = await seriesRes.json().catch(() => ({}));
  check('responds 200', seriesRes.status === 200, `got ${seriesRes.status}`);
  check('series is not empty', (series.series?.length ?? 0) > 0, JSON.stringify(series).slice(0, 200));

  if (failures.length) console.log(`\n${failures.length} failed: ${failures.join(', ')}`);
  console.log(failures.length ? 'PROD_FAIL' : '\nPROD_OK');
}
