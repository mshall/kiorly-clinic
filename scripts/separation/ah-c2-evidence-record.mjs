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
import { CLASS_FIELDS, EVIDENCE_CLASSES, validateEvidenceClass } from './ah-c2-evidence-class.mjs';
import { checkProvenance, withinBounds } from './ah-c2-record-provenance.mjs';
import { c14ClassifierErrors } from './c14-classifier-evidence.mjs';
export { stampRecord } from './ah-c2-record-provenance.mjs';
export { CLASS_FIELDS, SOURCE_ENVIRONMENTS, EXECUTION_ENVIRONMENTS, EVIDENCE_CLASSES, validateEvidenceClass } from './ah-c2-evidence-class.mjs';

export const RECORD_VERSION = 'ah-c2-evidence-record/1';
const HERE = dirname(fileURLToPath(import.meta.url));
const DEFAULT_MANIFEST = join(HERE, '..', '..', '_docs', 'separation', 'ah-c2-manifest.json');
const KEYS = new Set(['criterion', 'kind', 'environment', 'command', 'expected', 'actual', 'skipped', 'measured', 'shaSet', 'executedAtUtc', 'validUntilUtc', 'mockOnly', 'runId', 'notes', 'provenance', ...CLASS_FIELDS]);
const REQUIRED = ['criterion', 'kind', 'environment', 'command', 'expected', 'actual', 'skipped', 'measured', 'shaSet', 'executedAtUtc', 'validUntilUtc'];
const KINDS = new Set(['MEASURED', 'FIXTURE_TESTED', 'MOCK', 'CODE-READ', 'UNVERIFIED', 'DEPLOYED']);
const HEX40 = /^[0-9a-f]{40}$/;
const HEX64 = /^[0-9a-f]{64}$/;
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


export function validateRecord(ev) {
  const errs = [];
  if (!isObj(ev)) return ['record must be a JSON object'];
  if (!withinBounds(ev)) return ['record is nested too deeply or is too large (limit 64 levels, 50000 values)'];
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
  if ('provenance' in ev && !isObj(ev.provenance)) errs.push('provenance must be an object (written by stampRecord)');
  errs.push(...validateEvidenceClass(ev));
  if (ev.criterion === 14) errs.push(...c14ClassifierErrors(ev)); // D7b: the classifier result must be in a C14 record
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
  // Q-901 (D-b): the row 7 record must be tool-stamped and satisfy the scratch clauses, the same rule the verifier enforces
  if (row.id === 7 && ev.environment !== 'LOCAL') errs.push('row 7 accepts only LOCAL scratch evidence (open definition D-b)');
  else if (row.id === 7 && ev.kind === 'MEASURED') {
    if (Object.hasOwn(ev, 'evidenceClass')) errs.push('row 7 evidence is the unclassed record: no evidenceClass key is allowed (open definition D-b)');
    else { const pv = checkProvenance(ev); if (pv.state !== null) errs.push(`row 7 provenance refused: ${pv.code}`); }
  }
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
