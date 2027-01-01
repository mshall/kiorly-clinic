// Unit tests for c8-reconcile-aggregate.mjs (AH-C2 criterion 8 aggregator). FIXTURE_TESTED only: every name and number is invented, synthetic.
import test from 'node:test';
import assert from 'node:assert/strict';
import { aggregate, EXPECTED_LINES, main, NOT_EVIDENCE_NOTE } from './c8-reconcile-aggregate.mjs';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const L = (id, db, cmd, extra = {}) => ({ id, db, cmd, exit: 0, json: cmd === 'orphans' ? { status: 'CLEAN', orphans: 0, counts: [{ child: 'T', parent: 'U', columns: ['uId'], count: 0 }] } : { status: 'VERIFIED', bad: [] }, ...extra });
const good = () => [
  L('p-verify', 'kiorly_provider', 'verify'), L('p-orphans', 'kiorly_provider', 'orphans'),
  L('m-verify', 'kiorly_marketplace', 'verify'), L('m-orphans', 'kiorly_marketplace', 'orphans'),
  L('k-orphans', 'platform', 'orphans'), L('k-covered-p', 'platform', 'verify'), L('k-covered-m', 'platform', 'verify'),
];

test('the runbook lists exactly 7 command lines: 4 verify and 3 orphans', () => {
  assert.equal(EXPECTED_LINES.length, 7);
  assert.equal(EXPECTED_LINES.filter((l) => l.cmd === 'verify').length, 4);
  assert.equal(EXPECTED_LINES.filter((l) => l.cmd === 'orphans').length, 3);
});
test('positive: databases_checked 3, bad_tables 0, expected string stable', () => {
  const r = aggregate(good());
  assert.equal(r.ok, true, JSON.stringify(r.refusals));
  assert.deepEqual(r.metrics, { databases_checked: 3, bad_tables: 0 });
  assert.equal(aggregate(good()).summary, r.summary);
});
test('a nonzero exit drops that database from databases_checked', () => {
  const l = good(); l[2].exit = 5; l[2].json = { status: 'MISMATCH', bad: ['BookingIntent'] };
  const r = aggregate(l);
  assert.equal(r.ok, false);
  assert.equal(r.metrics.databases_checked, 2);
  assert.equal(r.metrics.bad_tables, 1);
});
test('bad_tables counts distinct names across bad[] and orphan FK children with count > 0', () => {
  const l = good();
  l[0].json = { status: 'MISMATCH', bad: ['A', 'B'] }; l[0].exit = 5;
  l[2].json = { status: 'MISMATCH', bad: ['B'] }; l[2].exit = 5;
  l[4].json = { status: 'ORPHANS', orphans: 3, fks: [{ child: 'C', count: 2 }, { child: 'A', count: 1 }, { child: 'D', count: 0 }] }; l[4].exit = 5;
  assert.equal(aggregate(l).metrics.bad_tables, 3); // A, B, C
});
test('exit 0 with a wrong status or a non-empty bad[] is refused (no silent pass)', () => {
  const l = good(); l[1].json = { status: 'ORPHANS', orphans: 0, fks: [] };
  assert.ok(aggregate(l).refusals.some((x) => x.code === 'STATUS_MISMATCH'));
  const m = good(); m[0].json = { status: 'VERIFIED', bad: ['X'] };
  assert.ok(aggregate(m).refusals.some((x) => x.code === 'BAD_NOT_EMPTY'));
});
test('orphans > 0 without a child list is bad (unknown), never zero', () => {
  const l = good(); l[3].exit = 5; l[3].json = { status: 'ORPHANS', orphans: 2 };
  assert.ok(aggregate(l).metrics.bad_tables >= 1);
});
test('missing, duplicate, unknown or wrong-database lines are refused; databases_checked never exceeds 3', () => {
  assert.ok(aggregate(good().slice(1)).refusals.some((x) => x.code === 'LINE_MISSING'));
  assert.ok(aggregate([...good(), L('p-verify', 'kiorly_provider', 'verify')]).refusals.some((x) => x.code === 'LINE_DUPLICATE'));
  assert.ok(aggregate([...good(), L('zz', 'kiorly_provider', 'verify')]).refusals.some((x) => x.code === 'LINE_UNKNOWN'));
  const w = good(); w[0].db = 'platform';
  assert.ok(aggregate(w).refusals.some((x) => x.code === 'DB_MISMATCH'));
  assert.equal(aggregate([]).metrics.databases_checked, 0);
});
test('secrets guard: a connection string anywhere in the input is refused', () => {
  const l = good(); l[0].json.note = 'postgres://user:pw@host/db';
  assert.ok(aggregate(l).refusals.some((x) => x.code === 'CONNECTION_STRING'));
});
test('CLI: exit 0 writes summary for good input, exit 1 for bad, exit 2 for unreadable', () => {
  const d = mkdtempSync(join(tmpdir(), 'c8agg-'));
  try {
    const f = join(d, 'in.json'); writeFileSync(f, JSON.stringify({ lines: good() }));
    const out = []; assert.equal(main(['--in', f], (s) => out.push(s)), 0); assert.match(out.join('\n'), /databases_checked=3 bad_tables=0/);
    const b = good(); b[0].exit = 5; writeFileSync(f, JSON.stringify({ lines: b }));
    assert.equal(main(['--in', f], () => {}), 1);
    assert.equal(main(['--in', join(d, 'nope.json')], () => {}), 2);
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test('real provider-services shape: counts[{child,parent,columns,count}] feeds bad_tables (distinct children, count > 0)', () => {
  const l = good(); l[4].exit = 5;
  l[4].json = { status: 'ORPHANS', command: 'orphans', orphans: 3, counts: [{ child: 'C', parent: 'P', columns: ['pid'], count: 2 }, { child: 'C', parent: 'Q', columns: ['qid'], count: 1 }, { child: 'D', parent: 'P', columns: ['pid'], count: 0 }] };
  const r = aggregate(l);
  assert.equal(r.ok, false);
  assert.equal(r.metrics.bad_tables, 1); // only C, named, not <unknown:...>
  const clean = good(); clean[1].json = { status: 'CLEAN', command: 'orphans', orphans: 0, counts: [{ child: 'C', parent: 'P', columns: ['pid'], count: 0 }] };
  assert.equal(aggregate(clean).ok, true);
});
test('REFUSED status or exit 4 is a hard failure, never zero orphans', () => {
  const l = good(); l[1].exit = 4; l[1].json = { status: 'REFUSED', reason: 'TARGET_TABLE_MISSING', tables: ['Typo'] };
  const r = aggregate(l);
  assert.equal(r.ok, false);
  assert.ok(r.refusals.some((x) => x.code === 'HARD_REFUSED'));
  assert.equal(r.metrics.databases_checked, 2);
  const e = good(); e[3].exit = 4; e[3].json = { status: 'CLEAN', orphans: 0, counts: [] }; // exit 4 with a CLEAN-looking body is still refused
  assert.ok(aggregate(e).refusals.some((x) => x.code === 'HARD_REFUSED'));
  const v = good(); v[0].exit = 4; v[0].json = { status: 'REFUSED' };
  assert.ok(aggregate(v).refusals.some((x) => x.code === 'HARD_REFUSED'));
});
test('marketplace text form orphan_rows=N is accepted: 0 is clean, N > 0 is bad (unknown), garbage is refused', () => {
  const l = good(); l[3] = { id: 'm-orphans', db: 'kiorly_marketplace', cmd: 'orphans', exit: 0, text: 'checking...\norphan_rows=0\n' };
  const r = aggregate(l);
  assert.equal(r.ok, true, JSON.stringify(r.refusals));
  const b = good(); b[3] = { id: 'm-orphans', db: 'kiorly_marketplace', cmd: 'orphans', exit: 5, text: 'orphan_rows=4' };
  const rb = aggregate(b);
  assert.equal(rb.ok, false); assert.ok(rb.metrics.bad_tables >= 1); assert.equal(rb.metrics.databases_checked, 2);
  const z = good(); z[3] = { id: 'm-orphans', db: 'kiorly_marketplace', cmd: 'orphans', exit: 0, text: 'all fine' };
  assert.equal(aggregate(z).ok, false);
  const zz = good(); zz[3] = { id: 'm-orphans', db: 'kiorly_marketplace', cmd: 'orphans', exit: 0, text: 'orphan_rows=0\norphan_rows=2' };
  assert.equal(aggregate(zz).ok, false);
});

test('CLEAN orphans line with no counts or empty counts fails closed (vacuous scan)', () => {
  for (const json of [{ status: 'CLEAN', orphans: 0 }, { status: 'CLEAN', orphans: 0, counts: [] }, { status: 'CLEAN', orphans: 0, fks: [] }]) {
    const l = good(); l[1].json = json;
    const r = aggregate(l);
    assert.equal(r.ok, false);
    assert.ok(r.refusals.some((x) => x.code === 'COUNTS_MISSING'));
    assert.equal(r.metrics.databases_checked, 2);
  }
});
test('non-integer or negative counts are refused, string counts never coerce', () => {
  for (const count of ['2', undefined, NaN, -1, 1.5]) {
    const l = good(); l[1].json = { status: 'CLEAN', orphans: 0, counts: [{ child: 'T', parent: 'U', columns: ['uId'], count }] };
    const r = aggregate(l);
    assert.equal(r.ok, false, String(count));
    assert.ok(r.refusals.some((x) => x.code === 'COUNT_INVALID'));
  }
});
test('orphan_rows needs a word boundary; a missing --in exits 2 without reading argv[0]', () => {
  const l = good(); l[1] = { id: 'p-orphans', db: 'kiorly_provider', cmd: 'orphans', exit: 0, text: 'xorphan_rows=0' };
  assert.equal(aggregate(l).refusals.some((x) => x.code === 'TEXT_UNPARSABLE'), true);
  assert.equal(main([], () => {}), 2);
});

test('output states it is a local fixture aggregate, NOT TEST evidence, and cannot satisfy an AH-C2 row', () => {
  for (const lines of [good(), []]) {
    const r = aggregate(lines);
    assert.equal(r.kind, 'local_fixture_aggregate');
    assert.equal(r.notEvidence, true);
    assert.match(r.summary, /not TEST evidence/);
  }
  const out = [];
  main(['--in', '/nonexistent'], (s) => out.push(s));
  const dir = mkdtempSync(join(tmpdir(), 'c8-ne-'));
  try {
    const f = join(dir, 'r.json');
    writeFileSync(f, JSON.stringify({ lines: good() }));
    const o2 = [];
    main(['--in', f], (s) => o2.push(s));
    assert.ok(o2.some((s) => /NOT TEST evidence/.test(s) && /AH-C2/.test(s)));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('every output path incl. unreadable-input exit 2 carries the not-evidence marker and kind', () => {
  for (const argv of [['--in', '/nonexistent'], []]) {
    const out = [];
    assert.equal(main(argv, (s) => out.push(s)), 2);
    assert.ok(out.some((s) => /NOT TEST evidence/.test(s) && /AH-C2/.test(s)), 'marker on exit 2');
    assert.ok(out.some((s) => /kind=local_fixture_aggregate/.test(s)), 'kind on exit 2');
  }
});

test('every exit path (valid, empty, exit 1, exit 2 unreadable, exit 2 no --in, exit 2 bad JSON, unexpected failure) prints BOTH kind and the NOTE', () => {
  const dir = mkdtempSync(join(tmpdir(), 'c8-all-'));
  try {
    const w = (n, s) => { const f = join(dir, n); writeFileSync(f, s); return f; };
    const bad = good(); bad[0] = { ...bad[0], exit: 1 };
    const cases = [
      ['valid', ['--in', w('v.json', JSON.stringify({ lines: good() }))], 0],
      ['empty', ['--in', w('e.json', JSON.stringify({ lines: [] }))], 1],
      ['braces', ['--in', w('b.json', '{}')], 1],
      ['exit1', ['--in', w('x.json', JSON.stringify({ lines: bad }))], 1],
      ['unreadable', ['--in', join(dir, 'nope.json')], 2],
      ['no --in', [], 2],
      ['bad json', ['--in', w('j.json', '{not json')], 2],
    ];
    for (const [name, argv, code] of cases) {
      const out = [];
      assert.equal(main(argv, (s) => out.push(s)), code, name);
      assert.ok(out.includes('kind=local_fixture_aggregate'), `kind on ${name}`);
      assert.ok(out.includes(NOT_EVIDENCE_NOTE), `note on ${name}`);
    }
    // an unexpected internal failure still yields both lines and exit 2
    const out = [];
    const argv = ['--in', 'x']; argv.indexOf = () => { throw new Error('boom'); };
    assert.equal(main(argv, (s) => out.push(s)), 2);
    assert.ok(out.includes('kind=local_fixture_aggregate') && out.includes(NOT_EVIDENCE_NOTE), 'both on unexpected failure');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
