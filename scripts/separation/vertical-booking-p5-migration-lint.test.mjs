// W531: tests of the P5 migration lint, plus the guard block itself run on a real PostgreSQL when one is reachable (W531_PG_URL_BASE, default 127.0.0.1:55431).
//   node --test scripts/separation/vertical-booking-p5-migration-lint.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { lint } from './vertical-booking-p5-migration-lint.mjs';

const P = 'apps/api/prisma/split/marketplace/migrations/20261230000000_vertical_booking_p5/migration.sql';
export const GUARD = `DO $$
BEGIN
  IF to_regclass('public."RegistryFacility"') IS NOT NULL OR to_regclass('public."BookingIntent"') IS NOT NULL THEN
    RAISE EXCEPTION 'P5: provider-owned tables exist in this database (shared database); refusing to touch VerticalBooking';
  END IF;
END $$;
`;
const direct = `-- P5\n${GUARD}\nDROP TABLE "VerticalBooking";\n`;

test('the reviewed direct, rename and drop forms pass', () => {
  assert.deepEqual(lint(P, direct, 'direct'), []);
  assert.deepEqual(lint(P, `${GUARD}ALTER TABLE "VerticalBooking" RENAME TO "VerticalBooking_p5_retired";`, 'rename'), []);
  assert.deepEqual(lint(P, `${GUARD}DROP TABLE "VerticalBooking_p5_retired";`, 'drop'), []);
});
test('every deviation fails', () => {
  const bad = (p, t, s = 'direct') => assert.notDeepEqual(lint(p, t, s), []);
  bad(P, `${GUARD}DROP TABLE "VerticalBooking" CASCADE;`);
  bad(P, `${GUARD}DROP TABLE "VerticalBooking"; DROP TABLE "VerticalFormReceipt";`);
  bad(P, `${GUARD}DROP TABLE "VerticalFormReceipt";`);
  bad(P, 'DROP TABLE "VerticalBooking";');
  bad(P, `${GUARD}DROP TABLE "VerticalBooking"; DELETE FROM "x";`);
  bad('apps/api/prisma/migrations/20271231_x/migration.sql', direct);
  bad('apps/api/prisma/split/provider/migrations/1/migration.sql', direct);
  bad(P, `${GUARD}DROP TABLE "VerticalBooking";`, 'drop');
  bad(P, direct.replace("to_regclass('public.\"BookingIntent\"') IS NOT NULL", 'false'));
});

const BASE = process.env.W531_PG_URL_BASE ?? 'postgres://postgres:postgres@127.0.0.1:55431';
const u = new URL(BASE);
const psql = (db, t) => spawnSync('psql', ['-X', '-q', '-At', '-v', 'ON_ERROR_STOP=1', '-c', t], { env: { ...process.env, PGHOST: '127.0.0.1', PGPORT: u.port, PGUSER: u.username, PGPASSWORD: u.password, PGDATABASE: db }, encoding: 'utf8' });
const up = (() => { try { return psql('postgres', 'select 1').status === 0; } catch { return false; } })();
test('database: the guard refuses on a shared database and lets a marketplace-only database through (one scratch database, two states)', { skip: !up }, () => {
  psql('shared', `DROP TABLE IF EXISTS "VerticalBooking","RegistryFacility"; CREATE TABLE "VerticalBooking"(id text); CREATE TABLE "RegistryFacility"(id text); INSERT INTO "VerticalBooking" VALUES ('a')`);
  const shared = psql('shared', `${GUARD}DROP TABLE "VerticalBooking";`);
  assert.notEqual(shared.status, 0); assert.match(String(shared.stderr), /shared database/);
  assert.equal(psql('shared', 'SELECT count(*) FROM "VerticalBooking"').stdout.trim(), '1');
  psql('shared', `DROP TABLE IF EXISTS "VerticalBooking","RegistryFacility","BookingIntent"; CREATE TABLE "VerticalBooking"(id text); INSERT INTO "VerticalBooking" VALUES ('a')`);
  assert.equal(psql('shared', `${GUARD}ALTER TABLE "VerticalBooking" RENAME TO "VerticalBooking_p5_retired";`).status, 0);
  assert.equal(psql('shared', 'SELECT count(*) FROM "VerticalBooking_p5_retired"').stdout.trim(), '1');
  assert.equal(psql('shared', `ALTER TABLE "VerticalBooking_p5_retired" RENAME TO "VerticalBooking"`).status, 0);
  assert.equal(psql('shared', `${GUARD}DROP TABLE "VerticalBooking";`).status, 0);
  assert.notEqual(psql('shared', 'SELECT 1 FROM "VerticalBooking"').status, 0);
  psql('shared', 'DROP TABLE IF EXISTS "VerticalBooking"');
});
