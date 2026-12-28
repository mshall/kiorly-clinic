import test from 'node:test';
import assert from 'node:assert/strict';
import { parseDumpLines, compare, readDigests, md5Summary, digestHex, emptyDigest, addLine } from './restore-verify.mjs';

const DUMP = `CREATE TABLE public."A" (id integer);
CREATE TABLE public.b (id integer);
COPY public."A" (id) FROM stdin;
1
2
\\.
COPY public.b (id) FROM stdin;
\\.
ALTER TABLE ONLY public.b ADD CONSTRAINT b_fk FOREIGN KEY (id) REFERENCES public."A"(id);
ALTER TABLE public.b ADD CONSTRAINT c CHECK (id > 0) NOT VALID;
SELECT pg_catalog.setval('public.b_id_seq', 7, true);
`.split('\n');

const lines = async function* () { yield* DUMP; };
const dg = (...ls) => { const d = emptyDigest(); for (const l of ls) addLine(d, l); return digestHex(d); };
const okDigests = () => new Map([['public.A', dg('1', '2')], ['public.b', dg()]]);
const okDb = { tables: [['public.A', '2'], ['public.b', '0']], fk: 1, unvalidated: 1, invalidIndexes: 0, seqChecked: 1, seqBehind: [], digests: okDigests() };

test('parses COPY rows, tables, foreign keys, NOT VALID and setval', async () => {
  const d = await parseDumpLines(lines());
  assert.equal(d.createTables, 2);
  assert.equal(d.copyRows.get('public.A'), 2);
  assert.equal(d.copyRows.get('public.b'), 0);
  assert.equal(d.foreignKeys, 1);
  assert.equal(d.notValid, 1);
  assert.equal(d.setvals.get('public.b_id_seq'), 7);
});

test('a faithful restore passes every check', async () => {
  const d = await parseDumpLines(lines());
  assert.ok(compare(d, okDb).every((c) => c.ok));
});

test('negative controls: a missing row, a missing table, a lost FK and a lagging sequence each fail', async () => {
  const d = await parseDumpLines(lines());
  const bad = (patch) => compare(d, { ...okDb, ...patch }).filter((c) => !c.ok).map((c) => c.name);
  assert.equal(bad({ tables: [['public.A', '1'], ['public.b', '0']] }).length, 1);
  assert.ok(bad({ tables: [['public.A', '2']] }).length >= 1);
  assert.equal(bad({ fk: 0 }).length, 1);
  assert.equal(bad({ seqBehind: ['x 1 < 9'] }).length, 1);
  assert.equal(bad({ invalidIndexes: 1 }).length, 1);
});

test('md5: row order does not matter, a changed value, missing digests or an unreadable table each fail (red-then-green)', async () => {
  const d = await parseDumpLines(lines());
  assert.ok(compare(d, { ...okDb, digests: new Map([['public.A', dg('2', '1')], ['public.b', dg()]]) }).every((c) => c.ok));
  const bad = (digests) => compare(d, { ...okDb, digests }).filter((c) => !c.ok).map((c) => c.name);
  assert.equal(bad(new Map([['public.A', dg('1', '3')], ['public.b', dg()]])).length, 1);
  assert.equal(bad(new Map([['public.A', dg('1', '2', '2')], ['public.b', dg()]])).length, 1);
  assert.equal(bad(new Map([['public.A', dg('1', '2')]])).length, 1);
  assert.equal(bad(new Map([['public.A', dg('1', '2')], ['public.b', dg('x')]])).length, 1);
  assert.equal(compare(d, { ...okDb, digests: undefined }).filter((c) => !c.ok).length, 1);
  assert.equal(compare(d, { ...okDb, tables: [], digests: new Map() }).filter((c) => c.name.startsWith('md5')).every((c) => !c.ok), true);
});

test('md5Summary feeds the gate shape and fails closed without digests', async () => {
  const d = await parseDumpLines(lines());
  assert.deepEqual(md5Summary(d, okDb), { checked: 2, equal: 2 });
  assert.deepEqual(md5Summary(d, { ...okDb, digests: new Map([['public.A', dg('9')]]) }), { checked: 2, equal: 0 });
  assert.deepEqual(md5Summary(d, { ...okDb, digests: undefined }), { checked: 2, equal: 0 });
});

test('readDigests quotes identifiers, reuses the dump column list and rejects on a failing table', async () => {
  const d = await parseDumpLines(lines());
  const seen = [];
  const run = async (_c, _u, _d, sql) => { seen.push(sql); return dg(); };
  const m = await readDigests('c', 'u', 'db', okDb.tables, d.columns, run);
  assert.equal(m.size, 2);
  assert.ok(seen[0].includes('select id from "public"."A"'));
  await assert.rejects(readDigests('c', 'u', 'db', okDb.tables, d.columns, async () => { throw new Error('boom'); }), /boom/);
});
