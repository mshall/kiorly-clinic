// Routine-LIVE maintenance scope (W599, 26 Dec 2026): a LIVE target may be narrowed to a function-only change, checked against the git diff, never a declaration.
// All values are synthetic: no network, no AWS, no real resource names. The target below exists only inside this test's policy copy.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decide, validateLivePolicy, validateMaintenanceScope, MAINTENANCE_NEVER_PATHS, MAINTENANCE_CEILING, MAINTENANCE_PROBE_PATHS, plainRepoPath } from '../launch-guard.mjs';
import { collect, changedPathsBetween } from '../live-evidence.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const real = JSON.parse(readFileSync(join(HERE, '..', 'guard-policy.json'), 'utf8'));
const SHA = 'a'.repeat(40), BASE = 'b'.repeat(40), NOW = '2026-12-26T12:00:00Z';
const iso = (m) => new Date(Date.parse(NOW) - m * 60_000).toISOString();
const TARGET = 'live:synthetic-maintenance';
const KIND = 'maintenance-function';
const SRC = 'cloudformation-output:DeployedSha';
const MS = { kind: KIND, deployedShaSource: SRC, pathAllow: ['^infra/lambda/db-seed/[^/]+$', '^apps/api/Dockerfile\\.seed$'] };
const mkPolicy = () => {
  const p = structuredClone(real);
  p.liveTargets = { [TARGET]: { repos: ['kiorly-synthetic'], resourceAllow: '^synthetic-stack-DbSeedFn[A-Z0-9]+-[A-Za-z0-9]+$', testWorkflowPath: '.github/workflows/deploy-demo.yml', requiredChecks: ['ci-required'], migrationsDir: 'db/migrations', rollbackDoc: 'docs/ROLLBACK.md', restorePointKind: 'snapshot', progressiveRollout: false, automaticRollback: true, maintenanceScope: structuredClone(MS), note: 'synthetic' } };
  return p;
};
const policy = mkPolicy();
const good = () => ({
  target: TARGET, repo: 'kiorly-synthetic', sha: SHA, window: { ref: 'coordinator-window-1' },
  ci: { sha: SHA, checks: [{ name: 'ci-required', conclusion: 'success' }], allRequiredGreen: true },
  test: { sha: SHA, runId: '42', environment: 'kx-test', workflowPath: '.github/workflows/deploy-demo.yml', conclusion: 'success', smokePassed: true, verifiedAtUtc: iso(60) },
  migrations: { checked: true, sha: SHA, baseSha: BASE, dir: 'db/migrations', destructive: [], dataRewriting: [], modifiedExisting: [], additiveOnly: true },
  rollback: { doc: 'docs/ROLLBACK.md', docExists: true, previousArtifact: 'previous-image-digest', needsDataRewrite: false, automatic: true },
  scope: { kind: KIND, baseSha: BASE, baseShaSource: SRC, baseIsAncestor: true, changedPaths: ['infra/lambda/db-seed/run.mjs', 'apps/api/Dockerfile.seed'], classes: [], flagValueChanges: [], publicActivation: false, publicRegistryPublish: false, destructive: false, dataBackfill: false, ahC2Cutover: false, privilegedAccessChange: false, newSpend: false },
  rollout: { mode: 'all-at-once' },
  restorePoint: { id: 'snap-1', kind: 'snapshot', takenAtUtc: iso(5), restoreCheck: { passed: true, checkedAtUtc: iso(2) } },
});
const args = (o = {}) => ({ target: TARGET, repo: 'kiorly-synthetic', sha: SHA, resources: ['synthetic-stack-DbSeedFnABC123-x1Y2'], evidence: good(), phase: 'predeploy', policy, now: NOW, manifestSrc: '/nonexistent/never-read.json', ...o });
const refused = async (o, re, msg) => { const r = await decide(args(o)); assert.equal(r.allowed, false, msg ?? String(re)); assert.match(r.reasons.join(' | '), re, msg); };
const mut = (fn) => { const e = good(); fn(e); return { evidence: e }; };

test('maintenance scope allow: only function paths changed, with the full routine-LIVE evidence', async () => {
  const r = await decide(args()); assert.equal(r.allowed, true, r.reasons.join('; '));
  assert.deepEqual(validateLivePolicy(policy), []);
});
// Hardcoded, independent of the exported constants: deleting an entry from the implementation cannot make these pass.
const FORBIDDEN = ['apps/web/src/main.tsx', 'apps/web/src/features/auth/login-page.tsx', 'apps/api/src/main.ts', 'apps/api/src/auth/auth.service.ts', 'apps/api/prisma/schema.prisma', 'apps/api/prisma/migrations/20261226000000_a/migration.sql', 'apps/api/prisma/seed.ts',
  '.github/workflows/deploy-aws.yml', '.github/actions/setup-node-deps/action.yml', 'launch-gates/launch-guard.mjs', 'launch-gates/guard-policy.json', 'launch-gates/live-evidence.mjs', 'launch-gates/launch-eval.mjs', 'launch-gates/tests/live-maintenance-scope.test.mjs',
  'scripts/cicd-deploy.sh', 'scripts/live/deploy.sh', 'infra/src/kiorly-clinics-management-stack.ts', 'infra/tofu/main.tf', 'infra/package.json', 'packages/field-visit/src/index.ts', 'package.json', 'package-lock.json', 'Dockerfile', 'README.md', 'apps/api/Dockerfile'];
test('maintenance scope runtime ceiling: every forbidden path is refused when it appears in the diff, whatever the allow list', async () => {
  for (const bad of FORBIDDEN) await refused(mut((e) => { e.scope.changedPaths.push(bad); }), /outside the permitted function paths/, bad);
});
test('maintenance scope runtime ceiling alone (registration passes, so only the runtime check can refuse): paths outside infra/lambda and the seed Dockerfile', async () => {
  for (const [rx, path] of [['^apps/api/src/staging/[^/]+$', 'apps/api/src/staging/x.ts'], ['^docs/[^/]+$', 'docs/x.md'], ['^tools/[^/]+$', 'tools/x.mjs'], ['^infra/other/[^/]+$', 'infra/other/x.tf']]) {
    const p = mkPolicy(); p.liveTargets[TARGET].maintenanceScope.pathAllow = [rx];
    assert.deepEqual(validateLivePolicy(p), [], `registration passes for ${rx}, so the runtime ceiling is what refuses`);
    const ev = good(); ev.scope.changedPaths = [path];
    const r = await decide(args({ policy: p, evidence: ev }));
    assert.equal(r.allowed, false, rx); assert.match(r.reasons.join(), /outside the permitted function paths/, rx);
  }
});
test('maintenance scope runtime ceiling: Kimi M1 probes (broad but anchored allow lists) are refused at registration AND at runtime', async () => {
  for (const [rx, path] of [['^apps/web/src/features/.*$', 'apps/web/src/features/auth/login-page.tsx'], ['^apps/api/src/auth/.*$', 'apps/api/src/auth/auth.service.ts'], ['^launch-gates/tests/.*$', 'launch-gates/tests/live-maintenance-scope.test.mjs'], ['^launch-gates/live-evidence\\.mjs$', 'launch-gates/live-evidence.mjs'], ['^scripts/cicd-deploy\\.sh$', 'scripts/cicd-deploy.sh']]) {
    const p = mkPolicy(); p.liveTargets[TARGET].maintenanceScope.pathAllow = [rx];
    assert.notDeepEqual(validateLivePolicy(p), [], `registration must refuse ${rx}`);
    const r = await decide(args({ policy: p, evidence: Object.assign(good(), { scope: { ...good().scope, changedPaths: [path] } }) }));
    assert.equal(r.allowed, false, rx);
  }
  // the ceiling alone (pathAllow validation bypassed by calling decide on a policy the registration check would refuse is impossible: decideLive fails closed first)
  const p = mkPolicy(); p.liveTargets[TARGET].maintenanceScope.pathAllow = ['^apps/web/src/features/.*$'];
  assert.match((await decide(args({ policy: p }))).reasons.join(), /LIVE policy invalid/);
});
test('maintenance scope: the ceiling and the probe list contain the critical members (a deleted entry fails here)', () => {
  assert.deepEqual(MAINTENANCE_CEILING, ['^infra/lambda/[A-Za-z0-9._-]+(/[A-Za-z0-9._-]+)*$', '^apps/api/Dockerfile\\.seed$']);
  for (const must of ['package-lock.json', 'package.json', 'launch-gates/launch-guard.mjs', 'launch-gates/guard-policy.json', '.github/workflows/deploy-aws.yml', 'apps/api/prisma/schema.prisma', 'infra/src/kiorly-clinics-management-stack.ts', 'apps/web/src/main.tsx', 'apps/api/src/main.ts']) assert.ok(MAINTENANCE_NEVER_PATHS.includes(must), must);
  for (const must of ['launch-gates/live-evidence.mjs', 'launch-gates/tests/x.test.mjs', 'scripts/cicd-deploy.sh', 'apps/api/src/auth/auth.service.ts', 'apps/web/src/features/auth/login-page.tsx', '.github/actions/setup-node-deps/action.yml']) assert.ok(MAINTENANCE_PROBE_PATHS.includes(must), must);
});
test('maintenance scope path hygiene (m4): control characters, whitespace, quotes, dot segments, double slash, backslash and absolute paths are refused', async () => {
  for (const bad of ['infra/lambda/db-seed/run.mjs\n', 'infra/lambda/db-seed/run.mjs ', ' infra/lambda/db-seed/run.mjs', 'infra/lambda/db-seed/run\t.mjs', '"infra/lambda/db-seed/run.mjs"', 'infra/lambda/db-seed/../../web/x.ts', 'infra/lambda/./db-seed/run.mjs', 'infra//lambda/db-seed/run.mjs', 'infra\\lambda\\db-seed\\run.mjs', '/infra/lambda/db-seed/run.mjs', 'infra/lambda/db-seed/run.mjs\u0000']) {
    assert.equal(plainRepoPath(bad), false, JSON.stringify(bad));
    await refused(mut((e) => { e.scope.changedPaths = [bad]; }), /not plain repo-relative|outside the permitted/, JSON.stringify(bad));
  }
  assert.equal(plainRepoPath('infra/lambda/db-seed/run.mjs'), true);
});
test('maintenance scope diff window (M3): base must be the deployed LIVE sha from the registered source, an ancestor of the release sha, equal to the migration base', async () => {
  await refused(mut((e) => { delete e.scope.baseSha; }), /scope\.baseSha must be the 40-hex/);
  await refused(mut((e) => { e.scope.baseSha = 'c'.repeat(40); }), /equal the migration base sha/);
  await refused(mut((e) => { e.scope.baseShaSource = 'workflow-input'; }), /registered source/);
  await refused(mut((e) => { delete e.scope.baseShaSource; }), /registered source/);
  await refused(mut((e) => { e.scope.baseIsAncestor = false; }), /ancestor/);
  await refused(mut((e) => { delete e.scope.baseIsAncestor; }), /ancestor/);
  const p = mkPolicy(); delete p.liveTargets[TARGET].maintenanceScope.deployedShaSource;
  assert.match(validateLivePolicy(p).join(), /deployedShaSource missing/, 'a scope cannot be registered without a named trusted source for the deployed sha');
});
test('maintenance scope block: kind missing or other, changed paths missing, empty or malformed (a declaration alone is never enough)', async () => {
  await refused(mut((e) => { delete e.scope.kind; }), /only accepts scope\.kind/);
  await refused(mut((e) => { e.scope.kind = 'full-stack'; }), /only accepts scope\.kind/);
  await refused(mut((e) => { delete e.scope.changedPaths; }), /needs scope\.changedPaths/);
  await refused(mut((e) => { e.scope.changedPaths = []; }), /needs scope\.changedPaths/);
  await refused(mut((e) => { e.scope.changedPaths = [''] ; }), /needs scope\.changedPaths/);
  await refused(mut((e) => { e.scope.changedPaths = 'infra/lambda/db-seed/run.mjs'; }), /needs scope\.changedPaths/);
});
test('maintenance scope block: resources must be the function resources only (web, API, TEST, demo and look-alike names refused)', async () => {
  for (const res of ['synthetic-stack-ApiService', 'synthetic-stack-WebBucket', 'synthetic-stack-DbSeedFnABC123-x1Y2-demo', 'kx-test', 'synthetic-stack-DbSeedFn-staging', 'prefix-synthetic-stack-DbSeedFnABC123-x1Y2']) await refused({ resources: [res] }, /not a registered LIVE resource|TEST\/demo\/staging/, res);
  await refused({ resources: [] }, /requires --resources/);
});
test('maintenance scope keeps every existing evidence requirement and every blocked class', async () => {
  await refused(mut((e) => { delete e.restorePoint; }), /no restore point/);
  await refused(mut((e) => { e.ci.checks = []; }), /absent/);
  await refused(mut((e) => { delete e.test; }), /not verified on TEST/);
  await refused(mut((e) => { e.migrations.destructive = ['m.sql: DROP']; e.migrations.additiveOnly = false; }), /destructive/);
  await refused(mut((e) => { e.rollback.docExists = false; }), /does not exist/);
  await refused(mut((e) => { e.window = {}; }), /window reference/);
  await refused(mut((e) => { e.scope.flagValueChanges = ['some.flag=true']; }), /no flag value/);
  for (const k of ['publicActivation', 'publicRegistryPublish', 'destructive', 'dataBackfill', 'ahC2Cutover', 'privilegedAccessChange', 'newSpend']) await refused(mut((e) => { e.scope[k] = true; }), new RegExp(`scope\\.${k} must be explicitly false`), k);
  for (const c of Object.keys(real.liveRules.blockedClasses)) {
    await refused({ classes: [c] }, /blocked class/, `command line ${c}`);
    await refused(mut((e) => { e.scope.classes = [c]; }), /blocked class/, `evidence ${c}`);
  }
});
test('maintenance scope never reads G20 or founder approval, and the gated Clinic target is untouched', async () => {
  const e = good(); e.founderApproval = { approved: true }; e.g20 = 'PASS'; e.scope.changedPaths = ['apps/web/src/App.tsx'];
  await refused({ evidence: e }, /outside the permitted function paths/, 'forged approval fields do not widen the scope');
  const r = await decide({ target: 'clinic-live-pilot', repo: 'kiorly-clinic', sha: SHA, resources: ['kiorly-clinics-management'], policy: real, now: NOW, manifestSrc: '/nonexistent/m.json' });
  assert.equal(r.allowed, false); assert.equal(r.mode, 'GATED');
  assert.ok('clinic-live-pilot' in real.gatedTargets);
  const p = mkPolicy(); p.liveTargets['clinic-live-pilot'] = p.liveTargets[TARGET];
  assert.match(validateLivePolicy(p).join(), /LIVE target ids must start with live:|already a TEST or gated/, 'a gated id cannot be re-registered as a maintenance target');
});
test('maintenance scope registration self-check refuses broad, unanchored or malformed path allow lists', () => {
  const bad = (ms) => validateMaintenanceScope('live:x', ms).join(' | ');
  assert.match(bad(undefined), /must be an object/);
  assert.match(bad({ kind: 'maintenance-function', pathAllow: [] }), /must list the permitted/);
  assert.match(bad({ kind: 'Bad Kind', pathAllow: ['^a$'] }), /kind missing or malformed/);
  assert.match(bad({ kind: KIND, pathAllow: ['infra/lambda/'] }), /anchored/);
  assert.match(bad({ kind: KIND, pathAllow: ['^('] }), /not a valid regex|anchored/);
  for (const broad of ['^.*$', '^apps/.*$', '^infra/.*$', '^.+$', '^apps/web/.*$', '^\\.github/workflows/.*$', '^launch-gates/.*$', '^package(-lock)?\\.json$']) assert.match(bad({ kind: KIND, pathAllow: [broad] }), /may never change/, broad);
  const p = mkPolicy(); p.liveTargets[TARGET].maintenanceScope = { kind: KIND, pathAllow: ['^.*$'] };
  assert.match(validateLivePolicy(p).join(), /may never change/);
  const r = decide(args({ policy: p }));
  return r.then((x) => { assert.equal(x.allowed, false); assert.match(x.reasons.join(), /LIVE policy invalid/, 'a bad registration fails closed'); });
});
test('maintenance scope evidence builder computes the changed paths and the ancestor check from git itself (no caller-supplied list)', () => {
  const calls = [];
  const run = (a) => { calls.push(a); if (a[0] === 'merge-base') return ''; assert.deepEqual(a, ['diff', '--name-only', '--no-renames', `${BASE}..${SHA}`]); return 'infra/lambda/db-seed/run.mjs\n\napps/web/src/x.ts\n'; };
  assert.deepEqual(changedPathsBetween({ base: BASE, head: SHA, cwd: '.', run: (a) => run(a) }), ['infra/lambda/db-seed/run.mjs', 'apps/web/src/x.ts']);
  const api = (p) => /check-runs/.test(p) ? { check_runs: [{ name: 'ci-required', status: 'completed', conclusion: 'success', completed_at: iso(10) }] } : /jobs/.test(p) ? { jobs: [{ steps: [{ name: 'Smoke', conclusion: 'success' }] }] } : { head_sha: SHA, id: 42, path: '.github/workflows/deploy-demo.yml@refs/heads/main', conclusion: 'success', updated_at: iso(30) };
  const base = { target: TARGET, repo: 'kiorly-synthetic', sha: SHA, baseSha: BASE, windowRef: 'w', testRunId: '42', previousArtifact: 'prev', policy, api, changes: [], rollbackDocExists: true, baseShaSource: SRC, now: NOW };
  const ev = collect({ ...base, gitRun: run, changedPaths: ['infra/lambda/db-seed/run.mjs'] });
  assert.equal(ev.scope.kind, KIND); assert.equal(ev.scope.baseSha, BASE); assert.equal(ev.scope.baseShaSource, SRC); assert.equal(ev.scope.baseIsAncestor, true);
  assert.deepEqual(ev.scope.changedPaths, ['infra/lambda/db-seed/run.mjs', 'apps/web/src/x.ts'], 'a changedPaths argument is ignored; git is the only source');
  assert.deepEqual(calls.find((c) => c[0] === 'merge-base'), ['merge-base', '--is-ancestor', BASE, SHA]);
  const notAncestor = collect({ ...base, gitRun: (a) => { if (a[0] === 'merge-base') throw new Error('not ancestor'); return 'infra/lambda/db-seed/run.mjs\n'; } });
  assert.equal(notAncestor.scope.baseIsAncestor, false, 'an unrelated base is recorded as not an ancestor, which the guard refuses');
});
test('the real policy stays inert: no LIVE target registered, no maintenance scope registered without verified resource names, rollback and restore scripts', () => {
  assert.deepEqual(Object.keys(real.liveTargets), []);
  assert.deepEqual(validateLivePolicy(real), []);
});
