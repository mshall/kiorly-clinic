// Q-539: unit tests for pure helpers in scripts/separation without a .test.mjs sibling.
// Tests only — 0 production lines changed, 0 existing tests changed. Synthetic in-memory inputs only; no DB, network, credentials or writes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  sha256hex,
  canonical,
  bucket16,
  mulberry32,
  projectReplica,
  cloneDataset,
  generateDataset,
  splitDataset,
  mergeDatabases,
  loadModels,
  COUNTS,
  DEFAULT_SEED,
} from './identity-consent-seed.mjs';
import { buildFixtureSql } from './identity-consent-db-fixture.mjs';

// ── sha256hex (3) ──
test('sha256hex matches standard SHA-256 vectors and returns 64 lowercase hex', () => {
  assert.equal(sha256hex(''), 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  assert.equal(sha256hex('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  assert.match(sha256hex('synthetic'), /^[0-9a-f]{64}$/);
});

test('sha256hex differs for distinct inputs and is stable across repeated calls', () => {
  assert.notEqual(sha256hex('a'), sha256hex('b'));
  assert.equal(sha256hex('repeat'), sha256hex('repeat'));
});

test('sha256hex hashes canonical string as UTF-8', () => {
  const s = 'syn-ár-β';
  const expected = createHash('sha256').update(s, 'utf8').digest('hex');
  assert.equal(sha256hex(s), expected);
});

// ── canonical (7) ──
test('canonical sorts object keys recursively so insertion order does not matter', () => {
  const a = { b: 1, a: { d: 2, c: 3 } };
  const b = { a: { c: 3, d: 2 }, b: 1 };
  assert.equal(canonical(a), '{"a":{"c":3,"d":2},"b":1}');
  assert.equal(canonical(a), canonical(b));
});

test('canonical preserves array order', () => {
  assert.equal(canonical([3, 1, 2]), '[3,1,2]');
  assert.notEqual(canonical([1, 2]), canonical([2, 1]));
});

test('canonical escapes strings exactly like JSON.stringify', () => {
  const s = 'a"b\\c\n\t\u2028';
  assert.equal(canonical(s), JSON.stringify(s));
});

test('canonical maps undefined to null at top level and inside properties', () => {
  assert.equal(canonical(undefined), 'null');
  assert.equal(canonical(null), 'null');
  assert.equal(canonical({ a: undefined }), '{"a":null}');
});

test('canonical renders primitives with JSON scalars', () => {
  assert.equal(canonical(true), 'true');
  assert.equal(canonical(false), 'false');
  assert.equal(canonical(42.5), '42.5');
});

test('canonical handles nested empty structures deterministically', () => {
  assert.equal(canonical({ z: [], a: {} }), '{"a":{},"z":[]}');
  assert.equal(canonical([]), '[]');
});

test('canonical sorts unicode keys by code unit without mutating frozen input', () => {
  const frozen = Object.freeze({ 'β': 1, 'a': 2, 'é': 3 });
  const got = canonical(frozen);
  const expected = `{"a":2,"é":3,"β":1}`;
  assert.equal(got, expected);
});

// ── bucket16 (4) ──
test('bucket16 always returns an integer from 0 to 15', () => {
  for (let i = 0; i < 200; i++) {
    const b = bucket16(`syn-key-${i}`);
    assert.ok(Number.isInteger(b) && b >= 0 && b < 16, `bucket out of range: ${b}`);
  }
});

test('bucket16 is deterministic for the same key', () => {
  assert.equal(bucket16('stable-key'), bucket16('stable-key'));
});

test('bucket16 matches independent sha256 first-byte modulo 16 oracle', () => {
  for (let i = 0; i < 32; i++) {
    const key = `oracle-${i}`;
    const expected = createHash('sha256').update(key, 'utf8').digest()[0] % 16;
    assert.equal(bucket16(key), expected);
  }
});

test('bucket16 coerces non-string keys via String(key)', () => {
  assert.equal(bucket16(123), bucket16('123'));
  assert.equal(bucket16('null'), bucket16('null'));
});

// ── mulberry32 (5) ──
test('mulberry32 produces identical sequences for identical seeds', () => {
  const a = mulberry32(12345);
  const b = mulberry32(12345);
  const sa = Array.from({ length: 50 }, () => a());
  const sb = Array.from({ length: 50 }, () => b());
  assert.deepEqual(sa, sb);
});

test('mulberry32 produces distinct sequences for different seeds', () => {
  const a = mulberry32(1);
  const b = mulberry32(2);
  assert.notDeepEqual(Array.from({ length: 10 }, () => a()), Array.from({ length: 10 }, () => b()));
});

test('mulberry32 outputs are finite numbers in [0, 1)', () => {
  const r = mulberry32(DEFAULT_SEED);
  for (let i = 0; i < 1000; i++) {
    const x = r();
    assert.ok(Number.isFinite(x) && x >= 0 && x < 1, `out of unit interval: ${x}`);
  }
});

test('mulberry32 truncates seed to uint32 (wrap at 2^32)', () => {
  const a = mulberry32(5);
  const b = mulberry32(5 + 4294967296);
  assert.deepEqual(Array.from({ length: 5 }, () => a()), Array.from({ length: 5 }, () => b()));
});

test('mulberry32 negative seed wraps unsigned like uint32', () => {
  const a = mulberry32(-1);
  const b = mulberry32(4294967295);
  assert.deepEqual(Array.from({ length: 5 }, () => a()), Array.from({ length: 5 }, () => b()));
});

// ── projectReplica (5) ──
const PM = { replicaContract: { fields: { Item: ['id', 'label', 'optionalField'] } } };

test('projectReplica keeps only contract fields and drops non-contract fields', () => {
  const out = projectReplica('Item', { id: 'p1', label: 'L', optionalField: 'x', secretNote: 'must-not-leak' }, PM);
  assert.deepEqual(out, { id: 'p1', label: 'L', optionalField: 'x' });
  assert.deepEqual(Object.keys(out), ['id', 'label', 'optionalField']);
});

test('projectReplica maps missing undefined fields to null', () => {
  assert.deepEqual(projectReplica('Item', { id: 'p2' }, PM), { id: 'p2', label: null, optionalField: null });
});

test('projectReplica preserves explicit null and falsy values like false and 0', () => {
  const out = projectReplica('Item', { id: 'p3', label: null, optionalField: 0 }, PM);
  assert.deepEqual(out, { id: 'p3', label: null, optionalField: 0 });
  const out2 = projectReplica('Item', { id: 'p4', label: false, optionalField: '' }, PM);
  assert.deepEqual(out2, { id: 'p4', label: false, optionalField: '' });
});

test('projectReplica does not mutate a frozen source row', () => {
  const row = Object.freeze({ id: 'p5', label: 'L', optionalField: 'v', extra: 99 });
  const out = projectReplica('Item', row, PM);
  assert.deepEqual(out, { id: 'p5', label: 'L', optionalField: 'v' });
  assert.equal(row.extra, 99);
});

test('projectReplica defaults to loaded models contract when third arg omitted', () => {
  const m = loadModels();
  const model = m.replicaContract.fields ? Object.keys(m.replicaContract.fields)[0] : 'PatientProfile';
  const fields = m.replicaContract.fields[model];
  const row = Object.fromEntries(fields.map((f, i) => [f, `val-${i}`]));
  row.__notInContract = 'drop-me';
  const out = projectReplica(model, row, m);
  assert.deepEqual(Object.keys(out), fields);
  assert.equal(out.__notInContract, undefined);
});

// ── cloneDataset (3) ──
test('cloneDataset returns a deep independent copy', () => {
  const src = { tables: { T: [{ id: 'r1', nested: { v: 1 } }] } };
  const cp = cloneDataset(src);
  assert.notEqual(cp, src);
  assert.notEqual(cp.tables.T, src.tables.T);
  cp.tables.T[0].nested.v = 99;
  cp.tables.T.push({ id: 'r2' });
  assert.equal(src.tables.T[0].nested.v, 1);
  assert.equal(src.tables.T.length, 1);
});

test('cloneDataset preserves dataset values and meta', () => {
  const ds = { meta: { seed: 7, flags: [true, false] }, tables: { X: [{ a: null, b: 'txt' }] } };
  assert.deepEqual(cloneDataset(ds), ds);
});

test('cloneDataset of empty object yields separate empty object', () => {
  const e = cloneDataset({});
  assert.deepEqual(e, {});
});

// ── generateDataset (5) ──
const BASE_MODELS = loadModels();

test('generateDataset is deterministic for same seed with identical canonical output', () => {
  const a = generateDataset({ seed: 77, models: BASE_MODELS });
  const b = generateDataset({ seed: 77, models: BASE_MODELS });
  assert.equal(canonical(a), canonical(b));
});

test('generateDataset differs for different seeds while keeping meta markers', () => {
  const a = generateDataset({ seed: 77, models: BASE_MODELS });
  const b = generateDataset({ seed: 78, models: BASE_MODELS });
  assert.notEqual(canonical(a), canonical(b));
  assert.equal(a.meta.seed, 77);
  assert.equal(a.meta.synthetic, true);
  assert.equal(a.meta.simulatedClock, true);
});

test('generateDataset does not mutate the models descriptor input', () => {
  const before = canonical(BASE_MODELS);
  generateDataset({ seed: 91, models: BASE_MODELS });
  assert.equal(canonical(BASE_MODELS), before);
});

test('generateDataset rows carry synthetic markers and expected core counts', () => {
  const ds = generateDataset({ seed: 123, models: BASE_MODELS });
  assert.equal(ds.tables.PatientProfile.length, COUNTS.subjects);
  assert.equal(ds.tables.Dependant.length, COUNTS.dependants);
  for (const r of ds.tables.PatientProfile) {
    assert.ok(r.id.startsWith('syn-'), `non-synthetic id prefix: ${r.id.slice(0, 6)}`);
    assert.ok(r.phone.startsWith('+999-'), 'synthetic phone prefix expected');
  }
});

test('generateDataset replica payloads honour replicaContract field limit', () => {
  const ds = generateDataset({ seed: DEFAULT_SEED, models: BASE_MODELS });
  assert.ok(ds.tables.ReplicaRecord.length > 0);
  for (const rep of ds.tables.ReplicaRecord.slice(0, 20)) {
    const allowed = BASE_MODELS.replicaContract.fields[rep.model];
    assert.deepEqual(Object.keys(rep.payload).sort(), [...allowed].sort());
  }
});

// ── splitDataset + mergeDatabases (5) ──
const SPLIT_MODELS = {
  models: [
    { name: 'A', owner: 'PLATFORM' },
    { name: 'B', owner: 'MARKETPLACE' },
    { name: 'C', owner: 'PROVIDER' },
  ],
  replicaTable: { name: 'Rep', owner: 'PLATFORM' },
};
const SPLIT_DS = {
  meta: { seed: 3, synthetic: true },
  tables: { A: [{ id: 'a1' }], B: [{ id: 'b1' }], C: [{ id: 'c1' }], Rep: [{ id: 'r1' }] },
};

test('splitDataset routes tables to owner databases and replica table to replica owner', () => {
  const dbs = splitDataset(SPLIT_DS, SPLIT_MODELS);
  assert.deepEqual(dbs.PLATFORM.tables.A, [{ id: 'a1' }]);
  assert.deepEqual(dbs.PLATFORM.tables.Rep, [{ id: 'r1' }]);
  assert.deepEqual(dbs.MARKETPLACE.tables.B, [{ id: 'b1' }]);
  assert.deepEqual(dbs.PROVIDER.tables.C, [{ id: 'c1' }]);
  assert.deepEqual(dbs.PLATFORM.tables.B, undefined);
});

test('splitDataset attaches meta to each owner database object', () => {
  const dbs = splitDataset(SPLIT_DS, SPLIT_MODELS);
  for (const key of ['PLATFORM', 'MARKETPLACE', 'PROVIDER']) assert.equal(dbs[key].meta, SPLIT_DS.meta);
});

test('splitDataset uses empty array for absent table instead of undefined', () => {
  const partial = { meta: SPLIT_DS.meta, tables: { A: [{ id: 'only-a' }] } };
  const dbs = splitDataset(partial, SPLIT_MODELS);
  assert.deepEqual(dbs.MARKETPLACE.tables.B, []);
  assert.deepEqual(dbs.PLATFORM.tables.Rep, []);
});

test('mergeDatabases after splitDataset round-trips tables and meta', () => {
  const dbs = splitDataset(SPLIT_DS, SPLIT_MODELS);
  const merged = mergeDatabases(dbs);
  assert.deepEqual(merged.tables, SPLIT_DS.tables);
  assert.equal(merged.meta, SPLIT_DS.meta);
});

test('mergeDatabases combines tables from three db objects into one map', () => {
  const dbs = { a: { tables: { T1: [1] } }, b: { tables: { T2: [2] } }, c: { tables: { T3: [3] } } };
  assert.deepEqual(mergeDatabases(dbs).tables, { T1: [1], T2: [2], T3: [3] });
});

// ── buildFixtureSql (5) ──
test('buildFixtureSql wraps output in BEGIN and COMMIT transaction block', () => {
  const { sql } = buildFixtureSql(42);
  assert.ok(sql.startsWith('BEGIN;'));
  assert.ok(sql.endsWith('COMMIT;'));
});

test('buildFixtureSql places scratch-only guard before first CREATE TABLE', () => {
  const { sql } = buildFixtureSql(42);
  const guardIdx = sql.indexOf('RAISE EXCEPTION');
  const createIdx = sql.indexOf('CREATE TABLE');
  assert.ok(guardIdx > 0 && createIdx > 0 && guardIdx < createIdx);
});

test('buildFixtureSql is deterministic for the same seed and differs for another seed', () => {
  assert.equal(buildFixtureSql(42).sql, buildFixtureSql(42).sql);
  assert.notEqual(buildFixtureSql(42).sql, buildFixtureSql(43).sql);
});

test('buildFixtureSql returns scope matching dataset replicationScope and 12 ids per model', () => {
  const { scope } = buildFixtureSql(42);
  const ds = generateDataset({ seed: 42 });
  assert.deepEqual(scope, ds.meta.replicationScope);
  const vals = Object.values(scope);
  assert.ok(vals.length > 0);
  for (const ids of vals) assert.ok(Array.isArray(ids) && ids.length === COUNTS.replicasPerModel);
});

test('buildFixtureSql emits well-formed INSERT statements for fixture tables', () => {
  const { sql } = buildFixtureSql(42);
  const inserts = sql.split('\n').filter((l) => l.startsWith('INSERT INTO'));
  assert.ok(inserts.length > 100, `expected many fixture inserts, got ${inserts.length}`);
  for (const line of inserts) {
    assert.match(line, /^INSERT INTO public\."[A-Za-z0-9_]+" \(/);
    assert.ok(line.includes(' VALUES ('));
    assert.ok(line.endsWith(');'));
  }
});
