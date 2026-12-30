#!/usr/bin/env node
// S04 / C12 designated-TEST vs Demo equivalence verdicts (runsheet `_docs/separation/S04_C12_TEST_ENV_EQUIVALENCE_RUNSHEET_2026-12-31.md`
// section 2, rows Q1 to Q10). FIXTURE_TESTED only; nothing is VERIFIED and no criterion is marked MET here.
//
// Offline and deterministic: inputs are two JSON files of RECORDED read-only command output (one per side). No network, no AWS,
// no process spawn, nothing written; the report goes to stdout. Fail closed: a row with no input on either side is UNVERIFIED,
// never EQUIVALENT; the overall verdict is EQUIVALENT only when all 10 rows are EQUIVALENT. A DIFF is recorded, never explained away.
//
// Input file shape (per side):
//   { "schemaVersion": 1, "environment": "TEST" | "DEMO", "rows": { "Q1": { ...fields of that row... }, ... "Q10": {...} } }
// Any key that looks like a secret (secret, password, token, access key, private key) anywhere in the file is refused (exit 2).
//
// Usage: node test-env-equivalence.mjs --test test.json --demo demo.json [--json]
// Exit: 0 EQUIVALENT, 1 NOT_EQUIVALENT or UNVERIFIED, 2 INVALID_INPUT.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

export const TOOL_VERSION = 'test-env-equivalence/0.1.0';
export const ROW_IDS = Object.freeze(['Q1', 'Q2', 'Q3', 'Q4', 'Q5', 'Q6', 'Q7', 'Q8', 'Q9', 'Q10']);
export const EQUIVALENT = 'EQUIVALENT';
export const NOT_EQUIVALENT = 'NOT_EQUIVALENT';
export const UNVERIFIED = 'UNVERIFIED';
export const PILOT_HOST = 'clinics.test.kiorly.com';
export const Q4_ALLOWED_KEYS = Object.freeze(['SEED_TARGET_ENV', 'SEED_ALLOWED_OPERATIONS', 'DEMO_SEED_ALLOWED', 'MODE', 'KIORLY_ENV', 'ENV_TAG']);

const HEX40 = /^[0-9a-f]{40}$/;
const HEX64 = /^[0-9a-f]{64}$/;
const DIGEST = /^sha256:[0-9a-f]{64}$/;
const SECRET_KEY = /secret|passw(or)?d|token|access[-_]?key|private[-_]?key|credential/i;
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isStr = (v) => typeof v === 'string' && v.trim().length > 0;
const norm = (v) => String(v).trim().toLowerCase();
// Strict canonical host: returns the canonical LDH host string, or null when the value cannot be parsed with certainty (callers fail closed).
// Steps: string only; trim; reject backslash and control/whitespace; drop scheme or scheme-relative prefix; cut at path/query/fragment;
// drop userinfo; drop a numeric port; percent-decode exactly once (malformed or residual % rejected); NFKC; lowercase;
// strip one trailing dot; reject anything not plain ASCII LDH labels; reject numeric-looking (IPv4 decimal/hex) hosts.
export function canonicalHost(v) {
  if (typeof v !== 'string') return null;
  let s = v.trim();
  if (!s || /[\\\s\u0000-\u001f\u007f]/.test(s)) return null;
  s = s.replace(/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//, '').replace(/^\/\//, '').replace(/[/?#].*$/, '');
  s = s.replace(/^.*@/, '').replace(/:\d*$/, '');
  if (/%(?![0-9a-fA-F]{2})/.test(s)) return null;
  try { s = s.replace(/(%[0-9a-fA-F]{2})+/g, (m) => decodeURIComponent(m)); } catch { return null; }
  if (s.includes('%')) return null;
  s = s.normalize('NFKC').toLowerCase().replace(/\.$/, '');
  if (!s || s.length > 253 || !/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*$/.test(s)) return null;
  const last = s.split('.').pop();
  if (/^\d+$/.test(last) || /^0x/.test(last)) return null;
  return s;
}
const same = (a, b) => JSON.stringify(canon(a)) === JSON.stringify(canon(b));
function canon(v) {
  if (Array.isArray(v)) return v.map(canon);
  if (isObj(v)) return Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])]));
  return v;
}

// sha256 of the canonical (sorted-key) JSON of a row: the binding Q10 outputSha256 must carry for the same side's row.
export const rowDigest = (row) => createHash('sha256').update(JSON.stringify(canon(row))).digest('hex');

function findSecretKey(v, path = '$') {
  if (Array.isArray(v)) { for (let i = 0; i < v.length; i++) { const r = findSecretKey(v[i], `${path}[${i}]`); if (r) return r; } return null; }
  if (isObj(v)) {
    for (const k of Object.keys(v)) {
      if (SECRET_KEY.test(k)) return `${path}.${k}`;
      const r = findSecretKey(v[k], `${path}.${k}`); if (r) return r;
    }
  }
  return null;
}

// ---------------------------------------------------------------- input validation (file level, exit 2)
export function validateSide(side, label) {
  const errs = [];
  if (!isObj(side)) return [`${label}: input must be a JSON object`];
  if (side.schemaVersion !== 1) errs.push(`${label}: schemaVersion must be 1`);
  if (!['TEST', 'DEMO'].includes(side.environment)) errs.push(`${label}: environment must be TEST or DEMO`);
  if (!isObj(side.rows)) errs.push(`${label}: rows must be an object`);
  else for (const k of Object.keys(side.rows)) if (!ROW_IDS.includes(k)) errs.push(`${label}: unknown row ${k}`);
  const leak = findSecretKey(side);
  if (leak) errs.push(`${label}: key looks like a secret (${leak}); recorded output must be non-secret`);
  return errs;
}

// ---------------------------------------------------------------- per-row comparison
// Each rule: shape(row) -> string[] problems (UNVERIFIED), compare(t, d) -> string[] differences (NOT_EQUIVALENT).
const fieldEq = (fields) => (t, d) => fields.filter((f) => !same(t[f], d[f])).map((f) => `${f}: TEST=${JSON.stringify(t[f])} DEMO=${JSON.stringify(d[f])}`);
const need = (row, checks) => checks.filter(([f, ok]) => !ok(row[f])).map(([f]) => `${f} missing or malformed`);
const isArrStr = (a) => Array.isArray(a) && a.length > 0 && a.every(isStr);

const RULES = {
  Q1: { // build-id.json
    shape: (r) => need(r, [['host', (v) => canonicalHost(v) !== null], ['sha', (v) => HEX40.test(v ?? '')]]),
    // The two sides must be different hosts: the same host on both sides is one environment compared against itself.
    compare: (t, d) => [...(canonicalHost(t.host) === canonicalHost(d.host) ? [`host: TEST and DEMO name the same host ${JSON.stringify(t.host)} (self-comparison)`] : []), ...fieldEq(['sha'])(t, d)],
  },
  Q2: { // image identifier and ECR digest
    shape: (r) => need(r, [['imageDigest', (v) => DIGEST.test(v ?? '')]]),
    compare: fieldEq(['imageDigest']),
  },
  Q3: { // seed function configuration
    shape: (r) => need(r, [['handler', isStr], ['codeSha256', isStr], ['runtime', isStr]]),
    compare: fieldEq(['handler', 'codeSha256', 'runtime']),
  },
  Q4: { // non-secret config keys only
    shape: (r) => {
      const p = need(r, [['seedVariables', (v) => isObj(v) && Object.keys(v).length > 0], ['appRunnerKeys', isArrStr]]);
      if (p.length) return p;
      if ('MODE' in r.seedVariables && !isStr(r.seedVariables.MODE)) return ['seedVariables.MODE must be a non-empty string'];
      const bad = Object.keys(r.seedVariables).filter((k) => !Q4_ALLOWED_KEYS.includes(k));
      return bad.length ? [`seedVariables holds keys outside the allow-list: ${bad.join(',')}`] : [];
    },
    compare: (t, d) => {
      const diffs = [];
      const tk = Object.keys(t.seedVariables).sort(); const dk = Object.keys(d.seedVariables).sort();
      if (!same(tk, dk)) diffs.push(`seedVariables keys: TEST=${tk.join(',')} DEMO=${dk.join(',')}`);
      for (const k of tk) if (dk.includes(k) && !same(t.seedVariables[k], d.seedVariables[k])) diffs.push(`${k}: TEST=${JSON.stringify(t.seedVariables[k])} DEMO=${JSON.stringify(d.seedVariables[k])}`);
      if (!same([...t.appRunnerKeys].sort(), [...d.appRunnerKeys].sort())) diffs.push('appRunnerKeys differ');
      return diffs;
    },
  },
  Q5: { // migration heads
    shape: (r) => need(r, [['heads', isArrStr], ['pendingMigrations', (v) => Number.isInteger(v) && v >= 0]]),
    compare: (t, d) => {
      const diffs = fieldEq(['heads'])(t, d);
      for (const [s, r] of [['TEST', t], ['DEMO', d]]) if (r.pendingMigrations !== 0) diffs.push(`${s} has ${r.pendingMigrations} pending migration(s)`);
      return diffs;
    },
  },
  Q6: { // identities
    shape: (r) => need(r, [['trustShape', (v) => (isObj(v) && Object.keys(v).length > 0) || isStr(v)], ['dbRoleCount', Number.isInteger], ['reviewerExists', (v) => typeof v === 'boolean'],
      ['applicantStatus', isStr], ['pendingSynthetic', Number.isInteger], ['pendingTotal', Number.isInteger]]),
    compare: (t, d) => {
      const diffs = fieldEq(['trustShape', 'dbRoleCount', 'reviewerExists', 'applicantStatus', 'pendingSynthetic', 'pendingTotal'])(t, d);
      for (const [s, r] of [['TEST', t], ['DEMO', d]]) if (r.dbRoleCount !== 4) diffs.push(`${s} dbRoleCount ${r.dbRoleCount}, expected 4`);
      return diffs;
    },
  },
  Q7: { // flags
    shape: (r) => need(r, [['flags', (v) => isObj(v) && Object.keys(v).length > 0], ['launchLockedUnchanged', (v) => typeof v === 'boolean']]),
    compare: (t, d) => {
      const diffs = fieldEq(['flags'])(t, d);
      for (const [s, r] of [['TEST', t], ['DEMO', d]]) if (r.launchLockedUnchanged !== true) diffs.push(`${s} LAUNCH_LOCKED or MFA-gated flags changed`);
      return diffs;
    },
  },
  Q8: { // infrastructure
    shape: (r) => need(r, [['engine', isStr], ['engineVersion', isStr], ['instanceClass', isStr], ['natGateways', (v) => Number.isInteger(v) && v >= 0], ['cloudfrontOrigins', (v) => isArrStr(v) && v.every((o) => canonicalHost(o) !== null)]]),
    compare: (t, d) => {
      const diffs = fieldEq(['engine', 'engineVersion', 'instanceClass'])(t, d);
      for (const [s, r] of [['TEST', t], ['DEMO', d]]) {
        if (r.natGateways !== 0) diffs.push(`${s} has ${r.natGateways} NAT gateway(s)`);
        if (r.cloudfrontOrigins.some((o) => { const h = canonicalHost(o); return h === PILOT_HOST || h.endsWith(`.${PILOT_HOST}`); })) diffs.push(`${s} origin is the pilot host`);
      }
      return diffs;
    },
  },
  Q9: { // boundary
    shape: (r) => need(r, [['pilotHits', (v) => Number.isInteger(v) && v >= 0], ['mode', isStr]]),
    compare: (t, d) => {
      const diffs = [];
      for (const [s, r] of [['TEST', t], ['DEMO', d]]) {
        if (r.pilotHits !== 0) diffs.push(`${s} pilotHits ${r.pilotHits}, expected 0`);
        if (r.mode !== 'mock') diffs.push(`${s} mode ${r.mode}, expected mock`);
      }
      return diffs;
    },
  },
  Q10: { // governance register row
    shape: (r) => {
      const p = need(r, [['reviewer', isStr], ['builders', isArrStr], ['coordinatorDecision', isStr],
        ['outputSha256', (v) => isObj(v) && ROW_IDS.slice(0, 9).every((k) => HEX64.test(v[k] ?? ''))]]);
      return p;
    },
    compare: (t, d) => {
      const diffs = [];
      if (norm(t.reviewer) !== norm(d.reviewer)) diffs.push(`reviewer: TEST=${t.reviewer} DEMO=${d.reviewer}`);
      for (const [s, r] of [['TEST', t], ['DEMO', d]]) {
        if (r.builders.some((b) => norm(b) === norm(r.reviewer))) diffs.push(`${s} reviewer ${r.reviewer} also built or operated a side (not independent)`);
        if (r.coordinatorDecision !== 'RECORDED') diffs.push(`${s} coordinatorDecision is ${r.coordinatorDecision}, expected RECORDED`);
      }
      return diffs;
    },
  },
};

export function evaluateRow(id, testRow, demoRow) {
  const out = { id, verdict: UNVERIFIED, reasons: [], evidence: { TEST: testRow ?? null, DEMO: demoRow ?? null } };
  if (testRow === undefined) out.reasons.push('no TEST input');
  if (demoRow === undefined) out.reasons.push('no DEMO input');
  if (out.reasons.length) return out;
  const rule = RULES[id];
  for (const [s, r] of [['TEST', testRow], ['DEMO', demoRow]]) {
    if (!isObj(r)) { out.reasons.push(`${s} row is not an object`); continue; }
    for (const p of rule.shape(r)) out.reasons.push(`${s}: ${p}`);
  }
  if (out.reasons.length) return out;
  const diffs = rule.compare(testRow, demoRow);
  if (diffs.length) { out.verdict = NOT_EQUIVALENT; out.reasons = diffs; return out; }
  out.verdict = EQUIVALENT;
  return out;
}

// Cross-row checks per side: Q4 MODE must equal Q9 mode; Q10 outputSha256 must equal the digest of that side's own Q1..Q9 rows.
function crossChecks(rows, testSide, demoSide) {
  const flag = (id, reason) => { const r = rows.find((x) => x.id === id); if (r.verdict === EQUIVALENT) { r.verdict = NOT_EQUIVALENT; r.reasons = []; } if (r.verdict === NOT_EQUIVALENT) r.reasons.push(reason); };
  for (const [s, side] of [['TEST', testSide], ['DEMO', demoSide]]) {
    const q4 = side.rows.Q4?.seedVariables?.MODE; const q9 = side.rows.Q9?.mode;
    if (q4 !== undefined && q9 !== undefined && isStr(q4) && isStr(q9) && norm(q4) !== norm(q9)) {
      const m = `${s} Q4 MODE ${JSON.stringify(q4)} differs from Q9 mode ${JSON.stringify(q9)}`;
      flag('Q4', m); flag('Q9', m);
    }
    const hashes = side.rows.Q10?.outputSha256;
    if (isObj(hashes)) for (const k of ROW_IDS.slice(0, 9)) {
      if (isObj(side.rows[k]) && HEX64.test(hashes[k] ?? '') && hashes[k] !== rowDigest(side.rows[k])) flag('Q10', `${s} outputSha256.${k} does not match the ${s} ${k} row evidence`);
    }
  }
}

export function evaluate(testSide, demoSide) {
  const errs = [...validateSide(testSide, 'test'), ...validateSide(demoSide, 'demo')];
  if (errs.length === 0) {
    if (testSide.environment !== 'TEST') errs.push('test input must declare environment TEST');
    if (demoSide.environment !== 'DEMO') errs.push('demo input must declare environment DEMO');
  }
  if (errs.length) return { tool: TOOL_VERSION, verdict: 'INVALID_INPUT', errors: errs, rows: [] };
  const rows = ROW_IDS.map((id) => evaluateRow(id, testSide.rows[id], demoSide.rows[id]));
  crossChecks(rows, testSide, demoSide);
  const verdict = rows.some((r) => r.verdict === NOT_EQUIVALENT) ? NOT_EQUIVALENT
    : rows.every((r) => r.verdict === EQUIVALENT) ? EQUIVALENT : UNVERIFIED;
  return { tool: TOOL_VERSION, verdict, errors: [], rows };
}

// ---------------------------------------------------------------- CLI
function readJson(p, label) {
  try { return JSON.parse(readFileSync(p, 'utf8')); } catch (e) { throw new Error(`${label}: cannot read or parse ${p} (${e.code ?? 'JSON'})`); }
}
export function main(argv) {
  const get = (f) => { const i = argv.indexOf(f); return i >= 0 ? argv[i + 1] : undefined; };
  const testPath = get('--test'); const demoPath = get('--demo');
  if (!testPath || !demoPath) { console.error('usage: test-env-equivalence.mjs --test test.json --demo demo.json [--json]'); return 2; }
  let report;
  try { report = evaluate(readJson(testPath, 'test'), readJson(demoPath, 'demo')); } catch (e) { console.error(e.message); return 2; }
  if (argv.includes('--json')) console.log(JSON.stringify(report, null, 2));
  else {
    console.log(`${report.tool}: ${report.verdict}`);
    for (const e of report.errors) console.log(`  ERROR ${e}`);
    for (const r of report.rows) console.log(`  ${r.id.padEnd(4)} ${r.verdict}${r.reasons.length ? `: ${r.reasons.join('; ')}` : ''}`);
  }
  return report.verdict === EQUIVALENT ? 0 : report.verdict === 'INVALID_INPUT' ? 2 : 1;
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) process.exitCode = main(process.argv.slice(2));
