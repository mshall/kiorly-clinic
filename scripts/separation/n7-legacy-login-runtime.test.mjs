// SEP-N7-H0 (A6): behavioural tests of the N7 retire/restore documents and the verifier against a REAL throwaway local postgres:16 container (synthetic roles and secrets, no AWS, no real host).
// Skipped with a clear message when Docker or the local image postgres:16 is missing. The container is removed in `after`. FIXTURE_TESTED only: this is not N7 evidence.
// Mutants killed here: remove the pinned hash check, drop the terminate step, make the dry run commit, invert the verifier's negative login test (see n7-mutants.mjs).
import test, { before, after, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { rd, render, pins, dockerReady, startPg, reset, roleState, secretFingerprint, sessionCount, openSession, openServices, makeHost, sleep, SERVICES, LEGACY, INDEPENDENT } from './n7-harness.mjs';

const skip = dockerReady();
if (skip) console.log(`# SKIPPED n7 runtime tests: ${skip}`);
const opts = skip ? { skip } : {};
let pg; let host; let held = [];
const BRIDGE = 'kiorly_marketplace:login,kiorly_provider:login,platform:login';
const RETIRED = 'kiorly_marketplace:nologin,kiorly_provider:nologin,platform:nologin';

before(() => { if (!skip) pg = startPg(); }, { timeout: 180000 });
after(() => { if (pg) pg.stop(); });
beforeEach(() => { if (skip) return; reset(pg); host = makeHost(pg); held = []; });
afterEach(() => { for (const s of held) s.close(); held = []; });
const services = async () => { held.push(...await openServices(pg)); };
const legacySession = async (role = 'platform', db = 'platform', o = {}) => { const s = await openSession(pg, role, db, o); held.push(s); return s; };
const run = (which, action, env = {}, pin) => host.run(render(which, { action, ...(pin ? { pin } : {}) }), env);

test('dry run: all gates pass, plan printed, nothing changes, no session is ended', opts, async () => {
  await services(); await legacySession(); await sleep(1500);
  const fp = secretFingerprint(pg);
  const r = run('retire', 'dry');
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /sql_hashes=match/);
  assert.match(r.out, /dry_run_changed_nothing=yes/);
  assert.match(r.out, /legacy_after_in_this_transaction\nkiorly_marketplace\|f/, 'the plan shows NOLOGIN inside the rolled-back transaction');
  assert.equal(roleState(pg), BRIDGE, 'kills "dry run commits"');
  assert.equal(sessionCount(pg, 'platform'), 1, 'the dry run ends no session');
  assert.equal(secretFingerprint(pg), fp);
  assert.doesNotMatch(r.out, /synthetic-/, 'no secret value is printed');
});

test('apply: NOLOGIN committed, every legacy session ended, secrets and independent sessions untouched, idempotent second run', opts, async () => {
  await services(); await legacySession(); await legacySession('kiorly_provider', 'kiorly_provider'); await sleep(1500);
  const fp = secretFingerprint(pg);
  const r = run('retire', 'apply');
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /retired=yes/);
  assert.equal(roleState(pg), RETIRED);
  for (const l of LEGACY) assert.equal(sessionCount(pg, l), 0, `${l} sessions ended (kills "drop the terminate step")`);
  assert.equal(secretFingerprint(pg), fp, 'no password was changed or rotated');
  for (const s of SERVICES) { assert.equal(sessionCount(pg, s.run), 1); assert.equal(sessionCount(pg, s.job), 1); }
  const again = run('retire', 'apply');
  assert.equal(again.status, 0, again.out);
  assert.equal(roleState(pg), RETIRED);
  assert.doesNotMatch(r.out + again.out, /synthetic-/);
});

test('refused (exit 4, nothing changed) when a service is not connected through its independent role', opts, async () => {
  await services(); await sleep(1200);
  pg.su(`select pg_terminate_backend(pid) from pg_stat_activity where usename='kiorly_provider_jobs'`);
  await sleep(500);
  const r = run('retire', 'apply');
  assert.equal(r.status, 4, r.out);
  assert.match(r.out, /gate service_jobs_connected_kiorly_provider: FAIL/);
  assert.match(r.out, /plan_blocked=yes/);
  assert.equal(roleState(pg), BRIDGE);
  const d = run('retire', 'dry');
  assert.equal(d.status, 4, 'a dry run reports the same block');
});

// L1 (Q-1019, independent PR 1116 review): every independent service session gate, not only kiorly_provider_jobs above, must refuse the
// retirement (exit 4, nothing changed). One test per gate: the runtime session of all three pairs and the jobs session of platform and
// marketplace (the two pairs the test above does not cover). The runtime tests are what kill the surviving mutant
// R4-runtime-connected-gate-always-passes (n7-mutants.mjs): the static name guard still passes when the gate always answers 1.
for (const [role, db, kind] of [
  ['kiorly_platform_runtime', 'platform', 'runtime'],
  ['kiorly_provider_runtime', 'kiorly_provider', 'runtime'],
  ['kiorly_marketplace_runtime', 'kiorly_marketplace', 'runtime'],
  ['kiorly_platform_jobs', 'platform', 'jobs'],
  ['kiorly_marketplace_jobs', 'kiorly_marketplace', 'jobs'],
]) {
  test(`refused (exit 4, nothing changed) when the ${kind} session of ${db} is missing (gate service_${kind}_connected_${db})`, opts, async () => {
    await services(); await sleep(1200);
    pg.su(`select pg_terminate_backend(pid) from pg_stat_activity where usename='${role}'`);
    await sleep(500);
    const r = run('retire', 'apply');
    assert.equal(r.status, 4, r.out);
    assert.match(r.out, new RegExp(`gate service_${kind}_connected_${db}: FAIL`));
    assert.match(r.out, /plan_blocked=yes failed_gates=1/);
    assert.equal(roleState(pg), BRIDGE);
    const d = run('retire', 'dry');
    assert.equal(d.status, 4, 'a dry run reports the same block');
  });
}

test('refused (exit 4) when a legacy session is in flight or a legacy connection is recent', opts, async () => {
  await services(); await legacySession('platform', 'platform', { sleepSecs: 30 }); await sleep(1500);
  let r = run('retire', 'apply');
  assert.equal(r.status, 4, r.out);
  assert.match(r.out, /gate legacy_no_inflight_session: FAIL/);
  assert.equal(roleState(pg), BRIDGE);
  for (const s of held) s.close(); held = [];
  await services(); await legacySession('kiorly_marketplace', 'kiorly_marketplace');
  r = run('retire', 'apply', { KX_N7_RECENT_SECS: '3600' });
  assert.equal(r.status, 4, r.out);
  assert.match(r.out, /gate legacy_no_recent_connection: FAIL/);
  assert.equal(roleState(pg), BRIDGE);
  assert.equal(sessionCount(pg, 'kiorly_marketplace'), 1, 'nothing was ended on a refusal');
});

test('refused (exit 4) when a legacy login still owns a table', opts, async () => {
  await services();
  pg.su('CREATE TABLE public.n7_legacy_owned (id int); ALTER TABLE public.n7_legacy_owned OWNER TO kiorly_provider;', 'kiorly_provider');
  const r = run('retire', 'apply');
  assert.equal(r.status, 4, r.out);
  assert.match(r.out, /gate legacy_owns_no_table_kiorly_provider: FAIL/);
  assert.equal(roleState(pg), BRIDGE);
});

test('pinned hash (kills "remove the pinned hash check"): a wrong constant or a tampered SQL runs nothing (exit 6)', opts, async () => {
  await services(); await sleep(1200);
  const wrong = pins(); wrong.retire = '0'.repeat(63) + '1';
  let r = host.run(render('retire', { action: 'apply', pin: wrong }));
  assert.equal(r.status, 6, r.out);
  assert.match(r.out, /refused: retire sql hash differs from the pinned constant/);
  assert.equal(roleState(pg), BRIDGE);
  // the SQL travelling in the document differs from the pinned constant: a DROP-free change is still refused
  const tampered = rd('n7-legacy-login-retire.sql') + 'ALTER ROLE platform CONNECTION LIMIT 0;\n';
  r = host.run(render('retire', { action: 'apply', sql: { 'n7-legacy-login-retire.sql': tampered } }));
  assert.equal(r.status, 6, r.out);
  assert.equal(roleState(pg), BRIDGE);
  assert.equal(pg.su(`select rolconnlimit from pg_roles where rolname='platform'`), '-1');
  const t2 = rd('n7-legacy-login-terminate.sql').replace('pg_backend_pid()', 'pg_backend_pid() OR true');
  r = host.run(render('retire', { action: 'apply', sql: { 'n7-legacy-login-terminate.sql': t2 } }));
  assert.equal(r.status, 6, r.out);
  assert.match(r.out, /terminate sql hash differs/);
  r = host.run(render('restore', { action: 'dry', pin: { ...pins(), restore: 'f'.repeat(64) } }));
  assert.equal(r.status, 6, r.out);
});

test('refusals before any change: unknown action, not the TEST host, deploy lock held', opts, async () => {
  await services(); await sleep(1200);
  let r = host.run(render('retire', { action: 'apply; id' }));
  assert.equal(r.status, 2, r.out);
  assert.match(r.out, /refused: unknown action/);
  r = run('retire', 'apply', { N7_TEST_ENV: 'live' });
  assert.equal(r.status, 2, r.out);
  assert.match(r.out, /refused: not the TEST host/);
  r = run('retire', 'apply', { N7_TEST_LOCK_HELD: '1' });
  assert.equal(r.status, 75, r.out);
  r = host.run(render('restore', { action: 'apply' }));
  assert.equal(r.status, 2, 'restore does not accept the retire word');
  assert.equal(roleState(pg), BRIDGE);
});

test('restore: dry changes nothing, restore gives LOGIN back with the same secrets, idempotent; a missing secret refuses', opts, async () => {
  await services(); await legacySession(); await sleep(1500);
  assert.equal(run('retire', 'apply').status, 0);
  const fp = secretFingerprint(pg);
  let r = run('restore', 'dry');
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /dry_run_changed_nothing=yes/);
  assert.equal(roleState(pg), RETIRED);
  // a legacy role without a stored secret: a restored LOGIN would not restore anything
  pg.su('ALTER ROLE kiorly_provider PASSWORD NULL');
  r = run('restore', 'restore');
  assert.notEqual(r.status, 0, r.out);
  assert.match(r.out, /a legacy role has no stored secret/);
  assert.equal(roleState(pg), RETIRED);
  pg.su(`ALTER ROLE kiorly_provider PASSWORD 'synthetic-kiorly_provider-secret'`);
  r = run('restore', 'restore');
  assert.equal(r.status, 0, r.out);
  assert.equal(roleState(pg), BRIDGE);
  assert.equal(secretFingerprint(pg).split(',').length, fp.split(',').length);
  assert.equal(run('restore', 'restore').status, 0, 'idempotent');
  assert.equal(roleState(pg), BRIDGE);
  assert.doesNotMatch(r.out, /synthetic-/);
});

const verifier = (expect, env = {}, bag) => { const h = bag ? makeHost(pg, bag) : host; return h.run(rd('n7-verify.sh'), env, ['--expect', expect]); };

test('verifier: PASS after the retirement (negative login 28000, services connected, no cross-database access) and PASS after the restore', opts, async () => {
  await services(); await sleep(1500);
  assert.equal(run('retire', 'apply').status, 0);
  let r = verifier('retired');
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /RESULT PASS/);
  assert.match(r.out, /legacy_platform negative_login PASS \(SQLSTATE 28000/);
  assert.match(r.out, /cross_db_kiorly_platform_runtime connect PASS/);
  assert.doesNotMatch(r.out, /synthetic-/);
  assert.equal(run('restore', 'restore').status, 0);
  r = verifier('restored');
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /RESULT PASS/);
});

test('verifier negative login (kills "invert the negative login test"): while the legacy login still works --expect retired is RESULT FAIL, exit 1', opts, async () => {
  await services(); await sleep(1500);
  const r = verifier('retired');
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /legacy_platform negative_login FAIL \(the legacy login AUTHENTICATED\)/);
  assert.match(r.out, /RESULT FAIL/);
  assert.doesNotMatch(r.out, /RESULT PASS/);
  assert.equal(verifier('restored').status, 0, 'and --expect restored passes in that same state');
});

test('verifier: exit 2 (could not check) for usage, a rotated legacy secret (28P01), a missing legacy or independent secret; never RESULT PASS', opts, async () => {
  await services(); await sleep(1500);
  assert.equal(run('retire', 'apply').status, 0);
  let r = host.run(rd('n7-verify.sh'), {}, []);
  assert.equal(r.status, 2, r.out);
  r = host.run(rd('n7-verify.sh'), {}, ['--expect', 'both']);
  assert.equal(r.status, 2, r.out);
  r = verifier('retired', {}, { platform_password: 'a-rotated-value' });
  assert.equal(r.status, 2, r.out);
  assert.match(r.out, /28P01/);
  assert.match(r.out, /RESULT INCONCLUSIVE/);
  r = verifier('retired', {}, { platform_password: null, kiorly_platform_password: null });
  assert.equal(r.status, 2, r.out);
  r = verifier('retired', {}, { kiorly_provider_runtime_password: null });
  assert.equal(r.status, 2, r.out);
  for (const x of [r.out]) assert.doesNotMatch(x, /RESULT PASS/);
  r = verifier('retired', { N7_TEST_ENV: 'live' });
  assert.equal(r.status, 2, r.out);
});

test('verifier findings: a cross-database grant, an independent role that cannot authenticate, a service with no session, a surviving legacy session are each RESULT FAIL', opts, async () => {
  await services(); await sleep(1500);
  assert.equal(run('retire', 'apply').status, 0);
  pg.su('GRANT CONNECT ON DATABASE kiorly_provider TO kiorly_platform_runtime');
  let r = verifier('retired');
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /cross_db_kiorly_platform_runtime catalog FAIL/);
  assert.match(r.out, /cross_db_kiorly_platform_runtime connect FAIL/);
  pg.su('REVOKE CONNECT ON DATABASE kiorly_provider FROM kiorly_platform_runtime');
  pg.su(`ALTER ROLE kiorly_marketplace_jobs PASSWORD 'rotated-elsewhere'`);
  r = verifier('retired');
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /independent_kiorly_marketplace_jobs login_own_db FAIL/);
  pg.su(`ALTER ROLE kiorly_marketplace_jobs PASSWORD 'synthetic-kiorly_marketplace_jobs-secret'`);
  pg.su(`select pg_terminate_backend(pid) from pg_stat_activity where usename='kiorly_provider_runtime'`);
  await sleep(500);
  r = verifier('retired');
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /independent_kiorly_provider_runtime service_connected FAIL/);
  assert.ok(INDEPENDENT.length === 9);
  // NOLOGIN alone (without the terminate step) leaves an existing session alive: the verifier must catch it
  pg.su('ALTER ROLE platform LOGIN; ALTER ROLE kiorly_provider LOGIN; ALTER ROLE kiorly_marketplace LOGIN;');
  await services(); await legacySession('platform', 'platform'); await sleep(300);
  pg.su('ALTER ROLE platform NOLOGIN; ALTER ROLE kiorly_provider NOLOGIN; ALTER ROLE kiorly_marketplace NOLOGIN;');
  r = verifier('retired');
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /legacy_platform sessions FAIL \(1 expected 0\)/);
});
