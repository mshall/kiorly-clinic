#!/usr/bin/env node
// AH-C2 per-criterion evidence record: strict format, pre-registration check, fail-closed registration (V22.5 CP-22).
// Additive sibling of ah-c2-verify.mjs (imports it, never edits it). Offline: no network, no AWS, no database, no spawn.
// BUILT, FIXTURE_TESTED only; nothing here marks a criterion MET (that stays the verifier's computed state).
//
// Record = the JSON file a manifest evidence ref points to. This tool (1) validates its shape strictly (unknown keys,
// wrong types, bad SHAs, bad timestamps, secrets-looking values are rejected), (2) cross-checks it against the manifest
// row it would be attached to (kind, environment, metrics, repos), and (3) computes the sha256 and returns the manifest
// with the ref added. The manifest is written only with --write; default is a dry run.
//
// Usage: node ah-c2-evidence-record.mjs check <record.json> [--manifest path]
//        node ah-c2-evidence-record.mjs register <record.json> [--manifest path] [--write] [--now ISO]
// Exit: 0 ok, 2 refused or bad input (fail closed).
import { readFileSync, writeFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, isAbsolute, posix } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { validateManifest, sha256Hex } from './ah-c2-verify.mjs';

export const RECORD_VERSION = 'ah-c2-evidence-record/1';
const HERE = dirname(fileURLToPath(import.meta.url));
const DEFAULT_MANIFEST = join(HERE, '..', '..', '_docs', 'separation', 'ah-c2-manifest.json');
// Evidence classes (founder decision 28 Dec 2026, ANSWER 20261228T1105Z, Q-387). Optional and additive: a record without
// evidenceClass validates exactly as before; once present, every CLASS_FIELDS key is required and must agree with the class.
// `environment` is the value matched against the manifest allowedEnvironments; a snapshot record never says TEST, so its
// acceptance by a row is a manifest text change the coordinator registers.
export const CLASS_FIELDS = Object.freeze(['evidenceClass', 'sourceEnvironment', 'executionEnvironment', 'snapshotId', 'snapshotSha256', 'schemaVersions', 'migrationVersions']);
export const SOURCE_ENVIRONMENTS = Object.freeze(['TEST', 'SYNTHETIC']);
export const EXECUTION_ENVIRONMENTS = Object.freeze(['LOCAL_LOOPBACK', 'AWS_TEST_ISOLATED', 'AWS_TEST_RUNTIME']);
export const EVIDENCE_CLASSES = Object.freeze({
  LOCAL_VERIFIED: Object.freeze({ source: 'SYNTHETIC', execution: Object.freeze(['LOCAL_LOOPBACK']), environment: 'LOCAL', snapshotRequired: false, criterionEvidence: false }),
  TEST_SNAPSHOT_VERIFIED: Object.freeze({ source: 'TEST', execution: Object.freeze(['LOCAL_LOOPBACK']), environment: 'TEST_SNAPSHOT', snapshotRequired: true, criterionEvidence: true }),
  TEST_VERIFIED: Object.freeze({ source: 'TEST', execution: Object.freeze(['AWS_TEST_ISOLATED']), environment: 'TEST', snapshotRequired: false, criterionEvidence: true }),
  TEST_RUNTIME_VERIFIED: Object.freeze({ source: 'TEST', execution: Object.freeze(['AWS_TEST_RUNTIME']), environment: 'TEST', snapshotRequired: false, criterionEvidence: true }),
});
const KEYS = new Set(['criterion', 'kind', 'environment', 'command', 'expected', 'actual', 'skipped', 'measured', 'shaSet', 'executedAtUtc', 'validUntilUtc', 'mockOnly', 'runId', 'notes', ...CLASS_FIELDS]);
const REQUIRED = ['criterion', 'kind', 'environment', 'command', 'expected', 'actual', 'skipped', 'measured', 'shaSet', 'executedAtUtc', 'validUntilUtc'];
const KINDS = new Set(['MEASURED', 'FIXTURE_TESTED', 'MOCK', 'CODE-READ', 'UNVERIFIED', 'DEPLOYED']);
const HEX40 = /^[0-9a-f]{40}$/;
const HEX64 = /^[0-9a-f]{64}$/;
const SNAPSHOT_ID = /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,199}$/;
const DB_NAME = /^[a-z][a-z0-9_-]{0,62}$/;
const VERSION = /^[A-Za-z0-9][A-Za-z0-9._:+-]{0,127}$/;
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;
// Values that look like credentials never belong in an evidence record (digests and counts only).
const SECRET = new RegExp([
  'AKIA[0-9A-Z]{16}', 'ASIA[0-9A-Z]{16}',
  'gh[pousr]_[A-Za-z0-9]{20,}', 'github_pat_[A-Za-z0-9_]{20,}', 'sk_(live|test)_[A-Za-z0-9]{16,}', 'xox[abprs]-[A-Za-z0-9-]{10,}',
  'authorization\\s*:\\s*(bearer|basic)\\s+(?!\\$)\\S+', '\\bbearer\\s+(?!\\$)[A-Za-z0-9._~+/=-]{16,}', 'eyJ[A-Za-z0-9_-]{10,}\\.[A-Za-z0-9_-]{10,}',
  '--?(token|password|passwd|secret|api[_-]?key)[ =](?!\\$)\\S{4,}',
  '-----BEGIN [A-Z ]*PRIVATE KEY( BLOCK)?-----',
  '["\']?[a-z0-9_.-]*(password|passwd|secret|token|api[_-]?key|access[_-]?key)[a-z0-9_.-]*["\']?\\s*(:|=|\\bis\\b)\\s*["\']?[^\\s"\',;]{6,}',
  '[a-z][a-z0-9+.-]*:\\/\\/[^\\/\\s:@]*:[^@\\s]+@',
  '["\']?[a-z0-9_.-]*(password|passwd)[a-z0-9_.-]*["\']?\\s*(:|=|\\bis\\b)\\s*["\']?[^\\s"\',;]',
  'npm_[A-Za-z0-9]{36}', 'AIza[0-9A-Za-z_-]{35}', 'sk-ant-[A-Za-z0-9_-]{8,}',
  '\\b(set-)?cookie\\s*:[^\\n]*\\b(session|sid|auth)[a-z0-9_-]*=\\S{6,}',
].map((x) => `(?:${x})`).join('|'), 'i');
// Bare 40-char AWS-style secret: base64 alphabet with upper, lower and digit (a 40-hex git SHA has no uppercase, so it never matches).
const BARE_AWS_SECRET = /(?<![A-Za-z0-9/+=])(?=[A-Za-z0-9/+]{40}(?![A-Za-z0-9/+=]))(?=[A-Za-z0-9/+]{0,39}[A-Z])(?=[A-Za-z0-9/+]{0,39}[a-z])(?=[A-Za-z0-9/+]{0,39}\d)[A-Za-z0-9/+]{40}/;
const looksSecret = (text) => SECRET.test(text) || BARE_AWS_SECRET.test(text);
function strictIso(v) {
  const m = typeof v === 'string' ? ISO.exec(v) : null;
  if (!m) return false;
  const [y, mo, d, h, mi, sec] = [v.slice(0, 4), v.slice(5, 7), v.slice(8, 10), v.slice(11, 13), v.slice(14, 16), v.slice(17, 19)].map(Number);
  if (h > 23 || mi > 59 || sec > 59 || y < 2000) return false;
  const t = new Date(Date.UTC(y, mo - 1, d, h, mi, sec));
  return t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d;
}
const isStr = (v) => typeof v === 'string' && v.trim().length > 0;
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

// Class fields only; `ev.environment` is read for the class agreement. Returns [] for a record without any class field.
export function validateEvidenceClass(ev) {
  if (!isObj(ev)) return ['record must be a JSON object'];
  const errs = [];
  const has = (k) => Object.hasOwn(ev, k);
  if (!has('evidenceClass')) {
    for (const k of CLASS_FIELDS) if (has(k)) errs.push(`${k} requires evidenceClass (${Object.keys(EVIDENCE_CLASSES).join('|')}); a half-classed record is refused`);
    if (ev.environment === EVIDENCE_CLASSES.TEST_SNAPSHOT_VERIFIED.environment) errs.push(`environment ${ev.environment} is reserved for evidenceClass TEST_SNAPSHOT_VERIFIED`);
    return errs;
  }
  const cls = ev.evidenceClass;
  if (typeof cls !== 'string' || !Object.hasOwn(EVIDENCE_CLASSES, cls)) return [`evidenceClass must be one of ${Object.keys(EVIDENCE_CLASSES).join('|')}`];
  const spec = EVIDENCE_CLASSES[cls];
  for (const k of CLASS_FIELDS) if (!has(k)) errs.push(`missing key "${k}" (required with evidenceClass)`);
  if (has('sourceEnvironment')) {
    if (!SOURCE_ENVIRONMENTS.includes(ev.sourceEnvironment)) errs.push(`sourceEnvironment must be one of ${SOURCE_ENVIRONMENTS.join('|')}`);
    else if (ev.sourceEnvironment !== spec.source) errs.push(`evidenceClass ${cls} needs sourceEnvironment ${spec.source}, got ${ev.sourceEnvironment}`);
  }
  if (has('executionEnvironment')) {
    if (!EXECUTION_ENVIRONMENTS.includes(ev.executionEnvironment)) errs.push(`executionEnvironment must be one of ${EXECUTION_ENVIRONMENTS.join('|')}`);
    else if (!spec.execution.includes(ev.executionEnvironment)) errs.push(`evidenceClass ${cls} cannot run on executionEnvironment ${ev.executionEnvironment} (allowed: ${spec.execution.join('|')}); a LOCAL_LOOPBACK run carries only LOCAL_VERIFIED or TEST_SNAPSHOT_VERIFIED`);
  }
  if (ev.environment !== spec.environment) errs.push(`evidenceClass ${cls} must carry environment ${spec.environment}, got ${JSON.stringify(ev.environment)}`);
  if (has('snapshotId') && ev.snapshotId !== null && !(typeof ev.snapshotId === 'string' && SNAPSHOT_ID.test(ev.snapshotId) && !ev.snapshotId.split('/').includes('..'))) errs.push('snapshotId must be null or 1..200 characters of A-Za-z0-9._:/- without ".." segments');
  if (has('snapshotSha256') && ev.snapshotSha256 !== null && !(typeof ev.snapshotSha256 === 'string' && HEX64.test(ev.snapshotSha256))) errs.push('snapshotSha256 must be null or 64 lowercase hex');
  if (has('snapshotId') && has('snapshotSha256') && (ev.snapshotId === null) !== (ev.snapshotSha256 === null)) errs.push('snapshotId and snapshotSha256 are both set or both null');
  if (spec.snapshotRequired) {
    if (has('snapshotId') && ev.snapshotId === null) errs.push(`evidenceClass ${cls} requires a snapshotId`);
    if (has('snapshotSha256') && ev.snapshotSha256 === null) errs.push(`evidenceClass ${cls} requires a 64-hex snapshotSha256`);
  }
  for (const k of ['schemaVersions', 'migrationVersions']) {
    if (!has(k)) continue;
    const v = ev[k];
    if (!isObj(v) || Object.keys(v).length === 0 || !Object.entries(v).every(([db, ver]) => DB_NAME.test(db) && typeof ver === 'string' && VERSION.test(ver))) errs.push(`${k} must be a non-empty map of database name (a-z0-9_-) to version string (A-Za-z0-9._:+-)`);
  }
  return errs;
}

export function validateRecord(ev) {
  const errs = [];
  if (!isObj(ev)) return ['record must be a JSON object'];
  for (const k of Object.keys(ev)) if (!KEYS.has(k)) errs.push(`unknown key "${k}"`);
  for (const k of REQUIRED) if (!(k in ev)) errs.push(`missing key "${k}"`);
  if (!Number.isInteger(ev.criterion) || ev.criterion < 1 || ev.criterion > 14) errs.push('criterion must be an integer 1..14 (criterion 15 is never evidenced here, only the founder signs)');
  if (!KINDS.has(ev.kind)) errs.push(`kind must be one of ${[...KINDS].join('|')}`);
  if (!isStr(ev.environment)) errs.push('environment missing');
  for (const k of ['command', 'expected', 'actual']) if (!isStr(ev[k])) errs.push(`${k} must be a non-empty string`);
  if (isStr(ev.expected) && isStr(ev.actual) && ev.expected !== ev.actual) errs.push('actual differs from expected');
  if (!Number.isInteger(ev.skipped) || ev.skipped < 0) errs.push('skipped must be a non-negative integer');
  else if (ev.skipped > 0) errs.push(`${ev.skipped} skipped step(s): skipped evidence does not count`);
  if (!isObj(ev.measured) || Object.keys(ev.measured).length === 0) errs.push('measured must be a non-empty object');
  else for (const [k, v] of Object.entries(ev.measured)) if (typeof v !== 'number' || !Number.isFinite(v)) errs.push(`measured.${k} must be a finite number`);
  if (!isObj(ev.shaSet) || Object.keys(ev.shaSet).length === 0) errs.push('shaSet must be a non-empty object');
  else for (const [r, s] of Object.entries(ev.shaSet)) if (!HEX40.test(s ?? '')) errs.push(`shaSet.${r} must be 40 lowercase hex`);
  for (const k of ['executedAtUtc', 'validUntilUtc']) if (!strictIso(ev[k])) errs.push(`${k} must be an ISO UTC timestamp ending in Z`);
  if (strictIso(ev.executedAtUtc) && strictIso(ev.validUntilUtc) && Date.parse(ev.validUntilUtc) <= Date.parse(ev.executedAtUtc)) errs.push('validUntilUtc must be after executedAtUtc');
  if ('mockOnly' in ev && typeof ev.mockOnly !== 'boolean') errs.push('mockOnly must be boolean');
  if (ev.mockOnly === true || ev.kind === 'MOCK') errs.push('mock-only evidence cannot support a real-world claim');
  for (const k of ['runId', 'notes']) if (k in ev && typeof ev[k] !== 'string') errs.push(`${k} must be a string`);
  errs.push(...validateEvidenceClass(ev));
  if (looksSecret(JSON.stringify(ev).split('\\"').join('"'))) errs.push('record contains a credential-looking value; store digests and counts only');
  return errs;
}

// Cross-check a valid record against the manifest row it would back. Never says MET; the verifier computes that.
const OPS = { '==': (a, b) => a === b, '>=': (a, b) => a >= b, '<=': (a, b) => a <= b };
export function checkAgainstRow(ev, manifest, now = new Date()) {
  const errs = [];
  const row = manifest.rows.find((r) => r.id === ev.criterion);
  if (!row) return { row: null, errs: [`manifest has no row ${ev.criterion}`] };
  if (!row.requiredEvidenceKinds.includes(ev.kind)) errs.push(`kind ${ev.kind} not accepted by row ${row.id} (needs ${row.requiredEvidenceKinds.join('|')})`);
  if (!row.allowedEnvironments.includes(ev.environment)) errs.push(`environment ${ev.environment} not allowed by row ${row.id} (${row.allowedEnvironments.join('|')}); a TEST criterion needs TEST output`);
  if (typeof ev.evidenceClass === 'string' && Object.hasOwn(EVIDENCE_CLASSES, ev.evidenceClass) && !EVIDENCE_CLASSES[ev.evidenceClass].criterionEvidence) errs.push(`evidenceClass ${ev.evidenceClass} is never criterion evidence (rehearsal and tool tests only)`);
  for (const c of row.threshold.checks) {
    const v = ev.measured?.[c.metric];
    if (typeof v !== 'number') errs.push(`row ${row.id} metric ${c.metric} missing from measured`);
    else if (!OPS[c.op](v, c.value)) errs.push(`row ${row.id} threshold not met: ${c.metric} ${v} fails ${c.op} ${c.value}`);
  }
  for (const repo of row.applicableRepos) {
    const have = ev.shaSet?.[repo];
    const want = manifest.candidate?.repos?.[repo]?.sha ?? null;
    if (!have) errs.push(`shaSet lacks applicable repo ${repo}`);
    else if (want && have !== want) errs.push(`shaSet.${repo} differs from the candidate head`);
  }
  if (Date.parse(ev.validUntilUtc) <= now.getTime()) errs.push('evidence already expired at registration');
  if (Date.parse(ev.executedAtUtc) > now.getTime()) errs.push('evidence timestamp is in the future');
  return { row, errs };
}

// Pure: returns { ok, errors, manifest, ref }. Idempotent on an identical ref; refuses a second different file.
export function registerRecord({ manifest, recordBytes, recordFile, now = new Date() }) {
  const fail = (errors) => ({ ok: false, errors, manifest: null, ref: null });
  if (!(now instanceof Date) || !Number.isFinite(now.getTime())) return fail(['now must be a valid Date']);
  const mErrs = validateManifest(manifest);
  if (mErrs.length) return fail(mErrs.map((e) => `manifest: ${e}`));
  if (!isStr(recordFile) || isAbsolute(recordFile) || recordFile.split(/[\\/]/).includes('..')) return fail(['record path must be relative and inside the manifest directory']);
  let ev;
  try { ev = JSON.parse(String(recordBytes)); } catch { return fail(['record is not JSON']); }
  const rErrs = validateRecord(ev);
  if (rErrs.length) return fail(rErrs);
  const { row, errs } = checkAgainstRow(ev, manifest, now);
  if (errs.length) return fail(errs);
  const norm = posix.normalize(recordFile.split('\\').join('/'));
  if (norm === '.' || norm.startsWith('../') || norm.startsWith('/') || norm.endsWith('/')) return fail(['record path must be a relative file path inside the manifest directory']);
  const keyOf = (f) => posix.normalize(String(f).split('\\').join('/')).toLowerCase();
  const ref = { file: norm, sha256: sha256Hex(recordBytes) };
  const next = JSON.parse(JSON.stringify(manifest));
  const nrow = next.rows.find((r) => r.id === row.id);
  const elsewhere = next.rows.filter((r) => r.id !== nrow.id).flatMap((r) => r.evidence.map((e) => ({ id: r.id, e }))).find((x) => keyOf(x.e.file) === keyOf(ref.file));
  if (elsewhere) return fail([`${ref.file} is already registered on row ${elsewhere.id}; one evidence file backs one row, add a new file name`]);
  const same = nrow.evidence.find((e) => keyOf(e.file) === keyOf(ref.file));
  if (same) {
    if (same.sha256 === ref.sha256) return { ok: true, errors: [], manifest: next, ref, unchanged: true };
    return fail([`${ref.file} is already registered with a different sha256; add a new file name, never rewrite evidence`]);
  }
  nrow.evidence.push(ref);
  const after = validateManifest(next);
  if (after.length) return fail(after.map((e) => `result: ${e}`));
  return { ok: true, errors: [], manifest: next, ref, unchanged: false };
}

function cli(argv) {
  const [cmd, record, ...rest] = argv;
  const usage = 'usage: check|register <record.json> [--manifest path] [--write] [--now ISO]';
  if (!['check', 'register'].includes(cmd) || !record) { console.error(usage); return 2; }
  let manifestOpt; let nowOpt; let write = false;
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    if (a === '--write') write = true;
    else if ((a === '--manifest' || a === '--now') && i + 1 < rest.length && !rest[i + 1].startsWith('--')) { if (a === '--manifest') manifestOpt = rest[++i]; else nowOpt = rest[++i]; }
    else { console.error(`unknown or incomplete option ${a}; ${usage}`); return 2; }
  }
  if (cmd === 'check' && write) { console.error('--write is only valid with register'); return 2; }
  const manifestPath = resolve(manifestOpt ?? DEFAULT_MANIFEST);
  const isFile = (f) => { try { return statSync(f).isFile(); } catch { return false; } };
  if (!isFile(record) || !isFile(manifestPath)) { console.error('record or manifest not found (must be files)'); return 2; }
  const now = new Date(nowOpt ?? Date.now());
  if (Number.isNaN(now.getTime())) { console.error('--now is not a valid timestamp'); return 2; }
  let manifest;
  try { manifest = JSON.parse(readFileSync(manifestPath, 'utf8')); } catch { console.error('manifest is not JSON'); return 2; }
  const rel = relative(dirname(manifestPath), resolve(record));
  const res = registerRecord({ manifest, recordBytes: readFileSync(record), recordFile: rel, now: now });
  if (!res.ok) { for (const e of res.errors) console.error(`REFUSED: ${e}`); return 2; }
  console.log(`${RECORD_VERSION} OK ${res.ref.file} sha256=${res.ref.sha256}${res.unchanged ? ' (already registered)' : ''}`);
  if (cmd === 'register' && write) {
    if (!res.unchanged) writeFileSync(manifestPath, `${JSON.stringify(res.manifest, null, 2)}\n`);
    console.log(res.unchanged ? 'manifest unchanged' : `manifest updated: ${manifestPath}`);
  } else if (cmd === 'register') console.log('dry run (no --write): manifest not modified');
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exit(cli(process.argv.slice(2)));
