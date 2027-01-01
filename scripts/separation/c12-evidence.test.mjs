// Unit tests for c12-evidence.mjs (AH-C2 criterion 12 emitter). FIXTURE_TESTED only: every number, SHA, name and route below is invented.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { validateRecord } from './ah-c2-evidence-record.mjs';
import { buildEvidence, rowContext, main, sha256Hex, JOURNEY_SCHEMA, MP_LOG_SCHEMA, MAX_FILE_BYTES } from './c12-evidence.mjs';

const MANIFEST = JSON.parse(readFileSync(new URL('../../_docs/separation/ah-c2-manifest.json', import.meta.url), 'utf8'));
const STEPS = JSON.parse(readFileSync(new URL('../business-only/journey/steps.json', import.meta.url), 'utf8')).steps.map((s) => s.id);
const ctx = rowContext(MANIFEST);
const NOW = new Date('2026-12-28T12:00:00Z');
const FILES = new Map();
const put = (name, text) => { FILES.set(name, Buffer.from(text)); return { file: name, sha256: sha256Hex(Buffer.from(text)) }; };
const readFile = (p) => { if (!FILES.has(p)) throw new Error('ENOENT'); return FILES.get(p); };

const journeyDoc = () => {
  const steps = STEPS.map((id, i) => ({ id, title: '', startedAt: `2026-12-28T10:${String(i).padStart(2, '0')}:00.000Z`, requests: [{ method: 'GET', route: '/x/:id', status: 200, ms: 5 }], status: 'PASS', detail: 'ok', ms: 5, finishedAt: `2026-12-28T10:${String(i).padStart(2, '0')}:30.000Z` }));
  return { schema: JOURNEY_SCHEMA, runId: 'r1', environment: 'TEST', startedAt: '2026-12-28T10:00:00.000Z', meta: {}, steps, notes: [], finishedAt: '2026-12-28T10:30:00.000Z', verdict: 'PASS', summary: { PASS: 20 } };
};
const mpLog = ({ header = {}, reqs = [], footer = {}, drop = false } = {}) => {
  const h = { schema: MP_LOG_SCHEMA, environment: 'TEST', held: true, runId: 'R1', targetHost: 'mp-test.example.net', coverageFromUtc: '2026-12-28T09:50:00Z', coverageToUtc: '2026-12-28T10:40:00Z', ...header };
  const lines = [JSON.stringify(h), ...reqs.map((r) => JSON.stringify(r))];
  if (!drop) lines.push(JSON.stringify({ end: true, count: reqs.length, ...footer }));
  return `${lines.join('\n')}\n`;
};
const mpReq = (at = '2026-12-28T10:05:00Z') => ({ at, method: 'GET', route: '/api/v1/ping', status: 503 });
const build = (mutateDoc, { log = mpLog(), declaredCount = 0, input: mutateIn } = {}) => {
  const doc = journeyDoc(); if (mutateDoc) mutateDoc(doc);
  const input = { journey: put('journey.json', JSON.stringify(doc)), marketplaceLog: { ...put('mp.ndjson', log), declaredCount }, meta: good().meta };
  if (mutateIn) mutateIn(input);
  return buildEvidence(input, { now: NOW, ctx, heads: { ...good().meta.shaSet }, stepIds: STEPS, readFile });
};
function good() {
  return { meta: { environment: 'TEST', shaSet: Object.fromEntries(ctx.repos.map((r) => [r, MANIFEST.candidate.repos[r].sha])), verifiers: [{ agent: 'deepseek', session: 'deepseek-ahc2-c12-verifier-20261231' }, { agent: 'claude-independent-reviewer', session: 'claude-independent-reviewer-ahc2-c12-20261231' }] } };
}
const codes = (r) => r.refusals.map((x) => x.code);

test('positive: 20 PASS, 0 non-PASS, 0 marketplace requests computed from the raw files; record valid', () => {
  const r = build();
  assert.equal(r.ok, true, JSON.stringify(r.refusals));
  assert.deepEqual(r.evidence.measured, { steps_pass: 20, steps_non_pass: 0, marketplace_requests: 0 });
  assert.equal(r.evidence.criterion, 12); assert.equal(r.evidence.environment, 'TEST'); assert.equal(r.evidence.kind, 'MEASURED');
  assert.equal(r.evidence.executedAtUtc, '2026-12-28T10:30:00.000Z');
  assert.deepEqual(validateRecord(r.evidence), []);
  assert.match(r.evidence.notes, /no verifiable host or database binding/);
});

const setStatus = (i, s) => (d) => { d.steps[i].status = s; const by = {}; for (const x of d.steps) by[x.status] = (by[x.status] ?? 0) + 1; d.summary = by; d.verdict = s === 'FAIL' ? 'FAIL' : 'PASS_WITH_NON_GREEN_STEPS'; };
const REDS = [
  ['19 PASS + 1 PARTIAL', setStatus(3, 'PARTIAL'), ['STEPS_NOT_ALL_PASS']],
  ['19 PASS + 1 NOT_RUN', setStatus(9, 'NOT_RUN'), ['STEPS_NOT_ALL_PASS']],
  ['one FAIL', setStatus(0, 'FAIL'), ['STEPS_NOT_ALL_PASS', 'JOURNEY_FAILED']],
  ['step missing (19 steps), summary adjusted', (d) => { d.steps.splice(5, 1); d.summary = { PASS: 19 }; }, ['STEP_MISSING']],
  ['step missing, gap not counted as pass', (d) => { d.steps.pop(); d.summary = { PASS: 19 }; }, ['STEP_MISSING']],
  ['duplicate step id', (d) => { d.steps.push({ ...d.steps[0] }); d.summary = { PASS: 21 }; }, ['DUPLICATE_STEP']],
  ['environment DEMO', (d) => { d.environment = 'DEMO'; }, ['ENV_NOT_TEST']],
  ['environment LOCAL_PRIVATE', (d) => { d.environment = 'LOCAL_PRIVATE'; }, ['ENV_NOT_TEST']],
  ['wrong schema', (d) => { d.schema = 'other/1'; }, ['JOURNEY_SCHEMA']],
  ['journey not finalised (finishedAt null)', (d) => { d.finishedAt = null; d.verdict = null; }, ['JOURNEY_UNFINISHED']],
  ['verdict says PASS but a step is not', (d) => { d.steps[2].status = 'PARTIAL'; d.summary = { PASS: 19, PARTIAL: 1 }; }, ['VERDICT_MISMATCH', 'STEPS_NOT_ALL_PASS']],
  ['summary disagrees with steps', (d) => { d.summary = { PASS: 20, FAIL: 1 }; }, ['SUMMARY_MISMATCH']],
  ['summary missing', (d) => { delete d.summary; }, ['SUMMARY_MISMATCH']],
  ['auxiliary step (RESTORE) FAIL', (d) => { d.steps.push({ id: 'RESTORE', status: 'FAIL', requests: [] }); d.summary = { PASS: 20, FAIL: 1 }; d.verdict = 'FAIL'; }, ['AUX_STEP_FAILED', 'JOURNEY_FAILED']],
  ['step without status', (d) => { delete d.steps[1].status; }, ['STEP_STATUS_INVALID']],
  ['bad startedAt', (d) => { d.startedAt = '2026-12-28 10:00'; }, ['BAD_TIMESTAMP']],
  ['impossible date', (d) => { d.finishedAt = '2026-02-31T10:00:00.000Z'; }, ['BAD_TIMESTAMP']],
  ['finishedAt before startedAt', (d) => { d.finishedAt = '2026-12-28T09:00:00.000Z'; }, ['BAD_TIMESTAMP']],
  ['future finishedAt', (d) => { d.finishedAt = '2026-12-29T10:00:00.000Z'; }, ['FUTURE_TIMESTAMP']],
  ['stale 74 h', (d) => { d.startedAt = '2026-12-25T09:00:00.000Z'; d.finishedAt = '2026-12-25T09:30:00.000Z'; }, ['STALE_TIMESTAMP']],
];
for (const [name, mutate, want] of REDS) {
  test(`refuses: ${name}`, () => {
    const r = build(mutate, { log: mpLog({ header: { coverageFromUtc: '2026-12-25T00:00:00Z', coverageToUtc: '2026-12-29T12:00:00Z' } }) });
    assert.equal(r.ok, false);
    for (const c of want) assert.ok(codes(r).includes(c), `${c} in ${codes(r)}`);
  });
}

const LOG_REDS = [
  ['one marketplace request (count 1)', { log: mpLog({ reqs: [mpReq()] }), declaredCount: 1 }, ['MP_REQUESTS_NONZERO']],
  ['declared count 0 but the log has 1 request', { log: mpLog({ reqs: [mpReq()], footer: { count: 1 } }), declaredCount: 0 }, ['MP_COUNT_MISMATCH']],
  ['footer count lies (0) but a request line exists', { log: mpLog({ reqs: [mpReq()], footer: { count: 0 } }), declaredCount: 0 }, ['MP_COUNT_MISMATCH']],
  ['declared count missing', { declaredCount: null }, ['MP_COUNT_MISSING']],
  ['declared count typed as string', { declaredCount: '0' }, ['MP_COUNT_MISSING']],
  ['log without footer (truncated)', { log: mpLog({ drop: true }) }, ['MP_LOG_TRUNCATED']],
  ['log not held', { log: mpLog({ header: { held: false } }) }, ['MP_NOT_HELD']],
  ['log environment DEMO', { log: mpLog({ header: { environment: 'DEMO' } }) }, ['ENV_NOT_TEST']],
  ['log wrong schema', { log: mpLog({ header: { schema: 'x/1' } }) }, ['MP_LOG_SCHEMA']],
  ['coverage starts after the journey', { log: mpLog({ header: { coverageFromUtc: '2026-12-28T10:10:00Z' } }) }, ['MP_COVERAGE_GAP']],
  ['coverage ends before the journey ends', { log: mpLog({ header: { coverageToUtc: '2026-12-28T10:20:00Z' } }) }, ['MP_COVERAGE_GAP']],
  ['coverage timestamps invalid', { log: mpLog({ header: { coverageFromUtc: 'yesterday' } }) }, ['BAD_TIMESTAMP']],
  ['malformed request line', { log: `${JSON.stringify({ schema: MP_LOG_SCHEMA, environment: 'TEST', held: true, coverageFromUtc: '2026-12-28T09:50:00Z', coverageToUtc: '2026-12-28T10:40:00Z' })}\nnot json\n${JSON.stringify({ end: true, count: 0 })}\n` }, ['MP_LOG_MALFORMED']],
  ['request line without timestamp', { log: mpLog({ reqs: [{ method: 'GET', route: '/x', status: 200 }] }), declaredCount: 1 }, ['MP_LOG_MALFORMED']],
  ['request outside coverage', { log: mpLog({ reqs: [mpReq('2026-12-27T00:00:00Z')], footer: { count: 1 } }), declaredCount: 1 }, ['MP_LOG_MALFORMED']],
  ['empty log', { log: '' }, ['MP_LOG_MALFORMED']],
  ['line after the footer', { log: `${mpLog()}${JSON.stringify(mpReq())}\n` }, ['MP_LOG_TRUNCATED']],
];
for (const [name, opt, want] of LOG_REDS) {
  test(`refuses marketplace log: ${name}`, () => {
    const o = { ...opt }; if (!('declaredCount' in o)) o.declaredCount = 0;
    const r = build(null, o);
    assert.equal(r.ok, false);
    for (const c of want) assert.ok(codes(r).includes(c), `${c} in ${codes(r)}`);
  });
}

// --- pre-review fixes (1 Jan 2027): run binding, host binding, coverage bounds, aux status, size caps ---
const NEW_LOG_REDS = [
  ['header without runId', { log: mpLog({ header: { runId: undefined } }) }, ['MP_LOG_UNBOUND']],
  ['header runId differs from the journey runId', { log: mpLog({ header: { runId: 'other-run' } }) }, ['MP_RUNID_MISMATCH']],
  ['header without targetHost', { log: mpLog({ header: { targetHost: undefined } }) }, ['MP_LOG_UNBOUND']],
  ['targetHost localhost', { log: mpLog({ header: { targetHost: 'localhost' } }) }, ['MP_LOG_NOT_TEST']],
  ['targetHost 127.0.0.1', { log: mpLog({ header: { targetHost: '127.0.0.1:3000' } }) }, ['MP_LOG_NOT_TEST']],
  ['targetHost [::1]', { log: mpLog({ header: { targetHost: '[::1]' } }) }, ['MP_LOG_NOT_TEST']],
  ['targetHost x.local', { log: mpLog({ header: { targetHost: 'mp.local' } }) }, ['MP_LOG_NOT_TEST']],
  ['targetHost a bare IP, not a named host', { log: mpLog({ header: { targetHost: '10.1.2.3' } }) }, ['MP_LOG_NOT_TEST']],
  ['targetHost 0x7f.0.0.1', { log: mpLog({ header: { targetHost: '0x7f.0.0.1' } }) }, ['MP_LOG_NOT_TEST']],
  ['targetHost 0177.0.0.1', { log: mpLog({ header: { targetHost: '0177.0.0.1' } }) }, ['MP_LOG_NOT_TEST']],
  ['targetHost 1.2.3', { log: mpLog({ header: { targetHost: '1.2.3' } }) }, ['MP_LOG_NOT_TEST']],
  ['targetHost mp.internal', { log: mpLog({ header: { targetHost: 'mp.internal' } }) }, ['MP_LOG_NOT_TEST']],
  ['targetHost mp.lan', { log: mpLog({ header: { targetHost: 'mp.lan' } }) }, ['MP_LOG_NOT_TEST']],
  ['targetHost mp.home.arpa', { log: mpLog({ header: { targetHost: 'mp.home.arpa' } }) }, ['MP_LOG_NOT_TEST']],
  ['targetHost [::ffff:7f00:1]', { log: mpLog({ header: { targetHost: '[::ffff:7f00:1]' } }) }, ['MP_LOG_NOT_TEST']],
  ['targetHost ::ffff:a00:1', { log: mpLog({ header: { targetHost: '::ffff:a00:1' } }) }, ['MP_LOG_NOT_TEST']],
  ['targetHost ::ffff:127.0.0.1', { log: mpLog({ header: { targetHost: '::ffff:127.0.0.1' } }) }, ['MP_LOG_NOT_TEST']],
  ['targetHost [::ffff:7f00:1]:3000', { log: mpLog({ header: { targetHost: '[::ffff:7f00:1]:3000' } }) }, ['MP_LOG_NOT_TEST']],
  ['targetHost fc00::1', { log: mpLog({ header: { targetHost: 'fc00::1' } }) }, ['MP_LOG_NOT_TEST']],
  ['targetHost [fd12:3456::1]', { log: mpLog({ header: { targetHost: '[fd12:3456::1]' } }) }, ['MP_LOG_NOT_TEST']],
  ['targetHost fe80::1', { log: mpLog({ header: { targetHost: 'fe80::1' } }) }, ['MP_LOG_NOT_TEST']],
  ['targetHost [fe80::abcd]', { log: mpLog({ header: { targetHost: '[fe80::abcd]' } }) }, ['MP_LOG_NOT_TEST']],
  ['targetHost ::', { log: mpLog({ header: { targetHost: '::' } }) }, ['MP_LOG_NOT_TEST']],
  ['targetHost [::]', { log: mpLog({ header: { targetHost: '[::]' } }) }, ['MP_LOG_NOT_TEST']],
  ['targetHost [::ffff:0:0]', { log: mpLog({ header: { targetHost: '[::ffff:0:0]' } }) }, ['MP_LOG_NOT_TEST']],
  ['coverage starts more than 10 min before the journey', { log: mpLog({ header: { coverageFromUtc: '2026-12-28T09:00:00Z' } }) }, ['MP_COVERAGE_TOO_WIDE']],
  ['coverage ends more than 10 min after the journey', { log: mpLog({ header: { coverageToUtc: '2026-12-28T11:30:00Z' } }) }, ['MP_COVERAGE_TOO_WIDE']],
  ['coverage end in the future', { log: mpLog({ header: { coverageToUtc: '2026-12-28T12:30:00Z' } }) }, ['MP_COVERAGE_TOO_WIDE', 'MP_COVERAGE_FUTURE']],
  ['trailer with an extra field is fine but a negative count is not', { log: mpLog({ footer: { count: -1 } }) }, ['MP_COUNT_MISMATCH']],
];
for (const [name, opt, want] of NEW_LOG_REDS) {
  test(`refuses marketplace log: ${name}`, () => {
    const r = build(null, { declaredCount: 0, ...opt });
    assert.equal(r.ok, false);
    for (const c of want) assert.ok(codes(r).includes(c), `${c} in ${codes(r)}`);
  });
}
test('runId match is case-insensitive and the named TEST host is accepted', () => {
  const r = build(null, { log: mpLog({ header: { runId: 'r1', targetHost: 'Mp-Test.Example.Net' } }) });
  assert.equal(r.ok, true, JSON.stringify(r.refusals));
});
test('named TEST hosts with a port and a hyphenated multi-label name are still accepted', () => {
  for (const h of ['mp-test.example.net', 'mp.test-env.example.org:8443']) { const r = build(null, { log: mpLog({ header: { targetHost: h } }) }); assert.equal(r.ok, true, h + JSON.stringify(r.refusals)); }
});
test('refuses a journey file without a runId (nothing to bind the log to)', () => {
  const r = build((d) => { delete d.runId; });
  assert.equal(r.ok, false); assert.ok(codes(r).includes('JOURNEY_RUN_ID_MISSING'));
});
test('refuses a log whose window ended more than maxEvidenceAgeHours before now', () => {
  const r = build((d) => { d.startedAt = '2026-12-25T09:00:00.000Z'; d.finishedAt = '2026-12-25T09:30:00.000Z'; }, { log: mpLog({ header: { coverageFromUtc: '2026-12-25T08:55:00Z', coverageToUtc: '2026-12-25T09:35:00Z' } }) });
  assert.equal(r.ok, false); assert.ok(codes(r).includes('MP_COVERAGE_STALE'), codes(r).join());
});
test('a coverage window exactly 10 min around the journey is accepted', () => {
  const r = build(null, { log: mpLog({ header: { coverageFromUtc: '2026-12-28T09:50:00Z', coverageToUtc: '2026-12-28T10:40:00Z' } }) });
  assert.equal(r.ok, true, JSON.stringify(r.refusals));
});
for (const st of ['SKIPPED', 'UNKNOWN', 'PASSED', 'NOT_RUN', 'PARTIAL']) {
  test(`refuses an auxiliary step with status ${st} (only PASS counts)`, () => {
    const r = build((d) => { d.steps.push({ id: 'CLEANUP-A', status: st, requests: [] }); d.summary = { PASS: 20, [st]: 1 }; d.verdict = 'PASS_WITH_NON_GREEN_STEPS'; });
    assert.equal(r.ok, false); assert.ok(codes(r).includes('AUX_STEP_NOT_PASS'), codes(r).join());
  });
}
test('an auxiliary step that PASSES is accepted', () => {
  const r = build((d) => { d.steps.push({ id: 'PREFLIGHT', status: 'PASS', requests: [] }); d.summary = { PASS: 21 }; });
  assert.equal(r.ok, true, JSON.stringify(r.refusals));
});
test('refuses files above the size cap, without parsing them', () => {
  const big = Buffer.alloc(MAX_FILE_BYTES + 1, 0x20);
  const r1 = build(null, { input: (i) => { Object.assign(i.journey, put('big.json', big.toString())); } });
  assert.equal(r1.ok, false); assert.ok(codes(r1).includes('JOURNEY_TOO_LARGE'), codes(r1).join());
  const r2 = build(null, { input: (i) => { Object.assign(i.marketplaceLog, put('big.ndjson', big.toString())); i.marketplaceLog.declaredCount = 0; } });
  assert.equal(r2.ok, false); assert.ok(codes(r2).includes('MP_LOG_TOO_LARGE'), codes(r2).join());
});
test('the record and the notes say the log is operator-attested and not signed by the TEST host', () => {
  const r = build(null);
  const d = JSON.parse(r.evidence.notes.split('c12-evidence/1 detail ')[1]);
  assert.ok(d.limits.some((l) => /operator-attested/.test(l) && /not signed/.test(l)));
  assert.equal(d.marketplaceLog.runId, 'R1'); assert.equal(d.marketplaceLog.targetHost, 'mp-test.example.net');
});

const BIND_REDS = [
  ['journey file missing', (i) => { i.journey.file = 'gone.json'; }, ['JOURNEY_MISSING']],
  ['journey sha not typed', (i) => { delete i.journey.sha256; }, ['JOURNEY_MISSING']],
  ['journey edited after hashing', (i) => { i.journey.sha256 = '0'.repeat(64); }, ['JOURNEY_HASH_MISMATCH']],
  ['marketplace log missing', (i) => { i.marketplaceLog.file = 'gone.ndjson'; }, ['MP_LOG_MISSING']],
  ['marketplace log edited after hashing', (i) => { i.marketplaceLog.sha256 = 'f'.repeat(64); }, ['MP_LOG_HASH_MISMATCH']],
  ['journey is not JSON', (i) => { Object.assign(i.journey, put('bad.json', 'not json')); }, ['JOURNEY_MALFORMED']],
  ['meta environment SCRATCH', (i) => { i.meta.environment = 'SCRATCH'; }, ['ENV_NOT_TEST']],
  ['mock flag', (i) => { i.meta.mockOnly = true; }, ['MOCK']],
  ['typed measured', (i) => { i.meta.measured = { steps_pass: 20 }; }, ['TYPED_MEASURED']],
  ['typed executedAtUtc', (i) => { i.meta.executedAtUtc = '2026-12-28T10:00:00Z'; }, ['TYPED_TIME']],
  ['typed steps_pass at top level', (i) => { i.steps_pass = 20; }, ['TYPED_MEASURED']],
  ['no verifiers', (i) => { delete i.meta.verifiers; }, ['VERIFIERS_MISSING']],
  ['same family verifiers', (i) => { i.meta.verifiers = [{ agent: 'claude-a', session: 'a' }, { agent: 'claude-b', session: 'b' }]; }, ['VERIFIERS_NOT_FOREIGN']],
  ['placeholder sha', (i) => { i.meta.shaSet.clinic = 'a'.repeat(40); }, ['SHASET_INVALID']],
  ['sha differs from heads', (i) => { i.meta.shaSet.marketplace = 'abcdef0123456789abcdef0123456789abcdef01'; }, ['SHASET_MISMATCH']],
  ['extra repo in shaSet', (i) => { i.meta.shaSet.provider = 'c'.repeat(40); }, ['SHASET_EXTRA']],
];
for (const [name, mutateIn, want] of BIND_REDS) {
  test(`refuses: ${name}`, () => {
    const r = build(null, { input: mutateIn });
    assert.equal(r.ok, false);
    for (const c of want) assert.ok(codes(r).includes(c), `${c} in ${codes(r)}`);
  });
}

test('refuses without heads, on non-object input, and when the step list cannot be read', () => {
  const doc = journeyDoc();
  const input = { journey: put('j2.json', JSON.stringify(doc)), marketplaceLog: { ...put('m2.ndjson', mpLog()), declaredCount: 0 }, meta: good().meta };
  const r = buildEvidence(input, { now: NOW, ctx, readFile, stepIds: STEPS });
  assert.equal(r.ok, false); assert.ok(codes(r).includes('HEADS_REQUIRED'));
  assert.equal(buildEvidence(null, { now: NOW, ctx }).ok, false);
  assert.equal(buildEvidence([], { now: NOW, ctx }).ok, false);
  const r2 = buildEvidence(input, { now: NOW, ctx, readFile, heads: good().meta.shaSet, stepIds: [] });
  assert.equal(r2.ok, false); assert.ok(codes(r2).includes('STEP_LIST_INVALID'));
});

test('output names files and hashes only: no route, no request content', () => {
  const r = build(null, { log: mpLog({ reqs: [] }) });
  assert.ok(!/ping|\/api\//.test(JSON.stringify(r.evidence)));
  const d = JSON.parse(r.evidence.notes.split('c12-evidence/1 detail ')[1]);
  assert.equal(d.journey.sha256.length, 64); assert.equal(d.marketplaceLog.sha256.length, 64);
  assert.ok(d.limits.some((l) => /self-declared/.test(l)));
});

test('rowContext throws when the manifest row 12 changes shape', () => {
  const m = structuredClone(MANIFEST); m.rows.find((r) => r.id === 12).threshold.checks.pop();
  assert.throws(() => rowContext(m), /changed shape/);
});

test('CLI: writes once, refuses overwrite, missing files and refused input writes nothing', () => {
  const dir = mkdtempSync(join(tmpdir(), 'c12-'));
  try {
    const run = (argv) => { const o = []; const e = []; const c = main(argv, { out: (s) => o.push(s), err: (s) => e.push(s) }); return { c, o: o.join(''), e: e.join('') }; };
    const doc = journeyDoc(); const log = mpLog();
    writeFileSync(join(dir, 'journey.json'), JSON.stringify(doc)); writeFileSync(join(dir, 'mp.ndjson'), log);
    const input = { journey: { file: 'journey.json', sha256: sha256Hex(Buffer.from(JSON.stringify(doc))) }, marketplaceLog: { file: 'mp.ndjson', sha256: sha256Hex(Buffer.from(log)), declaredCount: 0 }, meta: good().meta };
    writeFileSync(join(dir, 'r.json'), JSON.stringify(input)); writeFileSync(join(dir, 'h.json'), JSON.stringify(good().meta.shaSet));
    process.env.KIORLY_C12_EVIDENCE_TEST = '1';
    const out = join(dir, 'c12.json');
    const a = ['--results', join(dir, 'r.json'), '--heads', join(dir, 'h.json'), '--out', out, '--now', NOW.toISOString()];
    const first = run(a); assert.equal(first.c, 0);
    assert.match(first.o, /LIMIT operator-attested/);
    assert.deepEqual(validateRecord(JSON.parse(readFileSync(out, 'utf8'))), []);
    assert.equal(run(a).c, 1);
    assert.equal(run(['--results', join(dir, 'none.json'), '--heads', join(dir, 'h.json'), '--out', join(dir, 'x.json')]).c, 2);
    writeFileSync(join(dir, 'journey.json'), JSON.stringify({ ...doc, environment: 'DEMO' })); // edited after hashing
    const bad = join(dir, 'bad.json');
    assert.equal(run(['--results', join(dir, 'r.json'), '--heads', join(dir, 'h.json'), '--out', bad, '--now', NOW.toISOString()]).c, 1);
    assert.equal(existsSync(bad), false);
    assert.equal(run([]).c, 2);
  } finally { delete process.env.KIORLY_C12_EVIDENCE_TEST; rmSync(dir, { recursive: true, force: true }); }
});

// ---- R5 LOW: one strict host rule, no trimming (whitespace anywhere refuses), RFC 1123 labels, optional port 1-65535 ----
const L63 = 'a'.repeat(63); const L64 = 'a'.repeat(64); const LONG = `${L63}.`.repeat(4) + 'example.com';
const R5_REFUSED = [' mp-test.example.net', 'mp-test.example.net ', 'mp-test.example.net\n', '\tmp-test.example.net', 'mp-test..example.net', 'mp.-test.example.net', 'mp-.test.example.net', 'mp.test-.example.net', '-mp.example.net', '.mp.example.net', 'mp-test.example.net:0', 'mp-test.example.net:99999', 'mp-test.example.net:65536', 'mp-test.example.net:', 'mp-test.example.net:80:80', `${L64}.example.com`, LONG, '8.8.8.8', '8.8.8.8:80', '[2001:db8::1]'];
for (const h of R5_REFUSED) test(`R5 LOW: targetHost ${JSON.stringify(h.length > 40 ? h.slice(0, 20) + '...' : h)} is refused by the strict host rule`, () => {
  const r = build(null, { log: mpLog({ header: { targetHost: h } }) });
  assert.equal(r.ok, false); assert.ok(r.refusals.some((x) => x.code === 'MP_LOG_NOT_TEST'), JSON.stringify(r.refusals));
});
test('R5 LOW: ports 1 and 65535 and a 63-char label are accepted', () => {
  for (const h of ['mp-test.example.net:1', 'mp-test.example.net:65535', `${L63}.example.com`]) { const r = build(null, { log: mpLog({ header: { targetHost: h } }) }); assert.equal(r.ok, true, h + JSON.stringify(r.refusals)); }
});
// R6: LOCAL_HOST is anchored (exact local forms only), same answer as C11 on hostnames.
const R6_ACCEPTED = ['localhost.example.com', 'localhost.com', '127.example.com', 'localhost-test.example.net', 'mp.localhostx.example.com', 'localhost.example.com:8443'];
for (const h of R6_ACCEPTED) test(`R6: named TEST host ${h} is accepted (not a local form)`, () => {
  const r = build(null, { log: mpLog({ header: { targetHost: h } }) });
  assert.equal(r.ok, true, h + JSON.stringify(r.refusals));
});
const R6_REFUSED = ['localhost', 'LOCALHOST', 'localhost:3000', 'localhost.', 'a.localhost', 'a.b.localhost:80', 'mp.local', 'mp.test', '127.0.0.1', '127.1.2.3:80', '0.0.0.0', '[::1]', '[::1]:80', 'mp.internal', 'mp.lan', 'mp.home.arpa'];
for (const h of R6_REFUSED) test(`R6: local or dangerous host ${h} stays refused`, () => {
  const r = build(null, { log: mpLog({ header: { targetHost: h } }) });
  assert.equal(r.ok, false); assert.ok(r.refusals.some((x) => x.code === 'MP_LOG_NOT_TEST'), JSON.stringify(r.refusals));
});
