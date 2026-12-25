// W531: tests of the P5 reference inventory (synthetic git repository, no network, no database).
//   node --test scripts/separation/vertical-booking-p5-inventory.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { scan, summarise, pathClass, tokenClass, platformLists } from './vertical-booking-p5-inventory.mjs';

const mk = (files) => {
  const d = mkdtempSync(join(tmpdir(), 'w531-inv-'));
  for (const [f, c] of Object.entries(files)) { mkdirSync(join(d, f, '..'), { recursive: true }); writeFileSync(join(d, f), c); }
  const g = (...a) => spawnSync('git', ['-C', d, ...a], { encoding: 'utf8' });
  g('init', '-q', '-b', 'main'); g('add', '-A'); g('-c', 'user.email=a@b.c', '-c', 'user.name=t', 'commit', '-q', '-m', 'x'); return d;
};

test('classes of path and token', () => {
  assert.equal(pathClass('apps/api/prisma/migrations/2027_x/migration.sql'), 'migration-history');
  assert.equal(pathClass('apps/api/prisma/split/marketplace/migrations/1/migration.sql'), 'migration-history');
  assert.equal(pathClass('apps/api/boundaries/table-ownership.json'), 'registry');
  assert.equal(pathClass('apps/api/src/a.unit.spec.ts'), 'test');
  assert.equal(pathClass('Docs/X.md'), 'docs');
  assert.equal(tokenClass('VerticalBookingHeld'), 'event'); assert.equal(tokenClass('VERTICAL_BOOKING'), 'label'); assert.equal(tokenClass('verticalBooking'), 'table-access'); assert.equal(tokenClass('firstVerticalBookingAt'), 'derived');
});
test('a raw SQL reader, a prisma delegate and a schema model are blocking; the owner port form, events, comments and history are not', () => {
  const d = mk({
    'apps/api/src/a.ts': 'const p = this.prisma; await p.verticalBooking.findMany({});\n',
    'apps/api/src/b.ts': 'await db.$queryRaw`SELECT 1 FROM "VerticalBooking"`;\n',
    'apps/api/src/c.ts': "await this.zoneReads.of('VerticalBooking').findMany({});\n// VerticalBooking is owned by the provider\nconst e = 'VerticalBookingHeld';\n",
    'apps/api/prisma/schema.prisma': 'model VerticalBooking {\n id String @id\n}\n',
    'apps/api/prisma/migrations/1/migration.sql': 'CREATE TABLE "VerticalBooking" ();\n',
  });
  const s = summarise('mp', scan(d, 'HEAD'));
  assert.deepEqual(s.blocking.map((h) => `${h.file}`).sort(), ['apps/api/prisma/schema.prisma', 'apps/api/src/a.ts', 'apps/api/src/b.ts']);
  assert.equal(s.counts['migration-history/table-access'], 1); assert.equal(s.counts['code/owner-port'], 1); assert.equal(s.counts['code/event'], 1); assert.equal(s.counts['code/comment'], 1);
});
test('an empty repository has no blocking reference', () => assert.equal(summarise('x', scan(mk({ 'a.ts': 'export {};\n' }), 'HEAD')).blocking.length, 0));
test('the platform lists check sees the delegate under the MARKETPLACE tokens', () => {
  const src = (m) => `export const PROVIDER_OWNED_DELEGATES = ['a', 'verticalBooking'] as const;\nexport const MARKETPLACE_OWNED_DELEGATES = [${m ? "'verticalBooking'," : ''} 'x'] as const;\nexport const MARKETPLACE_OWNED_ACCESS_OPS = {\n  ${m ? "verticalBooking: ['findFirst']," : ''}\n  y: ['create'],\n} as const;\n`;
  assert.deepEqual(platformLists(mk({ 'src/common/ports/owner-reads.port.ts': src(true) }), 'HEAD'), { marketplaceDelegates: true, marketplaceAccessOps: true, providerDelegates: true });
  assert.deepEqual(platformLists(mk({ 'src/common/ports/owner-reads.port.ts': src(false) }), 'HEAD'), { marketplaceDelegates: false, marketplaceAccessOps: false, providerDelegates: true });
});
