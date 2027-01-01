// Unit tests for c08-evidence.mjs (AH-C2 criterion 8 converter). FIXTURE_TESTED only: every name, SHA, host and count is invented.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { validateRecord, checkAgainstRow } from './ah-c2-evidence-record.mjs';
import { buildEvidence, rowContext, main, sha256Hex, MAX_FILE_BYTES } from './c08-evidence.mjs';

const MANIFEST = JSON.parse(readFileSync(new URL('../../_docs/separation/ah-c2-manifest.json', import.meta.url), 'utf8'));
const ctx = rowContext(MANIFEST);
const NOW = new Date('2026-12-28T12:00:00Z');
const FILES = new Map();
const put = (name, text) => { FILES.set(name, Buffer.from(text)); return { file: name, sha256: sha256Hex(Buffer.from(text)) }; };
const readFile = (p) => { if (!FILES.has(p)) throw new Error('ENOENT'); return FILES.get(p); };

const orph = (children = [{ child: 'a', parent: 'b', columns: ['x'], count: 0 }]) => ({ status: 'CLEAN', orphans: 0, counts: children });
const lines = () => [
  { id: 'p-verify', db: 'kiorly_provider', cmd: 'verify', exit: 0, json: { status: 'VERIFIED', bad: [] } },
  { id: 'p-orphans', db: 'kiorly_provider', cmd: 'orphans', exit: 0, json: orph() },
  { id: 'm-verify', db: 'kiorly_marketplace', cmd: 'verify', exit: 0, json: { status: 'VERIFIED', bad: [] } },
  { id: 'm-orphans', db: 'kiorly_marketplace', cmd: 'orphans', exit: 0, text: 'checked; orphan_rows=0' },
  { id: 'k-orphans', db: 'platform', cmd: 'orphans', exit: 0, json: orph() },
  { id: 'k-covered-p', db: 'platform', cmd: 'verify', exit: 0, json: { status: 'VERIFIED', bad: [] } },
  { id: 'k-covered-m', db: 'platform', cmd: 'verify', exit: 0, json: { status: 'VERIFIED', bad: [] } },
];
const rawDoc = () => ({ schema: 'c08-window-results/1', environment: 'TEST', runId: 'run-c8-1', targetHost: 'test-db.example.net', executedAtUtc: '2026-12-28T10:30:00Z', lines: lines() });
const meta = () => ({ shaSet: Object.fromEntries(ctx.repos.map((r) => [r, MANIFEST.candidate.repos[r].sha])), verifiers: [{ agent: 'deepseek', session: 'd-c08' }, { agent: 'claude-independent-reviewer', session: 'c-c08' }], claimed: { databases_checked: 3, bad_tables: 0 } });
const build = (mutRaw, mutIn, o = {}) => {
  const doc = rawDoc(); if (mutRaw) mutRaw(doc);
  const input = { raw: put('raw.json', o.rawText ?? JSON.stringify(doc)), meta: meta() };
  if (mutIn) mutIn(input);
  return buildEvidence(input, { now: o.now ?? NOW, ctx, heads: meta().shaSet, readFile });
};
const codes = (r) => r.refusals.map((x) => x.code);

test('positive: counts computed from the raw file, record valid against row 8', () => {
  const r = build();
  assert.equal(r.ok, true, JSON.stringify(r.refusals));
  assert.deepEqual(r.evidence.measured, { databases_checked: 3, bad_tables: 0 });
  assert.equal(r.evidence.criterion, 8); assert.equal(r.evidence.environment, 'TEST'); assert.equal(r.evidence.kind, 'MEASURED');
  assert.equal(r.evidence.runId, 'run-c8-1');
  assert.deepEqual(validateRecord(r.evidence), []);
  assert.deepEqual(checkAgainstRow(r.evidence, MANIFEST, NOW).errs, []);
  assert.match(r.evidence.notes, /operator-attested/);
});

const REDS = [
  ['fixture marker notEvidence', (d) => { d.notEvidence = true; }, ['FIXTURE_AGGREGATE']],
  ['fixture kind marker', (d) => { d.kind = 'local_fixture_aggregate'; }, ['FIXTURE_AGGREGATE']],
  ['typed measured in raw', (d) => { d.measured = { databases_checked: 3, bad_tables: 0 }; }, ['TYPED_MEASURED']],
  ['missing line is UNKNOWN not zero', (d) => { d.lines.pop(); }, ['LINE_MISSING']],
  ['duplicate line', (d) => { d.lines.push({ ...d.lines[0] }); }, ['LINE_DUPLICATE']],
  ['unknown line', (d) => { d.lines.push({ id: 'zz', db: 'x', cmd: 'verify', exit: 0, json: {} }); }, ['LINE_UNKNOWN']],
  ['exit 5 not finished', (d) => { d.lines[0].exit = 5; }, ['LINE_NOT_CLEAN']],
  ['exit 4 hard refused', (d) => { d.lines[1].exit = 4; }, ['LINE_NOT_CLEAN']],
  ['bad[] non empty', (d) => { d.lines[0].json.bad = ['t1']; }, ['LINE_NOT_CLEAN']],
  ['bad[] missing', (d) => { delete d.lines[0].json.bad; }, ['LINE_NOT_CLEAN']],
  ['orphan count > 0', (d) => { d.lines[1].json.counts[0].count = 2; }, ['LINE_NOT_CLEAN']],
  ['counts empty (vacuous scan)', (d) => { d.lines[1].json.counts = []; }, ['LINE_NOT_CLEAN']],
  ['count string', (d) => { d.lines[1].json.counts[0].count = '0'; }, ['LINE_NOT_CLEAN']],
  ['orphan_rows=3 text', (d) => { d.lines[3].text = 'orphan_rows=3'; }, ['LINE_NOT_CLEAN']],
  ['wrong db for line', (d) => { d.lines[0].db = 'platform'; }, ['LINE_NOT_CLEAN']],
  ['status mismatch', (d) => { d.lines[0].json.status = 'MISMATCH'; }, ['LINE_NOT_CLEAN']],
  ['connection string', (d) => { d.lines[0].json.note = 'postgresql://u@h/db'; }, ['CONNECTION_STRING']],
  ['env DEMO', (d) => { d.environment = 'DEMO'; }, ['ENV_NOT_TEST']],
  ['env missing', (d) => { delete d.environment; }, ['ENV_NOT_TEST']],
  ['runId missing', (d) => { delete d.runId; }, ['RUN_ID_MISSING']],
  ['localhost host', (d) => { d.targetHost = 'localhost'; }, ['HOST_NOT_TEST']],
  ['private ip host', (d) => { d.targetHost = '10.0.0.5'; }, ['HOST_NOT_TEST']],
  ['hex ip host', (d) => { d.targetHost = '0x7f.0.0.1'; }, ['HOST_NOT_TEST']],
  ['.internal host', (d) => { d.targetHost = 'db.internal'; }, ['HOST_NOT_TEST']],
  ['.test host', (d) => { d.targetHost = 'db.test'; }, ['HOST_NOT_TEST']],
  ['ipv6 ULA host', (d) => { d.targetHost = '[fd00::1]'; }, ['HOST_NOT_TEST']],
  ['host a..b', (d) => { d.targetHost = 'a..b'; }, ['HOST_NOT_TEST']],
  ['host port 0', (d) => { d.targetHost = 'x.example:0'; }, ['HOST_NOT_TEST']],
  ['host port 99999', (d) => { d.targetHost = 'x.example:99999'; }, ['HOST_NOT_TEST']],
  ['host only port', (d) => { d.targetHost = ':99999'; }, ['HOST_NOT_TEST']],
  ['host userinfo', (d) => { d.targetHost = 'u@x.example'; }, ['HOST_NOT_TEST']],
  ['host inner whitespace', (d) => { d.targetHost = 'x .example'; }, ['HOST_NOT_TEST']],
  ['host padded whitespace', (d) => { d.targetHost = ' test-db.example.net'; }, ['HOST_NOT_TEST']],
  ['host trailing dot', (d) => { d.targetHost = 'test-db.example.net.'; }, ['HOST_NOT_TEST']],
  ['host decimal form', (d) => { d.targetHost = '2130706433'; }, ['HOST_NOT_TEST']],
  ['host .local', (d) => { d.targetHost = 'db.local'; }, ['HOST_NOT_TEST']],
  ['host .lan', (d) => { d.targetHost = 'db.lan'; }, ['HOST_NOT_TEST']],
  ['host hyphen edge label', (d) => { d.targetHost = '-a.example.net'; }, ['HOST_NOT_TEST']],
  ['text error line with orphan_rows=0', (d) => { d.lines[3].text = 'ERROR: connection failed orphan_rows=0'; }, ['LINE_NOT_CLEAN']],
  ['text unknown status with orphan_rows=0', (d) => { d.lines[3].text = 'status=UNKNOWN orphan_rows=0'; }, ['LINE_NOT_CLEAN']],
  ['text orphan_rows=00', (d) => { d.lines[3].text = 'orphan_rows=00'; }, ['LINE_NOT_CLEAN']],
  ['text extra line with error', (d) => { d.lines[3].text = 'orphan_rows=0\nfatal: timeout'; }, ['LINE_NOT_CLEAN']],
  ['nested json unknown key (verify)', (d) => { d.lines[0].json.extra = 1; }, ['UNKNOWN_FIELD']],
  ['nested json unknown key (orphans)', (d) => { d.lines[1].json.note = 'x'; }, ['UNKNOWN_FIELD']],
  ['nested counts row unknown key', (d) => { d.lines[1].json.counts[0].extra = 1; }, ['UNKNOWN_FIELD']],
  ['text orphan line all good', (d) => { d.lines[3].text = 'all good\norphan_rows=0'; }, ['LINE_NOT_CLEAN']],
  ['text orphan line unlisted word', (d) => { d.lines[3].text = 'orphan_rows=0\nconnection dropped, retrying'; }, ['LINE_NOT_CLEAN']],
  ['text orphan line trailing junk', (d) => { d.lines[3].text = 'orphan_rows=0 ok'; }, ['LINE_NOT_CLEAN']],
  ['unknown raw field', (d) => { d.trailer = { counts: [] }; }, ['UNKNOWN_FIELD']],
  ['unknown line field', (d) => { d.lines[0].extra = 1; }, ['UNKNOWN_FIELD']],
  ['host missing', (d) => { delete d.targetHost; }, ['HOST_NOT_TEST']],
  ['time not strict ISO', (d) => { d.executedAtUtc = '2026-12-28 10:30'; }, ['TIME_INVALID']],
  ['impossible date', (d) => { d.executedAtUtc = '2026-02-31T10:30:00Z'; }, ['TIME_INVALID']],
  ['future run', (d) => { d.executedAtUtc = '2026-12-28T13:00:00Z'; }, ['RUN_FUTURE']],
  ['stale run', (d) => { d.executedAtUtc = '2026-12-20T10:00:00Z'; }, ['RUN_STALE']],
];
for (const [name, mut, want] of REDS) test(`refuses: ${name}`, () => {
  const r = build(mut);
  assert.equal(r.ok, false);
  for (const c of want) assert.ok(codes(r).includes(c), `${codes(r)} should include ${c}`);
});

test('refuses: hash mismatch, missing file, oversize, non JSON, typed metrics in input', () => {
  assert.ok(codes(build(null, (i) => { i.raw.sha256 = 'a'.repeat(64); })).includes('RAW_HASH_MISMATCH'));
  assert.ok(codes(build(null, (i) => { i.raw.file = 'nope.json'; })).includes('RAW_MISSING'));
  assert.ok(codes(build(null, (i) => { i.raw.sha256 = 'zz'; })).includes('RAW_MISSING'));
  assert.ok(codes(build(null, null, { rawText: 'not json' })).includes('RAW_MALFORMED'));
  const big = 'x'.repeat(MAX_FILE_BYTES + 1);
  assert.ok(codes(build(null, null, { rawText: big })).includes('RAW_TOO_LARGE'));
  assert.ok(codes(build(null, (i) => { i.measured = { databases_checked: 3, bad_tables: 0 }; })).includes('TYPED_MEASURED'));
});

test('refuses unknown fields in input, meta, claimed and shaSet', () => {
  assert.ok(codes(build(null, (i) => { i.extra = 1; })).includes('UNKNOWN_FIELD'));
  assert.ok(codes(build(null, (i) => { i.meta.extra = 1; })).includes('UNKNOWN_FIELD'));
  assert.ok(codes(build(null, (i) => { i.meta.claimed.extra = 1; })).includes('UNKNOWN_FIELD'));
  assert.ok(codes(build(null, (i) => { i.meta.shaSet.other = 'a'.repeat(39) + 'b'; })).includes('UNKNOWN_FIELD'));
  assert.ok(codes(build(null, (i) => { i.raw.extra = 1; })).includes('UNKNOWN_FIELD'));
});

test('accepts clean text orphan line with a port-bearing host', () => {
  assert.equal(build((d) => { d.targetHost = 'test-db.example.net:5432'; d.lines[3].text = 'checked\norphan_rows=0\n'; }).ok, true);
});

test('claimed aggregate counts must equal the recomputation; claims never replace it', () => {
  assert.ok(codes(build(null, (i) => { i.meta.claimed = { databases_checked: 2, bad_tables: 0 }; })).includes('CLAIM_MISMATCH'));
  assert.ok(codes(build(null, (i) => { delete i.meta.claimed; })).includes('CLAIM_MISSING'));
  assert.ok(codes(build(null, (i) => { i.meta.claimed = { databases_checked: 3, bad_tables: 1 }; })).includes('CLAIM_MISMATCH'));
});

test('refuses: shaSet missing, wrong head, placeholder; verifiers missing or same family', () => {
  assert.ok(codes(build(null, (i) => { delete i.meta.shaSet.clinic; })).includes('SHASET_INVALID'));
  assert.ok(codes(build(null, (i) => { i.meta.shaSet.clinic = '0123456789abcdef0123456789abcdef01234567'; })).includes('SHASET_MISMATCH'));
  assert.ok(codes(build(null, (i) => { i.meta.verifiers = [i.meta.verifiers[0]]; })).includes('VERIFIERS_INVALID'));
  assert.ok(codes(build(null, (i) => { i.meta.verifiers = [{ agent: 'claude-a', session: 's1' }, { agent: 'claude-b', session: 's2' }]; })).includes('VERIFIERS_INVALID'));
});

test('rowContext fails closed when row 8 changes shape', () => {
  const m = JSON.parse(JSON.stringify(MANIFEST)); m.rows.find((r) => r.id === 8).threshold.checks[0].value = 4;
  assert.throws(() => rowContext(m), /row 8/);
});

test('CLI: writes once, never overwrites, refuses nonzero and writes nothing', () => {
  const dir = mkdtempSync(join(tmpdir(), 'c08e-'));
  try {
    const raw = JSON.stringify(rawDoc()); writeFileSync(join(dir, 'raw.json'), raw);
    const input = { raw: { file: 'raw.json', sha256: sha256Hex(Buffer.from(raw)) }, meta: meta() };
    writeFileSync(join(dir, 'in.json'), JSON.stringify(input)); writeFileSync(join(dir, 'heads.json'), JSON.stringify(meta().shaSet));
    const io = { out: () => {}, err: () => {} };
    const argv = ['--results', join(dir, 'in.json'), '--heads', join(dir, 'heads.json'), '--out', join(dir, 'ev.json')];
    process.env.KIORLY_C08_EVIDENCE_TEST = '1';
    assert.equal(main([...argv, '--now', NOW.toISOString()], io), 0);
    assert.deepEqual(validateRecord(JSON.parse(readFileSync(join(dir, 'ev.json'), 'utf8'))), []);
    assert.equal(main([...argv, '--now', NOW.toISOString()], io), 1);
    const bad = JSON.parse(raw); bad.notEvidence = true; const bt = JSON.stringify(bad); writeFileSync(join(dir, 'raw.json'), bt);
    writeFileSync(join(dir, 'in.json'), JSON.stringify({ ...input, raw: { file: 'raw.json', sha256: sha256Hex(Buffer.from(bt)) } }));
    const a2 = [...argv]; a2[5] = join(dir, 'ev2.json');
    assert.equal(main([...a2, '--now', NOW.toISOString()], io), 1);
    assert.equal(existsSync(join(dir, 'ev2.json')), false);
    assert.equal(main([], io), 2);
  } finally { delete process.env.KIORLY_C08_EVIDENCE_TEST; rmSync(dir, { recursive: true, force: true }); }
});

test('accepts the real emitter key sets and the marketplace b2-verify line shape', () => {
  const r = build((d) => {
    d.lines[0].json = { status: 'VERIFIED', mode: 'equal', tables: 3, sourceAbsent: 0, excluded: 1, asOf: 'x', since: 'y', rows: 9, tablesDigest: 'ab', bad: [] };
    d.lines[1].json = { status: 'CLEAN', command: 'orphans', tables: 3, foreignKeys: 1, orphans: 0, counts: [{ child: 'a', parent: 'b', columns: ['x'], count: 0 }] };
    d.lines[3].text = 'checking...\nforeign_keys=44 foreign_keys_with_orphans=0 orphan_rows=0\n';
  });
  assert.equal(r.ok, true, JSON.stringify(r.refusals));
});

// Real marketplacesplit-b2-verify.sh view=fk output (b2-lib.sh g/gv guard format), synthetic values.
const FK_FULL = [
  'view=fk target_db=kiorly_marketplace source_db=kiorly_shared listed_tables=40',
  'foreign_keys=44 foreign_keys_with_orphans=0 orphan_rows=0',
  'guard orphan_rows value=0 expected=0',
  'guard foreign_keys_checked_nonzero value=yes expected=yes',
  'b2_verify_fk=PASS',
  'b2_verify=PASS',
].join('\n') + '\n';
const fkText = (t) => (d) => { d.lines[3].text = t; };
test('accepts a whole pasted real b2-verify.sh fk output (success path)', () => {
  const r = build(fkText(FK_FULL));
  assert.equal(r.ok, true, JSON.stringify(r.refusals));
  assert.deepEqual(r.evidence.measured, { databases_checked: 3, bad_tables: 0 });
});
const FK_LINES = FK_FULL.trimEnd().split('\n');
const without = (i) => FK_LINES.filter((_, n) => n !== i).join('\n');
const swap = (i, s) => FK_LINES.map((x, n) => (n === i ? s : x)).join('\n');
const FK_REDS = [
  ['fk full output missing the count line', without(1)],
  ['fk full output PASS marker only', 'b2_verify_fk=PASS\nb2_verify=PASS'],
  ['fk guard orphan_rows value=3', swap(2, 'guard orphan_rows value=3 expected=0')],
  ['fk guard orphan_rows expected=1', swap(2, 'guard orphan_rows value=0 expected=1')],
  ['fk guard nonzero no', swap(3, 'guard foreign_keys_checked_nonzero value=no expected=yes')],
  ['fk guard probe failed', swap(2, 'guard orphan_rows value=PROBE_FAILED expected=0')],
  ['fk marker FAIL', swap(4, 'b2_verify_fk=FAIL')],
  ['fk marker PROBE_FAILED', swap(4, 'b2_verify_fk=PROBE_FAILED')],
  ['fk final FAIL', swap(5, 'b2_verify=FAIL')],
  ['fk final DRIFT', swap(5, 'b2_verify=DRIFT (the shared copy is ahead of the target: replay or re-copy under the freeze before the switch)')],
  ['fk refused line', `${FK_FULL}refused: the foreign-key orphan query failed`],
  ['fk refused unexpected value', `${FK_FULL}refused: the foreign-key orphan query returned an unexpected value`],
  ['fk unknown guard', `${FK_FULL}guard something_else value=0 expected=0`],
  ['fk view line with trailing junk', swap(0, `${FK_LINES[0]} extra`)],
  ['fk view line wrong view', swap(0, FK_LINES[0].replace('view=fk', 'view=counts'))],
  ['fk orphans nonzero in count line', swap(1, 'foreign_keys=44 foreign_keys_with_orphans=2 orphan_rows=5')],
  ['fk info line', `${FK_FULL}info not_valid_constraints=2 (x)`],
];
for (const [name, text] of FK_REDS) {
  test(`refuses: ${name}`, () => {
    const r = build(fkText(text));
    assert.equal(r.ok, false);
    assert.ok(codes(r).includes('LINE_NOT_CLEAN'), JSON.stringify(r.refusals));
  });
}

// R4 notes 1 and 2 (whitespace edges, required guard/PASS lines in a whole b2-verify.sh paste).
// Decision: a real `b2-verify.sh view=fk` run always prints the view line, both guards, b2_verify_fk=PASS and b2_verify=PASS
// (marketplacesplit-b2-verify.sh v_fk + tail, b2-lib.sh gv). So once a view=fk line is present (a whole-run paste) all four must be there, exactly once.
// A count-only paste (no view= line) is a harness/partial shape and keeps the guard and PASS lines optional.
const NBSP = '\u00a0';
const WS_REDS = [
  ['NBSP before the count line', `${NBSP}orphan_rows=0`],
  ['NBSP after the count line', `orphan_rows=0${NBSP}`],
  ['NBSP-only extra line', `orphan_rows=0\n${NBSP}\n`],
  ['ideographic space at line edge', 'orphan_rows=0\u3000'],
  ['en space at line edge', '\u2002orphan_rows=0'],
  ['zero-width space at line edge', '\u200borphan_rows=0'],
  ['vertical tab at line edge', 'orphan_rows=0\u000b'],
  ['form feed at line edge', '\u000corphan_rows=0'],
  ['BOM at line edge', '\ufefforphan_rows=0'],
  ['NBSP edge on a neutral line of a whole paste', FK_FULL.replace('b2_verify=PASS', `${NBSP}b2_verify=PASS`)],
];
for (const [name, text] of WS_REDS) {
  test(`refuses: ${name}`, () => {
    const r = build(fkText(text));
    assert.equal(r.ok, false);
    assert.ok(codes(r).includes('LINE_NOT_CLEAN'), JSON.stringify(r.refusals));
  });
}
test('accepts: plain ASCII space, tab and CRLF at line edges (CRLF is accepted on purpose: real output piped through ssh/docker may carry it)', () => {
  assert.equal(build(fkText(' \torphan_rows=0 \t\r\n')).ok, true);
  assert.equal(build(fkText(FK_FULL.replace(/\n/g, '\r\n'))).ok, true);
});
const REQ_REDS = [
  ['whole paste without guard orphan_rows', without(2)],
  ['whole paste without guard foreign_keys_checked_nonzero', without(3)],
  ['whole paste without b2_verify_fk=PASS', without(4)],
  ['whole paste without final b2_verify=PASS', without(5)],
  ['whole paste with neither guard', FK_LINES.filter((_, n) => n !== 2 && n !== 3).join('\n')],
  ['whole paste with no PASS lines', FK_LINES.slice(0, 4).join('\n')],
  ['whole paste with a duplicated guard', `${FK_FULL}guard orphan_rows value=0 expected=0`],
  ['whole paste with a duplicated b2_verify=PASS', `${FK_FULL}b2_verify=PASS`],
  ['whole paste with a duplicated view line', `${FK_FULL}${FK_LINES[0]}`],
];
for (const [name, text] of REQ_REDS) {
  test(`refuses: ${name}`, () => {
    const r = build(fkText(text));
    assert.equal(r.ok, false);
    assert.ok(codes(r).includes('LINE_NOT_CLEAN'), JSON.stringify(r.refusals));
  });
}
test('guard and PASS lines are optional only for a count-only paste (no view=fk line; harness/partial shape): count line alone converts', () => {
  assert.equal(build(fkText('foreign_keys=44 foreign_keys_with_orphans=0 orphan_rows=0')).ok, true);
});
test('a PASS line without a view line still never stands in for the count line', () => {
  for (const t of ['b2_verify=PASS', 'b2_verify_fk=PASS\nb2_verify=PASS', `${FK_LINES[4]}\n${FK_LINES[5]}\n${FK_LINES[2]}\n${FK_LINES[3]}`]) {
    assert.equal(build(fkText(t)).ok, false, t);
  }
});
