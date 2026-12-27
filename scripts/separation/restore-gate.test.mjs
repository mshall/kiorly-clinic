import test from 'node:test';
import assert from 'node:assert/strict';
import { REQUIRED_DATABASES, evaluate, evaluateDatabase, evaluateRollback, main, runSelfTest } from './restore-gate.mjs';

test('self-test: 12 of 12 expectations hold', () => {
  const r = runSelfTest();
  assert.equal(r.length, 12);
  assert.ok(r.every((x) => x.ok), JSON.stringify(r.filter((x) => !x.ok)));
});

test('rto boundary: 300 s passes, 300.01 s fails; threshold is overridable', () => {
  const base = { name: 'platform', dumpKind: 'daily-uploaded', dumpSha256: 'b'.repeat(64), skipped: 0, checks: Array.from({ length: 6 }, () => ({ name: 'c', ok: true })), tables: { dump: 2, restored: 2 }, rows: { dump: 5, restored: 5 }, md5: { checked: 2, equal: 2 } };
  assert.equal(evaluateDatabase({ ...base, rtoSeconds: 300 }).state, 'PASS');
  assert.equal(evaluateDatabase({ ...base, rtoSeconds: 300.01 }).state, 'FAIL');
  assert.equal(evaluateDatabase({ ...base, rtoSeconds: 20 }, { rtoMax: 10 }).state, 'FAIL');
});

test('missing or non-numeric rto fails, bad hash fails', () => {
  const base = { name: 'x', dumpKind: 'daily-uploaded', skipped: 0, checks: Array.from({ length: 6 }, () => ({ ok: true })), tables: { dump: 1, restored: 1 }, rows: { dump: 0, restored: 0 }, md5: { checked: 1, equal: 1 } };
  const f = evaluateDatabase({ ...base, dumpSha256: 'c'.repeat(64) }).failures.map((x) => x.code);
  assert.ok(f.includes('RTO'));
  assert.ok(evaluateDatabase({ ...base, rtoSeconds: 1, dumpSha256: 'zz' }).failures.some((x) => x.code === 'DUMP_HASH'));
});

test('rollback: backup-only loss is reported, never asserted zero; freeze-and-replay must be 0', () => {
  assert.equal(evaluateRollback({ method: 'backup-only', injectedWrites: 5, lost: 6 }).state, 'PASS');
  assert.equal(evaluateRollback({ method: 'backup-only', injectedWrites: 5 }).state, 'FAIL');
  assert.equal(evaluateRollback({ method: 'freeze-and-replay', injectedWrites: 5, lost: 0, duplicated: 1 }).state, 'FAIL');
  assert.equal(evaluateRollback({ method: 'freeze-and-replay', injectedWrites: 0, lost: 0, duplicated: 0 }).state, 'FAIL');
  assert.equal(evaluateRollback(undefined).state, 'NOT_RUN');
});

test('the tool never prints MET; empty input is NOT_RUN', () => {
  const rep = evaluate({});
  assert.equal(rep.verdict, 'NOT_RUN');
  assert.equal(rep.missingDatabases.length, REQUIRED_DATABASES.length);
  assert.ok(!/\bMET\b(?!:)/.test(rep.note.replace('is not MET', '')));
});

test('CLI: unreadable file exit 2, selftest exit 0', () => {
  const io = { out: () => {}, err: () => {} };
  assert.equal(main(['eval', '/nonexistent/file.json'], io), 2);
  assert.equal(main(['selftest'], io), 0);
  assert.equal(main([], io), 2);
});

test('the input file cannot set the rto threshold; the report states PROPOSAL', () => {
  const x = evaluate({ rtoMaxSeconds: 100000, databases: [] });
  assert.equal(x.rtoMaxSeconds, 300);
  assert.equal(x.rtoMaxStatus, 'PROPOSAL');
  const base = { name: 'platform', dumpKind: 'daily-uploaded', dumpSha256: 'b'.repeat(64), skipped: 0, rtoSeconds: 5000, checks: Array.from({ length: 6 }, () => ({ ok: true })), tables: { dump: 2, restored: 2 }, rows: { dump: 5, restored: 5 }, md5: { checked: 2, equal: 2 } };
  assert.equal(evaluate({ rtoMaxSeconds: 100000, databases: [base] }).databases[0].state, 'FAIL');
});

test('zero rows with a nonzero table count never passes', () => {
  const d = { name: 'platform', dumpKind: 'daily-uploaded', dumpSha256: 'b'.repeat(64), skipped: 0, rtoSeconds: 1, checks: Array.from({ length: 6 }, () => ({ ok: true })), tables: { dump: 293, restored: 293 }, rows: { dump: 0, restored: 0 }, md5: { checked: 293, equal: 293 } };
  assert.ok(evaluateDatabase(d).failures.some((x) => x.code === 'ROW_COUNT'));
});
