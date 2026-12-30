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
// Strict input layer: every row has a schema (exact types, required keys, no unknown or prototype keys, canonical fixed-point strings);
// a missing or non-conforming field makes the row UNVERIFIED, never EQUIVALENT. A secret-looking key, a prototype key or nesting deeper than 32 anywhere is refused (exit 2).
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

const MAX_STR = 512;
const MAX_ITEMS = 1000;
const MAX_DEPTH = 32;
const PROTO_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
// A key is secret-bearing when its normalized name (lowercase, separators removed) ENDS in a credential word, so `authToken`, `api_key`,
// `clientSecret`, `credentials` are refused while legitimate identifiers such as `clinic.credential_alerts` are not. The keys of the
// Q7 `flags` map are flag identifiers (validated by the Q7 key pattern, boolean values only) and are exempt from the key check.
const SECRET_KEY = /(secret|secretkey|passw|password|passwd|passphrase|pwd|token|accesskey|apikey|privatekey|credentials?|authorization|bearer)$/;
const FLAGS_PATH = '$.rows.Q7.flags';
// Secret-shaped VALUES: AWS access key ids, PEM private key headers, JWTs, GitHub tokens.
const SECRET_VALUE = /AKIA[0-9A-Z]{16}|ASIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY-----|\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{4,}|\bgh[pousr]_[A-Za-z0-9]{30,}/;
// Characters never allowed in a compared string: control, format (zero-width, bidi, soft hyphen, BOM), line/paragraph separators,
// private-use, unassigned, surrogates, and variation selectors / invisible fillers.
const FORBIDDEN = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Co}\p{Cn}\p{Cs}\u034f\u115f\u1160\u17b4\u17b5\u180b-\u180f\u3164\uffa0\ufe00-\ufe0f]/u;

// ONE canonicalizer for every compared string. Returns the canonical form, or null when the value cannot be canonicalized with certainty.
// Steps: string only, 1..max length; percent-decode at most once (malformed or residual % rejected); NFKC; reject forbidden characters
// (checked before and after normalisation); trim; non-empty. Strict fields additionally require value === canonical (a fixed point), so
// padded, fullwidth, percent-encoded, zero-width and bidi variants are refused instead of silently repaired.
export function canonStr(v, max = MAX_STR) {
  if (typeof v !== 'string' || v.length === 0 || v.length > max) return null;
  if (FORBIDDEN.test(v)) return null;
  let s = v;
  if (s.includes('%')) {
    if (/%(?![0-9a-fA-F]{2})/.test(s)) return null;
    try { s = s.replace(/(%[0-9a-fA-F]{2})+/g, (m) => decodeURIComponent(m)); } catch { return null; }
    if (s.includes('%')) return null;
  }
  s = s.normalize('NFKC');
  if (FORBIDDEN.test(s)) return null;
  s = s.trim();
  return s.length > 0 ? s : null;
}
// Lenient host canonicalizer (kept as defence in depth for the pilot-host and self-comparison checks): drops scheme, userinfo, port,
// path; percent-decodes once; NFKC; lowercase; strips one trailing dot; requires plain ASCII LDH labels and a non-numeric last label.
export function canonicalHost(v) {
  if (typeof v !== 'string') return null;
  let s = v.trim();
  if (!s || s.length > 2048 || /[\\\s\u0000-\u001f\u007f]/.test(s)) return null;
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

// ---------------------------------------------------------------- the strict input layer (used by every row)
// A spec is (value, path) => string[] of problems; an empty list means the value is acceptable. Rules for every spec:
// exact JS type; strings are canonical fixed points (see canonStr); integers are safe integers in range; objects have no unknown keys,
// no prototype keys, and every required key present; arrays are non-empty and bounded. Anything else is a problem, so the row is UNVERIFIED.
const bad = (path, why) => [`${path} ${why}`];
const S = {
  text: ({ re, max = MAX_STR, lower = false } = {}) => (v, p) => {
    if (typeof v !== 'string') return bad(p, 'must be a string');
    if (canonStr(v, max) !== v) return bad(p, 'is empty, padded, too long, or holds non-canonical, control, zero-width, bidi or percent-encoded characters');
    if (lower && v !== v.toLowerCase()) return bad(p, 'must be lowercase');
    if (re && !re.test(v)) return bad(p, 'has an unexpected format');
    return [];
  },
  hex: (n) => (v, p) => (typeof v === 'string' && new RegExp(`^[0-9a-f]{${n}}$`).test(v) ? [] : bad(p, `must be ${n} lowercase hex characters`)),
  digest: () => (v, p) => (typeof v === 'string' && /^sha256:[0-9a-f]{64}$/.test(v) ? [] : bad(p, 'must be sha256:<64 lowercase hex>')),
  host: () => (v, p) => (typeof v === 'string' && canonStr(v, 253) === v && canonicalHost(v) === v ? [] : bad(p, 'must be a bare canonical lowercase ASCII host (no scheme, port, path, userinfo, case or encoding variants)')),
  int: ({ min = 0, max = 1e9 } = {}) => (v, p) => (Number.isSafeInteger(v) && !Object.is(v, -0) && v >= min && v <= max ? [] : bad(p, `must be an integer in ${min}..${max}`)),
  bool: () => (v, p) => (typeof v === 'boolean' ? [] : bad(p, 'must be a boolean')),
  lit: (x) => (v, p) => (v === x ? [] : bad(p, `must be exactly ${JSON.stringify(x)}`)),
  arr: (item, { max = MAX_ITEMS } = {}) => (v, p) => {
    if (!Array.isArray(v)) return bad(p, 'must be an array');
    if (v.length === 0 || v.length > max) return bad(p, `must hold 1..${max} items`);
    for (let i = 0; i < v.length; i++) if (!(i in v)) return bad(p, `has a hole at index ${i} (sparse array)`);
    return v.flatMap((x, i) => item(x, `${p}[${i}]`));
  },
  // map: keys of a given shape (or an allow-list), values of one spec, optional required keys.
  map: ({ key, allowed, required = [], value, max = MAX_ITEMS }) => (v, p) => {
    if (!isObj(v)) return bad(p, 'must be an object');
    const keys = Object.keys(v);
    if (keys.length === 0 || keys.length > max) return bad(p, `must hold 1..${max} entries`);
    const probs = [];
    for (const k of keys) {
      if (PROTO_KEYS.has(k)) { probs.push(`${p} has a prototype key`); continue; }
      if (allowed ? !allowed.includes(k) : !(canonStr(k, 128) === k && key.test(k))) { probs.push(`${p} has a key outside the allow-list or format: ${JSON.stringify(k.slice(0, 40))}`); continue; }
      probs.push(...value(v[k], `${p}.${k}`));
    }
    for (const r of required) if (!has(v, r)) probs.push(`${p}.${r} missing`);
    return probs;
  },
  obj: (fields) => (v, p) => {
    if (!isObj(v)) return bad(p, 'must be an object');
    const probs = [];
    for (const k of Object.keys(v)) if (PROTO_KEYS.has(k) || !has(fields, k)) probs.push(`${p} has unknown or prototype key ${JSON.stringify(k.slice(0, 40))}`);
    for (const k of Object.keys(fields)) probs.push(...(has(v, k) ? fields[k](v[k], `${p}.${k}`) : [`${p}.${k} missing`]));
    return probs;
  },
  oneOf: (...specs) => (v, p) => { const all = specs.map((s) => s(v, p)); return all.some((r) => r.length === 0) ? [] : all[0]; },
};
const ident = (extra = {}) => S.text({ re: /^[a-z0-9][a-z0-9._-]*$/, lower: true, max: 128, ...extra });
const upperId = () => S.text({ re: /^[A-Z][A-Z0-9_]*$/, max: 128 });

const SCHEMA = {
  Q1: S.obj({ host: S.host(), sha: S.hex(40) }),
  Q2: S.obj({ imageDigest: S.digest() }),
  Q3: S.obj({ handler: S.text({ re: /^[A-Za-z0-9_./$-]+$/, max: 256 }), codeSha256: S.text({ re: /^[A-Za-z0-9+/]+=*$/, max: 128 }), runtime: ident() }),
  Q4: S.obj({
    seedVariables: S.map({ allowed: Q4_ALLOWED_KEYS, required: ['MODE'], value: S.text({ re: /^[a-z0-9][a-z0-9_.,:-]*$/, lower: true, max: 256 }) }),
    appRunnerKeys: S.arr(S.text({ re: /^[A-Za-z][A-Za-z0-9_]*$/, max: 128 })),
  }),
  Q5: S.obj({ heads: S.arr(ident()), pendingMigrations: S.int() }),
  Q6: S.obj({
    trustShape: S.oneOf(ident(), S.map({ key: /^[a-z][a-zA-Z0-9_.-]*$/, value: S.oneOf(ident(), S.bool(), S.int()), max: 64 })),
    dbRoleCount: S.int(), reviewerExists: S.bool(), applicantStatus: upperId(), pendingSynthetic: S.int(), pendingTotal: S.int(),
  }),
  Q7: S.obj({ flags: S.map({ key: /^[a-z][a-z0-9._-]*$/, value: S.bool(), max: 5000 }), launchLockedUnchanged: S.bool() }),
  Q8: S.obj({ engine: ident(), engineVersion: S.text({ re: /^[0-9a-z][0-9a-z._-]*$/, lower: true, max: 64 }), instanceClass: ident(), natGateways: S.int(), cloudfrontOrigins: S.arr(S.host(), { max: 200 }) }),
  Q9: S.obj({ pilotHits: S.int(), mode: ident() }),
  Q10: S.obj({
    reviewer: ident({ re: /^[a-z0-9][a-z0-9._-]*$/ }), builders: S.arr(ident({ re: /^[a-z0-9][a-z0-9._-]*$/ }), { max: 200 }), coordinatorDecision: upperId(),
    outputSha256: S.obj(Object.fromEntries(ROW_IDS.slice(0, 9).map((k) => [k, S.hex(64)]))),
  }),
};
Object.freeze(SCHEMA);

// Iterative scan of one input file (no recursion, so a deep value cannot throw): depth cap, prototype keys, secret-looking keys.
function scanFile(root) {
  const stack = [[root, '$', 0]]; let nodes = 0;
  while (stack.length) {
    const [v, path, depth] = stack.pop();
    if (typeof v === 'string') { if (SECRET_VALUE.test(v)) return { secret: `${path} (secret-shaped value)` }; continue; }
    if (v === null || typeof v !== 'object') continue;
    if (depth > MAX_DEPTH) return { tooDeep: path };
    if (++nodes > 2_000_000) return { tooDeep: 'node limit' };
    if (Array.isArray(v)) { for (let i = 0; i < v.length; i++) { if (!(i in v)) return { sparse: `${path}[${i}]` }; stack.push([v[i], `${path}[${i}]`, depth + 1]); } continue; }
    for (const k of Object.keys(v)) {
      if (PROTO_KEYS.has(k)) return { proto: `${path}.${k}` };
      if (path !== FLAGS_PATH && SECRET_KEY.test(k.normalize('NFKC').toLowerCase().replace(/[\s_.\-]/g, ''))) return { secret: `${path}.${k}` };
      stack.push([v[k], `${path}.${k}`, depth + 1]);
    }
  }
  return {};
}

// ---------------------------------------------------------------- input validation (file level, exit 2)
export function validateSide(side, label) {
  const errs = [];
  if (!isObj(side)) return [`${label}: input must be a JSON object`];
  const scan = scanFile(side);
  if (scan.tooDeep) return [`${label}: nesting deeper than ${MAX_DEPTH} (${scan.tooDeep})`];
  if (scan.sparse) return [`${label}: sparse array (hole at ${scan.sparse})`];
  if (scan.proto) return [`${label}: prototype key refused (${scan.proto})`];
  if (scan.secret) errs.push(`${label}: key looks like a secret (${scan.secret}); recorded output must be non-secret`);
  for (const k of Object.keys(side)) if (!['schemaVersion', 'environment', 'rows'].includes(k)) errs.push(`${label}: unknown top-level key ${JSON.stringify(k.slice(0, 40))}`);
  if (side.schemaVersion !== 1) errs.push(`${label}: schemaVersion must be 1`);
  if (!['TEST', 'DEMO'].includes(side.environment)) errs.push(`${label}: environment must be TEST or DEMO`);
  if (!isObj(side.rows)) errs.push(`${label}: rows must be an object`);
  else for (const k of Object.keys(side.rows)) if (!ROW_IDS.includes(k)) errs.push(`${label}: unknown row ${JSON.stringify(k.slice(0, 40))}`);
  return errs;
}

// ---------------------------------------------------------------- per-row comparison
// shape(row) = the strict schema above (problems => UNVERIFIED); compare(t, d) runs only on schema-valid rows (differences => NOT_EQUIVALENT).
const short = (x) => { const s = JSON.stringify(x) ?? 'undefined'; return s.length > 80 ? `${s.slice(0, 77)}...` : s; };
const fieldEq = (fields) => (t, d) => fields.filter((f) => !same(t[f], d[f])).map((f) => `${f}: TEST=${short(t[f])} DEMO=${short(d[f])}`);
const shapeOf = (id) => (r) => SCHEMA[id](r, id);

const RULES = {
  Q1: { // build-id.json
    shape: shapeOf('Q1'),
    // Different hosts are required (the same host on both sides is one environment compared against itself), and neither may be the pilot host.
    compare: (t, d) => [
      ...(t.host === d.host ? [`host: TEST and DEMO name the same host ${short(t.host)} (self-comparison)`] : []),
      ...[['TEST', t], ['DEMO', d]].filter(([, r]) => r.host === PILOT_HOST || r.host.endsWith(`.${PILOT_HOST}`)).map(([s]) => `${s} host is the pilot host`),
      ...fieldEq(['sha'])(t, d)],
  },
  Q2: { shape: shapeOf('Q2'), compare: fieldEq(['imageDigest']) }, // image identifier and ECR digest
  Q3: { shape: shapeOf('Q3'), compare: fieldEq(['handler', 'codeSha256', 'runtime']) }, // seed function configuration
  Q4: { // non-secret config keys only; MODE is required and must be exactly mock (cross-checked against Q9)
    shape: shapeOf('Q4'),
    compare: (t, d) => {
      const diffs = [];
      const tk = Object.keys(t.seedVariables).sort(); const dk = Object.keys(d.seedVariables).sort();
      if (!same(tk, dk)) diffs.push(`seedVariables keys: TEST=${tk.join(',')} DEMO=${dk.join(',')}`);
      for (const k of tk) if (dk.includes(k) && !same(t.seedVariables[k], d.seedVariables[k])) diffs.push(`${k}: TEST=${short(t.seedVariables[k])} DEMO=${short(d.seedVariables[k])}`);
      if (!same([...t.appRunnerKeys].sort(), [...d.appRunnerKeys].sort())) diffs.push('appRunnerKeys differ');
      for (const [s, r] of [['TEST', t], ['DEMO', d]]) if (r.seedVariables.MODE !== 'mock') diffs.push(`${s} seedVariables.MODE is ${short(r.seedVariables.MODE)}, expected mock`);
      return diffs;
    },
  },
  Q5: { // migration heads
    shape: shapeOf('Q5'),
    compare: (t, d) => {
      const diffs = fieldEq(['heads'])(t, d);
      for (const [s, r] of [['TEST', t], ['DEMO', d]]) if (r.pendingMigrations !== 0) diffs.push(`${s} has ${r.pendingMigrations} pending migration(s)`);
      return diffs;
    },
  },
  Q6: { // identities
    shape: shapeOf('Q6'),
    compare: (t, d) => {
      const diffs = fieldEq(['trustShape', 'dbRoleCount', 'reviewerExists', 'applicantStatus', 'pendingSynthetic', 'pendingTotal'])(t, d);
      for (const [s, r] of [['TEST', t], ['DEMO', d]]) if (r.dbRoleCount !== 4) diffs.push(`${s} dbRoleCount ${r.dbRoleCount}, expected 4`);
      return diffs;
    },
  },
  Q7: { // flags
    shape: shapeOf('Q7'),
    compare: (t, d) => {
      const diffs = fieldEq(['flags'])(t, d);
      for (const [s, r] of [['TEST', t], ['DEMO', d]]) if (r.launchLockedUnchanged !== true) diffs.push(`${s} LAUNCH_LOCKED or MFA-gated flags changed`);
      return diffs;
    },
  },
  Q8: { // infrastructure
    shape: shapeOf('Q8'),
    compare: (t, d) => {
      const diffs = fieldEq(['engine', 'engineVersion', 'instanceClass'])(t, d);
      for (const [s, r] of [['TEST', t], ['DEMO', d]]) {
        if (r.natGateways !== 0) diffs.push(`${s} has ${r.natGateways} NAT gateway(s)`);
        if (r.cloudfrontOrigins.some((h) => h === PILOT_HOST || h.endsWith(`.${PILOT_HOST}`))) diffs.push(`${s} origin is the pilot host`);
      }
      return diffs;
    },
  },
  Q9: { // boundary
    shape: shapeOf('Q9'),
    compare: (t, d) => [['TEST', t], ['DEMO', d]].flatMap(([s, r]) => [...(r.pilotHits !== 0 ? [`${s} pilotHits ${r.pilotHits}, expected 0`] : []), ...(r.mode !== 'mock' ? [`${s} mode ${r.mode}, expected mock`] : [])]),
  },
  Q10: { // governance register row
    shape: shapeOf('Q10'),
    compare: (t, d) => {
      const diffs = [];
      if (t.reviewer !== d.reviewer) diffs.push(`reviewer: TEST=${t.reviewer} DEMO=${d.reviewer}`);
      for (const [s, r] of [['TEST', t], ['DEMO', d]]) {
        if (r.builders.includes(r.reviewer)) diffs.push(`${s} reviewer ${r.reviewer} also built or operated a side (not independent)`);
        if (r.coordinatorDecision !== 'RECORDED') diffs.push(`${s} coordinatorDecision is ${r.coordinatorDecision}, expected RECORDED`);
      }
      return diffs;
    },
  },
};

const bounded = (r) => { if (r === undefined) return null; const j = JSON.stringify(r) ?? ''; return j.length > 4000 ? { omitted: `evidence larger than 4000 characters (${j.length})` } : r; };
export function evaluateRow(id, testRow, demoRow) {
  const out = { id, verdict: UNVERIFIED, reasons: [], evidence: { TEST: bounded(testRow), DEMO: bounded(demoRow) } };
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
    const q4 = isObj(side.rows.Q4) && isObj(side.rows.Q4.seedVariables) ? side.rows.Q4.seedVariables.MODE : undefined; const q9 = isObj(side.rows.Q9) ? side.rows.Q9.mode : undefined;
    if (q4 !== undefined && q9 !== undefined && q4 !== q9) {
      const m = `${s} Q4 MODE ${short(q4)} differs from Q9 mode ${short(q9)}`;
      flag('Q4', m); flag('Q9', m);
    }
    const hashes = side.rows.Q10?.outputSha256;
    if (isObj(hashes)) for (const k of ROW_IDS.slice(0, 9)) {
      if (isObj(side.rows[k]) && typeof hashes[k] === 'string' && /^[0-9a-f]{64}$/.test(hashes[k]) && hashes[k] !== rowDigest(side.rows[k])) flag('Q10', `${s} outputSha256.${k} does not match the ${s} ${k} row evidence`);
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
