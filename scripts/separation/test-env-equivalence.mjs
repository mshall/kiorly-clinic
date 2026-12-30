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
// Strict ALLOWLIST schema (no denylist, no secret scanning): every field of every row has an explicit type and a tight pattern (booleans,
// canonical bounded integers, lowercase hex of fixed length, sha256 digests, canonical hosts, narrow identifier regexes with no long
// unbroken alphanumeric run, enums by literal). A value that does not satisfy its field pattern makes the row UNVERIFIED; an unknown key (any
// spelling, lookalike or prototype key) is rejected because it is not in the schema. Order of work: (1) snapshot(): ONE read of the input
// into a plain deep copy (JSON-shaped; accessors, holes, extra properties, symbols, prototype keys and non-plain objects refused), so a
// stateful Proxy or getter cannot change between check and use; (2) validate and compare the snapshot only; (3) every printed or --json
// value is re-built from the validated canonical fields (pick), never from the raw input.
// OUTPUT INVARIANT (root cause of seven review rounds): NO input-derived free text ever reaches any output (stdout, stderr, --json, errors).
// Every printed value is exactly one of: (1) a number or boolean, (2) an element of a FIXED vocabulary defined in this file (row ids, schema
// field names, enum labels, reason codes), or (3) a short keyed digest tag `h:<12 hex>` (HMAC-SHA256 under a per-process random key, so a tag
// cannot be brute-forced offline and is comparable only inside one run). Identity-like inputs (host, handler, reviewer, heads, appRunnerKeys,
// image digests, SHAs) are compared by exact match inside the process and reported only as MATCH / MISMATCH / UNKNOWN per static dimension;
// their evidence is a tag. A JSON.parse error message and any file path are never printed. Enforced by `test-env-equivalence.leak.test.mjs`.
//
// Freshness (runsheet: no calendar wait; this is an evidence-AGE check, not an observation period): every row of each side carries
// `capturedAt` (UTC, `YYYY-MM-DDTHH:MM:SS[.mmm]Z`). A missing, future or older-than-max-age timestamp makes the row NOT_EQUIVALENT; the two
// sides must also have been captured within the max age of each other. Max age default 24 h (DEFAULT_MAX_AGE_HOURS): one capture session by
// the independent reviewer fits in a working day and no recorded dimension (flags, heads, image, config) is expected to stay equal beyond it
// without recapture. `--max-age-hours N` can only LOWER it (N <= 24, MAX_AGE_HOURS_LIMIT; larger is exit 2 / clamped to 24 in the API). `capturedAt` is part of the
// Q10-bound row digest, so re-stamping a recording breaks Q10. `--now` needs `--test-only-clock-not-evidence`: such a run reports `clockOverridden: true`, never
// `demoTreatedAsTest`, and exits 3 (never 0) when otherwise EQUIVALENT; the API treats any clock more than 5 minutes from the real clock the same way.
// Completeness (fail closed): Q7 `flags` must hold EVERY flag of the inventory (`_docs/flags/FLAG_INVENTORY.json`), Q4 `seedVariables` all six Q4_ALLOWED_KEYS.
//
// Contract label: every report carries the label `demo_is_not_test`. The Demo stack is never treated as TEST (`demoTreatedAsTest` true)
// unless the overall verdict is EQUIVALENT, i.e. all 10 dimensions are independently evidenced, fresh and equal to the designated TEST side.
//
// Usage: node test-env-equivalence.mjs --test test.json --demo demo.json [--json] [--max-age-hours N<=24] [--now ISO --test-only-clock-not-evidence]
// Exit (EXIT): 0 EQUIVALENT, 1 NOT_EQUIVALENT or UNVERIFIED, 2 INVALID_INPUT (unreadable, not JSON, BOM, duplicate key, schema, bad flag), 3 EQUIVALENT under an overridden clock (test only, not evidence).
// A synthetic example input pair: `test-env-equivalence.example.mjs`.
import { readFileSync } from 'node:fs';
import { createHash, createHmac, randomBytes } from 'node:crypto';
import { pathToFileURL } from 'node:url';

// Flag names are a CLOSED set: the committed inventory (`_docs/flags/FLAG_INVENTORY.json`). Unreadable or missing => empty set => every flag key is rejected (fail closed).
function loadFlagNames() {
  try { return JSON.parse(readFileSync(new URL('../../_docs/flags/FLAG_INVENTORY.json', import.meta.url), 'utf8')).rows.map((r) => r.key).filter((k) => typeof k === 'string' && /^[a-z][a-z0-9._-]{0,63}$/.test(k)); } catch { return []; }
}
export const FLAG_NAMES = Object.freeze(loadFlagNames());

export const TOOL_VERSION = 'test-env-equivalence/0.3.0';
export const CAPTURED_AT_KEY = 'capturedAt';
export const DEFAULT_MAX_AGE_HOURS = 24;
// Policy number: the evidence max age can only be LOWERED from 24 h, never raised. Freshness is a measurable criterion (evidence age), not a calendar wait
// (pre-launch evidence gates, GLOBAL_AGENT_OPERATING_POLICY section 15): one independent-reviewer capture session fits in a working day and flags, heads,
// image and config are not assumed to stay equal beyond it without a fresh read. A larger bound would let a recording be argued fresh.
export const MAX_AGE_HOURS_LIMIT = 24;
export const TEST_CLOCK_FLAG = '--test-only-clock-not-evidence';
export const DEMO_LABEL = 'demo_is_not_test';
export const EXIT = Object.freeze({ EQUIVALENT: 0, NOT_EQUIVALENT: 1, UNVERIFIED: 1, INVALID_INPUT: 2, CLOCK_OVERRIDDEN: 3 }); // 3: verdict EQUIVALENT under an overridden clock (a test run, never evidence)
const CLOCK_SKEW_MS = 5 * 60 * 1000; // a capture timestamp this far ahead of the verifier clock is tolerated; further ahead is EVIDENCE_FROM_FUTURE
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
// ---------------------------------------------------------------- snapshot (single read, plain deep copy)
const STRUCT_KEYS = new Set(['schemaVersion', 'environment', 'rows', ...ROW_IDS]); // the only key names a diagnostic path may print
const pseg = (k, i) => (STRUCT_KEYS.has(k) ? k : `#${i}`);
class Refuse extends Error { constructor(code, path) { super(code); this.code = code; this.path = path; } }
const MAX_RAW = 1_000_000;
function snap(v, path, depth, st) {
  if (typeof v === 'string') { if (v.length > MAX_RAW) throw new Refuse('STRING_TOO_LONG', path); return v; }
  if (v === null || typeof v === 'boolean' || typeof v === 'number') return v;
  if (typeof v !== 'object') throw new Refuse('NOT_JSON_VALUE', path);
  if (depth > MAX_DEPTH) throw new Refuse('DEPTH_EXCEEDED', path);
  if (++st.nodes > 1_000_000) throw new Refuse('NODE_LIMIT', '$');
  const proto = Object.getPrototypeOf(v); const keys = Reflect.ownKeys(v);
  if (Array.isArray(v)) {
    if (proto !== Array.prototype) throw new Refuse('NOT_PLAIN_ARRAY', path);
    const len = v.length;
    if (!Number.isSafeInteger(len) || len < 0 || len > MAX_RAW) throw new Refuse('NOT_PLAIN_ARRAY', path);
    if (keys.length !== len + 1) throw new Refuse(keys.length < len + 1 ? 'SPARSE_ARRAY' : 'NOT_PLAIN_ARRAY', path);
    const out = [];
    for (let i = 0; i < len; i++) {
      const d = Object.getOwnPropertyDescriptor(v, String(i));
      if (!d) throw new Refuse('SPARSE_ARRAY', path);
      if (!('value' in d) || !d.enumerable) throw new Refuse('NOT_PLAIN_ARRAY', path);
      out.push(snap(d.value, `${path}[${i}]`, depth + 1, st));
    }
    return out;
  }
  if (proto !== Object.prototype && proto !== null) throw new Refuse('NOT_PLAIN_OBJECT', path);
  const out = {};
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    if (typeof k !== 'string') throw new Refuse('NOT_PLAIN_OBJECT', path);
    if (PROTO_KEYS.has(k)) throw new Refuse('PROTO_KEY', `${path}.${pseg(k, i)}`);
    const d = Object.getOwnPropertyDescriptor(v, k);
    if (!d || !('value' in d) || !d.enumerable) throw new Refuse('NOT_PLAIN_OBJECT', `${path}.${pseg(k, i)}`);
    out[k] = snap(d.value, `${path}.${pseg(k, i)}`, depth + 1, st);
  }
  return out;
}
// The one entry point to hostile input. Returns a plain deep copy or throws Refuse (code and sanitized path only).
export function snapshot(root) { return snap(root, '$', 0, { nodes: 0 }); }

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
// The digest covers the WHOLE row as recorded, `capturedAt` included, so re-stamping a recording invalidates Q10 (review 184/185 D2 iii).
export const rowDigest = (row) => createHash('sha256').update(JSON.stringify(canon(row))).digest('hex');

// ---------------------------------------------------------------- fixed output vocabulary and digest tags
// The ONLY strings that may appear in an evidence value: members of this set (enum labels, fixed words) or a tag.
const TAG_KEY = randomBytes(32); // per process: tags are comparable inside one run and cannot be brute-forced offline
export const tag = (x) => `h:${createHmac('sha256', TAG_KEY).update(JSON.stringify(canon(x)) ?? 'undefined').digest('hex').slice(0, 12)}`;
export const EVIDENCE_VOCAB = new Set(['mock', 'live', 'sandbox', 'true', 'false', 'demo', 'test', 'TEST', 'DEMO']);

// ---------------------------------------------------------------- the allowlist schema (used by every row)
// A spec is a function (value, path) => string[] of problems (empty = acceptable) with a .pick(value) that RE-BUILDS the canonical value from
// the validated fields only. Rules: exact JS type; strings are canonical fixed points matching a tight pattern; integers are safe, canonical
// and in range; objects have no unknown keys, no prototype keys and every required key present; arrays are non-empty and bounded.
const KNOWN_KEYS = new Set([...STRUCT_KEYS, ...Q4_ALLOWED_KEYS]); // names that may appear in a diagnostic path (grown with schema field names)
const seg = (k, i) => (KNOWN_KEYS.has(k) ? k : `#${i}`);
const bad = (path, why) => [`${path} ${why}`];
const sp = (chk, pick = (v) => v) => Object.assign(chk, { pick });
const RUN = /[A-Za-z0-9]{25,}/; // no identifier-like field may hold a long unbroken alphanumeric run (a 40-letter secret cannot be one)
const S = {
  text: ({ re, max = 64, lower = false, run = true }) => sp((v, p) => {
    if (typeof v !== 'string') return bad(p, 'must be a string');
    // Defence in depth: every `re` in SCHEMA is a tight ASCII pattern that already rejects anything non-canonical, so this fixed-point check is unreachable
    // through the public schema (mutant M17 survives by design; re-justified, not killed).
    if (canonStr(v, max) !== v) return bad(p, 'is empty, padded, too long, or holds non-canonical, control, zero-width, bidi or percent-encoded characters');
    if (lower && v !== v.toLowerCase()) return bad(p, 'must be lowercase');
    if (!re.test(v)) return bad(p, 'has an unexpected format');
    if (run && RUN.test(v)) return bad(p, 'holds a long unbroken alphanumeric run');
    return [];
  }),
  hex: (n) => sp((v, p) => (typeof v === 'string' && new RegExp(`^[0-9a-f]{${n}}$`).test(v) ? [] : bad(p, `must be ${n} lowercase hex characters`))),
  digest: () => sp((v, p) => (typeof v === 'string' && /^sha256:[0-9a-f]{64}$/.test(v) ? [] : bad(p, 'must be sha256:<64 lowercase hex>'))),
  enm: (...vals) => { vals.forEach((x) => EVIDENCE_VOCAB.add(x)); return sp((v, p) => (typeof v === 'string' && vals.includes(v) ? [] : bad(p, 'must be one of the allowed values'))); },
  b64sha: () => sp((v, p) => (typeof v === 'string' && /^[A-Za-z0-9+/]{43}=$/.test(v) ? [] : bad(p, 'must be a 44-character base64 sha256'))),
  host: () => sp((v, p) => (typeof v === 'string' && canonStr(v, 253) === v && canonicalHost(v) === v && !RUN.test(v) ? [] : bad(p, 'must be a bare canonical lowercase ASCII host (no scheme, port, path, userinfo, case or encoding variants, no long unbroken run)'))),
  int: ({ min = 0, max = 1e9 } = {}) => sp((v, p) => (Number.isSafeInteger(v) && !Object.is(v, -0) && v >= min && v <= max ? [] : bad(p, `must be an integer in ${min}..${max}`))),
  bool: () => sp((v, p) => (typeof v === 'boolean' ? [] : bad(p, 'must be a boolean'))),
  arr: (item, { max = MAX_ITEMS } = {}) => sp((v, p) => {
    if (!Array.isArray(v)) return bad(p, 'must be an array');
    if (v.length === 0 || v.length > max) return bad(p, `must hold 1..${max} items`);
    for (let i = 0; i < v.length; i++) if (!(i in v)) return bad(p, `has a hole at index ${i} (sparse array)`);
    return v.flatMap((x, i) => item(x, `${p}[${i}]`));
  }, (v) => v.map((x) => item.pick(x))),
  // map: keys of a given shape (or an allow-list), values of one spec, optional required keys.
  map: ({ key, allowed, allowedSet, required = [], value, max = MAX_ITEMS }) => sp((v, p) => {
    if (!isObj(v)) return bad(p, 'must be an object');
    const keys = Object.keys(v);
    if (keys.length === 0 || keys.length > max) return bad(p, `must hold 1..${max} entries`);
    const probs = [];
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i]; const sp2 = `${p}.${seg(k, i)}`;
      if (PROTO_KEYS.has(k)) { probs.push(`${p} has a prototype key`); continue; }
      if (allowedSet ? !allowedSet.has(k) : allowed ? !allowed.includes(k) : !(canonStr(k, 64) === k && key.test(k) && !RUN.test(k))) { probs.push(`${sp2} is a key outside the allow-list or format`); continue; }
      probs.push(...value(v[k], sp2));
    }
    const missing = required.filter((r) => !has(v, r)).length;
    if (missing > 0) probs.push(`${p} is missing ${missing} required key(s)`); // a count only: complete sets are mandatory (fail closed)
    return probs;
  }, (v) => Object.fromEntries(Object.keys(v).map((k) => [k, value.pick(v[k])]))),
  obj: (fields) => {
    for (const k of Object.keys(fields)) KNOWN_KEYS.add(k);
    return sp((v, p) => {
      if (!isObj(v)) return bad(p, 'must be an object');
      const probs = [];
      Object.keys(v).forEach((k, i) => { if (PROTO_KEYS.has(k) || !has(fields, k)) probs.push(`${p}.#${i} is an unknown or prototype key`); });
      for (const k of Object.keys(fields)) probs.push(...(has(v, k) ? fields[k](v[k], `${p}.${k}`) : [`${p}.${k} missing`]));
      return probs;
    }, (v) => Object.fromEntries(Object.keys(fields).map((k) => [k, fields[k].pick(v[k])])));
  },
};

const APPLICANT_STATUSES = ['PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED', 'WITHDRAWN', 'EXPIRED', 'DRAFT', 'SUBMITTED', 'UNDER_REVIEW'];
// Q6 trustShape: STRICT closed schema, every key REQUIRED, typed values, unknown keys rejected, so a recorded trust policy can never hide a
// widened statement by omitting a key. Key list derived from the repo's role trust policy sources (CODE-READ):
//   infra/tofu/live/staging/frankfurt/agent-roles/main.tf `data.aws_iam_policy_document.trust`: ONE statement, effect Allow, action sts:AssumeRole,
//     ONE named AWS principal, ONE StringLike condition on sts:RoleSessionName;
//   infra/tofu/modules/aws/agent-access/main.tf: GitHub OIDC (sts:AssumeRoleWithWebIdentity + sts:TagSession, Federated principal, aud + sub
//     conditions) and human statements (session name + aws:RequestTag/agent conditions).
// The IAM document is summarised by the independent reviewer into exactly these fields (the raw policy text is never an input).
export const TRUST_SHAPE_KEYS = Object.freeze(['statementCount', 'effect', 'action', 'principalType', 'principalCount', 'wildcardPrincipal', 'conditionCount', 'sessionNameConstrained', 'mfaRequired']);
const TRUST_SHAPE = () => S.obj({
  statementCount: S.int({ min: 1, max: 8 }), effect: S.enm('allow', 'deny'), action: S.enm('sts:AssumeRole', 'sts:AssumeRoleWithWebIdentity', 'sts:AssumeRoleWithSAML'),
  principalType: S.enm('aws', 'federated', 'service'), principalCount: S.int({ min: 1, max: 16 }), wildcardPrincipal: S.bool(), conditionCount: S.int({ min: 0, max: 16 }),
  sessionNameConstrained: S.bool(), mfaRequired: S.bool(),
});
const FLAG_SET = new Set(FLAG_NAMES);
export const SCHEMA = Object.freeze({
  Q1: S.obj({ host: S.host(), sha: S.hex(40) }),
  Q2: S.obj({ imageDigest: S.digest() }),
  Q3: S.obj({ handler: S.text({ re: /^[a-z0-9_-]{1,32}(\/[a-z0-9_-]{1,32}){0,3}\.[A-Za-z_][A-Za-z0-9_]{0,31}$/, max: 64 }), codeSha256: S.b64sha(), runtime: S.text({ re: /^(nodejs[0-9]{2}\.x|python3\.[0-9]{1,2}|java[0-9]{2}|dotnet[0-9]{1,2}|ruby3\.[0-9]|provided(\.al20[0-9]{2})?)$/, lower: true, max: 24 }) }),
  Q4: S.obj({
    seedVariables: S.map({ allowed: Q4_ALLOWED_KEYS, required: Q4_ALLOWED_KEYS, value: S.text({ re: /^[a-z0-9][a-z0-9_.,:-]{0,63}$/, lower: true, max: 64 }) }),
    appRunnerKeys: S.arr(S.text({ re: /^[A-Z][A-Z0-9]{0,23}(_[A-Z0-9]{1,24}){1,8}$/, max: 64 })), // environment variable NAMES: upper case with at least one underscore
  }),
  Q5: S.obj({ heads: S.arr(S.text({ re: /^[0-9]{8,14}_[a-z0-9_]{1,80}$/, lower: true, max: 96 })), pendingMigrations: S.int() }),
  Q6: S.obj({
    trustShape: TRUST_SHAPE(),
    dbRoleCount: S.int(), reviewerExists: S.bool(), applicantStatus: S.enm(...APPLICANT_STATUSES), pendingSynthetic: S.int(), pendingTotal: S.int(),
  }),
  Q7: S.obj({ flags: S.map({ allowedSet: FLAG_SET, required: FLAG_NAMES, value: S.bool(), max: 5000 }), launchLockedUnchanged: S.bool() }),
  Q8: S.obj({
    engine: S.enm('postgres', 'aurora-postgresql'), engineVersion: S.text({ re: /^[0-9]{1,3}(\.[0-9]{1,3}){0,2}$/, max: 16 }),
    instanceClass: S.text({ re: /^db\.[a-z0-9]{2,8}\.[a-z0-9]{3,12}$/, lower: true, max: 32 }), natGateways: S.int(), cloudfrontOrigins: S.arr(S.host(), { max: 200 }),
  }),
  Q9: S.obj({ pilotHits: S.int(), mode: S.enm('mock', 'live', 'sandbox') }),
  Q10: S.obj({
    reviewer: S.text({ re: /^[a-z][a-z0-9-]{1,47}$/, lower: true, max: 48 }), builders: S.arr(S.text({ re: /^[a-z][a-z0-9-]{1,47}$/, lower: true, max: 48 }), { max: 200 }), coordinatorDecision: S.enm('RECORDED', 'PENDING', 'DECLINED'),
    outputSha256: S.obj(Object.fromEntries(ROW_IDS.slice(0, 9).map((k) => [k, S.hex(64)]))),
  }),
});
// The field names the schema declares for each row (the evaluator may read nothing else; a test scans the source against this list).
export const SCHEMA_FIELDS = Object.freeze(Object.fromEntries(Object.entries({
  Q1: ['host', 'sha'], Q2: ['imageDigest'], Q3: ['handler', 'codeSha256', 'runtime'], Q4: ['seedVariables', 'appRunnerKeys'], Q5: ['heads', 'pendingMigrations'],
  Q6: ['trustShape', 'dbRoleCount', 'reviewerExists', 'applicantStatus', 'pendingSynthetic', 'pendingTotal'], Q7: ['flags', 'launchLockedUnchanged'],
  Q8: ['engine', 'engineVersion', 'instanceClass', 'natGateways', 'cloudfrontOrigins'], Q9: ['pilotHits', 'mode'], Q10: ['reviewer', 'builders', 'coordinatorDecision', 'outputSha256'],
}).map(([k, v]) => [k, Object.freeze(v)])));

// ---------------------------------------------------------------- input preparation (file level, exit 2)
// prepareSide: snapshot first (single read), then structural checks on the COPY. Returns { errs, side } (side is the plain copy or null).
export function prepareSide(raw, label) {
  let side;
  try { side = snapshot(raw); } catch (e) { return { errs: [e instanceof Refuse ? `${label}: ${e.code} at ${e.path}` : `${label}: INTERNAL_ERROR at $`], side: null }; }
  const errs = [];
  if (!isObj(side)) return { errs: [`${label}: input must be a JSON object`], side: null };
  Object.keys(side).forEach((k, i) => { if (!['schemaVersion', 'environment', 'rows'].includes(k)) errs.push(`${label}: unknown top-level key at position ${i}`); });
  if (side.schemaVersion !== 1) errs.push(`${label}: schemaVersion must be 1`);
  if (!['TEST', 'DEMO'].includes(side.environment)) errs.push(`${label}: environment must be TEST or DEMO`);
  if (!isObj(side.rows)) errs.push(`${label}: rows must be an object`);
  else Object.keys(side.rows).forEach((k, i) => { if (!ROW_IDS.includes(k)) errs.push(`${label}: unknown row at position ${i}`); });
  return { errs, side };
}

// ---------------------------------------------------------------- static output vocabulary (keys) and evidence builder
// Keys that may appear in evidence: schema field names, row ids, Q4 variable names, flag-inventory names, the two digest-summary keys.
export const STATIC_KEYS = new Set([...KNOWN_KEYS, ...TRUST_SHAPE_KEYS, ...FLAG_NAMES, ...ROW_IDS, 'count', 'tag', 'TEST', 'DEMO']);
// Evidence is built from the validated, re-built canonical row ONLY, and holds numbers, booleans, vocabulary labels and tags.
export function evidence(v) {
  if (v === null || typeof v === 'boolean' || typeof v === 'number') return v;
  if (typeof v === 'string') return EVIDENCE_VOCAB.has(v) ? v : tag(v);
  if (Array.isArray(v)) return { count: v.length, tag: tag(v) };
  const keys = Object.keys(v);
  if (keys.length > 200) return { count: keys.length, tag: tag(v) };
  return Object.fromEntries(keys.map((k, i) => [STATIC_KEYS.has(k) ? k : `#${i}`, evidence(v[k])]));
}

// ---------------------------------------------------------------- per-row comparison
// RULES.compare runs only on schema-valid, re-built (picked) rows and returns REASON CODES built from static field names: `<field>: MISMATCH`
// or a fixed phrase. Values are compared by exact canonical equality inside the process and are never part of a reason.
const fieldEq = (fields) => (t, d) => fields.filter((f) => !same(t[f], d[f])).map((f) => `${f}: MISMATCH`);
const shapeOf = (id) => (r) => SCHEMA[id](r, id);
const isPilot = (h) => h === PILOT_HOST || h.endsWith(`.${PILOT_HOST}`);

const RULES = {
  Q1: { // build-id.json
    shape: shapeOf('Q1'),
    // Different hosts are required (the same host on both sides is one environment compared against itself), and neither may be the pilot host.
    compare: (t, d) => [
      ...(t.host === d.host ? ['host: SELF_COMPARISON'] : []),
      ...[['TEST', t], ['DEMO', d]].filter(([, r]) => isPilot(r.host)).map(([s]) => `${s} host: PILOT_HOST`),
      ...fieldEq(['sha'])(t, d)],
  },
  Q2: { shape: shapeOf('Q2'), compare: fieldEq(['imageDigest']) }, // image identifier and ECR digest
  Q3: { shape: shapeOf('Q3'), compare: fieldEq(['handler', 'codeSha256', 'runtime']) }, // seed function configuration
  Q4: { // non-secret config keys only; MODE is required and must be exactly mock (cross-checked against Q9)
    shape: shapeOf('Q4'),
    compare: (t, d) => {
      const diffs = [];
      const tk = Object.keys(t.seedVariables).sort(); const dk = Object.keys(d.seedVariables).sort();
      if (!same(tk, dk)) diffs.push('seedVariables keys: MISMATCH');
      for (const k of tk) if (dk.includes(k) && !same(t.seedVariables[k], d.seedVariables[k])) diffs.push(`seedVariables.${k}: MISMATCH`); // k is a member of Q4_ALLOWED_KEYS (schema-validated)
      if (!same([...t.appRunnerKeys].sort(), [...d.appRunnerKeys].sort())) diffs.push('appRunnerKeys: MISMATCH');
      for (const [s, r] of [['TEST', t], ['DEMO', d]]) if (r.seedVariables.MODE !== 'mock') diffs.push(`${s} seedVariables.MODE: NOT_MOCK`);
      return diffs;
    },
  },
  Q5: { // migration heads
    shape: shapeOf('Q5'),
    compare: (t, d) => {
      const diffs = fieldEq(['heads'])(t, d);
      for (const [s, r] of [['TEST', t], ['DEMO', d]]) if (r.pendingMigrations !== 0) diffs.push(`${s} pendingMigrations: NOT_ZERO`);
      return diffs;
    },
  },
  Q6: { // identities
    shape: shapeOf('Q6'),
    compare: (t, d) => {
      const diffs = fieldEq(['trustShape', 'dbRoleCount', 'reviewerExists', 'applicantStatus', 'pendingSynthetic', 'pendingTotal'])(t, d);
      for (const [s, r] of [['TEST', t], ['DEMO', d]]) {
        if (r.dbRoleCount !== 4) diffs.push(`${s} dbRoleCount: NOT_4`);
        if (r.trustShape.wildcardPrincipal !== false) diffs.push(`${s} trustShape.wildcardPrincipal: NOT_FALSE`);
        if (r.trustShape.effect !== 'allow') diffs.push(`${s} trustShape.effect: NOT_ALLOW`);
        if (r.trustShape.sessionNameConstrained !== true) diffs.push(`${s} trustShape.sessionNameConstrained: NOT_TRUE`);
      }
      return diffs;
    },
  },
  Q7: { // flags
    shape: shapeOf('Q7'),
    compare: (t, d) => {
      const diffs = fieldEq(['flags'])(t, d);
      for (const [s, r] of [['TEST', t], ['DEMO', d]]) if (r.launchLockedUnchanged !== true) diffs.push(`${s} launchLockedUnchanged: NOT_TRUE`);
      return diffs;
    },
  },
  Q8: { // infrastructure
    shape: shapeOf('Q8'),
    compare: (t, d) => {
      const diffs = fieldEq(['engine', 'engineVersion', 'instanceClass'])(t, d);
      for (const [s, r] of [['TEST', t], ['DEMO', d]]) {
        if (r.natGateways !== 0) diffs.push(`${s} natGateways: NOT_ZERO`);
        if (r.cloudfrontOrigins.some(isPilot)) diffs.push(`${s} cloudfrontOrigins: PILOT_HOST`);
      }
      return diffs;
    },
  },
  Q9: { // boundary
    shape: shapeOf('Q9'),
    compare: (t, d) => [['TEST', t], ['DEMO', d]].flatMap(([s, r]) => [...(r.pilotHits !== 0 ? [`${s} pilotHits: NOT_ZERO`] : []), ...(r.mode !== 'mock' ? [`${s} mode: NOT_MOCK`] : [])]),
  },
  Q10: { // governance register row
    shape: shapeOf('Q10'),
    compare: (t, d) => {
      const diffs = [];
      if (t.reviewer !== d.reviewer) diffs.push('reviewer: MISMATCH');
      for (const [s, r] of [['TEST', t], ['DEMO', d]]) {
        if (r.builders.includes(r.reviewer)) diffs.push(`${s} reviewer: NOT_INDEPENDENT`);
        if (r.coordinatorDecision !== 'RECORDED') diffs.push(`${s} coordinatorDecision: NOT_RECORDED`);
      }
      return diffs;
    },
  },
};

// Freshness of one row on both sides. Returns reason codes (empty = fresh). `ts` are the already validated timestamps (ms) or undefined (missing).
function freshness(ts, now, maxAgeMs) {
  const out = [];
  for (const s of ['TEST', 'DEMO']) {
    if (ts[s] === undefined) out.push(`${s} ${CAPTURED_AT_KEY}: EVIDENCE_TIMESTAMP_MISSING`);
    else if (ts[s] > now + CLOCK_SKEW_MS) out.push(`${s} ${CAPTURED_AT_KEY}: EVIDENCE_FROM_FUTURE`);
    else if (now - ts[s] > maxAgeMs) out.push(`${s} ${CAPTURED_AT_KEY}: EVIDENCE_STALE`);
  }
  if (out.length === 0 && Math.abs(ts.TEST - ts.DEMO) > maxAgeMs) out.push(`${CAPTURED_AT_KEY}: EVIDENCE_SIDES_TOO_FAR_APART`);
  return out;
}
const TS_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;
// Returns { ms } (valid), { missing: true } or { problem } (malformed). Nothing of the input is returned except the parsed number.
function parseTs(v) {
  if (v === undefined) return { missing: true };
  if (typeof v !== 'string' || !TS_RE.test(v)) return { problem: true };
  const ms = Date.parse(v);
  if (!Number.isFinite(ms) || new Date(ms).toISOString().slice(0, 19) !== v.slice(0, 19)) return { problem: true }; // rejects impossible dates (Feb 31)
  return { ms };
}

// Static dimension verdicts (MATCH / MISMATCH / UNKNOWN) per schema field: the only way identity-like values are reported.
function dimensions(id, tp, dp) {
  return Object.fromEntries(SCHEMA_FIELDS[id].map((f) => [f, tp && dp ? (same(tp[f], dp[f]) ? 'MATCH' : 'MISMATCH') : 'UNKNOWN']));
}

// Returns { out, tp, dp }: tp/dp are the re-built canonical rows (undefined when absent or not valid). Evidence is built from them only.
function evaluateRow(id, testRow, demoRow, now, maxAgeMs) {
  const out = { id, verdict: UNVERIFIED, reasons: [], evidence: { TEST: null, DEMO: null }, dimensions: dimensions(id) };
  if (testRow === undefined) out.reasons.push('no TEST input');
  if (demoRow === undefined) out.reasons.push('no DEMO input');
  if (out.reasons.length) return { out };
  const rule = RULES[id]; const picked = {}; const ts = {}; const stamp = {};
  for (const [s, r] of [['TEST', testRow], ['DEMO', demoRow]]) {
    let body = r; let t = { missing: true };
    if (isObj(r)) { t = parseTs(r[CAPTURED_AT_KEY]); body = Object.fromEntries(Object.entries(r).filter(([k]) => k !== CAPTURED_AT_KEY)); }
    const probs = rule.shape(body);
    if (t.problem) probs.push(`${id}.${CAPTURED_AT_KEY} has an unexpected format`);
    for (const p of probs) out.reasons.push(`${s}: ${p}`);
    if (probs.length === 0) { picked[s] = SCHEMA[id].pick(body); out.evidence[s] = evidence(picked[s]); ts[s] = t.ms; stamp[s] = r[CAPTURED_AT_KEY]; }
  }
  if (out.reasons.length) return { out, tp: picked.TEST, dp: picked.DEMO, st: stamp };
  out.dimensions = dimensions(id, picked.TEST, picked.DEMO);
  const stale = freshness(ts, now, maxAgeMs);
  const diffs = [...stale, ...rule.compare(picked.TEST, picked.DEMO)];
  if (diffs.length) { out.verdict = NOT_EQUIVALENT; out.reasons = diffs; return { out, tp: picked.TEST, dp: picked.DEMO, st: stamp }; }
  out.verdict = EQUIVALENT;
  return { out, tp: picked.TEST, dp: picked.DEMO, st: stamp };
}

// Cross-row checks per side (on the re-built rows): Q4 MODE must equal Q9 mode; Q10 outputSha256 must equal the digest of that side's own Q1..Q9 rows.
function crossChecks(rows, picks, stamps) {
  const flag = (id, reason) => { const r = rows.find((x) => x.id === id); if (r.verdict === EQUIVALENT) { r.verdict = NOT_EQUIVALENT; r.reasons = []; } if (r.verdict === NOT_EQUIVALENT) r.reasons.push(reason); };
  for (const s of ['TEST', 'DEMO']) {
    const pr = picks[s];
    const q4 = pr.Q4?.seedVariables.MODE; const q9 = pr.Q9?.mode;
    if (q4 !== undefined && q9 !== undefined && q4 !== q9) { flag('Q4', `${s} Q4.MODE: DIFFERS_FROM_Q9`); flag('Q9', `${s} Q9.mode: DIFFERS_FROM_Q4`); }
    const hashes = pr.Q10?.outputSha256;
    if (hashes) for (const k of ROW_IDS.slice(0, 9)) {
      if (pr[k] !== undefined && hashes[k] !== rowDigest({ ...pr[k], [CAPTURED_AT_KEY]: stamps[s][k] })) flag('Q10', `${s} outputSha256.${k}: DIGEST_MISMATCH`);
    }
  }
}

const base = (extra) => ({ tool: TOOL_VERSION, labels: [DEMO_LABEL], demoTreatedAsTest: false, clockOverridden: false, ...extra });
// evaluate(testSide, demoSide, { now: ms, maxAgeHours }) : the report. Options are numbers only (validated); nothing of the input is echoed.
export function evaluate(testSide, demoSide, opts = {}) {
  // Any exception while reading hostile input (Proxy traps, getters) becomes a fixed INVALID_INPUT: the exception text is never reported.
  try { return evaluateInner(testSide, demoSide, opts); } catch { return base({ verdict: 'INVALID_INPUT', errors: ['INTERNAL_ERROR at $'], rows: [] }); }
}
function evaluateInner(rawTest, rawDemo, opts) {
  const real = Date.now();
  const now = Number.isFinite(opts.now) ? opts.now : real;
  const clockOverridden = Math.abs(now - real) > CLOCK_SKEW_MS; // a verifier clock that is not the real clock makes the run a test, never evidence
  const maxAgeHours = Number.isFinite(opts.maxAgeHours) && opts.maxAgeHours > 0 && opts.maxAgeHours <= MAX_AGE_HOURS_LIMIT ? opts.maxAgeHours : DEFAULT_MAX_AGE_HOURS; // out of range: the default, never more
  const maxAgeMs = maxAgeHours * 3600 * 1000;
  const a = prepareSide(rawTest, 'test'); const b = prepareSide(rawDemo, 'demo'); // the only reads of the caller's objects
  const errs = [...a.errs, ...b.errs];
  if (errs.length === 0) {
    if (a.side.environment !== 'TEST') errs.push('test input must declare environment TEST');
    if (b.side.environment !== 'DEMO') errs.push('demo input must declare environment DEMO');
  }
  if (errs.length) return base({ verdict: 'INVALID_INPUT', errors: errs, rows: [] });
  const picks = { TEST: {}, DEMO: {} }; const stamps = { TEST: {}, DEMO: {} };
  const rows = ROW_IDS.map((id) => {
    const { out, tp, dp, st } = evaluateRow(id, a.side.rows[id], b.side.rows[id], now, maxAgeMs);
    if (tp !== undefined) picks.TEST[id] = tp;
    if (dp !== undefined) picks.DEMO[id] = dp;
    if (st) { stamps.TEST[id] = st.TEST; stamps.DEMO[id] = st.DEMO; }
    return out;
  });
  crossChecks(rows, picks, stamps);
  const verdict = rows.some((r) => r.verdict === NOT_EQUIVALENT) ? NOT_EQUIVALENT
    : rows.every((r) => r.verdict === EQUIVALENT) ? EQUIVALENT : UNVERIFIED;
  return base({ verdict, demoTreatedAsTest: verdict === EQUIVALENT && !clockOverridden, clockOverridden, maxAgeHours, errors: [], rows });
}

// ---------------------------------------------------------------- strict JSON text reader (exit 2 on any defect; codes only)
// Duplicate-aware: JSON.parse keeps the LAST of duplicate keys silently, which can hide a value, so a pre-pass walks the (already
// syntactically valid) text iteratively and rejects a repeated key in any object (keys compared after escape decoding).
export function duplicateKeyFound(text) {
  const stack = []; let i = 0; const n = text.length;
  while (i < n) {
    const c = text[i];
    if (c === '"') {
      let j = i + 1; while (j < n && text[j] !== '"') j += text[j] === '\\' ? 2 : 1;
      const top = stack[stack.length - 1];
      if (top && top.obj && top.key) {
        const key = JSON.parse(text.slice(i, j + 1));
        if (top.keys.has(key)) return true;
        top.keys.add(key); top.key = false;
      }
      i = j + 1; continue;
    }
    if (c === '{') stack.push({ obj: true, keys: new Set(), key: true });
    else if (c === '[') stack.push({ obj: false });
    else if (c === '}' || c === ']') stack.pop();
    else if (c === ',') { const top = stack[stack.length - 1]; if (top && top.obj) top.key = true; }
    i++;
  }
  return false;
}
export class ReadError extends Error { constructor(code) { super(code); this.code = code; } }
export function parseStrictJson(text, label) {
  if (text.charCodeAt(0) === 0xfeff) throw new ReadError(`${label}: INPUT_HAS_BOM`);
  let v; try { v = JSON.parse(text); } catch { throw new ReadError(`${label}: INPUT_NOT_JSON`); } // never the parser message: it quotes input text
  if (duplicateKeyFound(text)) throw new ReadError(`${label}: DUPLICATE_KEY`);
  return v;
}
function readJson(p, label) {
  let text; try { text = readFileSync(p, 'utf8'); } catch { throw new ReadError(`${label}: INPUT_UNREADABLE`); } // never the path or the system message
  return parseStrictJson(text, label);
}

// ---------------------------------------------------------------- output (every string is static or built from static parts)
export const renderJson = (report) => JSON.stringify(report, null, 2);
export function renderText(report) {
  const lines = [`${report.tool}: ${report.verdict}`, `label ${DEMO_LABEL}: demoTreatedAsTest ${report.demoTreatedAsTest}`, `clockOverridden ${report.clockOverridden}`];
  if (report.maxAgeHours !== undefined) lines.push(`evidence max age ${report.maxAgeHours} h`);
  for (const e of report.errors) lines.push(`  ERROR ${e}`);
  for (const r of report.rows) lines.push(`  ${r.id.padEnd(4)} ${r.verdict}${r.reasons.length ? `: ${r.reasons.join('; ')}` : ''}`);
  return lines.join('\n');
}

// ---------------------------------------------------------------- CLI
const FLAGS_WITH_VALUE = new Set(['--test', '--demo', '--max-age-hours', '--now']);
const BARE_FLAGS = new Set(['--json', TEST_CLOCK_FLAG]);
export function main(argv) {
  const get = (f) => { const i = argv.indexOf(f); return i >= 0 ? argv[i + 1] : undefined; };
  for (let i = 0; i < argv.length; i++) {
    if (FLAGS_WITH_VALUE.has(argv[i])) { if (argv[i + 1] === undefined) { console.error('INVALID_ARGUMENT'); return EXIT.INVALID_INPUT; } i++; }
    else if (!BARE_FLAGS.has(argv[i])) { console.error('INVALID_ARGUMENT'); return EXIT.INVALID_INPUT; } // an unknown token is never echoed
  }
  const testPath = get('--test'); const demoPath = get('--demo');
  if (!testPath || !demoPath) { console.error('usage: test-env-equivalence.mjs --test test.json --demo demo.json [--json] [--max-age-hours N<=24] [--now ISO --test-only-clock-not-evidence]'); return EXIT.INVALID_INPUT; }
  const opts = {};
  const mh = get('--max-age-hours'); if (mh !== undefined) { if (!/^[0-9]{1,4}(\.[0-9]{1,2})?$/.test(mh) || Number(mh) <= 0 || Number(mh) > MAX_AGE_HOURS_LIMIT) { console.error('INVALID_MAX_AGE_HOURS'); return EXIT.INVALID_INPUT; } opts.maxAgeHours = Number(mh); }
  const nw = get('--now'); const tc = argv.includes(TEST_CLOCK_FLAG);
  if (nw !== undefined && !tc) { console.error('NOW_REQUIRES_TEST_ONLY_FLAG'); return EXIT.INVALID_INPUT; }
  if (nw === undefined && tc) { console.error('INVALID_ARGUMENT'); return EXIT.INVALID_INPUT; }
  if (nw !== undefined) { const t = parseTs(nw); if (t.ms === undefined) { console.error('INVALID_NOW'); return EXIT.INVALID_INPUT; } opts.now = t.ms; }
  let report;
  try { report = evaluate(readJson(testPath, 'test'), readJson(demoPath, 'demo'), opts); } catch (e) { console.error(e instanceof ReadError ? e.code : 'INTERNAL_ERROR'); return EXIT.INVALID_INPUT; }
  console.log(argv.includes('--json') ? renderJson(report) : renderText(report));
  return report.verdict === EQUIVALENT && report.clockOverridden ? EXIT.CLOCK_OVERRIDDEN : EXIT[report.verdict];
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) { try { process.exitCode = main(process.argv.slice(2)); } catch { console.error('INTERNAL_ERROR'); process.exitCode = EXIT.INVALID_INPUT; } }
