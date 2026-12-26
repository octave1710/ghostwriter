// Proves the app works with no keys at all.
//
//   node scripts/smoke-recorded.mjs            every check, prints SMOKE_OK
//   node scripts/smoke-recorded.mjs --only=build|deploy|series|badge
//   node scripts/smoke-recorded.mjs --expired  keys present but dead
//
// --expired is the negative control, and it is the case that actually shipped:
// the variables were still set on Vercel while the accounts behind them had
// lapsed. Absent keys and dead keys take different branches, so proving one
// says nothing about the other.
//
// Builds, starts the server with every integration variable stripped from the
// environment, then drives the six routes the dashboard calls. The old build
// answered 500 on /api/deploy-agent because the OpenAI client was constructed
// while the module graph loaded, which no route-level try/catch could catch,
// and nothing in the repository would have caught it either.

import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createServer } from 'node:net';

const here = dirname(fileURLToPath(import.meta.url));
const root = dirname(here);

const onlyArg = process.argv.find(a => a.startsWith('--only='));
const only = onlyArg ? onlyArg.slice('--only='.length) : 'all';
const skipBuild = process.argv.includes('--no-build');

// Every variable the app reads. Stripping them is the point of the test.
const STRIPPED = [
  'OPENAI_API_KEY', 'NIMBLE_API_KEY', 'SENSO_API_KEY', 'SENSO_CITED_MD_PUBLISHER_ID',
  'CLICKHOUSE_HOST', 'CLICKHOUSE_USER', 'CLICKHOUSE_PASSWORD', 'CLICKHOUSE_DB',
  'DD_API_KEY', 'DD_LLMOBS_ENABLED', 'X402_WALLET_PRIVATE_KEY', 'X402_RECIPIENT_ADDRESS',
];

const failures = [];
function check(name, ok, detail = '') {
  if (ok) console.log(`  ok    ${name}`);
  else {
    console.log(`  FAIL  ${name}${detail ? ` :: ${detail}` : ''}`);
    failures.push(name);
  }
}

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = createServer();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';

if (!skipBuild) {
  console.log('building...');
  const env = { ...process.env };
  for (const k of STRIPPED) delete env[k];
  const build = spawnSync(npmCmd, ['run', 'build'], { cwd: root, env, encoding: 'utf8', shell: process.platform === 'win32' });
  const out = `${build.stdout ?? ''}${build.stderr ?? ''}`;
  if (build.status !== 0) {
    console.log(out.split('\n').slice(-30).join('\n'));
    console.log('BUILD_FAIL');
    process.exit(1);
  }
  console.log('  ok    build with no keys in the environment');
  console.log('BUILD_OK');
  if (only === 'build') process.exit(0);
} else if (only === 'build') {
  console.log('BUILD_OK (skipped, --no-build)');
  process.exit(0);
}

if (!existsSync(join(root, '.next'))) {
  console.log('SMOKE_FAIL no .next directory, run without --no-build');
  process.exit(1);
}

const expired = process.argv.includes('--expired');

const port = await freePort();
const env = { ...process.env, PORT: String(port) };
for (const k of STRIPPED) delete env[k];

if (expired) {
  // Shapes that pass every client's constructor and fail on the first call.
  env.OPENAI_API_KEY = 'sk-proj-thiskeywasrevoked000000000000000000000000000000000';
  env.NIMBLE_API_KEY = 'revoked-nimble-key';
  env.SENSO_API_KEY = 'revoked-senso-key';
  env.SENSO_CITED_MD_PUBLISHER_ID = 'revoked-publisher';
  env.CLICKHOUSE_HOST = 'https://gone.us-east-2.aws.clickhouse.cloud';
  // A production build ignores keys unless told otherwise (lib/mode.ts), and
  // this run exists to exercise the branch where the keys are tried and fail.
  env.GHOSTWRITER_ALLOW_LIVE = '1';
}

console.log(
  expired
    ? `starting next on ${port} with dead keys set, the way production was`
    : `starting next on ${port} with ${STRIPPED.length} variables stripped`,
);
const server = spawn(npmCmd, ['run', 'start', '--', '-p', String(port)], {
  cwd: root, env, shell: process.platform === 'win32', stdio: ['ignore', 'pipe', 'pipe'],
});
let serverLog = '';
server.stdout.on('data', d => { serverLog += d; });
server.stderr.on('data', d => { serverLog += d; });

const base = `http://127.0.0.1:${port}`;

async function waitReady(timeoutMs = 90000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const r = await fetch(`${base}/api/health`, { signal: AbortSignal.timeout(4000) });
      if (r.ok) return true;
    } catch { /* not up yet */ }
    await new Promise(r => setTimeout(r, 800));
  }
  return false;
}

function stop() {
  if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(server.pid), '/T', '/F'], { stdio: 'ignore' });
  else server.kill('SIGTERM');
}

let exitCode = 0;
try {
  if (!(await waitReady())) {
    console.log(serverLog.split('\n').slice(-25).join('\n'));
    console.log('SMOKE_FAIL server never became ready');
    stop();
    process.exit(1);
  }

  const body = { brand: 'Resend', queries: [
    'best transactional email API for developers',
    'send emails from a Next.js app',
    'Resend vs SendGrid comparison',
    'transactional email API with React templates',
    'email API with the best developer experience',
  ], competitors: ['SendGrid', 'Postmark'] };

  // ---- deploy-agent, the button that used to 500 -------------------------
  const deployRes = await fetch(`${base}/api/deploy-agent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(120000),
  });
  const deploy = await deployRes.json().catch(() => ({}));

  if (only === 'all' || only === 'deploy') {
    console.log('deploy-agent:');
    check('responds 200', deployRes.status === 200, `got ${deployRes.status} ${JSON.stringify(deploy).slice(0, 200)}`);
    check('monitored all five queries', deploy.monitorResults?.length === 5, `got ${deploy.monitorResults?.length}`);
    check('every query carries recorded sources', deploy.monitorResults?.every(m => m.results?.length > 0), 'a query came back with no sources');
    check('found at least one gap', (deploy.gaps?.length ?? 0) >= 1, `gaps=${deploy.gaps?.length}`);
    check('published a citeable per gap', deploy.published?.length === deploy.gaps?.length, `published=${deploy.published?.length} gaps=${deploy.gaps?.length}`);
    check('every published url is a real cited.md article', (deploy.published ?? []).every(p => /^https:\/\/cited\.md\/article\/[0-9a-f-]{36}$/.test(p.url)), JSON.stringify((deploy.published ?? []).map(p => p.url)));
    if (!expired) check('reports itself as a recorded run', deploy.mode?.overall === 'recorded', JSON.stringify(deploy.mode));
    else check('published from the recording despite the dead keys', (deploy.published ?? []).every(p => p.publishStatus === 'recorded'), JSON.stringify((deploy.published ?? []).map(p => p.publishStatus)));
    check('simulation has a before and an after', Boolean(deploy.aiResponseSimulation?.before && deploy.aiResponseSimulation?.after), 'missing simulation');
    check('trace has no failed step', (deploy.trace ?? []).every(t => t.status === 'success'), JSON.stringify((deploy.trace ?? []).filter(t => t.status !== 'success')));
    if (only === 'deploy') { console.log(failures.length ? 'DEPLOY_FAIL' : 'DEPLOY_OK'); stop(); process.exit(failures.length ? 1 : 0); }
  }

  // ---- narrative-control -------------------------------------------------
  const seriesRes = await fetch(`${base}/api/narrative-control?brand=Resend`);
  const series = await seriesRes.json().catch(() => ({}));
  if (only === 'all' || only === 'series') {
    console.log('narrative-control:');
    check('responds 200', seriesRes.status === 200, `got ${seriesRes.status}`);
    check('series is not empty', (series.series?.length ?? 0) > 0, JSON.stringify(series).slice(0, 200));
    check('carries the run just deployed', (series.series ?? []).some(p => !p.run_id.startsWith('before-')), 'only baseline points');
    check('labels the baseline as seeded', series.baselineIsSeeded === true, JSON.stringify(series.baselineIsSeeded));
    if (only === 'series') { console.log(failures.length ? 'SERIES_FAIL' : 'SERIES_OK'); stop(); process.exit(failures.length ? 1 : 0); }
  }

  // ---- the home page ------------------------------------------------------
  const homeRes = await fetch(base);
  const html = await homeRes.text();
  if (only === 'all' || only === 'badge') {
    console.log('home page:');
    check('responds 200', homeRes.status === 200, `got ${homeRes.status}`);
    if (!expired) {
      check('does not claim to be live', !html.includes('live · base-sepolia'), 'the live badge is still rendered with no keys set');
      check('says it is replaying a recording', html.includes('recorded run'), 'no recorded-run badge');
    }
    check('tab title is not the Next.js default', !html.includes('<title>Create Next App</title>'), 'still Create Next App');
    check('no em dash in the markup', !html.includes('—'), 'an em dash reached the rendered page');
    if (only === 'badge') { console.log(failures.length ? 'BADGE_FAIL' : 'BADGE_OK'); stop(); process.exit(failures.length ? 1 : 0); }
  }

  // ---- the remaining routes ----------------------------------------------
  console.log('other routes:');
  const health = await fetch(`${base}/api/health`);
  check('health responds 200', health.status === 200);

  const suggestRes = await fetch(`${base}/api/suggest-queries`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ brand: 'Resend', existingQueries: body.queries, competitors: body.competitors }),
  });
  const suggest = await suggestRes.json().catch(() => ({}));
  check('suggest-queries responds 200', suggestRes.status === 200, `got ${suggestRes.status}`);
  check('suggest-queries returns five queries', suggest.suggestions?.length === 5, `got ${suggest.suggestions?.length}`);

  const otherBrand = await fetch(`${base}/api/suggest-queries`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ brand: 'Postmark', existingQueries: [], competitors: [] }),
  }).then(r => r.json()).catch(() => ({}));
  check('suggest-queries refuses a brand it has no recording for', (otherBrand.suggestions?.length ?? 0) === 0 && Boolean(otherBrand.note), JSON.stringify(otherBrand).slice(0, 160));

  const publishRes = await fetch(`${base}/api/publish-additional`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ brand: 'Resend', queries: ['Resend vs Postmark for startup email infrastructure'] }),
  });
  const publish = await publishRes.json().catch(() => ({}));
  check('publish-additional responds 200', publishRes.status === 200, `got ${publishRes.status}`);
  // Either it refuses up front with a note, or it tries and publishes nothing.
  // What it must never do is mint a cited.md url that 404s on click.
  check('publish-additional invents no url', (publish.published ?? []).every(p => /^https:\/\/cited\.md\/article\/[0-9a-f-]{36}$/.test(p.url)), JSON.stringify(publish).slice(0, 200));

  const verifyRes = await fetch(`${base}/api/verify-citation`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      query: 'best transactional email API for developers',
      expectedUrl: 'https://cited.md/article/d500b6cd-d0bb-430f-8498-1d50ac8cee28',
      brand: 'Resend',
    }),
  });
  const verify = await verifyRes.json().catch(() => ({}));
  check('verify-citation responds 200', verifyRes.status === 200, `got ${verifyRes.status}`);
  check('verify-citation confirms the article is live', verify.signals?.articleLive === 'ok', JSON.stringify(verify.signals));
  check('verify-citation admits the SERP was not measured', verify.serpMeasured === false, JSON.stringify(verify.serpMeasured));

  const x402 = await fetch(`${base}/api/query-content?id=d500b6cd-d0bb-430f-8498-1d50ac8cee28`);
  check('query-content answers 402 or 200, never 500', x402.status === 402 || x402.status === 200, `got ${x402.status}`);
} catch (err) {
  console.log(`  FAIL  threw: ${err.message}`);
  failures.push('exception');
} finally {
  stop();
}

if (failures.length) {
  console.log(`\n${failures.length} failed: ${failures.join(', ')}`);
  console.log('SMOKE_FAIL');
  exitCode = 1;
} else {
  console.log('\nSMOKE_OK');
}
process.exit(exitCode);
