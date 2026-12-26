// Preloaded into the server by scripts/smoke-security.mjs. Nothing leaves the
// machine: every outbound fetch is written to a log and answered here, so the
// test can use fake keys and count the calls a visitor would have triggered.
import { appendFileSync } from 'node:fs';

const log = process.env.STUB_FETCH_LOG;
const sink = process.env.STUB_SINK;
const realFetch = globalThis.fetch;

globalThis.fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  const { hostname, pathname } = new URL(url);
  if (hostname === '127.0.0.1' || hostname === 'localhost') return realFetch(input, init);

  appendFileSync(log, `${url}\n`);
  if (hostname === 'cited.md') {
    const to = { '/article/moved': '/article/final', '/article/escape': sink }[pathname];
    if (!to) return new Response('<h1>Resend</h1>', { status: 200 });
    const target = new URL(to, url).href;
    if ((init?.redirect ?? 'follow') === 'follow') return globalThis.fetch(target, init);
    return new Response(null, { status: 308, headers: { location: target } });
  }
  return new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } });
};
