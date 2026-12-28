// W531: tests of the P5 parity check. Pure comparison tests always run; the database tests run only when a PostgreSQL is reachable
// (W531_PG_URL_BASE, default postgres://postgres:postgres@127.0.0.1:55431) and `psql` exists. Synthetic rows only.
//   node --test scripts/separation/vertical-booking-p5-parity.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { compare, run, COLUMNS, connEnv } from './vertical-booking-p5-parity.mjs';

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), 'vertical-booking-p5-parity.mjs');
const noP5Env = () => {
  const env = { ...process.env };
  for (const key of ['P5_SOURCE_URL', 'P5_TARGET_URL', 'P5_FACTS_URL']) delete env[key];
  return env;
};

const row = (o = {}) => ({ id: 'kx_vb_1', h: 'h1', upd: '2026-12-25 10:00:00', status: 'CONFIRMED', product: 'DENTAL', subH: 's1', orgRef: 'o1', dep: '500', cur: 'EGP', hasRef: '1', immH: 'i1', holdH: 'k1', ...o });
const m = (...rs) => new Map(rs.map((r) => [r.id, r]));
const verdict = (res, part) => res.gates.find((g) => g.name.includes(part)).verdict;

test('equal tables pass every gate and the attestation is stable', () => {
  const a = compare(m(row(), row({ id: 'kx_vb_2', holdH: 'k2', h: 'h2' })), m(row(), row({ id: 'kx_vb_2', holdH: 'k2', h: 'h2' })));
  assert.ok(a.gates.every((g) => g.verdict !== 'FAIL'));
  assert.equal(a.attestation, compare(m(row(), row({ id: 'kx_vb_2', holdH: 'k2', h: 'h2' })), m(row(), row({ id: 'kx_vb_2', holdH: 'k2', h: 'h2' }))).attestation);
});
test('a row missing in the owner fails', () => assert.equal(verdict(compare(m(row()), m()), 'nothing lost'), 'FAIL'));
test('an owner row that is older or equal but different fails', () => assert.equal(verdict(compare(m(row()), m(row({ h: 'x' }))), 'older than'), 'FAIL'));
test('an owner row that is newer is accepted as a legitimate later write', () => {
  const r = compare(m(row()), m(row({ h: 'x', upd: '2026-12-25 11:00:00', status: 'RELEASED' })));
  assert.ok(r.gates.every((g) => g.verdict !== 'FAIL')); assert.equal(r.counts.newer, 1);
});
test('a terminal state regressing to HELD in a newer owner row fails', () => assert.equal(verdict(compare(m(row()), m(row({ h: 'x', upd: '2026-12-25 11:00:00', status: 'HELD' }))), 'regressed'), 'FAIL'));
test('a changed tenant or identity field fails even when the row is newer', () => assert.equal(verdict(compare(m(row()), m(row({ h: 'x', upd: '2026-12-25 11:00:00', immH: 'other' }))), 'identity and tenant'), 'FAIL'));
test('a holdRef held by another id in the owner fails', () => assert.equal(verdict(compare(m(row()), m(row({ id: 'kx_vb_9', h: 'h9' }), row({ holdH: 'k1b' }))), 'held by a different id'), 'FAIL'));
test('connection parts go through environment variables, never a command line', () => {
  const e = connEnv('postgres://u:p%40ss@db.example:6543/d?sslmode=require');
  assert.equal(e.PGPASSWORD, 'p@ss'); assert.equal(e.PGPORT, '6543'); assert.match(e.PGOPTIONS, /read_only=on/); assert.equal(e.PGSSLMODE, 'require');
});

test('a session that is not read-only is refused before any query', () => {
  const fake = () => ({ status: 0, stdout: 'off\n', stderr: '' });
  assert.throws(() => run({ P5_SOURCE_URL: 'postgres://u@h/a', P5_TARGET_URL: 'postgres://u@h/b' }, { run: fake }), /not read-only/);
});

// Q-361 (G2): the required variables are checked before any connection; the report is a typed error, not a crash.
test('missing P5_SOURCE_URL / P5_TARGET_URL: run() returns code 2 with the error report and never calls psql', () => {
  const fake = () => { throw new Error('psql must not be invoked when a required URL is missing'); };
  for (const env of [{}, { P5_SOURCE_URL: 'postgres://u@h:5432/a' }, { P5_TARGET_URL: 'postgres://u@h:5432/b' }, { P5_SOURCE_URL: '', P5_TARGET_URL: '' }]) {
    const res = run(env, { run: fake });
    assert.equal(res.code, 2);
    assert.equal(res.report.error, 'set P5_SOURCE_URL and P5_TARGET_URL');
  }
});

test('CLI without P5_SOURCE_URL / P5_TARGET_URL exits 2, prints the error, and has no stack trace', () => {
  const traced = /\bTypeError\b|is not iterable|\n\s+at\s/;
  const plain = spawnSync(process.execPath, [SCRIPT, '--env', 'test'], { env: noP5Env(), encoding: 'utf8' });
  assert.equal(plain.status, 2, `stderr: ${plain.stderr}`);
  assert.match(plain.stderr, /set P5_SOURCE_URL and P5_TARGET_URL/);
  assert.doesNotMatch(plain.stderr, traced);
  assert.doesNotMatch(plain.stdout, /TypeError|is not iterable/);
  const json = spawnSync(process.execPath, [SCRIPT, '--env', 'test', '--json'], { env: noP5Env(), encoding: 'utf8' });
  assert.equal(json.status, 2, `stderr: ${json.stderr}`);
  assert.deepEqual(JSON.parse(json.stdout), { error: 'set P5_SOURCE_URL and P5_TARGET_URL' });
  assert.doesNotMatch(`${json.stdout}${json.stderr}`, traced);
});

test('CLI with only one of the two required URLs also exits 2 without a stack trace', () => {
  const env = { ...noP5Env(), P5_SOURCE_URL: 'postgres://u@127.0.0.1:1/a' };
  const r = spawnSync(process.execPath, [SCRIPT, '--env', 'local'], { env, encoding: 'utf8' });
  assert.equal(r.status, 2, `stderr: ${r.stderr}`);
  assert.match(r.stderr, /set P5_SOURCE_URL and P5_TARGET_URL/);
  assert.doesNotMatch(r.stderr, /\bTypeError\b|is not iterable|\n\s+at\s/);
});

const BASE = process.env.W531_PG_URL_BASE ?? 'postgres://postgres:postgres@127.0.0.1:55431';
const psql = (db, text) => spawnSync('psql', ['-X', '-q', '-At', '-v', 'ON_ERROR_STOP=1', '-c', text], { env: { ...process.env, PGHOST: '127.0.0.1', PGPORT: new URL(BASE).port, PGUSER: new URL(BASE).username, PGPASSWORD: new URL(BASE).password, PGDATABASE: db }, encoding: 'utf8' });
const up = (() => { try { return psql('postgres', 'select 1').status === 0; } catch { return false; } })();
const DDL = `CREATE TABLE "VerticalBooking" ("id" TEXT NOT NULL, "sub" TEXT NOT NULL, "dependantId" TEXT, "product" TEXT NOT NULL, "registrationId" TEXT, "orgRef" TEXT NOT NULL, "providerName" TEXT NOT NULL, "serviceRef" TEXT NOT NULL, "serviceName" TEXT NOT NULL, "startsAt" TIMESTAMP(3) NOT NULL, "endsAt" TIMESTAMP(3) NOT NULL, "holdRef" TEXT NOT NULL, "holdId" TEXT NOT NULL, "status" TEXT NOT NULL, "expiresAt" TIMESTAMP(3) NOT NULL, "bookingRef" TEXT, "depositRequiredMinor" INTEGER, "currency" TEXT, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL, CONSTRAINT "VerticalBooking_pkey" PRIMARY KEY ("id")); CREATE UNIQUE INDEX "VerticalBooking_holdRef_key" ON "VerticalBooking"("holdRef"); CREATE INDEX "VerticalBooking_sub_status_idx" ON "VerticalBooking"("sub","status"); CREATE INDEX "VerticalBooking_product_orgRef_idx" ON "VerticalBooking"("product","orgRef");`;
const seedRows = (n) => Array.from({ length: n }, (_, i) => `('kx_vb_p5_${i}','sub_${i % 7}',NULL,'${['DENTAL', 'RADIOLOGY', 'NURSE', 'PHYSIO'][i % 4]}',NULL,'org_${i % 5}','Synthetic','svc','Service','2027-01-01 08:00','2027-01-01 08:30','hold_${i}','hid_${i}','${['HELD', 'CONFIRMED', 'EXPIRED', 'RELEASED'][i % 4]}','2027-01-01 07:00',${i % 2 ? `'bk_${i}'` : 'NULL'},${i % 3 ? 100 + i : 'NULL'},${i % 3 ? "'EGP'" : 'NULL'},'2026-12-01 10:00','2026-12-01 10:00')`).join(',');
const urls = { mp: `${BASE}/mp`, pv: `${BASE}/pv` };
const reset = () => { for (const d of ['mp', 'pv']) { assert.equal(psql(d, `DROP TABLE IF EXISTS "VerticalBooking"; ${DDL} INSERT INTO "VerticalBooking" VALUES ${seedRows(60)};`).status, 0); } };
const go = (src, dst, extra = {}) => run({ P5_SOURCE_URL: src, P5_TARGET_URL: dst, ...extra }, { env: 'local' });

test('database: equal copies on two databases pass, the run is read-only and prints no values', { skip: !up }, () => {
  reset(); const r = go(urls.mp, urls.pv);
  assert.equal(r.code, 0, JSON.stringify(r.report.gates.filter((g) => g.verdict === 'FAIL')));
  assert.equal(r.report.counts.source, 60); assert.equal(r.report.readOnly, true);
  assert.doesNotMatch(JSON.stringify(r.report), /sub_\d|hold_\d|bk_\d/);
  assert.equal(psql('pv', 'SELECT count(*) FROM "VerticalBooking"').stdout.trim(), '60');
});
test('database: the same database on both sides is BLOCKED (exit 3), nothing else is evaluated', { skip: !up }, () => {
  reset(); const r = go(urls.mp, urls.mp); assert.equal(r.code, 3); assert.equal(r.report.sameDatabase, true); assert.equal(r.report.gates.length, 1);
});
test('database: a lost row, a tenant swap and a missing unique index each fail', { skip: !up }, () => {
  reset(); psql('pv', `DELETE FROM "VerticalBooking" WHERE id='kx_vb_p5_3'`);
  assert.equal(go(urls.mp, urls.pv).code, 1);
  reset(); psql('pv', `UPDATE "VerticalBooking" SET "orgRef"='org_other', "updatedAt"=now() WHERE id='kx_vb_p5_4'`);
  const t = go(urls.mp, urls.pv); assert.equal(t.code, 1); assert.equal(verdict(t.report, 'identity and tenant'), 'FAIL');
  reset(); psql('pv', `DROP INDEX "VerticalBooking_holdRef_key"`);
  assert.equal(verdict(go(urls.mp, urls.pv).report, 'unique index'), 'FAIL');
});
test('database: later owner writes (newer rows, extra rows) are accepted; a stale owner row is not', { skip: !up }, () => {
  reset(); psql('pv', `UPDATE "VerticalBooking" SET status='RELEASED', "updatedAt"='2026-12-25 12:00' WHERE id='kx_vb_p5_1'; INSERT INTO "VerticalBooking" SELECT 'kx_vb_p5_new', "sub","dependantId","product","registrationId","orgRef","providerName","serviceRef","serviceName","startsAt","endsAt",'hold_new','hid_new',"status","expiresAt","bookingRef","depositRequiredMinor","currency","createdAt","updatedAt" FROM "VerticalBooking" WHERE id='kx_vb_p5_2'`);
  const ok = go(urls.mp, urls.pv); assert.equal(ok.code, 0, JSON.stringify(ok.report.gates.filter((g) => g.verdict === 'FAIL'))); assert.equal(ok.report.counts.newer, 1); assert.equal(ok.report.counts.extra, 1);
  psql('pv', `UPDATE "VerticalBooking" SET status='EXPIRED', "updatedAt"='2020-01-01' WHERE id='kx_vb_p5_5'`);
  assert.equal(go(urls.mp, urls.pv).code, 1);
});
test('database: reliability fact references must resolve in the owner table', { skip: !up }, () => {
  reset(); psql('mp', `DROP TABLE IF EXISTS "ReliabilityFact"; CREATE TABLE "ReliabilityFact" ("sourceType" TEXT, "sourceRef" TEXT); INSERT INTO "ReliabilityFact" VALUES ('VERTICAL_BOOKING','kx_vb_p5_2'),('BOOKING','whatever')`);
  assert.equal(go(urls.mp, urls.pv, { P5_FACTS_URL: urls.mp }).code, 0);
  psql('mp', `INSERT INTO "ReliabilityFact" VALUES ('VERTICAL_BOOKING','kx_vb_missing')`);
  assert.equal(go(urls.mp, urls.pv, { P5_FACTS_URL: urls.mp }).code, 1);
  psql('mp', `DROP TABLE "ReliabilityFact"`);
});
test('database: a write attempt through the guarded session is refused by the server', { skip: !up }, () => {
  const r = spawnSync('psql', ['-X', '-q', '-At', '-c', `DELETE FROM "VerticalBooking"`], { env: { ...process.env, ...connEnv(urls.mp) }, encoding: 'utf8' });
  assert.notEqual(r.status, 0); assert.match(String(r.stderr), /read-only/);
});
void COLUMNS;
