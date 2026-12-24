import test from 'node:test';
import assert from 'node:assert/strict';
import { parseDumpLines, compare } from './restore-verify.mjs';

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
const okDb = { tables: [['public.A', '2'], ['public.b', '0']], fk: 1, unvalidated: 1, invalidIndexes: 0, seqChecked: 1, seqBehind: [] };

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
