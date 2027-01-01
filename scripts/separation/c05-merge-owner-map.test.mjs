// C05 task 1: merged owner-map builder tests. Synthetic fixtures only, no DB, no network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { mergeOwnerMaps, run } from './c05-merge-owner-map.mjs';

const mkt = () => ({ version: 1, models: { User: { db: 'PLATFORM' }, Booking: { db: 'MARKETPLACE' } }, unmanagedTables: { db: 'PLATFORM', tables: ['legacy_a'] } });
const schema = 'model User {\n id String @id\n}\nmodel Booking {\n id String @id\n}\n';
const prov = () => ({ version: 1, models: { CommercialOffer: { db: 'PROVIDER', table: 'CommercialOffer', fragment: 'c.prisma' } } });

test('merges provider rows and keeps marketplace rows', () => {
  const m = mergeOwnerMaps(mkt(), prov(), schema);
  assert.deepEqual(Object.keys(m.models).sort(), ['Booking', 'CommercialOffer', 'User']);
  assert.equal(m.models.CommercialOffer.db, 'PROVIDER');
  assert.deepEqual(m.unmanagedTables, mkt().unmanagedTables);
});
test('model key collision fails closed', () => {
  const p = prov(); p.models.User = { db: 'PROVIDER', table: 'User' };
  assert.throws(() => mergeOwnerMaps(mkt(), p, schema), /collision/);
});
test('table-name collision with existing model fails closed', () => {
  const p = prov(); p.models.Other = { db: 'PROVIDER', table: 'Booking' };
  assert.throws(() => mergeOwnerMaps(mkt(), p, schema), /collision/);
});
test('table collision with unmanaged table fails closed', () => {
  const p = prov(); p.models.Other = { db: 'PROVIDER', table: 'legacy_a' };
  assert.throws(() => mergeOwnerMaps(mkt(), p, schema), /collision/);
});
test('empty or missing provider rows fail closed', () => {
  assert.throws(() => mergeOwnerMaps(mkt(), { version: 1, models: {} }, schema), /no provider/);
  assert.throws(() => mergeOwnerMaps(mkt(), {}, schema), /models/);
  assert.throws(() => mergeOwnerMaps({}, prov(), schema), /models/);
});
test('non-PROVIDER db, bad identifier and bad shape fail closed', () => {
  const a = prov(); a.models.CommercialOffer.db = 'MARKETPLACE';
  assert.throws(() => mergeOwnerMaps(mkt(), a, schema), /PROVIDER/);
  const b = prov(); b.models['Bad*'] = { db: 'PROVIDER', table: 'x' };
  assert.throws(() => mergeOwnerMaps(mkt(), b, schema), /identifier/);
  const c = prov(); c.models.CommercialOffer.table = 'a b';
  assert.throws(() => mergeOwnerMaps(mkt(), c, schema), /identifier/);
  const d = prov(); d.models.CommercialOffer = null;
  assert.throws(() => mergeOwnerMaps(mkt(), d, schema), /entry/);
});
test('inputs are not mutated', () => {
  const a = mkt(), b = prov(), sa = JSON.stringify(a), sb = JSON.stringify(b);
  mergeOwnerMaps(a, b, schema);
  assert.equal(JSON.stringify(a), sa); assert.equal(JSON.stringify(b), sb);
});

function env() {
  const d = mkdtempSync(join(process.env.TMPDIR || tmpdir(), 'c05mm-'));
  writeFileSync(join(d, 'm.json'), JSON.stringify(mkt()));
  writeFileSync(join(d, 'p.json'), JSON.stringify(prov()));
  writeFileSync(join(d, 's.prisma'), schema);
  const out = []; const err = [];
  return { d, io: { out: (s) => out.push(s), err: (s) => err.push(s) }, out, err };
}
test('CLI writes merged map and prints sha256 of the written bytes', () => {
  const e = env();
  const code = run(['--marketplace-map', join(e.d, 'm.json'), '--provider-only', join(e.d, 'p.json'), '--schema', join(e.d, 's.prisma'), '--out', join(e.d, 'o.json')], e.io);
  assert.equal(code, 0);
  const text = readFileSync(join(e.d, 'o.json'), 'utf8');
  const sha = createHash('sha256').update(text).digest('hex');
  assert.match(e.out.join(''), new RegExp(`tableMapSha256=${sha}`));
  assert.equal(Object.keys(JSON.parse(text).models).length, 3);
});
test('CLI is deterministic', () => {
  const e = env(); const a = join(e.d, 'a.json'), b = join(e.d, 'b.json');
  run(['--marketplace-map', join(e.d, 'm.json'), '--provider-only', join(e.d, 'p.json'), '--schema', join(e.d, 's.prisma'), '--out', a], e.io);
  run(['--marketplace-map', join(e.d, 'm.json'), '--provider-only', join(e.d, 'p.json'), '--schema', join(e.d, 's.prisma'), '--out', b], e.io);
  assert.equal(readFileSync(a, 'utf8'), readFileSync(b, 'utf8'));
});
test('CLI collision exits nonzero and writes nothing', () => {
  const e = env();
  const p = prov(); p.models.User = { db: 'PROVIDER', table: 'User' };
  writeFileSync(join(e.d, 'p.json'), JSON.stringify(p));
  const o = join(e.d, 'o.json');
  assert.notEqual(run(['--marketplace-map', join(e.d, 'm.json'), '--provider-only', join(e.d, 'p.json'), '--schema', join(e.d, 's.prisma'), '--out', o], e.io), 0);
  assert.equal(existsSync(o), false);
});
test('CLI refuses overwriting an input, unknown option, missing args, invalid JSON', () => {
  const e = env();
  assert.equal(run(['--marketplace-map', join(e.d, 'm.json'), '--provider-only', join(e.d, 'p.json'), '--schema', join(e.d, 's.prisma'), '--out', join(e.d, 'm.json')], e.io), 2);
  assert.equal(run(['--bogus', 'x'], e.io), 2);
  assert.equal(run([], e.io), 2);
  writeFileSync(join(e.d, 'bad.json'), '{nope');
  assert.equal(run(['--marketplace-map', join(e.d, 'bad.json'), '--provider-only', join(e.d, 'p.json'), '--schema', join(e.d, 's.prisma'), '--out', join(e.d, 'o.json')], e.io), 2);
  assert.equal(existsSync(join(e.d, 'o.json')), false);
});

const mapped = 'model User {\n id String @id\n}\nmodel Booking {\n id String @id\n @@map("CommercialOffer")\n}\n';
test('mapped marketplace model colliding with provider table fails closed (real rows have no table key)', () => {
  const m = { models: { User: { db: 'PLATFORM', zone: 'z', basis: 'b' }, Booking: { db: 'MARKETPLACE', zone: 'z', basis: 'b' } } };
  assert.throws(() => mergeOwnerMaps(m, prov(), mapped), /table collision: CommercialOffer/);
  assert.doesNotThrow(() => mergeOwnerMaps(m, prov(), schema));
});
test('unresolvable marketplace row (not in schema, no table) fails closed; missing schema fails closed', () => {
  const m = { models: { Ghost: { db: 'PLATFORM' } } };
  assert.throws(() => mergeOwnerMaps(m, prov(), schema), /cannot resolve physical table for Ghost/);
  assert.throws(() => mergeOwnerMaps(mkt(), prov()), /schema/);
  assert.throws(() => mergeOwnerMaps(mkt(), prov(), ''), /schema/);
});
test('__proto__ provider key refused; counts dropped; provider-vs-provider table collision refused', () => {
  const p = prov(); Object.defineProperty(p.models, '__proto__', { value: { db: 'PROVIDER' }, enumerable: true });
  assert.throws(() => mergeOwnerMaps(mkt(), p, schema), /identifier|proto/);
  const m = mkt(); m.counts = { PLATFORM: 1 };
  assert.equal('counts' in mergeOwnerMaps(m, prov(), schema), false);
  const q = prov(); q.models.Other = { db: 'PROVIDER', table: 'CommercialOffer' };
  assert.throws(() => mergeOwnerMaps(mkt(), q, schema), /table collision/);
});
test('CLI without --schema refuses', () => {
  const e = env();
  assert.equal(run(['--marketplace-map', join(e.d, 'm.json'), '--provider-only', join(e.d, 'p.json'), '--out', join(e.d, 'o2.json')], e.io), 2);
  assert.equal(existsSync(join(e.d, 'o2.json')), false);
});
