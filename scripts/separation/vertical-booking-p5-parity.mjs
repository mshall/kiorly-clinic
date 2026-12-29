#!/usr/bin/env node
// D09 wave 6 step P5 (W531): READ-ONLY parity check between the obsolete Marketplace copy of "VerticalBooking" (source) and the PROVIDER-owned table (target).
// It never writes: every session is forced to default_transaction_read_only=on and the script aborts if the server says otherwise. It prints counts, verdicts and
// hashed ids only: never a row value, a subject, a hold reference or a booking reference.
//
//   P5_SOURCE_URL=postgres://... P5_TARGET_URL=postgres://... [P5_FACTS_URL=postgres://...] node scripts/separation/vertical-booking-p5-parity.mjs --env test|live|local [--json]
//
//   Source = the Marketplace database that holds the copy about to be dropped. Target = the Provider database that owns the table.
//   P5_FACTS_URL (optional) = the database holding "ReliabilityFact" (soft references by id to vertical bookings).
//
// Exit codes: 0 every gate PASS, 1 at least one FAIL, 2 usage or execution error, 3 BLOCKED (source and target are the SAME database: parity cannot be shown and a drop would delete the owner's table).
// Needs `psql` on the PATH. Connection parts are passed through PG* environment variables, never on the command line.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

export const COLUMNS = ['id', 'sub', 'dependantId', 'product', 'registrationId', 'orgRef', 'providerName', 'serviceRef', 'serviceName', 'startsAt', 'endsAt', 'holdRef', 'holdId', 'status', 'expiresAt', 'bookingRef', 'depositRequiredMinor', 'currency', 'createdAt', 'updatedAt'];
/** Fields that never change after the hold is created: any difference is a tenant or identity mix-up, never a legitimate later write. */
export const IMMUTABLE = ['sub', 'dependantId', 'product', 'registrationId', 'orgRef', 'holdRef', 'holdId', 'createdAt'];
const TERMINAL = new Set(['CONFIRMED', 'EXPIRED', 'RELEASED']);
const q = (c) => `"${c}"`;
const sha = (s) => createHash('sha256').update(String(s)).digest('hex');
const short = (s) => sha(s).slice(0, 10);

export function connEnv(url) {
  const u = new URL(url);
  const env = { PGHOST: u.hostname, PGPORT: u.port || '5432', PGUSER: decodeURIComponent(u.username), PGDATABASE: decodeURIComponent(u.pathname.slice(1)), PGOPTIONS: '-c default_transaction_read_only=on', PGCONNECT_TIMEOUT: '15', PGAPPNAME: 'w531-p5-parity' };
  if (u.password) env.PGPASSWORD = decodeURIComponent(u.password);
  const ssl = u.searchParams.get('sslmode'); if (ssl) env.PGSSLMODE = ssl;
  return env;
}

/** Run one SQL text through psql (tab separated, no headers). Throws with the psql message (no row values are ever selected into errors). */
export function sql(url, text, run = spawnSync) {
  const r = run('psql', ['-X', '-q', '-At', '-F', '\t', '-v', 'ON_ERROR_STOP=1', '-c', text], { env: { ...process.env, ...connEnv(url) }, encoding: 'utf8', maxBuffer: 1 << 28 });
  if (r.error) throw r.error;
  if (r.status !== 0) throw new Error(`psql failed: ${String(r.stderr).split('\n')[0]}`);
  return String(r.stdout).split('\n').filter((l) => l.length).map((l) => l.split('\t'));
}

function guardReadOnly(url, run) {
  const [[v]] = sql(url, 'SHOW transaction_read_only', run);
  if (v !== 'on') throw new Error('refused: the session is not read-only');
}

function identity(url, run) {
  const [[db, started, port]] = sql(url, `SELECT current_database(), pg_postmaster_start_time()::text, inet_server_port()::text`, run);
  return { db, started, port };
}

const rowSql = `SELECT "id", md5(ROW(${COLUMNS.map((c) => `t.${q(c)}`).join(',')})::text), "updatedAt"::text, "status", "product", md5("sub"), "orgRef", COALESCE("depositRequiredMinor"::text,''), COALESCE("currency",''), (CASE WHEN "bookingRef" IS NULL THEN '0' ELSE '1' END),
  md5(ROW(${IMMUTABLE.map((c) => `t.${q(c)}`).join(',')})::text), md5("holdRef") FROM "VerticalBooking" t ORDER BY "id"`;

function load(url, run) {
  const rows = new Map();
  for (const [id, h, upd, status, product, subH, orgRef, dep, cur, hasRef, immH, holdH] of sql(url, rowSql, run)) rows.set(id, { id, h, upd, status, product, subH, orgRef, dep, cur, hasRef, immH, holdH });
  return rows;
}

function shape(url, run) {
  const cols = sql(url, `SELECT column_name, data_type, is_nullable FROM information_schema.columns WHERE table_schema='public' AND table_name='VerticalBooking' ORDER BY column_name`, run).map((r) => r.join(':'));
  const idx = sql(url, `SELECT indexname FROM pg_indexes WHERE schemaname='public' AND tablename='VerticalBooking' ORDER BY 1`, run).map((r) => r[0]);
  return { cols, idx };
}

const gate = (name, ok, detail) => ({ name, verdict: ok ? 'PASS' : 'FAIL', ...detail });
const info = (name, detail) => ({ name, verdict: 'INFO', ...detail });

export function compare(S, T) {
  const out = []; const missing = []; const extra = []; const diff = []; const newer = []; const immutableBreak = []; const regress = []; const holdConflict = [];
  const holdOfT = new Map([...T.values()].map((r) => [r.holdH, r.id]));
  for (const s of S.values()) {
    const t = T.get(s.id);
    if (!t) { missing.push(s.id); continue; }
    if (holdOfT.get(s.holdH) !== s.id && holdOfT.has(s.holdH)) holdConflict.push(s.id);
    if (s.immH !== t.immH) immutableBreak.push(s.id);
    if (s.h === t.h) continue;
    if (t.upd > s.upd) { newer.push(s.id); if (TERMINAL.has(s.status) && t.status === 'HELD') regress.push(s.id); } else diff.push(s.id);
  }
  for (const id of T.keys()) if (!S.has(id)) extra.push(id);
  const inter = [...S.values()].filter((s) => T.has(s.id));
  const sum = (rows) => { const m = {}; for (const r of rows) if (r.dep !== '') m[r.cur || '(none)'] = (m[r.cur || '(none)'] ?? 0) + Number(r.dep); return m; };
  const tenants = (rows) => { const m = new Map(); for (const r of rows) { const k = `${r.product}|${r.orgRef}|${r.subH}`; m.set(k, (m.get(k) ?? 0) + 1); } return sha([...m].sort().map(([k, v]) => `${k}=${v}`).join(';')); };
  const states = (rows) => { const m = {}; for (const r of rows) m[r.status] = (m[r.status] ?? 0) + 1; return m; };
  const ids = (a) => a.slice(0, 5).map(short);
  out.push(gate('every source id exists in the owner table (nothing lost)', missing.length === 0, { sourceRows: S.size, ownerRows: T.size, missing: missing.length, sample: ids(missing) }));
  out.push(gate('no owner row is older than or equal-but-different from its source row', diff.length === 0, { differing: diff.length, sample: ids(diff) }));
  out.push(gate('identity and tenant fields identical on every shared id (sub, product, orgRef, holdRef, holdId, createdAt)', immutableBreak.length === 0, { broken: immutableBreak.length, sample: ids(immutableBreak) }));
  out.push(gate('no holdRef is held by a different id in the owner table', holdConflict.length === 0, { conflicts: holdConflict.length, sample: ids(holdConflict) }));
  out.push(gate('no terminal booking state regressed to HELD in the owner table', regress.length === 0, { regressions: regress.length, sample: ids(regress) }));
  const sIn = inter, tIn = inter.map((s) => T.get(s.id)), nw = new Set(newer);
  const sU = sIn.filter((s) => !nw.has(s.id)), tU = tIn.filter((t) => !nw.has(t.id));
  out.push(gate('tenant distribution (product, orgRef, subject-hash counts) equal over the unchanged shared rows', tenants(sU) === tenants(tU), { unchangedRows: sU.length }));
  out.push(gate('deposit amounts per currency equal over unchanged rows', JSON.stringify(sum(sU)) === JSON.stringify(sum(tU)), { sourceByCurrency: sum(sIn), ownerByCurrency: sum(tIn) }));
  out.push(info('booking states (source / owner over shared ids)', { source: states(sIn), owner: states(tIn) }));
  out.push(info('rows only in the owner table (created after the switch; expected)', { count: extra.length }));
  out.push(info('rows changed later in the owner table (newer updatedAt; expected after the switch)', { count: newer.length }));
  const attest = sha([...S.values()].filter((s) => !nw.has(s.id)).map((s) => `${s.id}:${s.h}`).join('\n'));
  return { gates: out, attestation: attest.slice(0, 32), counts: { source: S.size, owner: T.size, missing: missing.length, differing: diff.length, newer: newer.length, extra: extra.length } };
}

export function run(env, opts = {}) {
  const exec = opts.run ?? spawnSync;
  const { P5_SOURCE_URL: src, P5_TARGET_URL: dst, P5_FACTS_URL: facts } = env;
  if (!src || !dst) return { code: 2, report: { error: 'set P5_SOURCE_URL and P5_TARGET_URL' } };
  guardReadOnly(src, exec); guardReadOnly(dst, exec);
  const a = identity(src, exec), b = identity(dst, exec);
  const same = a.db === b.db && a.started === b.started && a.port === b.port;
  const report = { env: opts.env ?? 'unknown', generatedAt: new Date().toISOString(), readOnly: true, sameDatabase: same, gates: [] };
  if (same) { report.gates.push({ name: 'source and owner are different databases', verdict: 'BLOCKED', detail: 'the Marketplace copy and the owner table are the SAME physical table: dropping it deletes the owner data. P5 cannot run in this environment until the Marketplace has its own database.' }); return { code: 3, report }; }
  const sh = shape(src, exec), dh = shape(dst, exec);
  const srcMissing = sh.cols.length === 0;
  if (srcMissing) { report.gates.push({ name: 'source table exists', verdict: 'FAIL', detail: 'no VerticalBooking in the source database (already dropped, or wrong database)' }); return { code: 1, report }; }
  report.gates.push(gate('column names, types and nullability equal', JSON.stringify(sh.cols) === JSON.stringify(dh.cols), { source: sh.cols.length, owner: dh.cols.length }));
  report.gates.push(gate('owner table keeps the holdRef unique index and the primary key', ['VerticalBooking_holdRef_key', 'VerticalBooking_pkey'].every((n) => dh.idx.includes(n)), { ownerIndexes: dh.idx }));
  const S = load(src, exec), T = load(dst, exec);
  const c = compare(S, T); report.gates.push(...c.gates); report.attestation = c.attestation; report.counts = c.counts;
  if (facts) {
    const refs = sql(facts, `SELECT DISTINCT "sourceRef" FROM "ReliabilityFact" WHERE "sourceType"='VERTICAL_BOOKING'`, exec).map((r) => r[0]);
    const lost = refs.filter((r) => !T.has(r));
    report.gates.push(gate('every vertical-booking reference held by reliability facts resolves in the owner table', lost.length === 0, { references: refs.length, unresolved: lost.length, sample: lost.slice(0, 5).map(short) }));
  } else report.gates.push({ name: 'reliability fact references resolve in the owner table', verdict: 'UNVERIFIED', detail: 'P5_FACTS_URL not given' });
  const fail = report.gates.some((g) => g.verdict === 'FAIL');
  return { code: fail ? 1 : 0, report };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2); const envI = args.indexOf('--env');
  const label = envI >= 0 ? args[envI + 1] : undefined;
  if (!['test', 'live', 'local'].includes(label)) { console.error('usage: --env test|live|local [--json]'); process.exit(2); }
  let res;
  try { res = run(process.env, { env: label }); } catch (e) { console.error(`error: ${e.message}`); process.exit(2); }
  // Q-361: usage/execution reports (for example the missing P5_SOURCE_URL/P5_TARGET_URL report) carry no gates. Print them as one error line
  // (or the JSON report with --json) and exit with the report's code; never iterate an absent gates list.
  const gates = Array.isArray(res.report.gates) ? res.report.gates : [];
  if (args.includes('--json')) console.log(JSON.stringify(res.report, null, 2));
  else if (res.report.error || gates.length === 0) console.error(`error: ${res.report.error ?? 'no gates reported'}`);
  else { console.log(`P5 parity (${label}) exit ${res.code} read-only attestation ${res.report.attestation ?? '-'}`); for (const g of gates) console.log(`${g.verdict.padEnd(10)} ${g.name}${g.detail ? ` :: ${g.detail}` : ''}`); }
  process.exit(res.code);
}
