import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { CEILING, PINNED_LIST_DIGEST, judge, loadExceptions, normalise, obtainDiff, sha256, statementsOf } from './clinic-migrate-diff-gate.mjs';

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
