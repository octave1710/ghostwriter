// Proves a visitor of a deployed build cannot spend, publish or probe.
//
//   npm run build && node scripts/smoke-security.mjs
//
// Starts the server on 127.0.0.1 with fake keys and a stubbed fetch, then plays
// the anonymous visitor. The two "live" servers are the positive control: if
// they made no outbound call either, a zero on the first one would mean nothing.

import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const root = dirname(here);
const tmp = mkdtempSync(join(tmpdir(), 'gw-sec-'));
const log = join(tmp, 'outbound.log');

const failures = [];
function check(name, ok, detail = '') {
  console.log(`  ${ok ? 'ok  ' : 'FAIL'}  ${name}${ok ? '' : ` :: ${detail}`}`);
  if (!ok) failures.push(name);
}

// Stands for an internal service, and for ClickHouse.
let sinkHits = [];
const sink = createServer((req, res) => { sinkHits.push(req.url); res.end('Resend internal'); });
await new Promise(r => sink.listen(0, '127.0.0.1', r));
const sinkUrl = `http://127.0.0.1:${sink.address().port}/internal`;

const outbound = () => readFileSync(log, 'utf8').split('\n').filter(Boolean);
const paid = () => outbound().filter(u => new URL(u).hostname !== 'cited.md');
const reset = () => { writeFileSync(log, ''); sinkHits = []; };

async function freePort() {
  const s = createServer();
  await new Promise(r => s.listen(0, '127.0.0.1', r));
  const { port } = s.address();
  await new Promise(r => s.close(r));
  return port;
}

async function withServer(command, extraEnv, fn) {
  const port = await freePort();
  const env = {
    ...process.env,
    OPENAI_API_KEY: 'fake', NIMBLE_API_KEY: 'fake', SENSO_API_KEY: 'fake', SENSO_CITED_MD_PUBLISHER_ID: 'fake',
    CLICKHOUSE_HOST: new URL(sinkUrl).origin, CLICKHOUSE_PASSWORD: 'fake',
    STUB_FETCH_LOG: log, STUB_SINK: sinkUrl,
    NODE_OPTIONS: `--import ${pathToFileURL(join(here, 'stub-fetch.mjs')).href}`,
    NEXT_TELEMETRY_DISABLED: '1',
  };
  for (const k of ['DD_API_KEY', 'DD_LLMOBS_ENABLED', 'X402_WALLET_PRIVATE_KEY', 'NODE_ENV', 'VERCEL', 'GHOSTWRITER_ALLOW_LIVE']) delete env[k];
  Object.assign(env, extraEnv);
  reset();
  const server = spawn(process.execPath, [join(root, 'node_modules/next/dist/bin/next'), command, '-H', '127.0.0.1', '-p', String(port)], { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  server.stdout.on('data', d => { out += d; });
  server.stderr.on('data', d => { out += d; });
  const base = `http://127.0.0.1:${port}`;
  try {
    let up = false;
    for (let i = 0; i < 90 && !up; i++) {
      up = await fetch(`${base}/api/health`).then(r => r.ok, () => false);
      if (!up) await new Promise(r => setTimeout(r, 700));
    }
    if (!up) throw new Error(`next ${command} never became ready\n${out.slice(-1500)}`);
    await fn(async (route, body) => {
      const r = await fetch(`${base}/api/${route}`, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
      });
      return { status: r.status, body: await r.json().catch(() => ({})) };
    });
  } finally {
    if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(server.pid), '/T', '/F'], { stdio: 'ignore' });
    else server.kill('SIGTERM');
    await new Promise(r => (server.exitCode !== null || server.signalCode ? r() : server.once('exit', r)));
  }
}

const run = { brand: 'Resend', queries: ['best transactional email API for developers', 'send emails from a Next.js app'], competitors: ['SendGrid'] };
const tooMany = Array.from({ length: 21 }, (_, i) => `query number ${i}`);

async function visitorCannotSpend(post) {
  const deploy = await post('deploy-agent', run);
  check('deploy-agent still answers 200 from the recording', deploy.status === 200 && deploy.body.monitorResults?.every(m => m.source === 'recorded'), JSON.stringify(deploy).slice(0, 200));
  const publish = await post('publish-additional', { brand: 'Any Brand', queries: ['anything'] });
  check('publish-additional publishes nothing', publish.body.published?.length === 0 && publish.body.mode === 'recorded', JSON.stringify(publish).slice(0, 200));
  const suggest = await post('suggest-queries', { brand: 'Resend', existingQueries: [], competitors: [] });
  check('suggest-queries still replays five queries', suggest.body.suggestions?.length === 5, JSON.stringify(suggest).slice(0, 200));
  await post('verify-citation', { query: 'q', expectedUrl: 'https://cited.md/article/final', brand: 'Resend' });
  check('no call to OpenAI, Nimble or Senso', paid().length === 0, [...new Set(paid())].join(' '));
  check('no write to ClickHouse', sinkHits.length === 0, sinkHits.join(' ').slice(0, 200));
}

try {
  console.log('deployed build with keys set, anonymous visitor:');
  await withServer('start', {}, async post => {
    await visitorCannotSpend(post);

    for (const route of ['deploy-agent', 'publish-additional']) {
      const r = await post(route, { ...run, queries: tooMany });
      check(`${route} refuses 21 queries`, r.status === 400, `got ${r.status}`);
    }
    const long = await post('suggest-queries', { ...run, existingQueries: ['x'.repeat(301)] });
    check('suggest-queries refuses an oversized query', long.status === 400, `got ${long.status}`);
    const typed = await post('deploy-agent', { ...run, queries: [{ a: 1 }] });
    check('deploy-agent refuses a query that is not text', typed.status === 400, `got ${typed.status}`);

    for (const expectedUrl of [
      sinkUrl,
      sinkUrl.replace('http://', 'http://cited.md@'),
      'http://cited.md/article/final',
      'https://cited.md.example.com/article/final',
      'https://cited.md:8443/article/final',
      'file:///etc/passwd',
      'https://cited.md/article/escape',
    ]) {
      reset();
      const r = await post('verify-citation', { query: 'q', expectedUrl, brand: 'Resend' });
      const left = outbound().filter(u => u !== 'https://cited.md/article/escape');
      check(`verify-citation does not reach ${expectedUrl.replace(/:\d{5}/, ':PORT')}`, r.body.signals?.articleLive === 'fail' && sinkHits.length === 0 && left.length === 0, `live=${r.body.signals?.articleLive} sink=${sinkHits.length} out=${left}`);
    }
    const moved = await post('verify-citation', { query: 'q', expectedUrl: 'https://cited.md/article/moved', brand: 'Resend' });
    check('verify-citation still follows a redirect inside cited.md', moved.body.signals?.articleLive === 'ok' && moved.body.signals?.articleHasBrand === 'ok', JSON.stringify(moved.body.signals));
  });

  console.log('the opt-in flag is ignored on Vercel:');
  await withServer('start', { VERCEL: '1', GHOSTWRITER_ALLOW_LIVE: '1' }, visitorCannotSpend);

  for (const [name, command, env] of [
    ['npm run dev with keys, no flag', 'dev', {}],
    ['local npm run start with GHOSTWRITER_ALLOW_LIVE=1', 'start', { GHOSTWRITER_ALLOW_LIVE: '1' }],
  ]) {
    console.log(`${name}, still live:`);
    await withServer(command, env, async post => {
      await post('deploy-agent', run);
      await post('suggest-queries', { brand: 'Resend', existingQueries: [], competitors: [] });
      for (const host of ['api.openai.com', 'sdk.nimbleway.com', 'apiv2.senso.ai']) {
        check(`calls ${host}`, outbound().some(u => new URL(u).hostname === host), 'no call');
      }
      check('writes to ClickHouse', sinkHits.length > 0, 'no hit');
    });
  }
} catch (err) {
  check('completed', false, err.message);
} finally {
  sink.closeAllConnections();
  sink.close();
  rmSync(tmp, { recursive: true, force: true });
}

console.log(failures.length ? `\n${failures.length} failed\nSECURITY_FAIL` : '\nSECURITY_OK');
process.exitCode = failures.length ? 1 : 0;
