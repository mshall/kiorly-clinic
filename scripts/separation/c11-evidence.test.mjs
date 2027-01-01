// Unit tests for c11-evidence.mjs (AH-C2 criterion 11 emitter). FIXTURE_TESTED only: every log, number, SHA and name below is invented.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { validateRecord } from './ah-c2-evidence-record.mjs';
import { buildEvidence, rowContext, main, sha256Hex, DIRECTIONS } from './c11-evidence.mjs';

const MANIFEST = JSON.parse(readFileSync(new URL('../../_docs/separation/ah-c2-manifest.json', import.meta.url), 'utf8'));
const ctx = rowContext(MANIFEST);
const NOW = new Date('2026-12-28T12:00:00Z');
const T0 = Date.parse('2026-12-28T08:58:00Z'); // logs end 08:59 (60 s) to 09:00:30 (90 s): inside the 300 s log-to-measuredAt tolerance
const iso = (ms) => new Date(ms).toISOString().replace('.000Z', 'Z');
// probe log (NDJSON): header + 0.5 s samples of both services. `down` = [fromSec, toSec) the released service answers 503; `badOther` = seconds at which the OTHER service answers 500.
const SHAS = Object.fromEntries(['marketplace', 'provider-services'].map((r) => [r, MANIFEST.candidate.repos[r].sha]));
function log({ released, other, seconds = 60, down = null, badOther = [], header = {}, skip = [], skipReleased = [], stopReleasedAt = null, markers = [8, 50], trailer = true, trailerFix = {}, runId = null, t0 = T0 } = {}) {
  const lines = [JSON.stringify({ kind: 'header', format: 'c11-probe/1', environment: 'TEST', intervalMs: 500, releasedService: released, runId: runId ?? `run-${released}`, targetHost: 'test.kiorly.example', shas: SHAS, ...header })];
  const n = { [released]: 0, [other]: 0 }; const bad = { [released]: 0, [other]: 0 };
  for (let i = 0; i < seconds * 2; i++) {
    const s = i / 2; const t = iso(t0 + s * 1000);
    if (markers && s === markers[0]) lines.push(JSON.stringify({ kind: 'marker', event: 'release-start', t }));
    if (markers && s === markers[1]) lines.push(JSON.stringify({ kind: 'marker', event: 'release-end', t }));
    if (!skip.includes(s)) { const st = badOther.includes(s) ? 500 : 200; lines.push(JSON.stringify({ t, service: other, status: st })); n[other]++; if (st !== 200) bad[other]++; }
    if (!skipReleased.includes(s) && !(stopReleasedAt !== null && s >= stopReleasedAt)) { const st = down && s >= down[0] && s < down[1] ? 503 : 200; lines.push(JSON.stringify({ t, service: released, status: st })); n[released]++; if (st !== 200) bad[released]++; }
  }
  if (trailer) lines.push(JSON.stringify({ kind: 'summary', samples: n, non200: bad, ...trailerFix }));
  return `${lines.join('\n')}\n`;
}
const FILES = new Map();
const put = (name, text) => { FILES.set(name, Buffer.from(text)); return { logFile: name, logSha256: sha256Hex(Buffer.from(text)) }; };
const readOutput = (p) => { if (!FILES.has(p)) throw new Error('ENOENT'); return FILES.get(p); };
const runP = (o = {}) => ({ direction: 'provider-release', measuredAtUtc: '2026-12-28T09:00:00Z', ...put(o.name ?? 'p.log', log({ released: 'provider-services', other: 'marketplace', down: [20, 27.5], ...o.log })) });
const runM = (o = {}) => ({ direction: 'marketplace-release', measuredAtUtc: '2026-12-28T09:01:00Z', ...put(o.name ?? 'm.log', log({ released: 'marketplace', other: 'provider-services', down: [10, 14], ...o.log })) });
const good = () => ({
  runs: [runP(), runM()],
  meta: {
    environment: 'TEST',
    shaSet: Object.fromEntries(ctx.repos.map((r) => [r, MANIFEST.candidate.repos[r].sha])),
    verifiers: [{ agent: 'deepseek', session: 'deepseek-ahc2-c11-verifier-20261231' }, { agent: 'claude-independent-reviewer', session: 'claude-independent-reviewer-ahc2-c11-20261231' }],
  },
});
const HEADS = Object.fromEntries(ctx.repos.map((r) => [r, MANIFEST.candidate.repos[r].sha]));
const build = (input, extra = {}) => buildEvidence(input, { now: NOW, ctx, heads: { ...HEADS }, readOutput, ...extra });
const codes = (r) => r.refusals.map((x) => x.code);

test('positive: metrics computed from the hashed logs, window from manifest, record valid', () => {
  const r = build(good());
  assert.equal(r.ok, true, JSON.stringify(r.refusals));
  assert.deepEqual(r.evidence.measured, { other_service_non200_samples: 0, provider_outage_seconds_max: 8 });
  assert.equal(r.evidence.environment, 'TEST'); assert.equal(r.evidence.kind, 'MEASURED'); assert.equal(r.evidence.criterion, 11);
  assert.equal(r.evidence.executedAtUtc, '2026-12-28T09:00:00.000Z');
  assert.equal(r.evidence.validUntilUtc, '2026-12-31T09:00:00.000Z');
  assert.deepEqual(validateRecord(r.evidence), []);
});

test('one 500 of the other service outside any outage fails (count is data, not typed)', () => {
  const r = build({ ...good(), runs: [runP({ log: { badOther: [5] } }), runM()] });
  assert.equal(r.ok, false); assert.ok(codes(r).includes('OTHER_NON200'));
});
test('a 503 of the Provider while the Marketplace is released counts as other-service non-200', () => {
  const x = good(); x.runs[1] = runM({ name: 'm2.log', log: { badOther: [3] } });
  assert.ok(codes(build(x)).includes('OTHER_NON200'));
});
test('outage exactly 10.0 s passes, 10.5 s fails', () => {
  assert.equal(build({ ...good(), runs: [runP({ name: 'p10.log', log: { down: [20, 29.5] } }), runM()] }).evidence.measured.provider_outage_seconds_max, 10);
  const r = build({ ...good(), runs: [runP({ name: 'p105.log', log: { down: [20, 30] } }), runM()] });
  assert.equal(r.ok, false); assert.ok(codes(r).includes('OUTAGE_ABOVE_THRESHOLD'));
});
test('outage is the max over several windows, not the sum or the first', () => {
  const x = good(); const text = log({ released: 'provider-services', other: 'marketplace', seconds: 90, down: [20, 24], markers: [8, 70] }).split('\n');
  // second, longer outage 50..57.5 added by rewriting statuses
  let nb = 0; const lines = text.filter(Boolean).map((l, i) => { if (i === 0) return l; const o = JSON.parse(l); if (o.kind) return l; const s = (Date.parse(o.t) - T0) / 1000; if (o.service === 'provider-services' && s >= 50 && s < 57.5) { o.status = 503; nb++; } return JSON.stringify(o); });
  const sm = JSON.parse(lines.pop()); sm.non200['provider-services'] += nb; lines.push(JSON.stringify(sm));
  x.runs[0] = { ...x.runs[0], ...put('pm.log', `${lines.join('\n')}\n`) };
  assert.equal(build(x).evidence.measured.provider_outage_seconds_max, 8);
});

const REDS = [
  ['missing provider direction', (x) => { x.runs.shift(); }, ['DIRECTION_MISSING']],
  ['missing marketplace direction', (x) => { x.runs.pop(); }, ['DIRECTION_MISSING']],
  ['duplicate direction', (x) => { x.runs.push(runP({ name: 'p2.log' })); }, ['DIRECTION_DUPLICATE']],
  ['unknown direction', (x) => { x.runs[0].direction = 'clinic-release'; }, ['DIRECTION_UNKNOWN']],
  ['log missing', (x) => { x.runs[0].logFile = 'gone.log'; }, ['LOG_MISSING']],
  ['no hash recorded', (x) => { delete x.runs[0].logSha256; }, ['LOG_MISSING']],
  ['hash mismatch', (x) => { x.runs[0].logSha256 = '0'.repeat(64); }, ['LOG_HASH_MISMATCH']],
  ['header environment SCRATCH', (x) => { Object.assign(x.runs[0], put('s.log', log({ released: 'provider-services', other: 'marketplace', down: [20, 24], header: { environment: 'SCRATCH' } }))); }, ['LOG_NOT_TEST']],
  ['header mock flag', (x) => { Object.assign(x.runs[0], put('k.log', log({ released: 'provider-services', other: 'marketplace', down: [20, 24], header: { mockOnly: true } }))); }, ['LOG_NOT_TEST']],
  ['header released service disagrees with direction', (x) => { Object.assign(x.runs[0], put('d.log', log({ released: 'marketplace', other: 'provider-services' }))); }, ['LOG_DIRECTION_MISMATCH']],
  ['probe interval declared 2000 ms', (x) => { Object.assign(x.runs[0], put('i.log', log({ released: 'provider-services', other: 'marketplace', down: [20, 24], header: { intervalMs: 2000 } }))); }, ['PROBE_TOO_COARSE']],
  ['gap in other-service samples (5 s hole hides failures)', (x) => { Object.assign(x.runs[0], put('g.log', log({ released: 'provider-services', other: 'marketplace', down: [20, 24], skip: [10, 10.5, 11, 11.5, 12, 12.5, 13, 13.5, 14, 14.5] }))); }, ['PROBE_GAP']],
  ['too few samples (2 s)', (x) => { Object.assign(x.runs[0], put('f.log', log({ released: 'provider-services', other: 'marketplace', seconds: 2 }))); }, ['TOO_FEW_SAMPLES']],
  ['released service never recovers (no 200 after outage)', (x) => { Object.assign(x.runs[0], put('n.log', log({ released: 'provider-services', other: 'marketplace', down: [20, 60] }))); }, ['OUTAGE_NOT_BOUNDED']],
  ['malformed line', (x) => { Object.assign(x.runs[0], put('b.log', `${log({ released: 'provider-services', other: 'marketplace' })}not json\n`)); }, ['LOG_MALFORMED']],
  ['non-integer status', (x) => { Object.assign(x.runs[0], put('st.log', log({ released: 'provider-services', other: 'marketplace' }).replace('"status":200', '"status":"200"'))); }, ['LOG_MALFORMED']],
  ['timestamps go backwards', (x) => { const l = log({ released: 'provider-services', other: 'marketplace', down: [20, 24] }).split('\n'); [l[5], l[9]] = [l[9], l[5]]; Object.assign(x.runs[0], put('o.log', l.join('\n'))); }, ['LOG_MALFORMED']],
  ['environment scratch', (x) => { x.meta.environment = 'SCRATCH'; }, ['ENV_NOT_TEST']],
  ['mock flag', (x) => { x.meta.mockOnly = true; }, ['MOCK']],
  ['typed measured', (x) => { x.meta.measured = { other_service_non200_samples: 0 }; }, ['TYPED_MEASURED']],
  ['typed executedAtUtc', (x) => { x.meta.executedAtUtc = '2026-12-28T10:00:00Z'; }, ['TYPED_TIME']],
  ['typed outage on the run', (x) => { x.runs[0].outageSeconds = 1; }, ['TYPED_MEASURED']],
  ['impossible date', (x) => { x.runs[0].measuredAtUtc = '2026-02-31T10:00:00Z'; }, ['BAD_TIMESTAMP']],
  ['future time', (x) => { x.runs[0].measuredAtUtc = '2026-12-29T00:00:00Z'; }, ['FUTURE_TIMESTAMP']],
  ['stale 74 h', (x) => { x.runs[0].measuredAtUtc = '2026-12-25T10:00:00Z'; }, ['STALE_TIMESTAMP']],
  ['one verifier', (x) => { x.meta.verifiers.pop(); }, ['VERIFIERS_MISSING']],
  ['only author-family verifiers', (x) => { x.meta.verifiers = [{ agent: 'claude-x', session: 'a' }, { agent: 'claude-y', session: 'b' }]; }, ['VERIFIERS_NOT_FOREIGN']],
  ['placeholder sha', (x) => { x.meta.shaSet.marketplace = 'a'.repeat(40); }, ['SHASET_INVALID']],
  ['extra shaSet repo', (x) => { x.meta.shaSet.clinic = 'b'.repeat(39) + '1'; }, ['SHASET_EXTRA']],
  ['sha differs from heads', (x) => { x.meta.shaSet['provider-services'] = 'c'.repeat(39) + '1'; }, ['SHASET_MISMATCH']],
];
for (const [name, mutate, want] of REDS) {
  test(`refuses: ${name}`, () => {
    const x = good(); mutate(x);
    const r = build(x);
    assert.equal(r.ok, false);
    for (const c of want) assert.ok(codes(r).includes(c), `${c} in ${codes(r)}`);
  });
}


// ---- pre-review fixes (1 Jan 2027): findings 1-7, recorded contract change: header needs runId/targetHost/shas, log needs markers + summary trailer ----
const provRun = (name, l) => { const x = good(); Object.assign(x.runs[0], put(name, log({ released: 'provider-services', other: 'marketplace', down: [20, 24], ...l }))); return x; };
const NEWREDS = [
  ['HIGH1: 30 s hole in the RELEASED service samples is a gap, never outage 0', { skipReleased: Array.from({ length: 60 }, (_, i) => 15 + i / 2) }, 'PROBE_GAP'],
  ['HIGH1: released service samples stop early (log end not covered)', { stopReleasedAt: 40 }, 'PROBE_GAP'],
  ['HIGH2: header without runId', { header: { runId: undefined } }, 'LOG_UNBOUND'],
  ['HIGH2: header without target host', { header: { targetHost: undefined } }, 'LOG_UNBOUND'],
  ['HIGH2: local target host is not TEST', { header: { targetHost: 'localhost' } }, 'LOG_NOT_TEST'],
  ['HIGH2: header shas differ from meta.shaSet', { header: { shas: { ...SHAS, marketplace: 'd'.repeat(39) + '1' } } }, 'LOG_SHA_MISMATCH'],
  ['HIGH2: header without shas', { header: { shas: undefined } }, 'LOG_UNBOUND'],
  ['HIGH2: no summary trailer', { trailer: false }, 'LOG_SUMMARY_MISSING'],
  ['HIGH2: trailer declares wrong sample count', { trailerFix: { samples: { marketplace: 120, 'provider-services': 999 } } }, 'LOG_COUNT_MISMATCH'],
  ['HIGH2: trailer declares wrong non-200 count', { trailerFix: { non200: { marketplace: 0, 'provider-services': 0 } } }, 'LOG_COUNT_MISMATCH'],
  ['MED3: no release markers', { markers: null }, 'MARKERS_MISSING'],
  ['MED3: release-start without margin before it', { markers: [1, 50] }, 'RELEASE_NOT_COVERED'],
  ['MED3: release-end without margin after it', { markers: [8, 58] }, 'RELEASE_NOT_COVERED'],
  ['MED3: outage outside the release window is not a release proof', { markers: [30, 50] }, 'OUTAGE_OUTSIDE_RELEASE'],
];
for (const [name, l, code] of NEWREDS) test(`refuses: ${name}`, () => {
  const r = build(provRun(`n-${code}-${name.length}.log`, l));
  assert.equal(r.ok, false); assert.ok(codes(r).includes(code), `${code} in ${codes(r)}`);
});
test('MED3: a 10 s all-200 log with no release is refused', () => {
  const r = build(provRun('short.log', { seconds: 12, down: null, markers: null }));
  assert.equal(r.ok, false);
});
test('HIGH2: same runId in both directions is refused', () => {
  const x = good(); Object.assign(x.runs[0], put('pr.log', log({ released: 'provider-services', other: 'marketplace', down: [20, 27.5], runId: 'same' })));
  Object.assign(x.runs[1], put('mr.log', log({ released: 'marketplace', other: 'provider-services', down: [10, 14], runId: 'same' })));
  assert.ok(codes(build(x)).includes('RUNID_DUPLICATE'));
});
test('MED: measuredAtUtc earlier than the end of the log is refused', () => {
  const x = good(); x.runs[0].measuredAtUtc = '2026-12-28T07:00:00Z';
  assert.ok(codes(build(x)).includes('MEASURED_BEFORE_LOG'));
});
test('MED4: flapping 503/200/503 is merged into one outage (7+7 s bursts 2 s apart = 14.5 s) and fails', () => {
  const x = provRun('flap.log', {});
  const lines = log({ released: 'provider-services', other: 'marketplace', down: [20, 26] }).split('\n').filter(Boolean).map((l, i) => { if (i === 0) return l; const o = JSON.parse(l); if (o.kind) return l; const s = (Date.parse(o.t) - T0) / 1000; if (o.service === 'provider-services' && s >= 28 && s < 34) o.status = 503; return JSON.stringify(o); });
  // recompute trailer non200 so only the outage rule is under test
  const sm = lines.pop(); const o = JSON.parse(sm); o.non200['provider-services'] += 12; lines.push(JSON.stringify(o));
  Object.assign(x.runs[0], put('flap2.log', `${lines.join('\n')}\n`));
  const r = build(x);
  assert.equal(r.ok, false); assert.ok(codes(r).includes('OUTAGE_ABOVE_THRESHOLD'), codes(r).join());
});
test('LOW5: status 0 (timeout or connection error) is a valid non-200 sample, not malformed', () => {
  const x = provRun('zero.log', {});
  const text = log({ released: 'provider-services', other: 'marketplace', down: [20, 24] }).replace(/"status":503/, '"status":0');
  Object.assign(x.runs[0], put('zero2.log', text));
  assert.equal(build(x).ok, true);
});
test('LOW7 (left as is, recorded): shared record validator demands actual == expected; measured holds the real numbers', () => {
  const r = build(good());
  assert.equal(r.evidence.actual, r.evidence.expected);
  assert.deepEqual(r.evidence.measured, { other_service_non200_samples: 0, provider_outage_seconds_max: 8 });
});
test('HIGH2: notes state the binding limit (operator-attested, no host signature)', () => {
  const d = JSON.parse(build(good()).evidence.notes.split('c11-evidence/1 detail ')[1]);
  assert.ok(d.operatorAssertions.some((a) => /operator-attested/.test(a)));
  assert.match(d.note, /not signed by the TEST host/);
});

test('refuses without heads and on non-object input', () => {
  assert.ok(codes(buildEvidence(good(), { now: NOW, ctx, readOutput })).includes('HEADS_REQUIRED'));
  assert.equal(buildEvidence(null, { now: NOW, ctx }).ok, false);
  assert.equal(buildEvidence([], { now: NOW, ctx }).ok, false);
});

test('CLI: writes once, refuses overwrite, tampered log and missing files; nothing written on refusal', () => {
  const dir = mkdtempSync(join(tmpdir(), 'c11-'));
  try {
    const run = (argv) => { const o = []; const e = []; const c = main(argv, { out: (s) => o.push(s), err: (s) => e.push(s) }); return { c, o: o.join(''), e: e.join('') }; };
    const input = good();
    for (const [n, b] of FILES) writeFileSync(join(dir, n), b);
    writeFileSync(join(dir, 'r.json'), JSON.stringify(input)); writeFileSync(join(dir, 'h.json'), JSON.stringify(input.meta.shaSet));
    process.env.KIORLY_C11_EVIDENCE_TEST = '1';
    const out = join(dir, 'c11.json');
    const a = ['--results', join(dir, 'r.json'), '--heads', join(dir, 'h.json'), '--out', out, '--now', NOW.toISOString()];
    const first = run(a); assert.equal(first.c, 0); assert.match(first.o, /LIMIT .*operator-attested/);
    assert.deepEqual(validateRecord(JSON.parse(readFileSync(out, 'utf8'))), []);
    assert.equal(run(a).c, 1);
    assert.equal(run(['--results', join(dir, 'none.json'), '--heads', join(dir, 'h.json'), '--out', join(dir, 'x.json')]).c, 2);
    writeFileSync(join(dir, 'p.log'), log({ released: 'provider-services', other: 'marketplace', down: [20, 24] }));
    const tOut = join(dir, 't-out.json');
    assert.equal(run(['--results', join(dir, 'r.json'), '--heads', join(dir, 'h.json'), '--out', tOut, '--now', NOW.toISOString()]).c, 1);
    assert.equal(existsSync(tOut), false);
    assert.equal(run([]).c, 2);
  } finally { delete process.env.KIORLY_C11_EVIDENCE_TEST; rmSync(dir, { recursive: true, force: true }); }
});

test('rowContext throws when manifest row 11 changes shape; DIRECTIONS fixed', () => {
  const m = structuredClone(MANIFEST); m.rows.find((r) => r.id === 11).threshold.checks.pop();
  assert.throws(() => rowContext(m), /changed shape/);
  assert.deepEqual([...DIRECTIONS], ['provider-release', 'marketplace-release']);
});

test('notes record each log file and hash', () => {
  const d = JSON.parse(build(good()).evidence.notes.split('c11-evidence/1 detail ')[1]);
  assert.equal(d.runs[0].logSha256.length, 64);
});

// ---- pre-review round 2 (1 Jan 2027): log window bound to measuredAtUtc, private hosts, runId case ----
const endOf = (t0, seconds = 60) => t0 + (seconds * 2 - 1) * 500; // last sample time
test('R2 MED: a 30-day-old log with a fresh typed measuredAtUtc is refused', () => {
  const x = good(); Object.assign(x.runs[0], put('old.log', log({ released: 'provider-services', other: 'marketplace', down: [20, 24], t0: T0 - 30 * 86_400_000 })));
  const r = build(x); assert.equal(r.ok, false); assert.ok(codes(r).includes('MEASURED_LOG_GAP'), codes(r).join());
});
test('R2 MED: log older than the 72 h evidence window is refused even if measuredAtUtc matches its end', () => {
  const x = good(); const t0 = Date.parse('2026-12-25T08:00:00Z');
  Object.assign(x.runs[0], put('old72.log', log({ released: 'provider-services', other: 'marketplace', down: [20, 24], t0 })), { measuredAtUtc: iso(endOf(t0) + 1000) });
  const r = build(x); assert.equal(r.ok, false);
  assert.ok(codes(r).includes('LOG_STALE'), codes(r).join());
});
test('R2 MED: measuredAtUtc at most 300 s after the last sample passes, 301 s does not', () => {
  const okx = good(); okx.runs[0].measuredAtUtc = iso(endOf(T0) + 299_500);
  assert.equal(build(okx).ok, true, JSON.stringify(build(okx).refusals));
  const bad = good(); bad.runs[0].measuredAtUtc = iso(endOf(T0) + 301_000);
  assert.ok(codes(build(bad)).includes('MEASURED_LOG_GAP'));
});
const HOSTS_REFUSED = ['10.0.0.5', '192.168.1.4', '172.16.0.1', '172.31.255.254', '169.254.169.254', '127.0.0.2', '0.0.0.0', '100.64.1.1', 'host.docker.internal', 'db.internal', 'printer.lan', 'nas.home.arpa', 'test.localhost', 'myhost.local', 'localhost', 'kiorly-test', '[::1]', 'fd12:3456::1', '[fe80::1]', '::ffff:10.0.0.5', '2130706433', '0x7f.0.0.1', 'LOCALHOST', ' 10.1.2.3 '];
for (const h of HOSTS_REFUSED) test(`R2 LOW: target host ${JSON.stringify(h)} is refused as a TEST target`, () => {
  const r = build(provRun(`h-${Buffer.from(h).toString('hex')}.log`, { header: { targetHost: h } }));
  assert.equal(r.ok, false); assert.ok(codes(r).includes('LOG_NOT_TEST'), codes(r).join());
});
const HOSTS_REFUSED_V6 = ['[::ffff:7f00:1]', '::ffff:7f00:1', '::ffff:a00:1', '::ffff:c0a8:1', '::ffff:127.0.0.1', '[::ffff:127.0.0.1]', '::ffff:ac10:1', '::ffff:a9fe:a9fe', '::ffff:6440:1', '::ffff:0:1', '::FFFF:7F00:1', '0:0:0:0:0:ffff:7f00:1', '::', '[::]', 'fc00::1', 'fdff::1', 'fe80::1', 'febf::1', '[fc00::1]:443'];
for (const h of HOSTS_REFUSED_V6) test(`R3 LOW: IPv6 target host ${JSON.stringify(h)} is refused as a TEST target`, () => {
  const r = build(provRun(`h6-${Buffer.from(h).toString('hex')}.log`, { header: { targetHost: h } }));
  assert.equal(r.ok, false); assert.ok(codes(r).includes('LOG_NOT_TEST'), codes(r).join());
});
for (const h of ['::ffff:808:808', '::ffff:b00:1', '::ffff:ac20:1', '2001:db8::1', 'fec0::1']) test(`R3 LOW: public-mapped or global IPv6 host ${JSON.stringify(h)} is accepted`, () => {
  const r = build(provRun(`ok6-${Buffer.from(h).toString('hex')}.log`, { header: { targetHost: h } }));
  assert.equal(r.ok, true, JSON.stringify(r.refusals));
});
for (const h of ['test.kiorly.example', 'test-api.kiorly.com', 'localhost-test.kiorly.com', 'test.kiorly.com:8443', '172.32.0.1', '11.0.0.1']) test(`R2 LOW: named or public target host ${JSON.stringify(h)} is accepted`, () => {
  const r = build(provRun(`ok-${Buffer.from(h).toString('hex')}.log`, { header: { targetHost: h } }));
  assert.equal(r.ok, true, JSON.stringify(r.refusals));
});
const HOSTS_REFUSED_SYNTAX = ['user@127.0.0.1', 'user:pw@host.example.com', 'user@localhost', 'user@test.kiorly.example', 'test.kiorly.example@evil.example', 'test.kiorly.example/path', 'test.kiorly.example\\x', 'test.kiorly.example?x=1', 'test.kiorly.example#f', 'test kiorly.example', 'test.kiorly\t.example', 'test.kiorly.example.', 'tést.kiorly.example', 'mp.exаmple.net', 'app.test', 'app.test:8443', 'https://test.kiorly.example', '[2001:db8::1]@x', 'user@[2001:db8::1]', '2001:db8::1/64', 'test.kiorly.example:', '-test.kiorly.example'];
for (const h of HOSTS_REFUSED_SYNTAX) test(`R4 MED: target host ${JSON.stringify(h)} is not a bare hostname and is refused`, () => {
  const r = build(provRun(`hs-${Buffer.from(h).toString('hex')}.log`, { header: { targetHost: h } }));
  assert.equal(r.ok, false); assert.ok(codes(r).includes('LOG_NOT_TEST'), codes(r).join());
});
for (const h of ['TEST.KIORLY.EXAMPLE', 'xn--test-kiorly.example', 'test.kiorly.example:8443']) test(`R4 MED: bare hostname ${JSON.stringify(h)} is still accepted`, () => {
  const r = build(provRun(`hok-${Buffer.from(h).toString('hex')}.log`, { header: { targetHost: h } }));
  assert.equal(r.ok, true, JSON.stringify(r.refusals));
});
test('R2 LOW: runId comparison ignores case and surrounding spaces', () => {
  const x = good(); Object.assign(x.runs[0], put('pc.log', log({ released: 'provider-services', other: 'marketplace', down: [20, 27.5], runId: 'RUN-X' })));
  Object.assign(x.runs[1], put('mc.log', log({ released: 'marketplace', other: 'provider-services', down: [10, 14], runId: ' run-x ' })));
  assert.ok(codes(build(x)).includes('RUNID_DUPLICATE'));
});

// ---- R5 LOW: one strict host rule, no trimming (whitespace anywhere refuses), RFC 1123 labels, optional port 1-65535 ----
const L63 = 'a'.repeat(63); const L64 = 'a'.repeat(64); const LONG = `${L63}.`.repeat(4) + 'example.com';
const R5_REFUSED = [' test.kiorly.example ', 'a.com\n', '\ta.com', 'a.com ', 'a.com\r', 'a..b.example.com', 'a.-b.example.com', 'a-.b.example.com', 'a.b-.example.com', '-a.example.com', '.a.example.com', 'test.kiorly.example:0', 'test.kiorly.example:99999', 'test.kiorly.example:65536', 'test.kiorly.example:', 'test.kiorly.example:80:80', 'test.kiorly.example:+80', `${L64}.example.com`, LONG, '[2001:db8::1]:0', '[2001:db8::1]:70000'];
for (const h of R5_REFUSED) test(`R5 LOW: host ${JSON.stringify(h.length > 40 ? h.slice(0, 20) + '...' : h)} is refused by the strict host rule`, () => {
  const r = build(provRun(`r5-${Buffer.from(h).toString('hex').slice(0, 60)}.log`, { header: { targetHost: h } }));
  assert.equal(r.ok, false); assert.ok(codes(r).includes('LOG_NOT_TEST'), codes(r).join());
});
for (const h of ['test.kiorly.example:1', 'test.kiorly.example:65535', `${L63}.example.com`, 'a-b.c--d.example.com', '8.8.8.8:80', '[2001:db8::1]:443']) test(`R5 LOW: host ${JSON.stringify(h.length > 40 ? h.slice(0, 20) + '...' : h)} is accepted by the strict host rule`, () => {
  const r = build(provRun(`r5ok-${Buffer.from(h).toString('hex').slice(0, 60)}.log`, { header: { targetHost: h } }));
  assert.equal(r.ok, true, JSON.stringify(r.refusals));
});
