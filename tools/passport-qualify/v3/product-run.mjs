#!/usr/bin/env node
// Runs the MERGED marketplace V3 specs (unit + integration) from a marketplace checkout and records the result as evidence.
// Usage: G6_MARKETPLACE_DIR=<marketplace worktree at the merged SHA> TEST_DATABASE_URL=<private throwaway Postgres, synthetic data only> node tools/passport-qualify/v3/product-run.mjs
// Writes evidence/product-run.json. Local private database only: it refuses any TEST_DATABASE_URL that is not on 127.0.0.1/localhost.
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, resolve, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const dir = process.env.G6_MARKETPLACE_DIR; const db = process.env.TEST_DATABASE_URL;
if (!dir || !db) { console.error('set G6_MARKETPLACE_DIR and TEST_DATABASE_URL'); process.exit(2); }
if (!/@(127\.0\.0\.1|localhost)[:/]/.test(db)) { console.error('refusing a non-local database'); process.exit(2); }
const sha = execFileSync('git', ['-C', dir, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const api = resolve(dir, 'apps/api'); const out = mkdtempSync(resolve(tmpdir(), 'g6v3-'));
const PAT = 'passport-v3|passport-v2-g[1-7]|well-known|flag';
const run = (project, extra) => {
  const pat = extra.includes('--testPathPatterns') ? extra[extra.indexOf('--testPathPatterns') + 1] : PAT; if (extra.includes('--testPathPatterns')) extra = extra.filter((_, i) => i !== extra.indexOf('--testPathPatterns') && i !== extra.indexOf('--testPathPatterns') + 1);
  const f = resolve(out, `${project}-${Date.now()}.json`);
  const r = spawnSync('npx', ['jest', '--selectProjects', project, '--testPathPatterns', pat, '--json', `--outputFile=${f}`, ...extra], { cwd: api, env: { ...process.env, TEST_DATABASE_URL: db, NODE_OPTIONS: '--experimental-vm-modules --max-old-space-size=12288' }, stdio: 'ignore' });
  const j = JSON.parse(readFileSync(f, 'utf8'));
  return { project, exit: r.status, suites: j.numTotalTestSuites, tests: j.numTotalTests, passed: j.numPassedTests, failed: j.numFailedTests, files: j.testResults.map((t) => ({ file: t.name.split('/apps/api/')[1], status: t.status, tests: t.assertionResults.length, failed: t.assertionResults.filter((a) => a.status === 'failed').map((a) => a.fullName) })) };
};
const unit = run('unit', []);
const integration = run('integration', ['--runInBand', '--forceExit']);
// known-flake policy: rerun each failed integration file ONCE on its own and record both results (the failure is never hidden)
for (const f of integration.files.filter((x) => x.status !== 'passed')) {
  const spec = basename(f.file).replace('.int.spec.ts', '');
  const r = run('integration', ['--runInBand', '--forceExit', '--testPathPatterns', spec]); f.rerun = { passed: r.passed, failed: r.failed, tests: r.tests, status: r.failed ? 'failed' : 'passed' };
}
const ev = { schema: 1, label: 'FIXTURE_TESTED (merged code, private local Postgres, synthetic data); not a hosted run', marketplace_sha: sha, at: new Date().toISOString(), database: 'private local Postgres (docker, 127.0.0.1)', unit, integration };
mkdirSync(resolve(here, 'evidence'), { recursive: true });
writeFileSync(resolve(here, 'evidence/product-run.json'), JSON.stringify(ev, null, 1) + '\n');
console.log(`marketplace ${sha.slice(0, 8)}: unit ${unit.passed}/${unit.tests} (${unit.suites} suites), integration ${integration.passed}/${integration.tests} (${integration.suites} suites)`);
const unresolved = integration.files.filter((x) => x.status !== 'passed' && x.rerun?.status !== 'passed').length;
process.exit(unit.failed || unresolved ? 1 : 0);
