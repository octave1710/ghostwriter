// Reproduces the repository from a clone, the way the deploy platform does.
//
//   node scripts/coldtest.mjs
//
// The working copy has node_modules already installed, variables already set,
// and files git ignores that exist anyway. None of that reaches the build on
// Vercel, so a green run here proves nothing until it is replayed from a clone.

import { spawnSync } from 'node:child_process';
import { existsSync, rmSync, mkdtempSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';

const here = dirname(fileURLToPath(import.meta.url));
const root = dirname(here);
const dest = join(mkdtempSync(join(tmpdir(), 'gw-cold-')), 'repo');

function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', shell: process.platform === 'win32', ...opts });
  return { code: r.status, out: `${r.stdout ?? ''}${r.stderr ?? ''}` };
}

console.log(`cloning HEAD into ${dest}`);
const clone = run('git', ['clone', '--quiet', '--depth', '1', root, dest]);
if (clone.code !== 0) {
  console.log(clone.out);
  console.log('COLDTEST_FAIL clone');
  process.exit(1);
}

// Fixtures and scripts are tracked, so a clone carries them. Prove it rather
// than assume it: a .gitignore rule has hidden a needed file before.
for (const rel of [
  'lib/fixtures/serp.ts',
  'lib/fixtures/publications.ts',
  'lib/fixtures/llm.ts',
  'lib/fixtures/narrative.ts',
  'lib/mode.ts',
  'scripts/smoke-recorded.mjs',
]) {
  if (!existsSync(join(dest, rel))) {
    console.log(`COLDTEST_FAIL ${rel} is missing from the clone, check .gitignore`);
    process.exit(1);
  }
}
console.log('  ok    every fixture and script survived the clone');

const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';

console.log('npm install...');
const install = run(npmCmd, ['install', '--no-audit', '--no-fund'], { cwd: dest });
if (install.code !== 0) {
  console.log(install.out.split('\n').slice(-25).join('\n'));
  console.log('COLDTEST_FAIL install');
  process.exit(1);
}
console.log('  ok    install');

console.log('smoke test on the clone (build plus the six routes, no keys)...');
const smoke = run('node', ['scripts/smoke-recorded.mjs'], {
  cwd: dest,
  env: { ...process.env, OPENAI_API_KEY: '', NIMBLE_API_KEY: '', SENSO_API_KEY: '', CLICKHOUSE_HOST: '' },
});
const tail = smoke.out.split('\n').filter(l => l.includes('FAIL') || l.includes('SMOKE_') || l.includes('BUILD_'));
console.log(tail.join('\n'));

if (smoke.code !== 0 || !smoke.out.includes('SMOKE_OK')) {
  console.log('COLDTEST_FAIL smoke');
  process.exit(1);
}

try { rmSync(dirname(dest), { recursive: true, force: true }); } catch { /* windows file locks */ }
console.log('COLDTEST_OK');
