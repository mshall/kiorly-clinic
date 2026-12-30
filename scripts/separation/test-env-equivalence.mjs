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
// FAIL CLOSED BY CONSTRUCTION (round 9 simplification): the default verdict is NOT proof. Exit 0 / `EQUIVALENT` / `demoTreatedAsTest` true happen ONLY when all
// 10 rows are positively proven from well-formed input captured within MAX_AGE_HOURS (fixed 24 h, no option) of the REAL clock. There is no CLI clock override, no
// max-age option and no example generator. The API option `now` (hermetic tests only) can never produce an evidence-grade result: any run that supplies it is
// `clockOverridden` true, `demoTreatedAsTest` false, and reports `EQUIVALENT_TEST_CLOCK` instead of `EQUIVALENT`.
// Freshness (an evidence-AGE check, not an observation period): every row of each side carries `capturedAt` (UTC, `YYYY-MM-DDTHH:MM:SS[.mmm]Z`), part of the
// Q10-bound row digest (re-stamping breaks Q10). Missing, older than 24 h (no skew allowance), or more than 5 minutes in the future (the only skew allowance)
// is NOT_EQUIVALENT; the two sides must be captured within 24 h of each other.
// Completeness (fail closed): Q7 `flags` must hold EVERY flag of the inventory (`_docs/flags/FLAG_INVENTORY.json`; the inventory is read closed: any key that is not a
// valid name, other than the one documented template family key, makes the required set EMPTY so every Q7 is UNVERIFIED), Q4 `seedVariables` all six Q4_ALLOWED_KEYS.
//
// Contract label: every report carries the label `demo_is_not_test`. The Demo stack is never treated as TEST (`demoTreatedAsTest` true) unless the verdict is EQUIVALENT.
//
// Usage: node test-env-equivalence.mjs --test test.json --demo demo.json [--json]
// Exit (EXIT): 0 EQUIVALENT (evidence-grade), 1 NOT_EQUIVALENT (findings), 2 UNVERIFIED or INVALID_INPUT (could not check). Anything unrecognised exits 2.
import { readFileSync } from 'node:fs';
import { createHash, createHmac, randomBytes } from 'node:crypto';
import { pathToFileURL } from 'node:url';

// Flag names are a CLOSED set: the committed inventory (`_docs/flags/FLAG_INVENTORY.json`). Fail closed: an unreadable file, a non-string key, or ANY key that is not a
// valid flag name (other than the one documented template family key) yields the EMPTY set, and an empty set rejects every Q7 flags map (UNVERIFIED).
const NON_FLAG_INVENTORY_KEYS = new Set(['clinic.specialty_templates.<code>']);
const FLAG_NAME_RE = /^[a-z][a-z0-9._-]{0,63}$/;
export function flagNamesFrom(inventory) {
  try {
    const keys = inventory.rows.map((r) => r.key);
    if (keys.length === 0 || keys.some((k) => typeof k !== 'string' || !(FLAG_NAME_RE.test(k) || NON_FLAG_INVENTORY_KEYS.has(k)))) return [];
    return keys.filter((k) => FLAG_NAME_RE.test(k));
  } catch { return []; }
}
function loadFlagNames() {
  try { return flagNamesFrom(JSON.parse(readFileSync(new URL('../../_docs/flags/FLAG_INVENTORY.json', import.meta.url), 'utf8'))); } catch { return []; }
}
export const FLAG_NAMES = Object.freeze(loadFlagNames());

export const TOOL_VERSION = 'test-env-equivalence/0.4.0';
export const CAPTURED_AT_KEY = 'capturedAt';
export const MAX_AGE_HOURS = 24; // fixed: no option, no override
export const DEMO_LABEL = 'demo_is_not_test';
export const EXIT = Object.freeze({ EQUIVALENT: 0, NOT_EQUIVALENT: 1, UNVERIFIED: 2, INVALID_INPUT: 2 }); // any other verdict word (EQUIVALENT_TEST_CLOCK and EQUIVALENT_SYNTHETIC included) is 2
const CLOCK_SKEW_MS = 5 * 60 * 1000; // a capture timestamp this far ahead of the verifier clock is tolerated; further ahead is EVIDENCE_FROM_FUTURE
export const ROW_IDS = Object.freeze(['Q1', 'Q2', 'Q3', 'Q4', 'Q5', 'Q6', 'Q7', 'Q8', 'Q9', 'Q10']);
export const EQUIVALENT = 'EQUIVALENT';
export const NOT_EQUIVALENT = 'NOT_EQUIVALENT';
export const UNVERIFIED = 'UNVERIFIED';
export const PILOT_HOST = 'clinics.test.kiorly.com';
export const Q4_ALLOWED_KEYS = Object.freeze(['SEED_TARGET_ENV', 'SEED_ALLOWED_OPERATIONS', 'DEMO_SEED_ALLOWED', 'MODE', 'KIORLY_ENV', 'ENV_TAG']);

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
    if (len > MAX_RAW || keys.length !== len + 1) throw new Refuse('NOT_PLAIN_ARRAY', path); // keys are the indices plus `length`: any extra, symbol or missing key is not a plain array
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

// Strict bare host: lowercase ASCII LDH labels only (no scheme, port, path, userinfo, case, percent or Unicode variants: each is a failed match, never repaired),
// at most 253 characters, last label not numeric (no IPv4 or 0x forms), no long unbroken alphanumeric run.
const HOST_RE = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*$/;
const isCanonicalHost = (v) => typeof v === 'string' && v.length <= 253 && HOST_RE.test(v) && !/^([0-9]+|0x.*)$/.test(v.slice(v.lastIndexOf('.') + 1));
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
  text: ({ re, max = Infinity, run = true }) => sp((v, p) => {
    if (typeof v !== 'string') return bad(p, 'must be a string');
    if (v.length === 0 || v.length > max) return bad(p, 'is empty or too long'); // `max` only where the pattern alone does not bound the length
    if (!re.test(v)) return bad(p, 'has an unexpected format'); // every `re` is a tight ASCII pattern: padded, non-canonical, control, zero-width, bidi and percent forms cannot match
    if (run && RUN.test(v)) return bad(p, 'holds a long unbroken alphanumeric run');
    return [];
  }),
  hex: (n) => sp((v, p) => (typeof v === 'string' && new RegExp(`^[0-9a-f]{${n}}$`).test(v) ? [] : bad(p, `must be ${n} lowercase hex characters`))),
  digest: () => sp((v, p) => (typeof v === 'string' && /^sha256:[0-9a-f]{64}$/.test(v) ? [] : bad(p, 'must be sha256:<64 lowercase hex>'))),
  enm: (...vals) => { vals.forEach((x) => EVIDENCE_VOCAB.add(x)); return sp((v, p) => (typeof v === 'string' && vals.includes(v) ? [] : bad(p, 'must be one of the allowed values'))); },
  b64sha: () => sp((v, p) => (typeof v === 'string' && /^[A-Za-z0-9+/]{43}=$/.test(v) ? [] : bad(p, 'must be a 44-character base64 sha256'))),
  host: () => sp((v, p) => (isCanonicalHost(v) && !RUN.test(v) ? [] : bad(p, 'must be a bare canonical lowercase ASCII host (no scheme, port, path, userinfo, case or encoding variants, no long unbroken run)'))),
  int: ({ min = 0, max = 1e9 } = {}) => sp((v, p) => (Number.isSafeInteger(v) && !Object.is(v, -0) && v >= min && v <= max ? [] : bad(p, `must be an integer in ${min}..${max}`))),
  bool: () => sp((v, p) => (typeof v === 'boolean' ? [] : bad(p, 'must be a boolean'))),
  arr: (item, { max = MAX_ITEMS } = {}) => sp((v, p) => {
    if (!Array.isArray(v)) return bad(p, 'must be an array');
    if (v.length === 0 || v.length > max) return bad(p, `must hold 1..${max} items`);
    for (let i = 0; i < v.length; i++) if (!(i in v)) return bad(p, `has a hole at index ${i} (sparse array)`);
    return v.flatMap((x, i) => item(x, `${p}[${i}]`));
  }, (v) => v.map((x) => item.pick(x))),
  // map: keys from a CLOSED allow-list (a Set), values of one spec, required keys (complete sets are mandatory).
  map: ({ allowedSet, required, value }) => sp((v, p) => {
    if (!isObj(v)) return bad(p, 'must be an object');
    const keys = Object.keys(v);
    if (keys.length === 0) return bad(p, 'must hold at least one entry'); // distinct keys, each in a closed set: the count is bounded by the set
    const probs = [];
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i]; const sp2 = `${p}.${seg(k, i)}`;
      if (allowedSet.has(k)) probs.push(...value(v[k], sp2));
      else probs.push(`${sp2} is a key outside the allow-list`);
    }
    const missing = required.filter((r) => !has(v, r)).length;
    if (missing > 0) probs.push(`${p} is missing ${missing} required key(s)`); // a count only
    return probs;
  }, (v) => Object.fromEntries(Object.keys(v).map((k) => [k, value.pick(v[k])]))),
  obj: (fields) => {
    for (const k of Object.keys(fields)) KNOWN_KEYS.add(k);
    return sp((v, p) => {
      if (!isObj(v)) return bad(p, 'must be an object');
      const probs = [];
      Object.keys(v).forEach((k, i) => { if (!has(fields, k)) probs.push(`${p}.#${i} is an unknown or prototype key`); });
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
  Q3: S.obj({ handler: S.text({ re: /^[a-z0-9_-]{1,32}(\/[a-z0-9_-]{1,32}){0,3}\.[A-Za-z_][A-Za-z0-9_]{0,31}$/, max: 64 }), codeSha256: S.b64sha(), runtime: S.text({ re: /^(nodejs[0-9]{2}\.x|python3\.[0-9]{1,2}|java[0-9]{2}|dotnet[0-9]{1,2}|ruby3\.[0-9]|provided(\.al20[0-9]{2})?)$/ }) }),
  Q4: S.obj({
    seedVariables: S.map({ allowedSet: new Set(Q4_ALLOWED_KEYS), required: Q4_ALLOWED_KEYS, value: S.text({ re: /^[a-z0-9][a-z0-9_.,:-]{0,254}$/ }) }),
    appRunnerKeys: S.arr(S.text({ re: /^[A-Z][A-Z0-9]*(_[A-Z0-9]+){0,8}$/, max: 64 })), // environment variable NAMES: upper case (real names such as PORT and TZ have no underscore; underscores optional, at most 8 groups); each part is bounded by the 24-character run guard
  }),
  Q5: S.obj({ heads: S.arr(S.text({ re: /^[0-9]{8,14}_[a-z0-9_]{1,80}$/ })), pendingMigrations: S.int() }),
  Q6: S.obj({
    trustShape: TRUST_SHAPE(),
    dbRoleCount: S.int(), reviewerExists: S.bool(), applicantStatus: S.enm(...APPLICANT_STATUSES), pendingSynthetic: S.int(), pendingTotal: S.int(),
  }),
  Q7: S.obj({ flags: S.map({ allowedSet: FLAG_SET, required: FLAG_NAMES, value: S.bool() }), launchLockedUnchanged: S.bool() }),
  Q8: S.obj({
    engine: S.enm('postgres', 'aurora-postgresql'), engineVersion: S.text({ re: /^[0-9]{1,3}(\.[0-9]{1,3}){0,2}$/ }),
    instanceClass: S.text({ re: /^db\.[a-z0-9]{2,8}\.[a-z0-9]{3,12}$/ }), natGateways: S.int(), cloudfrontOrigins: S.arr(S.host(), { max: 200 }),
  }),
  Q9: S.obj({ pilotHits: S.int(), mode: S.enm('mock', 'live', 'sandbox') }),
  Q10: S.obj({
    reviewer: S.text({ re: /^[a-z][a-z0-9-]{1,47}$/ }), builders: S.arr(S.text({ re: /^[a-z][a-z0-9-]{1,47}$/ }), { max: 200 }), coordinatorDecision: S.enm('RECORDED', 'PENDING', 'DECLINED'),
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
// prepareSide(raw, label, environment): snapshot first (single read), then structural checks on the COPY. Returns { errs, side } (side is the plain copy or null).
export function prepareSide(raw, label, environment) {
  let side;
  try { side = snapshot(raw); } catch (e) { return { errs: [e instanceof Refuse ? `${label}: ${e.code} at ${e.path}` : `${label}: INTERNAL_ERROR at $`], side: null }; }
  const errs = [];
  if (!isObj(side)) return { errs: [`${label}: input must be a JSON object`], side: null };
  Object.keys(side).forEach((k, i) => { if (!['schemaVersion', 'environment', 'rows'].includes(k)) errs.push(`${label}: unknown top-level key at position ${i}`); });
  if (side.schemaVersion !== 1) errs.push(`${label}: schemaVersion must be 1`);
  if (side.environment !== environment) errs.push(`${label}: environment must be ${environment}`);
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

// SYNTHETIC / PLACEHOLDER guard: an input that looks like documentation or test data (reserved or example host names, digests made of at most three distinct
// characters, reviewer names starting `example`) is never evidence. The row is NOT_EQUIVALENT with SYNTHETIC_PLACEHOLDER. The only way to switch the guard off is
// the per-call library option `evaluate(t, d, { allowSynthetic: true })` (strictly the boolean `true`; used by the unit-test fixture only; the CLI cannot reach it, and there is no process-wide switch). A run with that option says `syntheticAllowed: true` and can never report the evidence verdict (see EQUIVALENT_SYNTHETIC).
const SYNTHETIC_TLDS = new Set(['test', 'example', 'invalid', 'localhost']);
const isSyntheticHost = (h) => SYNTHETIC_TLDS.has(h.slice(h.lastIndexOf('.') + 1)) || /(^|\.)example\.(com|org|net)$/.test(h);
const lowEntropy = (x) => new Set(x).size <= 3;
const SYNTHETIC = {
  Q1: (r) => isSyntheticHost(r.host) || lowEntropy(r.sha),
  Q2: (r) => lowEntropy(r.imageDigest.slice('sha256:'.length)),
  Q3: (r) => lowEntropy(r.codeSha256.slice(0, 43)),
  Q8: (r) => r.cloudfrontOrigins.some(isSyntheticHost),
  Q10: (r) => [r.reviewer, ...r.builders].some((n) => n.startsWith('example')),
};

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
      for (const k of Q4_ALLOWED_KEYS) if (!same(t.seedVariables[k], d.seedVariables[k])) diffs.push(`seedVariables.${k}: MISMATCH`); // the schema requires exactly these keys on both sides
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
function freshness(ts, now) {
  const maxAgeMs = MAX_AGE_HOURS * 3600 * 1000;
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
// Returns { ms } (valid), {} (absent) or { problem } (malformed). Nothing of the input is returned except the parsed number.
function parseTs(v) {
  if (v === undefined) return {};
  if (typeof v !== 'string' || !TS_RE.test(v)) return { problem: true };
  const ms = Date.parse(v);
  if (!Number.isFinite(ms) || new Date(ms).toISOString().slice(0, 19) !== v.slice(0, 19)) return { problem: true }; // rejects impossible dates (Feb 31)
  return { ms };
}

// Static dimension verdicts (MATCH / MISMATCH / UNKNOWN) per schema field: the only way identity-like values are reported.
function dimensions(id, tp, dp) {
  return Object.fromEntries(SCHEMA_FIELDS[id].map((f) => [f, tp ? (same(tp[f], dp[f]) ? 'MATCH' : 'MISMATCH') : 'UNKNOWN']));
}

// Returns { out, tp, dp }: tp/dp are the re-built canonical rows (undefined when absent or not valid). Evidence is built from them only.
function evaluateRow(id, testRow, demoRow, now, allowSynthetic) {
  const out = { id, verdict: UNVERIFIED, reasons: [], evidence: { TEST: null, DEMO: null }, dimensions: dimensions(id) };
  const rule = RULES[id]; const picked = {}; const ts = {}; const stamp = {};
  for (const [s, r] of [['TEST', testRow], ['DEMO', demoRow]]) {
    let body = r; let t = {};
    if (isObj(r)) { t = parseTs(r[CAPTURED_AT_KEY]); body = Object.fromEntries(Object.entries(r).filter(([k]) => k !== CAPTURED_AT_KEY)); }
    const probs = rule.shape(body);
    if (t.problem) probs.push(`${id}.${CAPTURED_AT_KEY} has an unexpected format`);
    for (const p of probs) out.reasons.push(`${s}: ${p}`);
    if (probs.length === 0) { picked[s] = SCHEMA[id].pick(body); out.evidence[s] = evidence(picked[s]); ts[s] = t.ms; stamp[s] = r[CAPTURED_AT_KEY]; }
  }
  if (out.reasons.length) return { out, tp: picked.TEST, dp: picked.DEMO, st: stamp };
  out.dimensions = dimensions(id, picked.TEST, picked.DEMO);
  const stale = freshness(ts, now);
  const synth = allowSynthetic || !SYNTHETIC[id] ? [] : [['TEST', picked.TEST], ['DEMO', picked.DEMO]].filter(([, r]) => SYNTHETIC[id](r)).map(([s]) => `${s}: SYNTHETIC_PLACEHOLDER`);
  const diffs = [...synth, ...stale, ...rule.compare(picked.TEST, picked.DEMO)];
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

const base = (extra, syntheticAllowed = false) => ({ tool: TOOL_VERSION, labels: [DEMO_LABEL], demoTreatedAsTest: false, clockOverridden: false, syntheticAllowed, ...extra });
// evaluate(testSide, demoSide, { now }) : the report. `now` (integer ms) exists for hermetic tests ONLY: supplying it at all makes the run a test run
// (clockOverridden true, demoTreatedAsTest false, EQUIVALENT reported as EQUIVALENT_TEST_CLOCK), whatever its value. Nothing of the input is echoed.
export const EQUIVALENT_TEST_CLOCK = 'EQUIVALENT_TEST_CLOCK';
// Same idea for the placeholder guard (round 11 F2): a run with the per-call option `allowSynthetic: true` that would be EQUIVALENT reports
// EQUIVALENT_SYNTHETIC and demoTreatedAsTest false, whatever the data, so the guard-off path can never produce the evidence verdict.
export const EQUIVALENT_SYNTHETIC = 'EQUIVALENT_SYNTHETIC';
export function evaluate(testSide, demoSide, opts = {}) {
  // Any exception while reading hostile input (Proxy traps, getters) becomes a fixed INVALID_INPUT: the exception text is never reported.
  try { return evaluateInner(testSide, demoSide, opts); } catch { return base({ verdict: 'INVALID_INPUT', errors: ['INTERNAL_ERROR at $'], rows: [] }); } // syntheticAllowed is not read from hostile options here: false
}
function evaluateInner(rawTest, rawDemo, opts) {
  const allowSynthetic = opts.allowSynthetic === true;
  const clockOverridden = opts.now !== undefined;
  if (clockOverridden && !Number.isSafeInteger(opts.now)) return base({ verdict: 'INVALID_INPUT', errors: ['INVALID_NOW'], rows: [], clockOverridden }, allowSynthetic);
  const now = clockOverridden ? opts.now : Date.now();
  const a = prepareSide(rawTest, 'test', 'TEST'); const b = prepareSide(rawDemo, 'demo', 'DEMO'); // the only reads of the caller's objects
  const errs = [...a.errs, ...b.errs];
  if (errs.length) return base({ verdict: 'INVALID_INPUT', errors: errs, rows: [], clockOverridden }, allowSynthetic);
  const picks = { TEST: {}, DEMO: {} }; const stamps = { TEST: {}, DEMO: {} };
  const rows = ROW_IDS.map((id) => {
    const { out, tp, dp, st } = evaluateRow(id, a.side.rows[id], b.side.rows[id], now, allowSynthetic);
    picks.TEST[id] = tp; picks.DEMO[id] = dp; stamps.TEST[id] = st.TEST; stamps.DEMO[id] = st.DEMO; // undefined where the row is absent or invalid
    return out;
  });
  crossChecks(rows, picks, stamps);
  const proven = rows.every((r) => r.verdict === EQUIVALENT);
  const verdict = rows.some((r) => r.verdict === NOT_EQUIVALENT) ? NOT_EQUIVALENT : proven ? (clockOverridden ? EQUIVALENT_TEST_CLOCK : allowSynthetic ? EQUIVALENT_SYNTHETIC : EQUIVALENT) : UNVERIFIED;
  return base({ verdict, demoTreatedAsTest: verdict === EQUIVALENT, clockOverridden, maxAgeHours: MAX_AGE_HOURS, errors: [], rows }, allowSynthetic);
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

// ---------------------------------------------------------------- CLI (three options only: --test, --demo, --json)
const FLAGS_WITH_VALUE = new Set(['--test', '--demo']);
export function main(argv) {
  const get = (f) => { const i = argv.indexOf(f); return i >= 0 ? argv[i + 1] : undefined; };
  const seen = new Set(); // a repeated flag is an error (round 11 F1): a later value is never silently ignored
  for (let i = 0; i < argv.length; i++) {
    const isValueFlag = FLAGS_WITH_VALUE.has(argv[i]);
    if (!isValueFlag && argv[i] !== '--json') { console.error('INVALID_ARGUMENT'); return EXIT.INVALID_INPUT; } // an unknown token is never echoed
    if (seen.has(argv[i])) { console.error('INVALID_ARGUMENT'); return EXIT.INVALID_INPUT; }
    seen.add(argv[i]);
    if (isValueFlag) { if (argv[i + 1] === undefined) { console.error('INVALID_ARGUMENT'); return EXIT.INVALID_INPUT; } i++; }
  }
  const testPath = get('--test'); const demoPath = get('--demo');
  if (!testPath || !demoPath) { console.error('usage: test-env-equivalence.mjs --test test.json --demo demo.json [--json]'); return EXIT.INVALID_INPUT; }
  let report;
  try { report = evaluate(readJson(testPath, 'test'), readJson(demoPath, 'demo')); } catch (e) { console.error(e instanceof ReadError ? e.code : 'INTERNAL_ERROR'); return EXIT.INVALID_INPUT; }
  console.log(argv.includes('--json') ? renderJson(report) : renderText(report));
  return EXIT[report.verdict] ?? EXIT.INVALID_INPUT; // an unknown verdict word is never 0
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) { try { process.exitCode = main(process.argv.slice(2)); } catch { console.error('INTERNAL_ERROR'); process.exitCode = EXIT.INVALID_INPUT; } }
