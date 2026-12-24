// Routine-LIVE class: allow case, every block case, and every attempt to pass a G20-dependent action through the class.
// All values are synthetic. No network, no AWS, no real resource names: the LIVE target below exists only inside this test's policy copy.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { decide, decideLive, validateLivePolicy } from '../launch-guard.mjs';
import { analyzeMigrations, collect, attachRestorePoint } from '../live-evidence.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const real = JSON.parse(readFileSync(join(HERE, '..', 'guard-policy.json'), 'utf8'));
const SHA = 'a'.repeat(40), BASE = 'b'.repeat(40);
const NOW = '2026-12-26T12:00:00Z';
const iso = (minAgo) => new Date(Date.parse(NOW) - minAgo * 60_000).toISOString();
const TARGET = 'live:synthetic';
const livePolicy = () => {
  const p = structuredClone(real);
  p.liveTargets = { [TARGET]: { repos: ['kiorly-synthetic'], resourceAllow: '(^|[/:._-])synthetic-live-stack($|[/:._-])', testWorkflowPath: '.github/workflows/deploy-kx-test.yml', requiredChecks: ['ci-required'], migrationsDir: 'db/migrations', rollbackDoc: 'docs/ROLLBACK.md', restorePointKind: 'snapshot', progressiveRollout: false, automaticRollback: true, note: 'synthetic' } };
  return p;
};
const policy = livePolicy();
const goodEvidence = () => ({
  target: TARGET, repo: 'kiorly-synthetic', sha: SHA, window: { ref: 'coordinator-window-1' },
  ci: { sha: SHA, checks: [{ name: 'ci-required', conclusion: 'success' }], allRequiredGreen: true },
  test: { sha: SHA, runId: '42', environment: 'kx-test', workflowPath: '.github/workflows/deploy-kx-test.yml', conclusion: 'success', smokePassed: true, verifiedAtUtc: iso(60) },
  migrations: { checked: true, sha: SHA, baseSha: BASE, dir: 'db/migrations', destructive: [], dataRewriting: [], modifiedExisting: [], additiveOnly: true },
  rollback: { doc: 'docs/ROLLBACK.md', docExists: true, previousArtifact: 'previous-image-id', needsDataRewrite: false, automatic: true },
  scope: { classes: [], flagValueChanges: [], publicActivation: false, publicRegistryPublish: false, destructive: false, dataBackfill: false, ahC2Cutover: false, privilegedAccessChange: false, newSpend: false },
  rollout: { mode: 'all-at-once' },
  restorePoint: { id: 'snap-1', kind: 'snapshot', takenAtUtc: iso(5), restoreCheck: { passed: true, checkedAtUtc: iso(2) } },
});
const args = (o = {}) => ({ target: TARGET, repo: 'kiorly-synthetic', sha: SHA, resources: ['synthetic-live-stack'], evidence: goodEvidence(), phase: 'predeploy', policy, now: NOW, manifestSrc: '/nonexistent/never-read.json', ...o });
const run = (o) => decide(args(o));
const refusedWith = async (o, re, msg) => { const r = await run(o); assert.equal(r.allowed, false, msg ?? re); assert.match(r.reasons.join(' | '), re, msg); return r; };
const mut = (fn) => { const e = goodEvidence(); fn(e); return { evidence: e }; };

// ---- allow ------------------------------------------------------------------------------------------------------------------------------------------
test('LIVE allow: complete evidence passes both phases, with NO manifest at all (G20 and founder approval are never read)', async () => {
  const r = await run({}); assert.equal(r.allowed, true, r.reasons.join('; ')); assert.equal(r.mode, 'LIVE_ROUTINE');
  assert.match(r.reasons[0], /G20 and founder approval were not consulted/);
  const pre = goodEvidence(); delete pre.restorePoint;
  assert.equal((await run({ evidence: pre, phase: 'preflight' })).allowed, true, 'preflight does not need the restore point yet');
});
test('LIVE allow does not depend on the launch manifest: an unreachable URL, a NO_GO manifest and a bogus approval change nothing', async () => {
  for (const manifestSrc of ['https://127.0.0.1:9/none.json', join(HERE, '..', 'launch-manifest.json'), undefined]) assert.equal((await run({ manifestSrc })).allowed, true);
  const dir = mkdtempSync(join(tmpdir(), 'lg-live-')); const f = join(dir, 'm.json');
  writeFileSync(f, JSON.stringify({ founderApproval: { approved: true, targets: [TARGET] }, gates: [] }));
  assert.equal((await run({ manifestSrc: f })).allowed, true, 'a (forged) approval in a manifest is simply not read');
  const e = goodEvidence(); e.founderApproval = { approved: true }; e.g20 = 'PASS';
  assert.equal((await run({ evidence: e })).allowed, true, 'approval-shaped fields in the evidence are ignored, not required and not honoured');
});
test('LIVE allow: the real policy carries NO registered LIVE target yet (inert), and every registration passes the policy self-check', () => {
  assert.deepEqual(Object.keys(real.liveTargets), []);
  assert.deepEqual(validateLivePolicy(real), []);
  assert.deepEqual(validateLivePolicy(policy), []);
});
test('LIVE allow: the code path never touches the evaluator or the manifest (source check)', () => {
  const src = readFileSync(join(HERE, '..', 'launch-guard.mjs'), 'utf8');
  const body = src.slice(src.indexOf('export function decideLive'), src.indexOf('export async function decide('));
  for (const word of ['loadManifest', 'evaluate(', 'founderApproval', 'manifestSrc', 'VERDICT_ELIGIBLE', 'launch-manifest']) assert.equal(body.includes(word), false, `decideLive must not use ${word}`);
});

// ---- block: target, repo, sha, resources --------------------------------------------------------------------------------------------------------------
test('LIVE block: unregistered target, wrong repo, short sha, missing resources, TEST or demo resources, unregistered resources', async () => {
  const unknown = await decide(args({ target: 'live:other', manifestSrc: join(HERE, '..', 'launch-manifest.json') }));
  assert.equal(unknown.allowed, false); assert.equal(unknown.mode, 'GATED', 'an unregistered live: id is just an unknown gated target');
  await refusedWith({ repo: 'kiorly-lab' }, /not registered for LIVE target/);
  await refusedWith({ sha: 'abc123' }, /40-hex/);
  await refusedWith({ resources: [] }, /requires --resources/);
  for (const res of ['kx-test', 'kiorly-clinics-management-demo', 'synthetic-live-stack-staging', 'synthetic-live-stack-sandbox']) await refusedWith({ resources: [res] }, /TEST\/demo\/staging|not a registered LIVE resource/, res);
  await refusedWith({ resources: ['some-other-stack'] }, /not a registered LIVE resource/);
  await refusedWith({ resources: ['synthetic-live-stack', 'kx-test'] }, /TEST\/demo\/staging/, 'one bad resource refuses the whole call');
});
test('LIVE block: evidence missing, for another target, repo or sha, or without a coordinator window reference', async () => {
  await refusedWith({ evidence: undefined }, /evidence file missing/);
  await refusedWith(mut((e) => { e.target = 'live:other'; }), /different target/);
  await refusedWith(mut((e) => { e.repo = 'kiorly-lab'; }), /different repo/);
  await refusedWith(mut((e) => { e.sha = 'c'.repeat(40); }), /different sha/);
  await refusedWith(mut((e) => { e.window = {}; }), /window reference/);
});

// ---- block: each required evidence item ----------------------------------------------------------------------------------------------------------------
test('LIVE block: CI not green on the exact sha', async () => {
  await refusedWith(mut((e) => { e.ci.sha = 'c'.repeat(40); }), /no CI evidence for this exact sha/);
  await refusedWith(mut((e) => { e.ci.checks = [{ name: 'ci-required', conclusion: 'failure' }]; }), /required check "ci-required" is not success/);
  await refusedWith(mut((e) => { e.ci.checks = []; }), /absent/);
  await refusedWith(mut((e) => { e.ci.allRequiredGreen = false; }), /all required checks green/);
  await refusedWith(mut((e) => { delete e.ci; }), /no CI evidence/);
});
test('LIVE block: the same sha is not verified on TEST (missing, other sha, failed run, no smoke, wrong workflow, stale, future, bad environment)', async () => {
  await refusedWith(mut((e) => { delete e.test; }), /not verified on TEST/);
  await refusedWith(mut((e) => { e.test.sha = 'c'.repeat(40); }), /not verified on TEST/);
  await refusedWith(mut((e) => { e.test.conclusion = 'failure'; }), /conclusion is failure/);
  await refusedWith(mut((e) => { e.test.smokePassed = false; }), /smoke evidence/);
  await refusedWith(mut((e) => { e.test.workflowPath = '.github/workflows/anything-else.yml'; }), /registered TEST deploy workflow/);
  await refusedWith(mut((e) => { e.test.runId = ''; }), /no run id/);
  await refusedWith(mut((e) => { e.test.verifiedAtUtc = iso(73 * 60); }), /older than 72 h/);
  await refusedWith(mut((e) => { e.test.verifiedAtUtc = iso(-30); }), /future/);
  await refusedWith(mut((e) => { e.test.environment = 'production'; }), /not an accepted TEST environment/);
  assert.equal((await run(mut((e) => { e.test.environment = 'staging'; }))).allowed, true, 'staging counts as TEST (coordinator ruling 2)');
});
test('LIVE block: additive-migration check missing, for another sha or directory, no base sha, or not additive', async () => {
  await refusedWith(mut((e) => { delete e.migrations; }), /migration check was not run/);
  await refusedWith(mut((e) => { e.migrations.checked = false; }), /not run/);
  await refusedWith(mut((e) => { e.migrations.sha = 'c'.repeat(40); }), /different sha/);
  await refusedWith(mut((e) => { e.migrations.dir = 'other/dir'; }), /different directory/);
  await refusedWith(mut((e) => { e.migrations.baseSha = ''; }), /no base sha/);
  await refusedWith(mut((e) => { e.migrations.destructive = ['m.sql: DROP']; e.migrations.additiveOnly = false; }), /destructive/);
  await refusedWith(mut((e) => { e.migrations.dataRewriting = ['m.sql: UPDATE ... SET']; e.migrations.additiveOnly = false; }), /dataRewriting/);
  await refusedWith(mut((e) => { e.migrations.modifiedExisting = ['M old.sql']; e.migrations.additiveOnly = false; }), /modifiedExisting/);
  await refusedWith(mut((e) => { e.migrations.additiveOnly = false; }), /additiveOnly/);
  await refusedWith(mut((e) => { delete e.migrations.destructive; }), /field destructive missing/);
});
test('LIVE block: rollback not documented, no previous artifact, needs a data rewrite, or automatic rollback promised but not provided', async () => {
  await refusedWith(mut((e) => { delete e.rollback; }), /rollback document/);
  await refusedWith(mut((e) => { e.rollback.doc = 'docs/OTHER.md'; }), /rollback document/);
  await refusedWith(mut((e) => { e.rollback.docExists = false; }), /does not exist/);
  await refusedWith(mut((e) => { e.rollback.previousArtifact = ''; }), /previous artifact/);
  await refusedWith(mut((e) => { e.rollback.needsDataRewrite = true; }), /data rewrite/);
  await refusedWith(mut((e) => { e.rollback.automatic = false; }), /automatic rollback/);
});
test('LIVE block: restore point missing, stale, from the future, wrong kind, check failed or older than the point (predeploy only)', async () => {
  await refusedWith(mut((e) => { delete e.restorePoint; }), /no restore point/);
  await refusedWith(mut((e) => { e.restorePoint.takenAtUtc = iso(61); e.restorePoint.restoreCheck.checkedAtUtc = iso(60); }), /older than 60 min/);
  await refusedWith(mut((e) => { e.restorePoint.takenAtUtc = iso(-30); }), /future/);
  await refusedWith(mut((e) => { e.restorePoint.kind = 'logical-dump'; }), /not the registered/);
  await refusedWith(mut((e) => { e.restorePoint.restoreCheck.passed = false; }), /restore check did not pass/);
  await refusedWith(mut((e) => { delete e.restorePoint.restoreCheck; }), /restore check did not pass/);
  await refusedWith(mut((e) => { e.restorePoint.restoreCheck.checkedAtUtc = iso(10); }), /before the restore point/);
});
test('LIVE block: progressive rollout is mandatory where the target supports it; the rollout mode must be declared', async () => {
  const p = livePolicy(); p.liveTargets[TARGET].progressiveRollout = true;
  const r = await decide(args({ policy: p })); assert.equal(r.allowed, false); assert.match(r.reasons.join(), /progressive is mandatory/);
  const e = goodEvidence(); e.rollout.mode = 'progressive'; assert.equal((await decide(args({ policy: p, evidence: e }))).allowed, true);
  await refusedWith(mut((e2) => { delete e2.rollout; }), /rollout mode not declared/);
});

// ---- block: classes that stay outside the routine class, and every G20-dependent attempt -----------------------------------------------------------------
const BLOCKED = ['g20', 'launch-approval', 'founder-approval', 'public-activation', 'mfa-gated-flag', 'launch-locked-flag', 'flag-activation', 'public-registry-publish', 'destructive-operation', 'data-backfill', 'ah-c2-cutover', 'privileged-access-change', 'new-spend'];
test('LIVE block: every blocked class is refused, whether declared on the command line or inside the evidence, in any spelling', async () => {
  for (const c of BLOCKED) {
    await refusedWith({ classes: [c] }, new RegExp(`blocked class "${c}"`), `cli ${c}`);
    await refusedWith(mut((e) => { e.scope.classes = [c]; }), new RegExp(`blocked class "${c}"`), `evidence ${c}`);
  }
  await refusedWith({ classes: ['G20'] }, /blocked class "g20"/, 'upper case');
  await refusedWith({ classes: ['Launch Locked Flag'] }, /launch-locked-flag/, 'spaces');
  await refusedWith({ classes: ['MFA_GATED_FLAG'] }, /mfa-gated-flag/, 'underscores');
  assert.equal((await run({ classes: ['bugfix', 'additive-column'] })).allowed, true, 'ordinary change classes are fine');
});
test('LIVE block: scope booleans must be explicitly false and no flag value may change', async () => {
  for (const k of ['publicActivation', 'publicRegistryPublish', 'destructive', 'dataBackfill', 'ahC2Cutover', 'privilegedAccessChange', 'newSpend']) {
    await refusedWith(mut((e) => { e.scope[k] = true; }), new RegExp(`scope\\.${k}`), `${k}=true`);
    await refusedWith(mut((e) => { delete e.scope[k]; }), new RegExp(`scope\\.${k}`), `${k} absent`);
  }
  await refusedWith(mut((e) => { e.scope.flagValueChanges = ['clinic.some_flag']; }), /changes no flag value/);
  await refusedWith(mut((e) => { delete e.scope.flagValueChanges; }), /changes no flag value/);
  await refusedWith(mut((e) => { delete e.scope; }), /scope not declared/);
});
test('attempts to pass G20-dependent actions through the LIVE class do not work', async () => {
  // 1. the gated targets stay gated and keep needing the evaluator plus founder approval; a complete LIVE evidence file does not open them
  const manifest = join(HERE, '..', 'launch-manifest.json');
  for (const target of ['clinic-live-pilot', 'tofu-prod', 'tofu-staging', 'package-publish', 'public-sites-release', 'mobile-store-release']) {
    const r = await decide(args({ target, manifestSrc: manifest })); assert.equal(r.allowed, false, target); assert.equal(r.mode, 'GATED', target);
  }
  // 2. a gated target id cannot be re-registered as a LIVE target (it would skip the approval)
  for (const id of ['clinic-live-pilot', 'tofu-prod', 'package-publish']) {
    const p = livePolicy(); p.liveTargets[id] = structuredClone(p.liveTargets[TARGET]);
    assert.match(validateLivePolicy(p).join(), /already a TEST or gated target|must start with live:/, id);
    const r = await decide(args({ target: id, policy: p, manifestSrc: manifest })); assert.equal(r.allowed, false, id);
  }
  // 3. a TEST target id cannot be re-registered either
  const p3 = livePolicy(); p3.liveTargets['kx-test:lab'] = structuredClone(p3.liveTargets[TARGET]); assert.match(validateLivePolicy(p3).join(), /already a TEST or gated/);
  // 4. weakening the rules in a policy copy is refused: the blocked classes cannot be removed
  for (const c of ['g20', 'public-activation', 'launch-locked-flag', 'mfa-gated-flag', 'ah-c2-cutover']) {
    const p = livePolicy(); delete p.liveRules.blockedClasses[c];
    assert.match(validateLivePolicy(p).join(), new RegExp(`must keep "${c}"`), c);
    const r = await decide(args({ policy: p, classes: [c] })); assert.equal(r.allowed, false, `class ${c} with a weakened policy`);
  }
  // 5. a LIVE resource regex that also matches kx-test or demo resources is refused
  const p5 = livePolicy(); p5.liveTargets[TARGET].resourceAllow = '.*';
  assert.match(validateLivePolicy(p5).join(), /matches a TEST or demo resource/);
  assert.equal((await decide(args({ policy: p5, resources: ['kx-test'] }))).allowed, false);
  // 6. the LIVE class is not reachable with the TEST allow-list: a kx-test target refuses a LIVE resource and a LIVE target refuses kx-test resources
  assert.equal((await decide(args({ target: 'kx-test:lab', repo: 'kiorly-lab', resources: ['synthetic-live-stack'] }))).allowed, false);
});
test('LIVE policy registration: a target without a rollback path, an explicit LIVE resource, a TEST workflow or explicit rollback and rollout decisions is not registrable', () => {
  const need = ['rollbackDoc', 'resourceAllow', 'testWorkflowPath', 'restorePointKind', 'automaticRollback', 'progressiveRollout', 'requiredChecks', 'repos', 'migrationsDir'];
  for (const k of need) { const p = livePolicy(); delete p.liveTargets[TARGET][k]; assert.notEqual(validateLivePolicy(p).length, 0, `missing ${k} must be refused`); }
  const p = livePolicy(); p.liveTargets[TARGET].rollbackDoc = ''; assert.match(validateLivePolicy(p).join(), /rollbackDoc missing/);
  const bad = livePolicy(); bad.liveTargets['no-prefix'] = structuredClone(bad.liveTargets[TARGET]); assert.match(validateLivePolicy(bad).join(), /must start with live:/);
  const noRules = livePolicy(); delete noRules.liveRules; assert.match(validateLivePolicy(noRules).join(), /without liveRules/);
  const nullDb = livePolicy(); nullDb.liveTargets[TARGET].migrationsDir = null; assert.deepEqual(validateLivePolicy(nullDb), []);
});
test('an invalid LIVE policy fails closed (nothing is allowed)', async () => {
  const p = livePolicy(); delete p.liveTargets[TARGET].rollbackDoc;
  const r = await decide(args({ policy: p })); assert.equal(r.allowed, false); assert.match(r.reasons.join(), /LIVE policy invalid/);
  await refusedWith({ phase: 'later' }, /unknown --phase/);
});
test('LAUNCH_GUARD_* variables are ignored and reported on the LIVE path too', async () => {
  const r = await run({ env: { LAUNCH_GUARD_OVERRIDE: '1' }, evidence: undefined }); assert.equal(r.allowed, false); assert.equal(r.notes.length, 1);
});

// ---- CLI --------------------------------------------------------------------------------------------------------------------------------------------
test('CLI: LIVE target through the real policy is refused (nothing registered), and through a registered policy copy is exit 0 only with full evidence', () => {
  const g = join(HERE, '..', 'launch-guard.mjs'); const dir = mkdtempSync(join(tmpdir(), 'lg-live-cli-'));
  const pol = join(dir, 'policy.json'); writeFileSync(pol, JSON.stringify(policy));
  const ev = join(dir, 'ev.json'); const e = goodEvidence(); e.test.verifiedAtUtc = new Date(Date.now() - 3_600_000).toISOString(); e.restorePoint.takenAtUtc = new Date(Date.now() - 300_000).toISOString(); e.restorePoint.restoreCheck.checkedAtUtc = new Date(Date.now() - 120_000).toISOString();
  writeFileSync(ev, JSON.stringify(e));
  const common = ['--target', TARGET, '--repo', 'kiorly-synthetic', '--sha', SHA, '--resources', 'synthetic-live-stack', '--manifest', join(dir, 'missing.json')];
  const ok = spawnSync('node', [g, ...common, '--policy', pol, '--evidence', ev, '--phase', 'predeploy'], { encoding: 'utf8', env: { ...process.env, LAUNCH_GUARD_OVERRIDE: '1' } });
  assert.equal(ok.status, 0, ok.stdout); assert.match(ok.stdout, /allowed \[LIVE_ROUTINE\]/);
  const noEv = spawnSync('node', [g, ...common, '--policy', pol], { encoding: 'utf8' }); assert.equal(noEv.status, 1); assert.match(noEv.stdout, /neither read nor a substitute/);
  const g20 = spawnSync('node', [g, ...common, '--policy', pol, '--evidence', ev, '--classes', 'g20'], { encoding: 'utf8' }); assert.equal(g20.status, 1); assert.match(g20.stdout, /blocked class "g20"/);
  const realPol = spawnSync('node', [g, ...common, '--evidence', ev], { encoding: 'utf8' }); assert.equal(realPol.status, 1, 'the shipped policy registers no LIVE target yet');
  assert.equal(spawnSync('node', [g, ...common, '--policy', pol, '--evidence', join(dir, 'nope.json')], { encoding: 'utf8' }).status, 1, 'unreadable evidence refuses');
});

// ---- additive-migration analysis -----------------------------------------------------------------------------------------------------------------------
const add = (sql, path = 'db/migrations/20270101000000_x/migration.sql') => ({ status: 'A', path, sql });
test('migrations: additive statements pass (create table/index, nullable or defaulted column, relax NOT NULL, drop default, plain INSERT, drop index)', () => {
  const r = analyzeMigrations([add(`
    -- comment mentioning DROP TABLE and DELETE FROM is ignored
    CREATE TABLE "Thing" ("id" TEXT NOT NULL, "name" TEXT, CONSTRAINT "Thing_pkey" PRIMARY KEY ("id"));
    CREATE UNIQUE INDEX "Thing_name_key" ON "Thing"("name");
    ALTER TABLE "Org" ADD COLUMN "tier" TEXT, ADD COLUMN "active" BOOLEAN NOT NULL DEFAULT true;
    ALTER TABLE "Org" ALTER COLUMN "legacy" DROP NOT NULL;
    ALTER TABLE "Org" ALTER COLUMN "x" DROP DEFAULT;
    ALTER TABLE "Org" ADD CONSTRAINT "Org_t_fkey" FOREIGN KEY ("tid") REFERENCES "T"("id");
    INSERT INTO "FeatureFlag" ("key", "note") VALUES ('a.b', 'DROP TABLE is only text here');
    DROP INDEX IF EXISTS "old_idx";
    ALTER TYPE "Kind" ADD VALUE 'NEW';`)]);
  assert.equal(r.additiveOnly, true, JSON.stringify(r)); assert.equal(r.added.length, 1);
});
test('migrations: every destructive or data-rewriting pattern is found', () => {
  const cases = {
    'DROP TABLE "A";': 'destructive', 'DROP SCHEMA s CASCADE;': 'destructive', 'DROP TYPE "K";': 'destructive', 'DROP VIEW v;': 'destructive',
    'ALTER TABLE "A" DROP COLUMN "c";': 'destructive', 'ALTER TABLE "A" DROP CONSTRAINT "k";': 'destructive', 'TRUNCATE "A";': 'destructive',
    'ALTER TABLE "A" RENAME COLUMN "a" TO "b";': 'destructive', 'ALTER TABLE "A" RENAME TO "B";': 'destructive', 'ALTER TYPE "K" RENAME VALUE \'a\' TO \'b\';': 'destructive',
    'ALTER TABLE "A" ALTER COLUMN "c" TYPE INTEGER USING "c"::integer;': 'destructive', 'ALTER TABLE "A" ALTER COLUMN "c" SET DATA TYPE TEXT;': 'destructive',
    'ALTER TABLE "A" ALTER COLUMN "c" SET NOT NULL;': 'destructive', 'ALTER TABLE "A" ADD COLUMN "c" TEXT NOT NULL;': 'destructive',
    'DELETE FROM "A" WHERE x = 1;': 'dataRewriting', 'UPDATE "A" SET "c" = 1;': 'dataRewriting',
    'INSERT INTO "A"("k") VALUES (1) ON CONFLICT ("k") DO UPDATE SET "k" = 2;': 'dataRewriting', 'COPY "A" FROM \'/tmp/x\';': 'dataRewriting',
    'DO $$ BEGIN DELETE FROM "A"; END $$;': 'dataRewriting', 'DO $b$ BEGIN DROP TABLE "A"; END $b$;': 'destructive',
  };
  for (const [sql, bucket] of Object.entries(cases)) {
    const r = analyzeMigrations([add(sql)]); assert.equal(r.additiveOnly, false, sql); assert.ok(r[bucket].length > 0, `${sql} -> ${bucket}`);
  }
});
test('migrations: editing, deleting or renaming an existing migration is never additive', () => {
  for (const status of ['M', 'D', 'R', 'T']) { const r = analyzeMigrations([{ status, path: 'db/migrations/old/migration.sql' }]); assert.equal(r.additiveOnly, false, status); assert.equal(r.modifiedExisting.length, 1); }
  assert.equal(analyzeMigrations([]).additiveOnly, true, 'no migration change at all is additive');
});

// ---- evidence builder (injected GitHub fetcher: no network) -----------------------------------------------------------------------------------------
const fakeApi = (over = {}) => (path) => {
  if (path.includes('/check-runs')) return over.checks ?? { check_runs: [{ name: 'ci-required', status: 'completed', conclusion: 'success', completed_at: iso(30) }, { name: 'other', status: 'completed', conclusion: 'failure', completed_at: iso(30) }] };
  if (path.endsWith('/jobs?per_page=100')) return over.jobs ?? { jobs: [{ steps: [{ name: 'Deploy', conclusion: 'success' }, { name: 'Smoke suite (kx-test)', conclusion: 'success' }] }] };
  if (path.includes('/actions/runs/')) return over.run ?? { id: 42, head_sha: SHA, path: '.github/workflows/deploy-kx-test.yml@refs/heads/main', conclusion: 'success', updated_at: iso(60) };
  throw new Error(`unexpected ${path}`);
};
const base = { target: TARGET, repo: 'kiorly-synthetic', sha: SHA, baseSha: BASE, windowRef: 'w1', testRunId: '42', previousArtifact: 'prev', policy, changes: [add('CREATE TABLE "T" ("id" TEXT);')], rollbackDocExists: true, now: NOW };
test('evidence builder: a clean release collects evidence the guard accepts end to end (including the restore point attach)', async () => {
  const ev = attachRestorePoint(collect({ ...base, api: fakeApi() }), { id: 'snap-1', kind: 'snapshot', takenAtUtc: iso(5), restoreCheck: { passed: true, checkedAtUtc: iso(2) } });
  const r = await decide(args({ evidence: ev })); assert.equal(r.allowed, true, r.reasons.join('; '));
});
test('evidence builder: failures in GitHub data become refusals (red check, absent check, other head sha, failed run, smoke missing or failed, destructive migration)', async () => {
  const rp = { id: 's', kind: 'snapshot', takenAtUtc: iso(5), restoreCheck: { passed: true, checkedAtUtc: iso(2) } };
  const go = async (b, over, re) => { const r = await decide(args({ evidence: attachRestorePoint(collect({ ...base, ...b, api: fakeApi(over) }), rp) })); assert.equal(r.allowed, false, re); assert.match(r.reasons.join(), re); };
  await go({}, { checks: { check_runs: [{ name: 'ci-required', status: 'completed', conclusion: 'failure', completed_at: iso(1) }] } }, /ci-required/);
  await go({}, { checks: { check_runs: [] } }, /absent/);
  await go({}, { checks: { check_runs: [{ name: 'ci-required', status: 'in_progress' }] } }, /in_progress/);
  await go({}, { run: { id: 42, head_sha: 'c'.repeat(40), path: '.github/workflows/deploy-kx-test.yml@x', conclusion: 'success', updated_at: iso(60) } }, /not verified on TEST/);
  await go({}, { run: { id: 42, head_sha: SHA, path: '.github/workflows/deploy-kx-test.yml@x', conclusion: 'cancelled', updated_at: iso(60) } }, /conclusion is cancelled/);
  await go({}, { jobs: { jobs: [{ steps: [{ name: 'Deploy', conclusion: 'success' }] }] } }, /smoke evidence/);
  await go({}, { jobs: { jobs: [{ steps: [{ name: 'Smoke', conclusion: 'failure' }] }] } }, /smoke evidence/);
  await go({ changes: [add('DROP TABLE "T";')] }, {}, /destructive/);
  await go({ changes: [{ status: 'M', path: 'db/migrations/old.sql' }] }, {}, /modifiedExisting/);
  await go({ rollbackDocExists: false }, {}, /does not exist/);
  await go({ flagChanges: ['a.b'] }, {}, /no flag value/);
  await go({ classes: ['g20'] }, {}, /blocked class "g20"/);
  await go({ testEnvironment: 'production' }, {}, /not an accepted TEST environment/);
  await go({ rollbackAutomatic: false }, {}, /automatic rollback/);
});
test('evidence builder refuses an unregistered target and never records approval or G20 anywhere', () => {
  assert.throws(() => collect({ ...base, target: 'live:nope', api: fakeApi() }), /not a registered LIVE target/);
  const text = JSON.stringify(collect({ ...base, api: fakeApi() }));
  for (const w of ['founderApproval', 'G20', 'launch-manifest']) assert.equal(text.includes(w), false, w);
});
