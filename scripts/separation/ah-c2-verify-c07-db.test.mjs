// Q-901 (follow-up of the Clinic PR 1077 reviews 236/237, findings M1 and M2): the verifier ENFORCES the D-b clauses of
// criterion 7 (LOCAL evidence class A) fail closed. Written first (red): before the verifier change the hostile records
// below returned MET. FIXTURE_TESTED only; nothing here is evidence of AH-C2 and no criterion becomes MET.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import * as verifier from './ah-c2-verify.mjs';
import * as prov from './ah-c2-record-provenance.mjs';
import * as recordTool from './ah-c2-evidence-record.mjs';
import { buildPositive, evaluateFixture, rewriteEvidence, GOOD_SCRATCH, hex40 } from './ah-c2-verify.fixtures.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const sha = (s) => createHash('sha256').update(s).digest('hex');
const rowOf = (rep, id) => rep.rows.find((r) => r.id === id);
const codes = (row) => row.reasons.map((r) => r.code);
const run7 = (ctx) => rowOf(evaluateFixture(verifier, ctx), 7);
// Rewrite row 7 evidence and re-stamp (a tool-written record), optionally with another scratch block.
const restamp = (ctx, fn, scratch = GOOD_SCRATCH) => rewriteEvidence(ctx, 7, (e) => { const { provenance, ...body } = e; return prov.stampRecord(fn(body), scratch); });
// Rewrite row 7 evidence WITHOUT re-stamping (a hand edit after stamping, or a hand-written record).
const raw = (ctx, fn) => rewriteEvidence(ctx, 7, fn);
const scratchWith = (over) => ({ ...GOOD_SCRATCH, ...over });
const runsWith = (over) => scratchWith({ runsPerDatabase: { ...GOOD_SCRATCH.runsPerDatabase, ...over } });
const redigest = (ev) => { ev.provenance.bodyDigest = prov.bodyDigest(ev); return ev; };
const stamped = (scratch = GOOD_SCRATCH) => prov.stampRecord({ criterion: 7, kind: 'MEASURED', environment: 'LOCAL', measured: { a: 1 } }, scratch);
const MARK = 'ZZ-INPUT-MARK-9f3a';

function expectNot(row, state, code) {
  assert.notEqual(row.state, 'MET', JSON.stringify(row.reasons));
  assert.ok(codes(row).includes(code), `${code} in ${JSON.stringify(codes(row))}`);
  assert.equal(row.state, state, JSON.stringify(row.reasons));
}

test('positive: a stamped MEASURED LOCAL record with 3 runs on all 4 databases is MET (fixture only)', () => {
  const row = run7(buildPositive());
  assert.equal(row.state, 'MET', JSON.stringify(row.reasons));
});

test('the positive row 7 record carries the stamp the writer produces and the digest verifies', () => {
  const ctx = buildPositive();
  const ev = JSON.parse(ctx.files[ctx.manifest.rows.find((r) => r.id === 7).evidence[0].file]);
  assert.deepEqual(prov.checkProvenance(ev), { state: null, code: null });
  assert.equal(ev.provenance.recordVersion, 'ah-c2-evidence-record/1');
  assert.equal(ev.provenance.writtenBy, 'ah-c2-evidence-record.mjs');
  assert.match(ev.provenance.bodyDigest, /^[0-9a-f]{64}$/);
});

// ---------------------------------------------------------------- not tool-written: never MET
test('a hand-written record (no provenance) never yields MET: BLOCKED C07_PROVENANCE_MISSING', () => {
  expectNot(run7(raw(buildPositive(), (e) => { delete e.provenance; return e; })), 'BLOCKED', 'C07_PROVENANCE_MISSING');
});

for (const [name, value] of [['null', null], ['string', 'stamped'], ['number', 1], ['array', []], ['true', true]]) {
  test(`provenance of odd type (${name}) never yields MET`, () => {
    const row = run7(raw(buildPositive(), (e) => { e.provenance = value; return e; }));
    assert.notEqual(row.state, 'MET'); assert.ok(['C07_PROVENANCE_MISSING', 'C07_PROVENANCE_MALFORMED'].some((c) => codes(row).includes(c)), codes(row));
  });
}

test('a record edited after stamping (digest no longer matches) never yields MET', () => {
  expectNot(run7(raw(buildPositive(), (e) => { e.measured.services_booted += 1; return e; })), 'BLOCKED', 'C07_PROVENANCE_DIGEST_MISMATCH');
});
test('editing the command, the timestamps or the shaSet after stamping is refused too', () => {
  for (const fn of [(e) => { e.command += ' x'; return e; }, (e) => { e.validUntilUtc = '2026-12-31T11:00:00Z'; return e; }, (e) => { e.notes = 'late edit'; return e; }]) {
    expectNot(run7(raw(buildPositive(), fn)), 'BLOCKED', 'C07_PROVENANCE_DIGEST_MISMATCH');
  }
});
test('a scratch fact edited after stamping (runs raised by hand) is a digest mismatch, not MET', () => {
  expectNot(run7(raw(buildPositive(), (e) => { e.provenance.scratch.runsPerDatabase.platform = 9; return e; })), 'BLOCKED', 'C07_PROVENANCE_DIGEST_MISMATCH');
});

const MALFORMED = [
  ['writtenBy is not the writer', (p) => { p.writtenBy = 'hand'; }],
  ['recordVersion is another version', (p) => { p.recordVersion = 'ah-c2-evidence-record/2'; }],
  ['recordVersion missing', (p) => { delete p.recordVersion; }],
  ['bodyDigest is not 64 hex', (p) => { p.bodyDigest = 'abc'; }],
  ['bodyDigest has uppercase hex', (p) => { p.bodyDigest = p.bodyDigest.toUpperCase(); }],
  ['bodyDigest is a number', (p) => { p.bodyDigest = 7; }],
  ['unknown key in provenance', (p) => { p.extra = 1; }],
  ['scratch missing', (p) => { delete p.scratch; }],
  ['scratch is an array', (p) => { p.scratch = []; }],
  ['scratch key missing', (p) => { delete p.scratch.builtBy; }],
  ['scratch unknown key', (p) => { p.scratch.note = 'x'; }],
  ['freshEmptyPerRun is a string', (p) => { p.scratch.freshEmptyPerRun = 'true'; }],
  ['restoredDump is a string', (p) => { p.scratch.restoredDump = 'false'; }],
  ['restoredDump is a number', (p) => { p.scratch.restoredDump = 0; }],
  ['testOrLiveContact is null', (p) => { p.scratch.testOrLiveContact = null; }],
  ['builtBy is another way', (p) => { p.scratch.builtBy = 'pg_restore'; }],
  ['runsPerDatabase missing a database', (p) => { delete p.scratch.runsPerDatabase.platform; }],
  ['runsPerDatabase has an extra database', (p) => { p.scratch.runsPerDatabase.other = 3; }],
  ['runsPerDatabase is an array', (p) => { p.scratch.runsPerDatabase = [3, 3, 3, 3]; }],
  ['a run count is a string', (p) => { p.scratch.runsPerDatabase.kiorly_clinic = '3'; }],
  ['a run count is fractional', (p) => { p.scratch.runsPerDatabase.kiorly_clinic = 3.5; }],
  ['a run count is negative', (p) => { p.scratch.runsPerDatabase.kiorly_provider = -1; }],
  ['a run count is NaN-like null', (p) => { p.scratch.runsPerDatabase.kiorly_marketplace = null; }],
];
for (const [name, fn] of MALFORMED) {
  test(`malformed provenance never yields MET: ${name}`, () => {
    const row = run7(raw(buildPositive(), (e) => { fn(e.provenance); return e; }));
    assert.notEqual(row.state, 'MET', JSON.stringify(row.reasons));
    assert.ok(codes(row).some((c) => /^C07_/.test(c)), codes(row));
  });
}

// The same cases against checkProvenance directly, with the digest recomputed so only the malformation is wrong:
// each must be exactly BLOCKED C07_PROVENANCE_MALFORMED (not a later code, not a pass).
const MALFORMED_DIRECT = [
  ...MALFORMED.filter(([n]) => !/^bodyDigest/.test(n)),
  ['scratch has the same number of keys but one is renamed', (p) => { p.scratch.builtByX = p.scratch.builtBy; delete p.scratch.builtBy; }],
  ['scratch has the right count and only one right key', (p) => { p.scratch = { freshEmptyPerRun: true, a: 1, b: 2, c: 3, d: 4 }; }],
  ['provenance has the same number of keys but one is renamed', (p) => { p.scratchX = p.scratch; delete p.scratch; }],
  ['provenance has the right count and only one right key', (p) => { const w = p.writtenBy; for (const k of Object.keys(p)) delete p[k]; Object.assign(p, { writtenBy: w, a: 1, b: 2, c: 3 }); }],
  ['runsPerDatabase has the same number of keys but one is renamed', (p) => { p.scratch.runsPerDatabase.platformX = 3; delete p.scratch.runsPerDatabase.platform; }],
  ['runsPerDatabase has the right count and only one right key', (p) => { p.scratch.runsPerDatabase = { platform: 3, a: 3, b: 3, c: 3 }; }],
  ['one run count is a float with the others valid', (p) => { p.scratch.runsPerDatabase.platform = 3.5; }],
  ['one run count is negative one', (p) => { p.scratch.runsPerDatabase.platform = -1; }],
  ['the last run count is a string', (p) => { p.scratch.runsPerDatabase.platform = '9'; }],
];
for (const [name, fn] of MALFORMED_DIRECT) {
  test(`checkProvenance (digest valid) returns exactly BLOCKED MALFORMED: ${name}`, () => {
    const ev = stamped(); fn(ev.provenance); redigest(ev);
    assert.deepEqual(prov.checkProvenance(ev), { state: 'BLOCKED', code: 'C07_PROVENANCE_MALFORMED' });
  });
}
test('checkProvenance: a bodyDigest that is not exactly 64 lowercase hex is MALFORMED (prefix, suffix, case, length)', () => {
  const good = stamped().provenance.bodyDigest;
  for (const bad of [`zz${good}`, `${good}zz`, good.toUpperCase(), good.slice(1), `${good}0`, '', 7, null]) {
    const ev = stamped(); ev.provenance.bodyDigest = bad;
    assert.deepEqual(prov.checkProvenance(ev), { state: 'BLOCKED', code: 'C07_PROVENANCE_MALFORMED' }, String(bad));
  }
  const ev = stamped(); ev.provenance.bodyDigest = 'f'.repeat(64);
  assert.deepEqual(prov.checkProvenance(ev), { state: 'BLOCKED', code: 'C07_PROVENANCE_DIGEST_MISMATCH' });
});
test('checkProvenance: the proven violations are exactly NOT_MET with their own code, checked in a fixed order', () => {
  const at = (over) => prov.checkProvenance(stamped(scratchWith(over)));
  assert.deepEqual(at({ restoredDump: true }), { state: 'NOT_MET', code: 'C07_RESTORED_DUMP' });
  assert.deepEqual(at({ testOrLiveContact: true }), { state: 'NOT_MET', code: 'C07_TEST_OR_LIVE_CONTACT' });
  assert.deepEqual(at({ freshEmptyPerRun: false }), { state: 'NOT_MET', code: 'C07_SCRATCH_NOT_FRESH' });
  assert.deepEqual(prov.checkProvenance(stamped(runsWith({ platform: 0 }))), { state: 'NOT_MET', code: 'C07_TOO_FEW_RUNS' });
  assert.deepEqual(prov.checkProvenance(stamped(runsWith({ kiorly_clinic: 2 }))), { state: 'NOT_MET', code: 'C07_TOO_FEW_RUNS' });
  assert.deepEqual(prov.checkProvenance(stamped(runsWith({ kiorly_clinic: 3, platform: 3 }))), { state: null, code: null });
  assert.deepEqual(at({ restoredDump: true, testOrLiveContact: true, freshEmptyPerRun: false, runsPerDatabase: { ...GOOD_SCRATCH.runsPerDatabase, platform: 0 } }), { state: 'NOT_MET', code: 'C07_RESTORED_DUMP' });
  assert.deepEqual(at({ testOrLiveContact: true, freshEmptyPerRun: false }), { state: 'NOT_MET', code: 'C07_TEST_OR_LIVE_CONTACT' });
  assert.deepEqual(at({ freshEmptyPerRun: false, runsPerDatabase: { ...GOOD_SCRATCH.runsPerDatabase, platform: 0 } }), { state: 'NOT_MET', code: 'C07_SCRATCH_NOT_FRESH' });
});

// ---------------------------------------------------------------- stamped but a D-b clause is violated (proven)
test('fewer than 3 runs on one database: NOT_MET C07_TOO_FEW_RUNS (each of the 4 databases)', () => {
  for (const db of prov.C07_DATABASES) expectNot(run7(restamp(buildPositive(), (e) => e, runsWith({ [db]: 2 }))), 'NOT_MET', 'C07_TOO_FEW_RUNS');
});
test('exactly 3 runs on every database is enough, more is fine', () => {
  assert.equal(run7(restamp(buildPositive(), (e) => e, runsWith({ platform: 7 }))).state, 'MET');
});
test('a restored dump: NOT_MET C07_RESTORED_DUMP', () => {
  expectNot(run7(restamp(buildPositive(), (e) => e, scratchWith({ restoredDump: true }))), 'NOT_MET', 'C07_RESTORED_DUMP');
});
test('TEST or LIVE contact: NOT_MET C07_TEST_OR_LIVE_CONTACT', () => {
  expectNot(run7(restamp(buildPositive(), (e) => e, scratchWith({ testOrLiveContact: true }))), 'NOT_MET', 'C07_TEST_OR_LIVE_CONTACT');
});
test('a scratch database that is not fresh and empty per run: NOT_MET C07_SCRATCH_NOT_FRESH', () => {
  expectNot(run7(restamp(buildPositive(), (e) => e, scratchWith({ freshEmptyPerRun: false }))), 'NOT_MET', 'C07_SCRATCH_NOT_FRESH');
});

// ---------------------------------------------------------------- kind, environment, class
test('FIXTURE_TESTED alone never yields MET: NOT_MET C07_NO_TOOL_WRITTEN_MEASURED_RECORD', () => {
  const row = run7(restamp(buildPositive(), (e) => ({ ...e, kind: 'FIXTURE_TESTED' })));
  expectNot(row, 'NOT_MET', 'C07_NO_TOOL_WRITTEN_MEASURED_RECORD');
});
test('FIXTURE_TESTED alone, unstamped, never yields MET either', () => {
  const row = run7(raw(buildPositive(), (e) => { delete e.provenance; e.kind = 'FIXTURE_TESTED'; return e; }));
  assert.notEqual(row.state, 'MET'); assert.ok(codes(row).includes('C07_NO_TOOL_WRITTEN_MEASURED_RECORD'), codes(row));
});
for (const [name, value] of [['undefined (key removed)', undefined], ['null', null], ['number', 3], ['array', ['MEASURED']], ['lowercase', 'measured'], ['other kind', 'CODE-READ']]) {
  test(`record kind of odd type (${name}) never yields MET`, () => {
    const row = run7(restamp(buildPositive(), (e) => { const x = { ...e, kind: value }; if (value === undefined) delete x.kind; return x; }));
    assert.notEqual(row.state, 'MET', JSON.stringify(row.reasons));
  });
}
test('a MEASURED record with environment TEST is not accepted for C07: NOT_MET C07_ENV_NOT_LOCAL (the D-b rule is LOCAL only)', () => {
  expectNot(run7(restamp(buildPositive(), (e) => ({ ...e, environment: 'TEST' }))), 'NOT_MET', 'C07_ENV_NOT_LOCAL');
});
test('environment LIVE, missing or odd-typed never yields MET', () => {
  for (const v of ['LIVE', undefined, null, 7, ['LOCAL'], 'local']) {
    const row = run7(restamp(buildPositive(), (e) => { const x = { ...e, environment: v }; if (v === undefined) delete x.environment; return x; }));
    assert.notEqual(row.state, 'MET', String(v));
  }
});
test('a record that carries any evidenceClass key is not the unclassed D-b record: NOT_MET C07_CLASS_NOT_ALLOWED', () => {
  const row = run7(restamp(buildPositive(), (e) => ({ ...e, evidenceClass: 'LOCAL_VERIFIED', sourceEnvironment: 'SYNTHETIC', executionEnvironment: 'LOCAL_LOOPBACK', snapshotId: null, snapshotSha256: null, schemaVersions: { platform: 'prisma-6' }, migrationVersions: { platform: '20261227120000_ledger_refs' } })));
  assert.notEqual(row.state, 'MET'); assert.ok(codes(row).includes('C07_CLASS_NOT_ALLOWED'), codes(row));
});
test('a record with an evidenceClass key of any value (null, a string) is not the unclassed D-b record', () => {
  for (const v of [null, 'LOCAL_VERIFIED', 'TEST_VERIFIED', 7]) {
    const row = run7(restamp(buildPositive(), (e) => ({ ...e, evidenceClass: v })));
    assert.notEqual(row.state, 'MET', String(v)); assert.ok(codes(row).includes('C07_CLASS_NOT_ALLOWED'), codes(row));
  }
});

// ---------------------------------------------------------------- supplements and several records
function addSecondRecord(ctx, over, stamped) {
  const row = ctx.manifest.rows.find((r) => r.id === 7);
  const first = JSON.parse(ctx.files[row.evidence[0].file]);
  const { provenance, ...body } = first;
  const second = { ...body, ...over };
  const file = 'evidence/c7-second.json';
  ctx.files[file] = JSON.stringify(stamped ? prov.stampRecord(second, GOOD_SCRATCH) : second);
  row.evidence.push({ file, sha256: sha(ctx.files[file]) });
  return ctx;
}
test('a FIXTURE_TESTED entry may supplement a good MEASURED record: still MET', () => {
  assert.equal(run7(addSecondRecord(buildPositive(), { kind: 'FIXTURE_TESTED' }, false)).state, 'MET');
});
test('a supplement never repairs a bad MEASURED record', () => {
  const ctx = addSecondRecord(raw(buildPositive(), (e) => { delete e.provenance; return e; }), { kind: 'FIXTURE_TESTED' }, true);
  assert.notEqual(run7(ctx).state, 'MET');
});
test('a second MEASURED record that is hand-written makes the row not MET even beside a good one', () => {
  const row = run7(addSecondRecord(buildPositive(), {}, false));
  assert.notEqual(row.state, 'MET'); assert.ok(codes(row).includes('C07_PROVENANCE_MISSING'), codes(row));
});
test('two good MEASURED records are MET', () => {
  assert.equal(run7(addSecondRecord(buildPositive(), {}, true)).state, 'MET');
});

// ---------------------------------------------------------------- the rest of the verifier is unchanged
test('other rows are not subject to the row 7 rule: unstamped evidence on rows 1 to 6 and 8 to 14 stays MET', () => {
  const rep = evaluateFixture(verifier, buildPositive());
  for (const r of rep.rows.filter((x) => x.id !== 7 && x.id !== 15)) assert.equal(r.state, 'MET', `row ${r.id}`);
  assert.equal(rep.verdict, 'ELIGIBLE_FOR_FOUNDER_SIGNATURE'); assert.equal(rep.exitCode, 0);
});
test('exit code contract: one bad row 7 record turns the closure to NO_GO exit 1, never 0 or 2', () => {
  const rep = evaluateFixture(verifier, raw(buildPositive(), (e) => { delete e.provenance; return e; }));
  assert.equal(rep.verdict, 'NO_GO'); assert.equal(rep.exitCode, 1);
});
test('the real committed manifest still gives NO_GO exit 1, metOf14 0, BLOCKED 1, NOT_RUN 13 (pre-H0 head unset or registered, without review records/remote check)', async () => {
  const lines = [];
  const orig = console.log; console.log = (...a) => lines.push(a.join(' '));
  let code;
  // Q-1057: use a `--now` after the C04 evidence execution time. Pre-H0: C04 is BLOCKED (CANDIDATE_HEAD_UNSET); registered: C04 is BLOCKED (REMOTE_HEAD_UNCHECKED / NO_REVIEW_RECORD in this CLI without records). Both give the same NO_GO summary.
  // `--now` is derived, not fixed: the latest `executedAtUtc` among the evidence records the manifest points to, plus a 1 h margin, so a
  // re-registration (new evidence file, later timestamp) never trips FUTURE_TIMESTAMP. Falls back to the H0-era constant if no pointer exists.
  const manifestForNow = JSON.parse(readFileSync(new URL('../../_docs/separation/ah-c2-manifest.json', import.meta.url), 'utf8'));
  const stamps = manifestForNow.rows.flatMap((r) => r.evidence ?? []).map((e) => Date.parse(JSON.parse(readFileSync(new URL(`../../_docs/separation/${e.file}`, import.meta.url), 'utf8')).executedAtUtc)).filter(Number.isFinite);
  const now = new Date((stamps.length ? Math.max(...stamps) : Date.parse('2026-12-31T22:00:00Z')) + 3600 * 1000).toISOString().replace(/\.\d{3}Z$/, 'Z');
  try { code = await verifier.main(['--json', '--now', now]); } finally { console.log = orig; }
  const rep = JSON.parse(lines.join('\n'));
  assert.equal(code, 1); assert.equal(rep.verdict, 'NO_GO');
  // H1: after the C07 registration (05711295d) row 7 carries its evidence pointer, so in this CLI (no review records, no remote check) row 7 is
  // BLOCKED instead of NOT_RUN: BLOCKED 2 and NOT_RUN 12, still metOf14 0. Rows 11 and 13 stay NOT_RUN. Row 7 evidence is read from the manifest.
  const manifest = JSON.parse(readFileSync(new URL('../../_docs/separation/ah-c2-manifest.json', import.meta.url), 'utf8'));
  const c07Registered = manifest.rows.find((r) => r.id === 7).evidence.length > 0;
  assert.deepEqual(rep.summary, c07Registered
    ? { metOf14: 0, MET: 0, NOT_MET: 0, BLOCKED: 2, STALE: 0, NOT_RUN: 12, criteria: 15 }
    : { metOf14: 0, MET: 0, NOT_MET: 0, BLOCKED: 1, STALE: 0, NOT_RUN: 13, criteria: 15 });
  assert.equal(rowOf(rep, 7).state, c07Registered ? 'BLOCKED' : 'NOT_RUN');
  for (const id of [11, 13]) assert.equal(rowOf(rep, id).state, 'NOT_RUN');
});
test('no row-7 reason is derived from record content: marker strings in provenance, scratch and notes never reach the report', () => {
  for (const fn of [
    (e) => { e.provenance.writtenBy = MARK; return e; },
    (e) => { e.provenance.recordVersion = MARK; return e; },
    (e) => { e.provenance.bodyDigest = MARK; return e; },
    (e) => { e.provenance.scratch.builtBy = MARK; return e; },
    (e) => { e.provenance.scratch.note = MARK; return e; },
    (e) => { e.provenance.scratch.runsPerDatabase[MARK] = 3; return e; },
    (e) => { e.provenance[MARK] = 1; return e; },
    (e) => { e.notes = MARK; return e; },
  ]) {
    const rep = evaluateFixture(verifier, raw(buildPositive(), fn));
    assert.equal(JSON.stringify(rep).includes(MARK), false);
  }
  const rep = evaluateFixture(verifier, restamp(buildPositive(), (e) => ({ ...e, evidenceClass: MARK })));
  assert.equal(JSON.stringify(rep).includes(MARK), false);
});
test('the verifier stays read-only and offline: no write, spawn, network or env access was added', () => {
  for (const f of ['ah-c2-verify.mjs', 'ah-c2-record-provenance.mjs']) {
    const src = readFileSync(join(HERE, f), 'utf8').replace(/\/\/.*$/gm, '');
    assert.doesNotMatch(src, /writeFile|appendFile|mkdir|unlink|rmSync|renameSync|child_process|spawn|exec\(|fetch\(|node:http|node:net|process\.env/, f);
  }
});

// ---------------------------------------------------------------- the provenance module
test('canonicalJson ignores key order; the digest is stable and covers every body field', () => {
  assert.equal(prov.canonicalJson({ b: 1, a: { d: [1, { z: 1, y: 2 }], c: null } }), prov.canonicalJson({ a: { c: null, d: [1, { y: 2, z: 1 }] }, b: 1 }));
  assert.notEqual(prov.canonicalJson({ a: 1 }), prov.canonicalJson({ a: '1' }));
  assert.notEqual(prov.canonicalJson([1, 2]), prov.canonicalJson([2, 1]));
  const a = prov.stampRecord({ x: 1, y: { z: 2 } }, GOOD_SCRATCH);
  const b = prov.stampRecord({ y: { z: 2 }, x: 1 }, GOOD_SCRATCH);
  assert.equal(a.provenance.bodyDigest, b.provenance.bodyDigest);
  assert.notEqual(a.provenance.bodyDigest, prov.stampRecord({ x: 2, y: { z: 2 } }, GOOD_SCRATCH).provenance.bodyDigest);
  assert.notEqual(a.provenance.bodyDigest, prov.stampRecord({ x: 1, y: { z: 2 } }, runsWith({ platform: 4 })).provenance.bodyDigest);
});
test('stampRecord does not mutate its inputs and verifies its own output', () => {
  const body = { criterion: 7 }; const scratch = JSON.parse(JSON.stringify(GOOD_SCRATCH));
  const out = prov.stampRecord(body, scratch);
  assert.deepEqual(body, { criterion: 7 }); assert.deepEqual(scratch, GOOD_SCRATCH);
  assert.notEqual(out, body); assert.deepEqual(prov.checkProvenance(out), { state: null, code: null });
  assert.deepEqual(prov.checkProvenance(null), { state: 'BLOCKED', code: 'C07_PROVENANCE_MISSING' });
  assert.deepEqual(prov.checkProvenance({}), { state: 'BLOCKED', code: 'C07_PROVENANCE_MISSING' });
});
test('provenance constants: the writer, the version and the four databases of D-b', () => {
  assert.equal(prov.PROVENANCE_WRITER, 'ah-c2-evidence-record.mjs');
  assert.equal(prov.PROVENANCE_VERSION, 'ah-c2-evidence-record/1');
  assert.deepEqual([...prov.C07_DATABASES], ['kiorly_clinic', 'kiorly_marketplace', 'kiorly_provider', 'platform']);
  assert.equal(prov.C07_MIN_RUNS_PER_DATABASE, 3);
  assert.ok(Object.isFrozen(prov.C07_DATABASES));
  assert.equal(hex40('x').length, 40);
});

// ---------------------------------------------------------------- the record tool applies the same rule before registration
const rec7 = (ctx) => JSON.parse(ctx.files[ctx.manifest.rows.find((r) => r.id === 7).evidence[0].file]);
const NOW = new Date('2026-12-28T12:00:00Z');
test('record tool: validateRecord accepts a stamped record and refuses a non-object provenance', () => {
  const ev = rec7(buildPositive());
  assert.deepEqual(recordTool.validateRecord(ev), []);
  assert.ok(recordTool.validateRecord({ ...ev, provenance: 'x' }).some((e) => /provenance must be an object/.test(e)));
  assert.equal(recordTool.stampRecord, prov.stampRecord);
});
test('record tool: checkAgainstRow accepts the stamped row 7 record and refuses an unstamped, edited, TEST or classed one', () => {
  const ctx = buildPositive(); const ev = rec7(ctx);
  assert.deepEqual(recordTool.checkAgainstRow(ev, ctx.manifest, NOW).errs, []);
  const { provenance, ...unstamped } = ev;
  assert.ok(recordTool.checkAgainstRow(unstamped, ctx.manifest, NOW).errs.some((e) => /C07_PROVENANCE_MISSING/.test(e)));
  const edited = JSON.parse(JSON.stringify(ev)); edited.measured.services_booted += 1;
  assert.ok(recordTool.checkAgainstRow(edited, ctx.manifest, NOW).errs.some((e) => /C07_PROVENANCE_DIGEST_MISMATCH/.test(e)));
  assert.ok(recordTool.checkAgainstRow({ ...ev, environment: 'TEST' }, ctx.manifest, NOW).errs.some((e) => /LOCAL scratch evidence/.test(e)));
  assert.ok(recordTool.checkAgainstRow({ ...ev, evidenceClass: 'LOCAL_VERIFIED' }, ctx.manifest, NOW).errs.some((e) => /unclassed record/.test(e)));
});
test('record tool: a FIXTURE_TESTED supplement for row 7 is not forced to carry a stamp', () => {
  const ctx = buildPositive(); const { provenance, ...body } = rec7(ctx);
  assert.deepEqual(recordTool.checkAgainstRow({ ...body, kind: 'FIXTURE_TESTED' }, ctx.manifest, NOW).errs, []);
});

// ---------------------------------------------------------------- one item and the fixed messages
test('checkC07Item: environment first, then class, then provenance; exact state and code', () => {
  const ok = stamped();
  assert.deepEqual(verifier.checkC07Item(ok), { state: null, code: null });
  assert.deepEqual(verifier.checkC07Item({ ...ok, environment: 'TEST' }), { state: 'NOT_MET', code: 'C07_ENV_NOT_LOCAL' });
  assert.deepEqual(verifier.checkC07Item({ ...ok, environment: 'TEST', evidenceClass: 'LOCAL_VERIFIED' }), { state: 'NOT_MET', code: 'C07_ENV_NOT_LOCAL' });
  assert.deepEqual(verifier.checkC07Item({ ...ok, evidenceClass: 'LOCAL_VERIFIED' }), { state: 'NOT_MET', code: 'C07_CLASS_NOT_ALLOWED' });
  assert.deepEqual(verifier.checkC07Item({ ...ok, evidenceClass: null }), { state: 'NOT_MET', code: 'C07_CLASS_NOT_ALLOWED' });
  assert.deepEqual(verifier.checkC07Item({ ...ok, provenance: undefined }), { state: 'BLOCKED', code: 'C07_PROVENANCE_MISSING' });
});
test('the fixed row 7 messages are pinned word for word (never built from the record)', () => {
  assert.deepEqual({ ...verifier.C07_MESSAGES }, {
    C07_ENV_NOT_LOCAL: 'row 7 accepts only LOCAL scratch evidence (open definition D-b)',
    C07_CLASS_NOT_ALLOWED: 'row 7 evidence is the unclassed record: no evidenceClass key is allowed (open definition D-b)',
    C07_PROVENANCE_MISSING: 'row 7 evidence must be tool-written: provenance block missing',
    C07_PROVENANCE_MALFORMED: 'row 7 evidence provenance block is malformed or odd-typed',
    C07_PROVENANCE_DIGEST_MISMATCH: 'row 7 evidence was edited after the tool stamped it (body digest differs)',
    C07_RESTORED_DUMP: 'row 7 scratch evidence must not come from a restored dump',
    C07_TEST_OR_LIVE_CONTACT: 'row 7 scratch evidence must have no TEST or LIVE contact',
    C07_SCRATCH_NOT_FRESH: 'row 7 scratch database must be fresh and empty per run',
    C07_TOO_FEW_RUNS: 'row 7 needs at least 3 runs on each of the 4 databases',
    C07_RECORD_TOO_COMPLEX: 'row 7 evidence record is nested too deeply or is too large to canonicalise (limit 64 levels, 50000 values); it cannot be checked',
    C07_NO_TOOL_WRITTEN_MEASURED_RECORD: 'row 7 needs at least one tool-written MEASURED LOCAL record; FIXTURE_TESTED may only supplement',
  });
  assert.ok(Object.isFrozen(verifier.C07_MESSAGES));
  assert.equal(verifier.C07_ROW, 7);
});
test('every row 7 reason in a report carries the pinned message for its code', () => {
  const reports = [
    raw(buildPositive(), (e) => { delete e.provenance; return e; }), raw(buildPositive(), (e) => { e.provenance.writtenBy = 'x'; return e; }),
    raw(buildPositive(), (e) => { e.measured.services_booted += 1; return e; }), restamp(buildPositive(), (e) => e, scratchWith({ restoredDump: true })),
    restamp(buildPositive(), (e) => e, scratchWith({ testOrLiveContact: true })), restamp(buildPositive(), (e) => e, scratchWith({ freshEmptyPerRun: false })),
    restamp(buildPositive(), (e) => e, runsWith({ platform: 2 })), restamp(buildPositive(), (e) => ({ ...e, environment: 'TEST' })),
    restamp(buildPositive(), (e) => ({ ...e, evidenceClass: null })), restamp(buildPositive(), (e) => ({ ...e, kind: 'FIXTURE_TESTED' })),
    raw(buildPositive(), (e) => { e.notes = JSON.parse(`${'['.repeat(200)}1${']'.repeat(200)}`); return e; }),
  ];
  const seen = new Set();
  for (const ctx of reports) for (const r of run7(ctx).reasons) if (/^C07_/.test(r.code)) { assert.equal(r.message, verifier.C07_MESSAGES[r.code], r.code); seen.add(r.code); }
  assert.deepEqual([...seen].sort(), Object.keys(verifier.C07_MESSAGES).sort());
});
test('bodyDigest of a record without provenance is the sha256 of its canonical JSON', () => {
  assert.equal(prov.bodyDigest({ b: 1, a: [2] }), sha(prov.canonicalJson({ a: [2], b: 1 })));
  assert.equal(prov.canonicalJson({ b: 1, a: [2] }), '{"a":[2],"b":1}');
});
test('record tool: the non-object provenance message is exact', () => {
  assert.ok(recordTool.validateRecord({ ...rec7(buildPositive()), provenance: 'x' }).includes('provenance must be an object (written by stampRecord)'));
});
