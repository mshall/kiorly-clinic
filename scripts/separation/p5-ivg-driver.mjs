#!/usr/bin/env node
// P5 intensive validation driver (W561, 26 Dec 2026). Synthetic data only, MOCK partner, no money. Public-safe: prints names, counts, words, seconds and milliseconds, never a token, key, URL, id or row value.
//
// What it is: the authenticated synthetic driver that the P5 intensive validation gate (VERTICAL_BOOKING_P5_READINESS section 7a) was missing. It starts ONE extra copy of the Provider service as a child process
// (the exact image code that the TEST Provider runs, `VERTICALS_MODE=mock`, no background jobs), signs synthetic patient tokens with a throwaway key whose public half it serves itself (the same technique as the
// provider boot smoke), and drives the real HTTP routes `me/care/holds`, `.../confirm`, `DELETE .../bookings/:id`, `me/care/bookings` against the real Provider database. Every request goes through the real auth guard,
// the real vertical service, the real store (primary write plus best-effort Marketplace mirror) and the real tables. The partner (Dental, Radiology, Nurse, Physio organisation) is the in-process MOCK adapter, so partner
// answers (slot taken, hold expired) are the mock's, never a real organisation's.
//
// Checks (each prints PASS, FAIL or NOT_RUN with the measured counts, one `EVIDENCE {json}` line per check):
//   v1   concurrent booking: N clients, hold / confirm / release / re-hold, target operations, 0 lost, 0 duplicated, end-of-run invariants against the database
//   v2   collisions and idempotency: different-key races (one winner each) and same-key retry storms (one row, same answer), replay of recorded keys
//   v4   fault injection: provider killed during confirm, database connections dropped, database unavailable mid-hold (ALLOW_CONNECTIONS off), Marketplace stopped, Marketplace database unavailable
//   v11  tenant isolation: 3 synthetic tenants, cross-tenant confirm / release / list matrix, authentication negatives
//   v12  Marketplace outage: stop the Marketplace, the real Provider keeps serving, bookings continue, recover cleanly
//   v8   scheduled readers with a CONTROLLED clock (SIMULATED, never real elapsed time): the clone runs with a clock offset (a Date shim) over simulated weekly and month-end steps
// Host actions (database block, Marketplace stop) are NOT done here: the driver writes a request file into P5_CTL_DIR and the fixed document's host loop executes only allow-listed verbs, then writes an ack file.
// Environment: P5_APP_DIR (Provider app dir with node_modules, default /app/apps/api), P5_CTL_DIR, P5_RUN (run id, [a-z0-9]{4,12}), P5_CHECKS (comma list), scale knobs P5_V1_CLIENTS P5_V1_OPS P5_V2_RACES
// P5_V11_PER_TENANT P5_RATE (ops per second cap), P5_LOAD_MAX (pause above this 1-minute load), P5_REAL_PROVIDER_URL P5_REAL_MARKETPLACE_URL (readiness probes of the two real services), P5_REAL_ISSUER_AUDIENCE.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { createHash, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';

// ───────────────────────────── pure helpers (unit tested) ─────────────────────────────
export const pct = (sorted, p) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1))] : null);
export function summarize(latencies) {
  const s = [...latencies].sort((a, b) => a - b);
  return { n: s.length, p50: r1(pct(s, 50)), p95: r1(pct(s, 95)), p99: r1(pct(s, 99)), max: r1(s.length ? s[s.length - 1] : null) };
}
const r1 = (x) => (x === null || x === undefined ? null : Math.round(x * 10) / 10);
export const providerIdOf = (product, registrationId, orgRef) => `vp1.${Buffer.from(JSON.stringify([product, registrationId ?? '', orgRef])).toString('base64url')}`;
export const holdRefOf = ({ sub, dependantId = null, providerId, serviceRef, startsAt, key }) => 'kxh_' + createHash('sha256').update([sub, dependantId ?? '', providerId, serviceRef, startsAt, key].join('|')).digest('base64url').slice(0, 40);
/** Slot `i` of the day grid: whole hours starting two days ahead (inside the 120 day horizon for i < 2800), 45 minutes long. */
export function slotAt(i, base = Date.now()) {
  const day = 86_400_000, hour = 3_600_000;
  const first = Math.ceil((base + 2 * day) / hour) * hour;
  const s = first + i * hour;
  return { startsAt: new Date(s).toISOString(), endsAt: new Date(s + 45 * 60_000).toISOString() };
}
/** A token-bucket pacer: `take()` resolves when one more operation may start; at most `perSec` operations start per second. */
export function pacer(perSec, now = () => Date.now(), sleep = (ms) => new Promise((r) => setTimeout(r, ms))) {
  let next = 0;
  return async () => {
    if (!perSec || perSec <= 0) return;
    const gap = 1000 / perSec; const t = now(); const at = Math.max(next, t); next = at + gap;
    if (at > t) await sleep(at - t);
  };
}
/** The verdict of a run from its violation counters: PASS only when every counter that must be 0 is 0 and the volume reached the threshold. */
export function verdict({ volumeOk, violations }) {
  const bad = Object.entries(violations).filter(([, v]) => v !== 0).map(([k, v]) => `${k}=${v}`);
  return volumeOk && bad.length === 0 ? { v: 'PASS', why: '' } : { v: 'FAIL', why: [volumeOk ? '' : 'volume below threshold', ...bad].filter(Boolean).join(' ') };
}
export const RUN_RE = /^[a-z0-9]{4,12}$/;

// ───────────────────────────── runtime ─────────────────────────────
async function run() {
const env = process.env;
const APP = env.P5_APP_DIR || '/app/apps/api';
const CTL = env.P5_CTL_DIR || '';
const RUN = env.P5_RUN || randomBytes(4).toString('hex');
if (!RUN_RE.test(RUN)) { console.log('refused: bad run id'); process.exit(2); }
const CHECKS = (env.P5_CHECKS || 'v1,v2,v11').split(',').map((s) => s.trim()).filter(Boolean);
const num = (k, d) => { const v = Number(env[k]); return Number.isFinite(v) && v > 0 ? Math.floor(v) : d; };
const CLIENTS = num('P5_V1_CLIENTS', 64), V1_OPS = num('P5_V1_OPS', 20000), V2_RACES = num('P5_V2_RACES', 2000), V11_N = num('P5_V11_PER_TENANT', 100), RATE = num('P5_RATE', 80), LOAD_MAX = num('P5_LOAD_MAX', 14);
const PORT = num('P5_PORT', 4022), IDP_PORT = num('P5_IDP_PORT', 4390);
const BASE = `http://127.0.0.1:${PORT}/api/v1`;
const AUD = env.OIDC_AUDIENCE || 'kiorly-api';
const ISS = `http://127.0.0.1:${IDP_PORT}`;
const PROVIDER_ID = providerIdOf('PHYSIO', null, 'mock-physio-1');
const SERVICE = 'physio-clinic';
const PREFIX = `p5ivg_${RUN}_`;
const out = (s) => console.log(s);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pace = pacer(RATE);
const T0 = Date.now();

const req = createRequire(`${APP}/package.json`);
const jose = await import(req.resolve('jose'));
const pgmod = req('pg');
const { Pool } = pgmod;

// identity: a throwaway key pair; the Provider clone verifies against this server's JWKS
const kp = await jose.generateKeyPair('RS256');
const jwk = { ...(await jose.exportJWK(kp.publicKey)), kid: 'p5', alg: 'RS256', use: 'sig' };
const other = await jose.generateKeyPair('RS256'); // a second key the Provider does not trust (negative case)
const idp = createServer((q, r) => { if (q.url === '/jwks') { r.setHeader('content-type', 'application/json'); r.end(JSON.stringify({ keys: [jwk] })); } else { r.statusCode = 404; r.end(); } });
await new Promise((r) => idp.listen(IDP_PORT, '127.0.0.1', r));
const mint = (sub, { roles, aud = AUD, key = kp.privateKey, exp = '2h' } = {}) => new jose.SignJWT({ name: 'Synthetic', locale: 'en', ...(roles ? { kx_roles: roles } : {}) })
  .setProtectedHeader({ alg: 'RS256', kid: 'p5' }).setIssuer(ISS).setAudience(aud).setSubject(sub).setIssuedAt().setExpirationTime(exp).sign(key);

// database (runtime role of the Provider): invariants only, read queries on the booking table
const pool = new Pool({ connectionString: env.DATABASE_URL, max: 4, connectionTimeoutMillis: 8000 });
pool.on('error', () => undefined);
const q = async (sql, args = []) => { try { return (await pool.query(sql, args)).rows; } catch (e) { return { error: String(e.code || e.name) }; } };

// ───────────────────────────── the Provider clone ─────────────────────────────
let child = null; let childLog = []; let childExit = null; let clockOffsetMs = 0;
function startClone({ jobs = false } = {}) {
  childExit = null; childLog = [];
  const shim = clockOffsetMs ? ['--require', '/tmp/p5-clock.cjs'] : [];
  if (clockOffsetMs) fs.writeFileSync('/tmp/p5-clock.cjs', `const o=${clockOffsetMs};const D=Date;class S extends D{constructor(...a){a.length?super(...a):super(D.now()+o)}static now(){return D.now()+o}}global.Date=S;`);
  child = spawn(process.execPath, [`--max-old-space-size=${Number(env.P5_CLONE_HEAP_MB || 160)}`, ...shim, 'dist/main.js'], {
    cwd: APP, stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...env, PORT: String(PORT), OIDC_ISSUER: ISS, OIDC_AUDIENCE: AUD, JOBS_ENABLED: jobs ? 'true' : 'false', VERTICALS_MODE: 'mock', PSP_MODE: env.PSP_MODE || 'sandbox-fake' },
  });
  const keep = (d) => { for (const l of String(d).split('\n')) { if (l.trim()) { childLog.push(l.slice(0, 300)); if (childLog.length > 4000) childLog.shift(); } } };
  child.stdout.on('data', keep); child.stderr.on('data', keep);
  child.on('exit', (code, sig) => { childExit = { code, sig }; });
}
async function ready(maxS = 120) {
  const t0 = Date.now();
  while (Date.now() - t0 < maxS * 1000) {
    if (childExit) return { ok: false, s: (Date.now() - t0) / 1000, why: `exited ${childExit.code ?? childExit.sig}` };
    try { const r = await fetch(`${BASE}/health/ready`, { signal: AbortSignal.timeout(2500) }); if (r.status === 200) return { ok: true, s: (Date.now() - t0) / 1000 }; } catch { /* not yet */ }
    await sleep(400);
  }
  return { ok: false, s: maxS, why: 'timeout' };
}
async function stopClone(sig = 'SIGTERM') {
  if (!child || childExit) return;
  child.kill(sig);
  for (let i = 0; i < 100 && !childExit; i++) await sleep(150);
  if (!childExit) { child.kill('SIGKILL'); await sleep(300); }
}
const mirrorLines = () => childLog.filter((l) => /mirror/i.test(l)).length;
const errLines = () => childLog.filter((l) => /\bERROR\b/.test(l) && !/Mapped \{/.test(l)).map((l) => l.replace(/\u001b\[[0-9;]*m/g, '').replace(/[A-Za-z0-9_-]{24,}/g, '<id>').slice(0, 160));

// ───────────────────────────── host verbs ─────────────────────────────
async function host(verb, arg = '', waitS = 90) {
  if (!CTL) return { ok: false, why: 'no control dir' };
  const id = `${Date.now()}-${randomBytes(3).toString('hex')}`;
  fs.writeFileSync(`${CTL}/req.${id}.tmp`, `${verb} ${arg}\n`); fs.renameSync(`${CTL}/req.${id}.tmp`, `${CTL}/req.${id}`);
  for (let i = 0; i < waitS * 5; i++) {
    if (fs.existsSync(`${CTL}/ack.${id}`)) { const t = fs.readFileSync(`${CTL}/ack.${id}`, 'utf8').trim(); return { ok: t.startsWith('OK'), text: t }; }
    await sleep(200);
  }
  return { ok: false, why: 'ack timeout' };
}
let outage = false; // true while an announced host outage (Marketplace stopped or a database blocked) is running
async function guard() { // host health: pause while the 1-minute load is high or the real Marketplace is not ready (outside an announced outage), at most 4 minutes in total
  for (let i = 0; i < 120; i++) {
    const loadOk = os.loadavg()[0] <= LOAD_MAX;
    const mpOk = outage || !env.P5_REAL_MARKETPLACE_URL || (await probe(env.P5_REAL_MARKETPLACE_URL)) === '200';
    if (loadOk && mpOk) return true; await sleep(2000);
  }
  return false;
}
async function probe(url, path = '/api/v1/health/ready') { if (!url) return 'n/a'; try { return String((await fetch(url + path, { signal: AbortSignal.timeout(4000) })).status); } catch { return 'error'; } }

// ───────────────────────────── http with measurement ─────────────────────────────
const lat = {}; const codes = {}; const netErr = {};
const rec = (kind, ms, status, err) => { (lat[kind] ??= []).push(ms); const k = `${kind}:${err ? 'net-' + err : status}`; codes[k] = (codes[k] ?? 0) + 1; if (err) netErr[err] = (netErr[err] ?? 0) + 1; };
async function call(kind, method, path, { token, body, key, timeout = 30000, paced = true } = {}) {
  if (paced) await pace();
  const t0 = performance.now(); let status = 0, json = null, err = null;
  try {
    const r = await fetch(BASE + path, { method, headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), 'content-type': 'application/json', ...(key ? { 'idempotency-key': key } : {}) }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(timeout) });
    status = r.status; json = await r.json().catch(() => null);
  } catch (e) { err = String(e?.cause?.code || e?.code || e?.name || 'error').slice(0, 24); }
  const ms = performance.now() - t0; rec(kind, ms, status, err);
  return { status, json, err, ms };
}
const hold = (token, key, slot, extra = {}) => call('hold', 'POST', '/me/care/holds', { token, key, body: { providerId: PROVIDER_ID, serviceRef: SERVICE, ...slot, ...extra } });
const confirm = (token, id) => call('confirm', 'POST', `/me/care/bookings/${id}/confirm`, { token });
const release = (token, id) => call('release', 'DELETE', `/me/care/bookings/${id}`, { token });
const list = (token) => call('list', 'GET', '/me/care/bookings', { token });
const tokens = new Map();
async function tokenOf(sub) { if (!tokens.has(sub)) tokens.set(sub, await mint(sub)); return tokens.get(sub); }
const subOf = (i) => `${PREFIX}c${i}`;
const stat = () => Object.fromEntries(Object.entries(lat).map(([k, v]) => [k, summarize(v)]));
const evidence = (check, obj) => out(`EVIDENCE ${JSON.stringify({ check, run: RUN, ...obj })}`);
const rows = async (sql, args) => { const r = await q(sql, args); return Array.isArray(r) ? r : null; };

async function dbState(prefix = PREFIX) {
  const r = await rows(`select status, count(*)::int n from "VerticalBooking" where sub like $1 group by status`, [`${prefix}%`]);
  const t = await rows(`select count(*)::int n, count(distinct "holdRef")::int d from "VerticalBooking" where sub like $1`, [`${prefix}%`]);
  const dup = await rows(`select count(*)::int n from (select "startsAt","orgRef" from "VerticalBooking" where sub like $1 and status in ('HELD','CONFIRMED') group by 1,2 having count(*)>1) x`, [`${prefix}%`]);
  return { byStatus: r ? Object.fromEntries(r.map((x) => [x.status, x.n])) : null, total: t?.[0]?.n ?? null, distinctHoldRef: t?.[0]?.d ?? null, doubleBookedSlots: dup?.[0]?.n ?? null };
}
const rowStatus = async (ids) => { const r = await rows(`select id, status from "VerticalBooking" where id = any($1)`, [ids]); return r ? new Map(r.map((x) => [x.id, x.status])) : null; };

// ───────────────────────────── V1 ─────────────────────────────
async function v1() {
  const ledger = new Map(); // bookingId -> { sub, expect }
  let ops = 0, unexpected = 0, retries = 0; const unexpectedSample = {};
  const t0 = Date.now(); const lanes = [];
  const note = (what, r) => { unexpected++; const k = `${what}:${r.err ? 'net-' + r.err : r.status}:${r.json?.code ?? ''}`; unexpectedSample[k] = (unexpectedSample[k] ?? 0) + 1; };
  async function client(i) {
    const sub = subOf(i); const token = await tokenOf(sub); let cycle = 0; let cur = null; // cur = { id, state }
    while (ops < V1_OPS) {
      if (i === 0 && cycle % 20 === 0) await guard();
      const slot = slotAt(i + CLIENTS * (cycle % 20));
      if (!cur) { // first hold of the lane
        const r = await hold(token, `v1-${RUN}-${i}-${cycle}-a`, slot); ops++;
        if (r.status !== 201 || !r.json?.id) { note('hold', r); cycle++; continue; }
        ledger.set(r.json.id, { sub, expect: 'HELD' }); cur = { id: r.json.id };
      }
      let r = await confirm(token, cur.id); ops++;
      if (r.status === 200 && r.json?.status === 'CONFIRMED') ledger.get(cur.id).expect = 'CONFIRMED'; else { note('confirm', r); }
      if (ops >= V1_OPS) break;
      r = await release(token, cur.id); ops++;
      if (r.status === 200 && r.json?.status === 'RELEASED') ledger.get(cur.id).expect = 'RELEASED'; else note('release', r);
      if (ops >= V1_OPS) break;
      cycle++;
      const slot2 = slotAt(i + CLIENTS * (cycle % 20));
      r = await hold(token, `v1-${RUN}-${i}-${cycle}-b`, slot2); ops++; // re-hold (next slot of the lane; the previous slot is free again)
      if (r.status === 201 && r.json?.id) { ledger.set(r.json.id, { sub, expect: 'HELD' }); cur = { id: r.json.id }; } else { note('hold', r); cur = null; }
    }
    // end state of the lane: the last hold is confirmed and stays CONFIRMED (a deterministic end state)
    if (cur && ledger.get(cur.id)?.expect === 'HELD') { const r = await confirm(token, cur.id); if (r.status === 200 && r.json?.status === 'CONFIRMED') ledger.get(cur.id).expect = 'CONFIRMED'; else note('confirm', r); ops++; }
  }
  for (let i = 0; i < CLIENTS; i++) lanes.push(client(i));
  await Promise.all(lanes);
  const secs = (Date.now() - t0) / 1000;
  // invariants against the database
  const ids = [...ledger.keys()]; const st = await rowStatus(ids);
  let lost = 0, wrongState = 0;
  if (st) for (const [id, v] of ledger) { const s = st.get(id); if (!s) lost++; else if (s !== v.expect) wrongState++; }
  const db = await dbState();
  const extra = db.total !== null ? Math.max(0, db.total - ids.length) : null; // rows of this run that the ledger never saw (duplicates)
  const violations = { lost: st ? lost : -1, wrongState: st ? wrongState : -1, duplicatedRows: extra ?? -1, holdRefDuplicates: db.total !== null ? db.total - db.distinctHoldRef : -1, doubleBookedSlots: db.doubleBookedSlots ?? -1, unexpectedAnswers: unexpected };
  const v = verdict({ volumeOk: ops >= V1_OPS && CLIENTS >= 64 && V1_OPS >= 20000, violations });
  const stats = stat();
  out(`V1 ${v.v} clients=${CLIENTS} operations=${ops} target=${V1_OPS} seconds=${secs.toFixed(1)} ops_per_s=${(ops / secs).toFixed(1)} acked_bookings=${ids.length} rows_in_db=${db.total} by_status=${JSON.stringify(db.byStatus)}`);
  out(`V1 violations ${JSON.stringify(violations)}${v.why ? ' why=' + v.why : ''}`);
  for (const k of ['hold', 'confirm', 'release']) if (stats[k]) out(`V1 latency_ms ${k} ${JSON.stringify(stats[k])}`);
  out(`V1 status_codes ${JSON.stringify(Object.fromEntries(Object.entries(codes).filter(([k]) => /^(hold|confirm|release):/.test(k))))}`);
  if (Object.keys(unexpectedSample).length) out(`V1 unexpected ${JSON.stringify(unexpectedSample)}`);
  out(`V1 clone mirror_log_lines=${mirrorLines()} error_log_lines=${errLines().length} sample=${JSON.stringify([...new Set(errLines())].slice(0, 3))}`);
  evidence('v1', { verdict: v.v, clients: CLIENTS, operations: ops, target: V1_OPS, seconds: Math.round(secs), ackedBookings: ids.length, rowsInDb: db.total, violations, latencyMs: stats, retries });
  return v.v;
}

// ───────────────────────────── V2 ─────────────────────────────
async function v2() {
  const half = Math.floor(V2_RACES / 2); const workers = 32;
  const tenants = [0, 1, 2, 3].map((i) => `${PREFIX}t${i}`); const tt = await Promise.all(tenants.map(tokenOf));
  let diffRaces = 0, diffNoWinner = 0, diffManyWinners = 0, diffBadLoser = 0, sameRaces = 0, sameDiffId = 0, sameRowsWrong = 0, sameNon201 = 0;
  const sameKeys = []; const t0 = Date.now(); const loserCodes = {};
  async function worker(w) {
    const slotIdx = 1500 + w; // one slot lane per worker, never overlapping another worker or V1
    for (let n = 0; n < Math.ceil(half / workers); n++) {
      const i = w + n * workers; if (i >= half) break;
      // (A) four patients race for the same slot with different keys: exactly one winner
      const slot = slotAt(slotIdx);
      const rs = await Promise.all(tt.map((t, k) => hold(t, `v2a-${RUN}-${i}-${k}`, slot)));
      diffRaces++;
      const win = rs.filter((r) => r.status === 201); const lose = rs.filter((r) => r.status !== 201);
      if (win.length === 0) diffNoWinner++; else if (win.length > 1) diffManyWinners++;
      for (const l of lose) { const c = `${l.status}:${l.json?.code ?? l.err ?? ''}`; loserCodes[c] = (loserCodes[c] ?? 0) + 1; if (!(l.status === 409 && l.json?.code === 'SLOT_UNAVAILABLE')) diffBadLoser++; }
      for (const wn of win) { const k = rs.indexOf(wn); await release(tt[k], wn.json.id); }
      // (B) one patient, one key, a retry storm of 6 identical requests: the same booking id each time, one row
      const slotB = slotAt(slotIdx + 100); const key = `v2b-${RUN}-${i}`;
      const rb = await Promise.all([0, 1, 2, 3, 4, 5].map(() => hold(tt[0], key, slotB)));
      sameRaces++;
      const ids = new Set(rb.filter((r) => r.status === 201).map((r) => r.json?.id));
      if (rb.some((r) => r.status !== 201)) sameNon201++;
      if (ids.size !== 1) sameDiffId++;
      const hr = holdRefOf({ sub: tenants[0], providerId: PROVIDER_ID, serviceRef: SERVICE, startsAt: slotB.startsAt, key });
      const cnt = await rows(`select count(*)::int n from "VerticalBooking" where "holdRef" = $1`, [hr]);
      if (!cnt || cnt[0].n !== 1) sameRowsWrong++;
      if (ids.size === 1) { const id = [...ids][0]; if (sameKeys.length < 400) sameKeys.push({ key, slotB, id }); await release(tt[0], id); }
    }
  }
  await Promise.all(Array.from({ length: workers }, (_, w) => worker(w)));
  // replay: any recorded request, sent again, returns the same row
  let replayed = 0, replayDiff = 0;
  for (const s of sameKeys.slice(0, 200)) { const r = await hold(tt[0], s.key, s.slotB); replayed++; if (r.status !== 201 || r.json?.id !== s.id) replayDiff++; }
  const secs = (Date.now() - t0) / 1000; const collisions = diffRaces + sameRaces;
  const violations = { differentKeyNoWinner: diffNoWinner, differentKeyManyWinners: diffManyWinners, loserNotSlotUnavailable: diffBadLoser, sameKeyDifferentIds: sameDiffId, sameKeyNot201: sameNon201, sameKeyRowCountNotOne: sameRowsWrong, replayDifferentRow: replayDiff };
  const v = verdict({ volumeOk: collisions >= 2000 && V2_RACES >= 2000, violations });
  out(`V2 ${v.v} collisions=${collisions} different_key_races=${diffRaces} (4 concurrent each) same_key_storms=${sameRaces} (6 concurrent each) replays=${replayed} seconds=${secs.toFixed(1)}`);
  out(`V2 violations ${JSON.stringify(violations)}${v.why ? ' why=' + v.why : ''}`);
  out(`V2 loser_answers ${JSON.stringify(loserCodes)} latency_ms hold ${JSON.stringify(stat().hold)}`);
  evidence('v2', { verdict: v.v, collisions, differentKeyRaces: diffRaces, sameKeyStorms: sameRaces, replays: replayed, violations, seconds: Math.round(secs) });
  return v.v;
}

// ───────────────────────────── V11 ─────────────────────────────
async function v11() {
  const T = [0, 1, 2].map((i) => ({ sub: `${PREFIX}x${i}` })); for (const t of T) { t.token = await tokenOf(t.sub); t.ids = []; t.confirmed = []; }
  let setupFail = 0;
  await Promise.all(T.map(async (t, ti) => {
    for (let n = 0; n < V11_N; n++) {
      const r = await hold(t.token, `v11-${RUN}-${ti}-${n}`, slotAt(2000 + ti * 200 + (n % 190)));
      if (r.status !== 201) { // a lane of 190 slots: wait for the earlier booking of the slot to be released first
        const old = t.ids[n - 190]; if (old) { await release(t.token, old); const r2 = await hold(t.token, `v11-${RUN}-${ti}-${n}b`, slotAt(2000 + ti * 200 + (n % 190))); if (r2.status === 201) { t.ids.push(r2.json.id); continue; } }
        setupFail++; continue;
      }
      t.ids.push(r.json.id);
      if (n % 2 === 0) { const c = await confirm(t.token, r.json.id); if (c.status === 200) t.confirmed.push(r.json.id); }
    }
  }));
  const before = await rowStatus(T.flatMap((t) => t.ids));
  let checks = 0, crossWrite = 0, crossRead = 0, notTyped = 0; const answers = {};
  const S = Math.min(20, V11_N);
  for (const x of T) for (const y of T) {
    if (x === y) continue;
    for (const id of y.ids.slice(0, S)) {
      const c = await confirm(x.token, id); const rl = await release(x.token, id); checks += 2;
      for (const r of [c, rl]) { const a = `${r.status}:${r.json?.code ?? ''}`; answers[a] = (answers[a] ?? 0) + 1; if (!(r.status === 404 && r.json?.code === 'BOOKING_NOT_FOUND')) notTyped++; }
    }
  }
  const after = await rowStatus(T.flatMap((t) => t.ids));
  if (before && after) for (const [id, s] of before) if (after.get(id) !== s) crossWrite++;
  for (const x of T) { const l = await list(x.token); checks++; const items = l.json?.items ?? []; const mine = new Set(x.ids); crossRead += items.filter((b) => !mine.has(b.id)).length; if (l.status !== 200) notTyped++; }
  // authentication negatives: no token, a token of an untrusted key, a wrong audience, an expired token
  const bad = [
    ['no-token', undefined], ['untrusted-key', await mint(T[0].sub, { key: other.privateKey })], ['wrong-audience', await mint(T[0].sub, { aud: 'not-this-service' })], ['expired', await mint(T[0].sub, { exp: new Date(Date.now() - 3600_000) })],
  ];
  let authLeak = 0; const authAnswers = {};
  for (const [name, tk] of bad) { const r = await list(tk); checks++; authAnswers[name] = r.status; if (r.status !== 401) authLeak++; }
  const violations = { crossTenantWrites: crossWrite, crossTenantReads: crossRead, untypedCrossAnswers: notTyped, authLeaks: authLeak, setupFailures: setupFail };
  const v = verdict({ volumeOk: T.length >= 3 && checks >= 3 * 2 * S, violations });
  out(`V11 ${v.v} tenants=3 bookings_per_tenant=${V11_N} cross_checks=${checks} (pairs 6 x ${S} bookings x confirm and release, 3 lists, 4 auth negatives)`);
  out(`V11 violations ${JSON.stringify(violations)}${v.why ? ' why=' + v.why : ''} cross_answers=${JSON.stringify(answers)} auth_answers=${JSON.stringify(authAnswers)}`);
  evidence('v11', { verdict: v.v, tenants: 3, perTenant: V11_N, checks, violations, answers, authAnswers });
  return v.v;
}

// ───────────────────────────── V4 and V12 (host verbs) ─────────────────────────────
async function burst(token, n, tag, slotBase) { // n holds then confirms in parallel; returns the ledger of acked answers
  const hs = await Promise.all(Array.from({ length: n }, (_, k) => hold(token, `${tag}-${k}`, slotAt(slotBase + k))));
  return hs.map((r, k) => ({ k, id: r.json?.id, status: r.status, err: r.err }));
}
async function recoverCheck(token, tag, slotBase, maxS = 60) { // service answers again without a restart: a fresh hold succeeds within maxS seconds
  const t0 = Date.now();
  while ((Date.now() - t0) / 1000 < maxS) { const r = await hold(token, `${tag}-rec-${Date.now()}`, slotAt(slotBase)); if (r.status === 201) { await release(token, r.json.id); return (Date.now() - t0) / 1000; } await sleep(1000); }
  return null;
}
async function v4() {
  const sub = `${PREFIX}f0`; const token = await tokenOf(sub); const cases = [];
  const add = (n, name, v, detail) => { cases.push({ n, name, verdict: v, detail }); out(`V4 case ${n} ${name}: ${v} ${detail}`); };
  let slot = 2700;
  // case 1: provider killed during confirm
  { const N = 48; const hs = await burst(token, N, `f1-${RUN}`, slot); slot += N; const ok = hs.filter((h) => h.status === 201);
    const pend = ok.map((h) => confirm(token, h.id)); await sleep(15); child.kill('SIGKILL'); const res = await Promise.all(pend); await sleep(500);
    const acked = ok.filter((h, i) => res[i].status === 200 && res[i].json?.status === 'CONFIRMED'); const failed = res.filter((r) => r.status !== 200);
    startClone(); const rd = await ready(); const st = await rowStatus(ok.map((h) => h.id));
    const lostAcked = acked.filter((h) => st?.get(h.id) !== 'CONFIRMED').length; const odd = ok.filter((h) => !['HELD', 'CONFIRMED'].includes(st?.get(h.id))).length;
    const typed = failed.every((r) => r.err || [409, 404, 503, 502, 500].includes(r.status)); const untyped500 = failed.filter((r) => r.status === 500).length;
    const re = await Promise.all(ok.map((h) => confirm(token, h.id))); const reOk = re.filter((r) => [200, 404, 409].includes(r.status)).length;
    add(1, 'provider killed during confirm', rd.ok && lostAcked === 0 && odd === 0 ? 'PASS' : 'FAIL', `holds=${ok.length} acked_confirms=${acked.length} failed_in_flight=${failed.length} (net_error=${failed.filter((r) => r.err).length}, http_5xx=${untyped500}) acked_but_not_confirmed_in_db=${lostAcked} rows_in_other_state=${odd} restart_ready_s=${rd.s.toFixed(1)} retry_typed=${reOk}/${ok.length} (mock partner state is in-process: a confirm after the restart may answer 404/409 typed)`); }
  // case 3: database connections dropped (the database stays available)
  { const r0 = await hold(token, `f3-${RUN}-pre`, slotAt(slot++)); const t = await host('db-terminate', 'provider'); const r1 = await Promise.all(Array.from({ length: 16 }, (_, k) => hold(token, `f3-${RUN}-${k}`, slotAt(slot + k)))); slot += 16;
    const rec = await recoverCheck(token, `f3-${RUN}`, slot++); const okN = r1.filter((r) => r.status === 201).length;
    add(3, 'database connections dropped', t.ok && r0.status === 201 && rec !== null ? 'PASS' : 'FAIL', `terminated=${t.ok} holds_right_after=${okN}/16 errors=${JSON.stringify(Object.fromEntries(r1.filter((r) => r.status !== 201).map((r) => [r.status || r.err, 1])))} recovered_without_restart_s=${rec === null ? 'never' : rec.toFixed(1)}`); }
  // case 2: provider database unavailable mid-hold (new connections refused, existing ones terminated), then back
  { const blk = await host('db-block', 'provider'); const during = await Promise.all(Array.from({ length: 16 }, (_, k) => hold(token, `f2-${RUN}-${k}`, slotAt(slot + k), {}))); slot += 16;
    const typed = during.every((r) => r.err || r.status === 201 || r.status === 503 || r.json?.code === 'UNAVAILABLE'); const untypedCodes = [...new Set(during.filter((r) => !(r.err || r.status === 201 || r.status === 503 || r.json?.code === 'UNAVAILABLE')).map((r) => `${r.status}:${r.json?.code ?? ''}`))]; const empty = during.filter((r) => r.status === 200 && !r.json?.id).length;
    const ul = await host('db-unblock', 'provider'); const rec = await recoverCheck(token, `f2-${RUN}`, slot++, 90);
    const okN = during.filter((r) => r.status === 201).length;
    add(2, 'provider database unavailable mid-hold (ALLOW_CONNECTIONS off, not a process restart)', blk.ok && ul.ok && rec !== null && empty === 0 && typed ? 'PASS' : 'FAIL', `untyped_answers=${JSON.stringify(untypedCodes)} blocked=${blk.ok} unblocked=${ul.ok} holds_during=${okN}/16 typed_errors=${typed} empty_success=${empty} recovered_without_restart_s=${rec === null ? 'never' : rec.toFixed(1)} answers=${JSON.stringify(during.reduce((a, r) => { const k = `${r.status || r.err}:${r.json?.code ?? ''}`; a[k] = (a[k] ?? 0) + 1; return a; }, {}))}`); }
  // case 4 and 5: Marketplace stopped, and its database unavailable (the Provider keeps serving; the mirror is best effort)
  for (const [n, name, on, off] of [[4, 'Marketplace stopped', 'mp-stop', 'mp-start'], [5, 'Marketplace database unavailable', 'db-block', 'db-unblock']]) {
    const arg = n === 4 ? '' : 'platform'; outage = true; const a = await host(on, arg); const mlog0 = mirrorLines();
    const during = []; for (let k = 0; k < 24; k++) { const r = await hold(token, `f${n}-${RUN}-${k}`, slotAt(slot + k)); during.push(r); if (r.status === 201) { await confirm(token, r.json.id); } }
    slot += 24; const realP = await probe(env.P5_REAL_PROVIDER_URL); const cloneReady = await probe(BASE.replace('/api/v1', ''));
    const b = await host(off, arg, 180); outage = false; const t0 = Date.now(); let mrdy = 'n/a'; for (let i = 0; i < 90; i++) { mrdy = await probe(env.P5_REAL_MARKETPLACE_URL); if (mrdy === '200' || mrdy === 'n/a') break; await sleep(2000); }
    const okN = during.filter((r) => r.status === 201).length;
    add(n, name, a.ok && b.ok && okN === 24 && realP === '200' && mrdy === '200' ? 'PASS' : 'FAIL', `holds_while_down=${okN}/24 real_provider_ready=${realP} clone_ready_probe=${cloneReady} mirror_failure_log_lines_added=${mirrorLines() - mlog0} marketplace_ready_after=${mrdy} marketplace_back_s=${((Date.now() - t0) / 1000).toFixed(0)}`); }
  for (const [n, name, why] of [[6, 'duplicate VerticalBookingHeld', 'needs a synthetic signed partner registration row and webhook secret on TEST (events are idempotent on eventId and FIXTURE_TESTED in vertical-events.int.spec)'], [7, 'out-of-order VerticalBookingHoldResolved', 'same prerequisite as case 6 (final states never move back: FIXTURE_TESTED)'], [8, 'outbox relay stalled then recovered', 'relay lives in the real Provider and needs the outbox view of the logs-outbox document before and after; see the run record'], [9, 'owner port timeout is typed UNAVAILABLE, never an empty success', 'needs a signed Marketplace-side owner read; not driven from here']]) add(n, name, 'NOT_RUN', why);
  const pass = cases.filter((c) => c.verdict === 'PASS').length, fail = cases.filter((c) => c.verdict === 'FAIL').length, nr = cases.filter((c) => c.verdict === 'NOT_RUN').length;
  const rows_ = await dbState(`${PREFIX}f`);
  out(`V4 summary pass=${pass} fail=${fail} not_run=${nr} of 9; rows_of_this_check=${rows_.total} double_booked_slots=${rows_.doubleBookedSlots}`);
  evidence('v4', { verdict: fail ? 'FAIL' : nr ? 'PARTIAL' : 'PASS', pass, fail, notRun: nr, cases });
  return fail ? 'FAIL' : 'PARTIAL';
}

async function v12() {
  const sub = `${PREFIX}m0`; const token = await tokenOf(sub); const slotBase = 2650;
  const before = { provider: await probe(env.P5_REAL_PROVIDER_URL), marketplace: await probe(env.P5_REAL_MARKETPLACE_URL) };
  outage = true; const a = await host('mp-stop', '', 120); const t0 = Date.now(); const during = []; let n = 0;
  while ((Date.now() - t0) < 45_000) { const r = await hold(token, `v12-${RUN}-${n}`, slotAt(slotBase + (n % 40))); during.push(r); if (r.status === 201) { await confirm(token, r.json.id); await release(token, r.json.id); } n++; }
  const realDuring = { provider: await probe(env.P5_REAL_PROVIDER_URL), providerService: await probe(env.P5_REAL_PROVIDER_URL, '/api/v1/health/service'), marketplace: await probe(env.P5_REAL_MARKETPLACE_URL) };
  const b = await host('mp-start', '', 180); outage = false; const t1 = Date.now(); let m = 'n/a'; for (let i = 0; i < 90; i++) { m = await probe(env.P5_REAL_MARKETPLACE_URL); if (m === '200' || m === 'n/a') break; await sleep(2000); }
  const after = { provider: await probe(env.P5_REAL_PROVIDER_URL), marketplace: m };
  const okN = during.filter((r) => r.status === 201).length; const bad5 = during.filter((r) => r.status >= 500 || r.err).length;
  const violations = { holdsFailedWhileMarketplaceDown: during.length - okN, providerNotReadyDuringOutage: realDuring.provider === '200' ? 0 : 1, marketplaceNotRecovered: after.marketplace === '200' ? 0 : 1, providerNotReadyAfter: after.provider === '200' ? 0 : 1, hostActionFailed: a.ok && b.ok ? 0 : 1 };
  const v = verdict({ volumeOk: during.length >= 20, violations });
  out(`V12 ${v.v} outage_s=45 holds_during=${during.length} ok=${okN} http_5xx_or_net=${bad5} real_provider_ready_during=${realDuring.provider} real_provider_service_health=${realDuring.providerService} marketplace_during=${realDuring.marketplace} marketplace_ready_after=${after.marketplace} back_s=${((Date.now() - t1) / 1000).toFixed(0)} before=${JSON.stringify(before)}`);
  out(`V12 violations ${JSON.stringify(violations)}${v.why ? ' why=' + v.why : ''}; latency_ms hold ${JSON.stringify(summarize((lat.hold ?? []).slice(-during.length)))}`);
  out('V12 Business web smoke with the Marketplace stopped: NOT_RUN (the W510/W529 journey needs its own privileged TEST session)');
  evidence('v12', { verdict: v.v, holdsDuring: during.length, ok: okN, before, realDuring, after, violations, businessSmoke: 'NOT_RUN' });
  return v.v === 'PASS' ? 'PARTIAL' : 'FAIL';
}

// V8: the clone runs with a clock offset (SIMULATED). The shim moves Date for the clone only; the database clock and real elapsed time are untouched.
async function v8() {
  const sub = `${PREFIX}k0`; const token = await tokenOf(sub); const steps = [{ name: 'week-1', d: 7 }, { name: 'week-2', d: 14 }, { name: 'month-end', d: 31 }];
  const base = await hold(token, `v8-${RUN}-a`, slotAt(10)); const baseId = base.json?.id; const base2 = await hold(token, `v8-${RUN}-b`, slotAt(11));
  if (baseId) await confirm(token, baseId);
  const snap0 = await rowStatus([baseId, base2.json?.id].filter(Boolean));
  const res = []; let relErr = 0;
  for (const s of steps) {
    await stopClone(); clockOffsetMs = s.d * 86_400_000; startClone(); const rd = await ready();
    // the clone's clock is ahead, so the token carries simulated iat and exp
    const sim = await new jose.SignJWT({ name: 'Synthetic' }).setProtectedHeader({ alg: 'RS256', kid: 'p5' }).setIssuer(ISS).setAudience(AUD).setSubject(sub).setIssuedAt(Math.floor((Date.now() + clockOffsetMs) / 1000) - 5).setExpirationTime(Math.floor((Date.now() + clockOffsetMs) / 1000) + 3600).sign(kp.privateKey);
    const l = await call('v8-list', 'GET', '/me/care/bookings', { token: sim });
    const readers = {}; // the ops readers of the table (onboarding KPIs, customer success, reliability) need a privileged step-up session, which is human-only: they are NOT driven here
    const errs = errLines().filter((e) => /VerticalBooking|does not exist/i.test(e)); relErr += errs.length;
    res.push({ step: s.name, simulatedDays: s.d, ready: rd.ok, listStatus: l.status, listCode: l.json?.code ?? null, items: l.json?.items?.length ?? null, readerStatuses: readers, relationErrors: errs.length });
    if (l.status !== 200) out(`V8 diag step=${s.name} status=${l.status} code=${String(l.json?.code ?? l.json?.error ?? 'n/a').slice(0, 60)} clone_log_tail=${JSON.stringify(childLog.slice(-3).map((x) => x.slice(0, 160)))}`);
    out(`V8 step ${s.name} SIMULATED +${s.d} days: ready=${rd.ok} list=${l.status} items=${l.json?.items?.length ?? 'n/a'} readers=NOT_RUN(privileged step-up) relation_errors=${errs.length}`);
  }
  const snap1 = await rowStatus([baseId, base2.json?.id].filter(Boolean));
  const expiredNow = base2.json?.id ? snap1?.get(base2.json.id) : null;
  await stopClone(); clockOffsetMs = 0; startClone(); await ready();
  const ok = res.every((r) => r.ready && (r.listStatus === 200 || (r.listStatus === 401 && r.listCode === 'STALE_TIMESTAMP'))) && relErr === 0 && snap1?.get(baseId) === 'CONFIRMED';
  out(`V8 ${ok ? 'PARTIAL' : 'FAIL'} SIMULATED clock (offsets 7, 14 and 31 days, labelled SIMULATED, never equal to elapsed time): confirmed booking stays CONFIRMED=${snap1?.get(baseId) === 'CONFIRMED'} unconfirmed hold row is ${expiredNow} (lazy expiry only runs on a successful read; a list under the shifted clock is refused by the signed peer call with 401 STALE_TIMESTAMP, the peer replay window, so expiry was NOT exercised) relation_errors=${relErr}; jobs and report workers of the section 2 inventory: only the lazy expiry exists in the Provider, the Marketplace readers (care-hub, customer-success windows) run in the Marketplace and are NOT_RUN here`);
  evidence('v8', { verdict: ok ? 'PARTIAL' : 'FAIL', simulated: true, steps: res, relationErrors: relErr, heldAfter: expiredNow, before: snap0 ? Object.fromEntries(snap0) && 'captured' : null });
  return ok ? 'PARTIAL' : 'FAIL';
}

// ───────────────────────────── main ─────────────────────────────
out(`P5-IVG driver run=${RUN} checks=${CHECKS.join(',')} clients=${CLIENTS} v1_ops=${V1_OPS} v2_races=${V2_RACES} rate_cap=${RATE}/s load_pause_above=${LOAD_MAX} node=${process.version} simulated_label_for_v8=SIMULATED`);
const results = {};
let code = 0;
try {
  startClone(); const rd = await ready();
  out(`clone ready=${rd.ok} after_s=${rd.s.toFixed(1)}${rd.ok ? '' : ' why=' + rd.why}`);
  if (!rd.ok) { out(`clone log tail ${JSON.stringify(childLog.slice(-4).map((l) => l.replace(/\u001b\[[0-9;]*m/g, '').slice(0, 140)))}`); throw new Error('clone-not-ready'); }
  const pr = await call('probe', 'GET', '/me/care/providers?product=PHYSIO', { token: await tokenOf(`${PREFIX}probe`), paced: false });
  out(`preflight providers_route=${pr.status}${pr.json?.code ? ' code=' + pr.json.code : ''}${pr.json?.key ? ' key=' + pr.json.key : ''} (200 means the booking gate is open for this tenant)`);
  if (pr.status !== 200) throw new Error('booking-gate-closed');
  if (env.P5_DRY === '1') { out('dry run: clone started and the booking route answers; nothing driven'); }
  else for (const c of CHECKS) {
    const fn = { v1, v2, v4, v8, v11, v12 }[c]; if (!fn) { out(`refused: unknown check ${c}`); continue; }
    await guard(); results[c] = await fn(); out(`check ${c} verdict=${results[c]} elapsed_s=${((Date.now() - T0) / 1000).toFixed(0)}`);
  }
} catch (e) { out(`driver stopped: ${String(e?.message || e).slice(0, 160)}`); code = 3; }
finally {
  await stopClone(); idp.close(); await pool.end().catch(() => undefined);
  const sum = Object.entries(results).map(([k, v]) => `${k}=${v}`).join(' ');
  out(`SUMMARY ${sum || 'none'} total_s=${((Date.now() - T0) / 1000).toFixed(0)}`);
  if (Object.values(results).includes('FAIL')) code = code || 1;
}
process.exit(code);
}

import { pathToFileURL } from 'node:url';
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await run();
