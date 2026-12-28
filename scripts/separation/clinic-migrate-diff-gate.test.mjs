import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  CEILING, PINNED_LIST_DIGEST, deployFresh, judge, judgeChecks, judgeLedger, judgeNotValid, loadExceptions, migrationDirs, normalise, obtainDiff, sha256, statementsOf,
} from './clinic-migrate-diff-gate.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const RAW = fs.readFileSync(path.join(HERE, 'clinic-migrate-diff-exceptions.json'), 'utf8');
const DIFF = fs.readFileSync(path.join(HERE, 'fixtures', 'clinic-migrate-diff-measured.sql'), 'utf8');
const TODAY = '2026-12-28';
const withEntries = (fn) => { const e = JSON.parse(RAW); fn(e); return JSON.stringify(e); };
// Re-seal count + hashes so a test isolates ONE failure; the digest check is judged against a digest computed from the edited list unless `pin` is kept.
const reseal = (e) => { for (const x of e.entries) x.sha256 = sha256(x.statement); e.expectedCount = e.entries.length; };

test('measured diff equals the documented list exactly (20 statements, undocumented 0)', () => {
  const r = judge(DIFF, RAW, TODAY);
  assert.deepEqual(r.errors, []);
  assert.equal(r.ok, true);
  assert.equal(r.matched, 20);
  assert.equal(r.undocumented, 0);
  assert.ok(JSON.parse(RAW).entries.length <= CEILING);
});

test('every entry is hashed and documented one by one', () => {
  for (const e of JSON.parse(RAW).entries) {
    assert.equal(e.sha256, sha256(e.statement));
    assert.equal(e.statement, normalise(e.statement));
    for (const k of ['owner', 'reason', 'removal']) assert.ok(e[k].length > 10, `${e.id} ${k}`);
  }
});

test('an undocumented statement fails closed', () => {
  const r = judge(`${DIFF}\nALTER TABLE "Patient" ADD COLUMN "x" TEXT;\n`, RAW, TODAY);
  assert.equal(r.ok, false);
  assert.equal(r.undocumented, 1);
  assert.match(r.errors.join('\n'), /undocumented difference: ALTER TABLE "Patient" ADD COLUMN/);
});

test('a stale entry fails closed', () => {
  const lines = DIFF.split('\n').filter((l) => !l.includes('DROP TABLE "provider_audit"'));
  const r = judge(lines.join('\n'), RAW, TODAY);
  assert.equal(r.ok, false);
  assert.match(r.errors.join('\n'), /stale exception/);
});

test('a duplicate difference fails', () => {
  const r = judge(`${DIFF}\nDROP TABLE "provider_audit";\n`, RAW, TODAY);
  assert.match(r.errors.join('\n'), /duplicate difference reported 2 times/);
});

test('empty or whitespace diff is refused, never "no difference"', () => {
  assert.throws(() => statementsOf('  \n'), /empty diff output/);
  assert.equal(judge('', RAW, TODAY).ok, false);
});

test('a comment-only diff (empty migration marker) is stale for every entry', () => {
  const r = judge('-- This is an empty migration.\n', RAW, TODAY);
  assert.equal(r.ok, false);
  assert.equal(r.errors.filter((x) => x.startsWith('stale exception')).length, 20);
});

test('a tampered statement fails the hash check and the digest', () => {
  const raw = withEntries((e) => { e.entries[0].statement = e.entries[0].statement.replace('fi_action_event', 'Patient'); });
  const { errors } = loadExceptions(raw, TODAY);
  assert.match(errors.join('\n'), /sha256 does not match/);
  assert.match(errors.join('\n'), /pinned digest/);
});

test('a same-size swap with a re-sealed hash still fails the pinned digest', () => {
  const raw = withEntries((e) => { e.entries[0].statement = 'DROP TABLE "Patient"'; reseal(e); });
  const { errors } = loadExceptions(raw, TODAY);
  assert.deepEqual(errors.filter((x) => !/pinned digest/.test(x)), []);
  assert.equal(errors.length, 1);
});

test('adding an entry fails (count, ceiling, digest)', () => {
  const raw = withEntries((e) => { e.entries.push({ ...e.entries[0], id: 'C7-CLN-99', statement: 'DROP TABLE "Patient"' }); reseal(e); });
  const m = loadExceptions(raw, TODAY).errors.join('\n');
  assert.match(m, /above the ceiling/);
  assert.match(m, /pinned digest/);
});

test('count assertion, duplicate id, duplicate statement, unknown keys and fields, wildcard', () => {
  assert.match(loadExceptions(withEntries((e) => { e.expectedCount = 19; }), TODAY).errors.join('\n'), /count assertion failed/);
  assert.match(loadExceptions(withEntries((e) => { e.entries[1].id = e.entries[0].id; }), TODAY).errors.join('\n'), /duplicate id/);
  assert.match(loadExceptions(withEntries((e) => { e.entries[1] = { ...e.entries[0], id: 'C7-CLN-XX' }; }), TODAY).errors.join('\n'), /duplicate statement/);
  assert.match(loadExceptions(withEntries((e) => { e.ignore = ['*']; }), TODAY).errors.join('\n'), /unknown key "ignore"/);
  assert.match(loadExceptions(withEntries((e) => { e.entries[0].regex = '.*'; }), TODAY).errors.join('\n'), /unknown field "regex"/);
  assert.match(loadExceptions(withEntries((e) => { e.entries[0].statement = 'DROP TABLE "%"'; reseal(e); }), TODAY).errors.join('\n'), /wildcard/);
});

test('missing owner/reason/removal and invalid JSON fail', () => {
  assert.match(loadExceptions(withEntries((e) => { e.entries[3].reason = ''; }), TODAY).errors.join('\n'), /missing reason/);
  assert.match(loadExceptions(withEntries((e) => { delete e.entries[3].removal; }), TODAY).errors.join('\n'), /missing removal/);
  assert.match(loadExceptions('{', TODAY).errors.join('\n'), /not valid JSON/);
  assert.match(loadExceptions('[]', TODAY).errors.join('\n'), /must be a JSON object/);
});

test('an expired list fails; the day before passes', () => {
  assert.match(judge(DIFF, RAW, '2027-04-01').errors.join('\n'), /expired on 2027-03-31/);
  assert.equal(judge(DIFF, RAW, '2027-03-31').ok, true);
  assert.match(loadExceptions(withEntries((e) => { e.expires = '2027-02-30'; }), TODAY).errors.join('\n'), /real YYYY-MM-DD/);
});

test('obtainDiff fails closed: no DATABASE_URL, spawn error, non-zero exit; passes stdout through', () => {
  assert.throws(() => obtainDiff({ env: {} }), /DATABASE_URL/);
  const env = { DATABASE_URL: 'postgresql://x' };
  assert.throws(() => obtainDiff({ env, spawn: () => ({ error: new Error('boom') }) }), /could not run: boom/);
  assert.throws(() => obtainDiff({ env, spawn: () => ({ status: 1, stderr: 'nope' }) }), /failed \(exit 1\)/);
  assert.equal(obtainDiff({ env, spawn: (c, a) => { assert.ok(a.includes('migrate') && a.includes('--script')); return { status: 0, stdout: 'X' }; } }), 'X');
});

test('the pinned digest equals the digest of the shipped list', () => {
  assert.equal(loadExceptions(RAW, TODAY).digest, PINNED_LIST_DIGEST);
});

test('an extra table (CREATE or DROP) fails closed', () => {
  assert.equal(judge(`${DIFF}\nCREATE TABLE "Extra" ("id" TEXT NOT NULL);\n`, RAW, TODAY).undocumented, 1);
  assert.match(judge(`${DIFF}\nDROP TABLE "q021_extra";\n`, RAW, TODAY).errors.join('\n'), /undocumented difference: DROP TABLE "q021_extra"/);
});

test('judge reports the observed statement count on pass and on fail', () => {
  assert.equal(judge(DIFF, RAW, TODAY).statements, 20);
  assert.equal(judge(`${DIFF}\nDROP TABLE "x";\n`, RAW, TODAY).statements, 21);
});

// CHECK constraints and NOT VALID constraints (closes the `migrate diff` blind spot, Provider PR 190). Offline: the fixture itself is the clean actual set.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'c7-clinic-gate-'));
let n = 0;
const put = (text) => { const f = path.join(tmp, `f${n += 1}`); fs.writeFileSync(f, text); return f; };
const GATE = path.join(HERE, 'clinic-migrate-diff-gate.mjs');
const CHK_RAW = fs.readFileSync(path.join(HERE, 'fixtures', 'clinic-migrate-check-constraints-expected.json'), 'utf8');
const cleanChecks = () => JSON.parse(CHK_RAW).constraints.map(({ table, name, definition, validated }) => ({ table, name, definition, validated }));
const cli = (args, env = {}) => {
  const r = spawnSync(process.execPath, [GATE, '--today', TODAY, ...args], { encoding: 'utf8', env: { PATH: process.env.PATH, ...env } });
  return { code: r.status, out: `${r.stdout}${r.stderr}` };
};
const runChecks = (rows, notValid = []) => cli(['--diff-file', put(DIFF), '--checks-file', put(JSON.stringify(rows)), '--not-valid-file', put(JSON.stringify(notValid))]);
const mutate = (fn) => { const rows = cleanChecks(); fn(rows); return rows; };

test('CHECK fixture: 50 entries, count asserted, every one validated, no NOT VALID constraint of any type', () => {
  const fx = JSON.parse(CHK_RAW);
  assert.equal(fx.count, 50);
  assert.equal(fx.constraints.length, 50);
  assert.deepEqual(fx.constraints.filter((c) => !c.validated), []);
  assert.equal(fx.notValidCount, 0);
  assert.deepEqual(fx.notValid, []);
  assert.deepEqual(judgeChecks(cleanChecks(), CHK_RAW), []);
  assert.deepEqual(judgeNotValid([], CHK_RAW), []);
});

test('clean CHECK rows plus the documented diff pass the gate CLI and print metrics', () => {
  const r = runChecks(cleanChecks());
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /CHECK constraints equal the golden fixture \(50\) and NOT VALID constraints 0/);
  assert.match(r.out, /METRICS \{"statements":20,"documented":20,"undocumented":0,"checks":50,"not_valid":0\}/);
});

test('a renamed CHECK fails (one unlisted, one missing)', () => {
  const r = runChecks(mutate((rows) => { rows[0].name = `${rows[0].name}_renamed`; }));
  assert.equal(r.code, 1);
  assert.match(r.out, /unlisted CHECK constraint/);
  assert.match(r.out, /missing CHECK constraint/);
});

test('a changed CHECK definition fails', () => {
  const r = runChecks(mutate((rows) => { rows[0].definition = rows[0].definition.replace('CHECK (', 'CHECK (NOT '); }));
  assert.equal(r.code, 1);
  assert.match(r.out, new RegExp(`CHECK definition drift on ${cleanChecks()[0].table}\\.${cleanChecks()[0].name}`));
});

test('a CHECK reported NOT VALID fails twice: validated flag drift and an unlisted NOT VALID constraint', () => {
  const [first] = cleanChecks();
  const r = runChecks(mutate((rows) => { rows[0].validated = false; }), [{ table: first.table, name: first.name, type: 'c' }]);
  assert.equal(r.code, 1);
  assert.match(r.out, /validated flag drift/);
  assert.match(r.out, new RegExp(`unlisted NOT VALID constraint: c:${first.table}\\.${first.name}`));
  assert.match(runChecks(mutate((rows) => { rows[0].definition += ' NOT VALID'; })).out, /CHECK definition drift/);
});

test('an extra CHECK and a dropped CHECK both fail', () => {
  const extra = runChecks(mutate((rows) => { rows.push({ table: 'Drill', name: 'Drill_chk', definition: 'CHECK ((x > 0))', validated: true }); }));
  assert.equal(extra.code, 1);
  assert.match(extra.out, /unlisted CHECK constraint: Drill\.Drill_chk/);
  const dropped = runChecks(mutate((rows) => { rows.pop(); }));
  assert.equal(dropped.code, 1);
  assert.match(dropped.out, /missing CHECK constraint/);
});

test('a NOT VALID foreign key fails; a NOT VALID entry the database no longer reports fails as stale; count mismatch fails', () => {
  assert.match(judgeNotValid([{ table: 'Appointment', name: 'Appointment_x_fkey', type: 'f' }], CHK_RAW).join('\n'), /unlisted NOT VALID constraint: f:Appointment\.Appointment_x_fkey/);
  const fx = JSON.parse(CHK_RAW); fx.notValid = [{ table: 'T', name: 'T_chk', type: 'c' }]; fx.notValidCount = 1;
  assert.match(judgeNotValid([], JSON.stringify(fx)).join('\n'), /validated or gone in the database: c:T\.T_chk/);
  fx.notValidCount = 0;
  assert.match(judgeNotValid([{ table: 'T', name: 'T_chk', type: 'c' }], JSON.stringify(fx)).join('\n'), /NOT VALID count assertion failed/);
});

test('whitespace-only definition differences pass; unreadable, missing or empty rows fail closed', () => {
  assert.deepEqual(judgeChecks(cleanChecks().map((r) => ({ ...r, definition: r.definition.replace(/ /g, '  ') })), CHK_RAW), []);
  assert.ok(judgeChecks(null, CHK_RAW).length > 0);
  assert.ok(judgeChecks([], CHK_RAW).length > 0, 'an empty database CHECK set is not silently accepted');
  assert.ok(judgeNotValid(null, CHK_RAW).length > 0);
  assert.equal(cli(['--diff-file', put(DIFF), '--checks-file', put('not json'), '--not-valid-file', put('[]')]).code, 1);
  const noNv = cli(['--diff-file', put(DIFF), '--checks-file', put(JSON.stringify(cleanChecks()))]);
  assert.equal(noNv.code, 1);
  assert.match(noNv.out, /NOT VALID rows could not be read/);
});

test('a tampered CHECK fixture (count mismatch, duplicate, no arrays, invalid JSON) fails closed', () => {
  const fx = JSON.parse(CHK_RAW); fx.count = 49;
  assert.match(judgeChecks(cleanChecks(), JSON.stringify(fx)).join('\n'), /count assertion/);
  const fx2 = JSON.parse(CHK_RAW); fx2.constraints.push(fx2.constraints[0]); fx2.count = 51;
  assert.match(judgeChecks(cleanChecks(), JSON.stringify(fx2)).join('\n'), /duplicate/);
  assert.match(judgeChecks([], '{}').join('\n'), /no constraints array/);
  assert.match(judgeNotValid([], '{"constraints":[]}').join('\n'), /no notValid array/);
  assert.match(judgeChecks([], '{').join('\n'), /not valid JSON/);
});

test('ledger: every migration directory applied exactly once, nothing else', () => {
  const dirs = ['20260101000000_a', '20260102000000_b'];
  const ok = dirs.map((name) => ({ name, applied: true }));
  assert.deepEqual(judgeLedger(ok, dirs), []);
  assert.match(judgeLedger(ok.slice(0, 1), dirs).join('\n'), /20260102000000_b is not in the ledger/);
  assert.match(judgeLedger([...ok, { name: 'zz_extra', applied: true }], dirs).join('\n'), /zz_extra has no migration directory/);
  assert.match(judgeLedger([ok[0], { ...ok[1], applied: false }], dirs).join('\n'), /unfinished or rolled back/);
  assert.match(judgeLedger([...ok, ok[0]], dirs).join('\n'), /times/);
  assert.match(judgeLedger(null, dirs).join('\n'), /fail closed/);
  assert.match(judgeLedger([], []).join('\n'), /no migration directories/);
});

test('migrationDirs lists only directories holding migration.sql, sorted', () => {
  const d = fs.mkdtempSync(path.join(tmp, 'm-'));
  for (const x of ['2_b', '1_a', 'no_sql']) fs.mkdirSync(path.join(d, x));
  fs.writeFileSync(path.join(d, '1_a', 'migration.sql'), '');
  fs.writeFileSync(path.join(d, '2_b', 'migration.sql'), '');
  fs.writeFileSync(path.join(d, 'migration_lock.toml'), '');
  assert.deepEqual(migrationDirs(d), ['1_a', '2_b']);
  const real = migrationDirs(path.join(HERE, '..', '..', 'apps', 'api', 'prisma', 'migrations'));
  assert.ok(real.length >= 315, `the Clinic ledger had 315 migrations when the gate was measured, found ${real.length}`);
  assert.ok(!real.includes('migration_lock.toml'));
});

test('deployFresh fails closed: no DATABASE_URL, spawn error, non-zero exit; runs migrate deploy', () => {
  assert.throws(() => deployFresh({ env: {} }), /DATABASE_URL/);
  const env = { DATABASE_URL: 'postgresql://x' };
  assert.throws(() => deployFresh({ env, spawn: () => ({ error: new Error('boom') }) }), /could not run: boom/);
  assert.throws(() => deployFresh({ env, spawn: () => ({ status: 1, stderr: 'nope' }) }), /failed \(exit 1\)/);
  assert.equal(deployFresh({ env, spawn: (c, a) => { assert.deepEqual(a, ['prisma', 'migrate', 'deploy']); return { status: 0, stdout: 'Y' }; } }), 'Y');
});

test('--deploy refuses a non-local host before any connection, and refuses --diff-file', () => {
  const remote = cli(['--deploy'], { DATABASE_URL: 'postgresql://u:p@db.example.invalid:5432/x' });
  assert.equal(remote.code, 1);
  assert.match(remote.out, /--deploy refused: runs only against a local scratch database/);
  assert.doesNotMatch(remote.out, /u:p@/);
  const both = cli(['--deploy', '--diff-file', put(DIFF)]);
  assert.equal(both.code, 1);
  assert.match(both.out, /cannot be combined/);
  assert.match(cli([]).out, /DATABASE_URL \(a migrated scratch database\) is required/);
});
