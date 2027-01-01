#!/usr/bin/env node
// AH-C2 criterion 5 (Zero authoritative copies) evidence record emitter. Pure and offline: no database, no network, no AWS; reads local files, writes at most one
// new file. Never edits the manifest and never says MET (ah-c2-verify computes that with two independent verifiers, one foreign family).
//
// Row 5 (manifest) wants MEASURED evidence, environment TEST, nonowned_tables_undocumented == 0, quarantine_rows == 9663, quarantine_hash_equal == 1; repos clinic, marketplace,
// provider-services. No tool emits nonowned_tables_undocumented: it is derived as the sum over the three catalog-ownership-diff reports (kiorly_provider = PROVIDER,
// kiorly_marketplace = MARKETPLACE, platform = PLATFORM) of summary.nonOwnedUnexcusedCount + summary.unmappedCount. Until now the record was hand-assembled (risk of a fabricated record).
// This tool takes RAW inputs and recomputes all three metrics; operator-typed metrics are refused and a claim must equal the recomputation.
// Input results file: { raw: { file, sha256 }, reports: [ { db, file, sha256 } x3 ], meta: { shaSet: { <row repos> }, verifiers: [{agent, session} x2, one foreign to the row authors], claimed: { nonowned_tables_undocumented, quarantine_rows, quarantine_hash_equal }, command? } }
// Raw file: { environment: "TEST", runId, targetHost (named non-local TEST host), executedAtUtc (strict ISO), quarantine: { table, before: { rows, hash }, after: { rows, hash } } }
// Fail closed (exit 1, no file): non-TEST environment, missing runId, local or non-named host (same strict rule as C08/C11/C12), non strict/future/stale (> 72 h) time, fixture marker (notEvidence,
// kind local_fixture_aggregate), typed metrics, unknown fields, missing, duplicate or unknown database report, a report that is not a catalog-ownership-diff result with criterionClaim NONE and
// dropsProposed false, counts that are not integers or disagree with unmappedTables[], quarantine rows that are not integers, hashes that are not hex, connection string, hash mismatch, oversize,
// shaSet not the supplied head, verifiers missing or not foreign. A before/after difference is measured (hash_equal 0) and then fails the row threshold: the record is not written.
// BINDING LIMIT: the raw file declares environment, runId, host and the quarantine counts itself; sha256 proves only that it was not changed after recording. The record says operator-attested.
// Usage: node scripts/separation/c05-evidence.mjs --results in.json --heads heads.json --out evidence/c05.json [--manifest m.json]
// Exit: 0 written, 1 refused (nothing written), 2 usage or unreadable input.
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve, basename } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { validateRecord, checkAgainstRow } from './ah-c2-evidence-record.mjs';

export const MAX_FILE_BYTES = 5 * 1024 * 1024;
const HERE = dirname(fileURLToPath(import.meta.url));
const DEFAULT_MANIFEST = join(HERE, '..', '..', '_docs', 'separation', 'ah-c2-manifest.json');
const HEX40 = /^[0-9a-f]{40}$/;
const HEX64 = /^[0-9a-f]{64}$/;
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;
const strictIso = (v) => { const m = typeof v === 'string' ? ISO.exec(v) : null; if (!m) return false; const [y, mo, d, h, mi, s] = [v.slice(0, 4), v.slice(5, 7), v.slice(8, 10), v.slice(11, 13), v.slice(14, 16), v.slice(17, 19)].map(Number); if (h > 23 || mi > 59 || s > 59) return false; const dt = new Date(Date.UTC(y, mo - 1, d)); return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d; };
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isStr = (v) => typeof v === 'string' && v.trim().length > 0;
const isCount = (v) => Number.isInteger(v) && v >= 0;
const placeholder = (s) => /^(.)\1{39}$/.test(s);
export const sha256Hex = (b) => createHash('sha256').update(b).digest('hex');
const familyOf = (agent, families) => families.find((f) => f.prefixes.some((p) => String(agent).startsWith(p)))?.family ?? null;
export const DATABASES = ['kiorly_provider', 'kiorly_marketplace', 'platform'];


// Host predicate ported from c11-evidence.mjs (C11 head 9f2c50af6) so both emitters share one contract; C12 additionally refuses every IP literal and trailing-dot names.
/** Parses an IPv6 literal (with :: compression and optional dotted IPv4 tail) to 8 16-bit groups, or null. */
function parseIPv6(h) {
  let t = h;
  const v4 = /^(.*:)(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(t);
  if (v4) {
    const o = v4.slice(2).map(Number);
    if (o.some((x) => x > 255)) return null;
    t = `${v4[1]}${((o[0] << 8) | o[1]).toString(16)}:${((o[2] << 8) | o[3]).toString(16)}`;
  }
  if (!/^[0-9a-f:]+$/.test(t) || t.includes(':::')) return null;
  const halves = t.split('::');
  if (halves.length > 2) return null;
  const part = (x) => (x === '' ? [] : x.split(':'));
  const head = part(halves[0]); const tail = halves.length === 2 ? part(halves[1]) : [];
  const fill = 8 - head.length - tail.length;
  if (halves.length === 2 ? fill < 1 : fill !== 0) return null;
  const all = [...head, ...Array(halves.length === 2 ? fill : 0).fill('0'), ...tail];
  if (all.some((x) => !/^[0-9a-f]{1,4}$/.test(x))) return null;
  return all.map((x) => parseInt(x, 16));
}

/** True when a header targetHost cannot be a named TEST environment: loopback, RFC1918, CGNAT, link-local, private/link-local IPv6, numeric or hex IP forms, single-label names, and .localhost/.local/.internal/.lan/.home.arpa names. A dotted DNS name, or a public IPv4 literal, passes (a TEST box may be a bare public address). Same LOG_NOT_TEST contract as before. */
export function isNonTestHost(raw) {
  let h = String(raw).trim().toLowerCase();
  if (h === '') return true;
  const br = /^\[([^\]]*)\](?::\d+)?$/.exec(h);
  if (br) h = br[1]; else if ((h.match(/:/g) ?? []).length === 1) h = h.replace(/:\d+$/, '');
  h = h.replace(/\.$/, '');
  if (h.includes(':')) { // IPv6 literal
    const g = parseIPv6(h);
    if (!g) return true; // not a parseable IPv6 literal
    if (g.slice(0, 5).every((x) => x === 0) && g[5] === 0xffff) return isNonTestHost(`${g[6] >> 8}.${g[6] & 255}.${g[7] >> 8}.${g[7] & 255}`); // IPv4-mapped, dotted or hex
    if (g.every((x) => x === 0)) return true; // ::
    if (g.slice(0, 7).every((x) => x === 0) && g[7] === 1) return true; // ::1
    return (g[0] & 0xfe00) === 0xfc00 || (g[0] & 0xffc0) === 0xfe80; // fc00::/7 unique-local, fe80::/10 link-local
  }
  const labels = h.split('.');
  if (labels.every((l) => /^(0x[0-9a-f]+|\d+)$/.test(l))) { // numeric form: dotted quad, or decimal/hex/short forms
    if (labels.length !== 4 || labels.some((l) => !/^\d{1,3}$/.test(l) || Number(l) > 255)) return true;
    const [a, b] = labels.map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
  }
  if (labels.length < 2) return true; // localhost, single-label names
  return /\.(localhost|local|internal|lan|home\.arpa)$/.test(h);
}

/** Strict RFC 1123 host[:port] rule, shared textually by C11 and C12: no trimming (whitespace anywhere fails), 1-63 char alnum labels with inner hyphens only, no empty label, name <= 253, optional numeric port 1-65535. */
function isRfc1123HostPort(h) {
  const m = /^([^:]*)(?::([0-9]{1,5}))?$/.exec(h);
  if (!m || (m[2] !== undefined && !(Number(m[2]) >= 1 && Number(m[2]) <= 65535))) return false;
  return m[1].length >= 1 && m[1].length <= 253 && m[1].split('.').every((l) => /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/i.test(l));
}

/** True when a header targetHost is a bare hostname or IP literal with an optional port, no trimming: no userinfo, whitespace, slash, backslash, ?, #, scheme, trailing dot, empty or hyphen-edged label, non-ASCII character or out-of-range port, and no .test name (same named-host rule as C12; C11 still accepts public IP literals, C12 refuses every IP literal). */
export function isBareHostSyntax(raw) {
  const h = String(raw);
  const v6 = /^\[([0-9a-f:.]+)\](?::([0-9]{1,5}))?$/i.exec(h);
  if (v6) return v6[2] === undefined || (Number(v6[2]) >= 1 && Number(v6[2]) <= 65535); // IPv6 literal, bracketed
  if (/^[0-9a-f:.]+$/i.test(h) && (h.match(/:/g) ?? []).length >= 2) return true; // IPv6 literal, bare
  return isRfc1123HostPort(h) && !/\.test(:\d+)?$/i.test(h);
}

/** Reads one bound file. Returns { buf } or { refusal }. */
function bindFile(ref, readFile) {
  if (!isObj(ref) || !isStr(ref.file) || !HEX64.test(ref.sha256 ?? '')) return { refusal: { code: 'RAW_MISSING', message: 'raw file and a 64-hex sha256 are required' } };
  let buf;
  try { buf = readFile(ref.file); } catch { return { refusal: { code: 'RAW_MISSING', message: `${ref.file} cannot be read` } }; }
  if (buf.length > MAX_FILE_BYTES) return { refusal: { code: 'RAW_TOO_LARGE', message: `${ref.file} is larger than ${MAX_FILE_BYTES} bytes` } };
  if (sha256Hex(buf) !== ref.sha256) return { refusal: { code: 'RAW_HASH_MISMATCH', message: `sha256 of ${ref.file} differs from the recorded sha256` } };
  return { buf };
}

/** Shared raw-header checks (same contract as C08/C11/C12): fixture marker, TEST only, runId, strict named host, strict ISO time, not future, not stale, no connection string. Returns executedMs or null. */
function checkHeader(doc, ctx, now, refuse, extraAllowed) {
  const unknownRaw = Object.keys(doc).filter((k) => !['schema', 'environment', 'runId', 'targetHost', 'executedAtUtc', 'notEvidence', 'kind', 'metrics', 'measured', ...extraAllowed].includes(k));
  for (const k of unknownRaw) refuse('UNKNOWN_FIELD', `raw.${k} is not a recognised field (unknown fields are refused, not ignored)`);
  if (doc.notEvidence !== undefined || doc.kind === 'local_fixture_aggregate' || 'metrics' in doc) refuse('FIXTURE_AGGREGATE', 'raw file carries a fixture aggregate marker or an aggregate result; a local fixture aggregate is never evidence');
  if ('measured' in doc) refuse('TYPED_MEASURED', 'raw.measured is refused: metrics are recomputed');
  if (doc.environment !== 'TEST') refuse('ENV_NOT_TEST', 'raw environment must be exactly TEST');
  if (!isStr(doc.runId)) refuse('RUN_ID_MISSING', 'raw runId is required');
  const h = typeof doc.targetHost === 'string' ? doc.targetHost : '';
  if (!h || !isBareHostSyntax(h) || isNonTestHost(h) || h.includes('[') || (h.match(/:/g) ?? []).length > 1 || h.replace(/:\d+$/, '').split('.').every((x) => /^(0x[0-9a-f]+|\d+)$/i.test(x)) || !h.includes('.')) refuse('HOST_NOT_TEST', 'raw targetHost is not a named non-local TEST host');
  if (/postgres(ql)?:\/\//i.test(JSON.stringify(doc))) refuse('CONNECTION_STRING', 'raw file contains a connection string; never record URLs');
  if (!strictIso(doc.executedAtUtc)) { refuse('TIME_INVALID', 'raw executedAtUtc must be a strict ISO UTC time ending in Z'); return null; }
  const ms = Date.parse(doc.executedAtUtc);
  if (ms > now.getTime()) refuse('RUN_FUTURE', 'run time is in the future');
  else if (now.getTime() - ms > ctx.maxHours * 3_600_000) refuse('RUN_STALE', `run is older than ${ctx.maxHours} hours`);
  return ms;
}

/** Parses one bound JSON file into an object or records a refusal. */
function loadJson(ref, readFile, refuse, label) {
  const b = bindFile(ref, readFile);
  if (b.refusal) { refuse(b.refusal.code, `${label}: ${b.refusal.message}`); return null; }
  try { const d = JSON.parse(b.buf.toString('utf8')); if (isObj(d)) return d; } catch { /* falls through */ }
  refuse('RAW_MALFORMED', `${label} is not a valid JSON object`); return null;
}

function checkShaAndVerifiers(meta, ctx, opts, refuse) {
  const shaSet = {};
  for (const repo of ctx.repos) {
    const v = meta?.shaSet?.[repo];
    if (!HEX40.test(v ?? '') || placeholder(v)) refuse('SHASET_INVALID', `meta.shaSet.${repo} must be 40 lowercase hex and not a placeholder`);
    else { shaSet[repo] = v; if (opts.heads && opts.heads[repo] !== v) refuse('SHASET_MISMATCH', `meta.shaSet.${repo} differs from the supplied head`); }
    if (opts.heads && (!HEX40.test(opts.heads[repo] ?? '') || placeholder(opts.heads[repo]))) refuse('HEADS_INVALID', `supplied heads file has no valid head for ${repo}`);
  }
  const vs = Array.isArray(meta?.verifiers) ? meta.verifiers : [];
  const fam = vs.map((v) => (isObj(v) && isStr(v.agent) && isStr(v.session) ? familyOf(v.agent, ctx.families) : null));
  const foreign = new Set(fam.filter((f) => f && !ctx.authorFamilies.has(f))).size; // distinct foreign families
  if (vs.length < ctx.minVerifiers || fam.some((f) => f === null) || new Set(vs.map((v) => v?.session)).size !== vs.length || foreign < ctx.minForeign) refuse('VERIFIERS_INVALID', `need ${ctx.minVerifiers} named verifiers with distinct sessions, at least ${ctx.minForeign} of a family that did not author the row`);
  return { shaSet, vs };
}

function rowContextFor(manifest, id, want, label) {
  const row = Array.isArray(manifest?.rows) ? manifest.rows.find((r) => r.id === id) : undefined;
  const hours = manifest?.policy?.maxEvidenceAgeHours;
  if (!row || !Array.isArray(row.applicableRepos) || row.applicableRepos.length === 0) throw new Error(`manifest has no usable row ${id}`);
  if (!(Number.isFinite(hours) && hours > 0)) throw new Error('manifest policy.maxEvidenceAgeHours missing');
  if (!row.allowedEnvironments?.includes('TEST') || !row.requiredEvidenceKinds?.includes('MEASURED')) throw new Error(`row ${id} no longer asks for MEASURED evidence in TEST`);
  const checks = row.threshold?.checks ?? [];
  if (!(checks.length === Object.keys(want).length && Object.entries(want).every(([m, v]) => checks.some((c) => c.metric === m && c.op === '==' && c.value === v)))) throw new Error(`row ${id} threshold changed shape; this tool only emits ${label}`);
  const minVerifiers = row.verifierRequirement?.minVerifiers;
  const minForeign = row.verifierRequirement?.minForeignFamily;
  if (!(Number.isInteger(minVerifiers) && Number.isInteger(minForeign))) throw new Error(`row ${id} verifierRequirement missing`);
  const authorFamilies = (row.authors ?? []).map((a) => familyOf(a.agent, manifest.policy.families ?? []));
  return { repos: row.applicableRepos, maxHours: hours, minVerifiers, minForeign, authorFamilies: new Set(authorFamilies), families: manifest.policy.families ?? [], manifest };
}

const unknownKeys = (o, allowed, where, refuse) => { if (isObj(o)) for (const k of Object.keys(o)) if (!allowed.includes(k)) refuse('UNKNOWN_FIELD', `${where}.${k} is not a recognised field (unknown fields are refused, not ignored)`); };

export const CRITERION = 5;
export const DETAIL_TAG = 'c05-evidence/1 detail';
export const REPORT_DBS = { kiorly_provider: 'PROVIDER', kiorly_marketplace: 'MARKETPLACE', platform: 'PLATFORM' };
const TYPED_KEYS = ['nonowned_tables_undocumented', 'quarantine_rows', 'quarantine_hash_equal', 'measured', 'executedAtUtc', 'validUntilUtc'];
const HASH = /^[0-9a-f]{8,64}$/;
const TABLE_NAME = /^[A-Za-z_][A-Za-z0-9_]{0,62}$/;

/** Row 5 and policy from the manifest, or throws (fail closed). */
export function rowContext(manifest) {
  const ctx = rowContextFor(manifest, CRITERION, { nonowned_tables_undocumented: 0, quarantine_rows: 9663, quarantine_hash_equal: 1 }, 'the three row 5 metrics');
  // the row pins the quarantine hash only in its threshold text ("hash 2c91ba79 equal before and after"); fail closed if it is gone
  const row = manifest.rows.find((r) => r.id === CRITERION);
  const m = /\bhash ([0-9a-f]{8,64})\b/.exec(typeof row?.threshold?.text === 'string' ? row.threshold.text : '');
  if (!m) throw new Error('row 5 threshold text carries no pinned quarantine hash');
  return { ...ctx, pinHash: m[1] };
}

/** Undocumented non-owned table count of one catalog-ownership-diff report, or null with refusals. */
function reportCount(rep, want, label, refuse) {
  if (rep.tool !== 'catalog-ownership-diff') { refuse('REPORT_INVALID', `${label}: tool is not catalog-ownership-diff`); return null; }
  if (rep.criterionClaim !== 'NONE' || rep.dropsProposed !== false) refuse('REPORT_INVALID', `${label}: must be an unclaimed report that proposes no drops`);
  if (rep.db !== want) refuse('REPORT_DB', `${label}: report db ${String(rep.db)} is not ${want}`);
  const s = rep.summary;
  if (!isObj(s) || !isCount(s.nonOwnedUnexcusedCount) || !isCount(s.unmappedCount) || !isCount(s.tablesPresent)) { refuse('REPORT_INVALID', `${label}: summary counts missing or not integers`); return null; }
  if (s.tablesPresent === 0) refuse('REPORT_INVALID', `${label}: zero tables present is a vacuous scan, never a clean one`);
  if (!Array.isArray(rep.unmappedTables) || rep.unmappedTables.length !== s.unmappedCount) { refuse('REPORT_INCONSISTENT', `${label}: unmappedTables[] does not match summary.unmappedCount`); return null; }
  if (!Array.isArray(rep.nonOwned) || rep.nonOwned.length !== s.nonOwnedPresentCount || s.nonOwnedUnexcusedCount > rep.nonOwned.length) { refuse('REPORT_INCONSISTENT', `${label}: nonOwned[] does not match the summary counts`); return null; }
  if (rep.pass !== (s.nonOwnedUnexcusedCount === 0 && s.unmappedCount === 0) || rep.verdict !== (rep.pass ? 'PASS' : 'FAIL')) refuse('REPORT_INCONSISTENT', `${label}: pass and verdict disagree with the counts`);
  if (/\bnotEvidence\b|local_fixture_aggregate/.test(JSON.stringify(rep))) refuse('FIXTURE_AGGREGATE', `${label}: fixture marker`);
  return s.nonOwnedUnexcusedCount + s.unmappedCount;
}

export function buildEvidence(input, opts) {
  const refusals = [];
  const refuse = (code, message) => refusals.push({ code, message });
  const { ctx } = opts;
  const now = opts.now instanceof Date ? opts.now : new Date(opts.now);
  if (!isObj(input)) return { ok: false, refusals: [{ code: 'BAD_INPUT', message: 'results input is not an object' }] };
  for (const k of TYPED_KEYS) if (k in input) refuse('TYPED_MEASURED', `input.${k} is refused: metrics and time are recomputed from the raw files`);
  unknownKeys(input, ['raw', 'reports', 'meta', ...TYPED_KEYS], 'input', refuse);
  unknownKeys(input.raw, ['file', 'sha256'], 'input.raw', refuse);
  if (Array.isArray(input.reports)) input.reports.forEach((r, n) => unknownKeys(r, ['db', 'file', 'sha256'], `input.reports[${n}]`, refuse));
  unknownKeys(input.meta, ['shaSet', 'verifiers', 'claimed', 'command'], 'input.meta', refuse);
  unknownKeys(input.meta?.claimed, ['nonowned_tables_undocumented', 'quarantine_rows', 'quarantine_hash_equal'], 'input.meta.claimed', refuse);
  unknownKeys(input.meta?.shaSet, ctx.repos, 'input.meta.shaSet', refuse);
  if (Array.isArray(input.meta?.verifiers)) input.meta.verifiers.forEach((v, n) => unknownKeys(v, ['agent', 'session'], `input.meta.verifiers[${n}]`, refuse));
  const meta = isObj(input.meta) ? input.meta : null;
  if (!meta) refuse('META_MISSING', 'input.meta is required');
  const readFile = opts.readFile ?? (() => { throw new Error('no reader'); });
  const doc = loadJson(input.raw, readFile, refuse, 'raw file');
  let executedMs = null; let measured = null;
  if (doc) {
    executedMs = checkHeader(doc, ctx, now, refuse, ['quarantine']);
    const q = doc.quarantine;
    let qRows = null; let qEqual = null;
    if (!isObj(q)) refuse('QUARANTINE_MISSING', 'raw.quarantine {table, before, after} is required (unknown is never zero)');
    else {
      unknownKeys(q, ['table', 'before', 'after'], 'raw.quarantine', refuse);
      if (!(typeof q.table === 'string' && TABLE_NAME.test(q.table))) refuse('QUARANTINE_INVALID', 'raw.quarantine.table must be an exact table name');
      const sides = ['before', 'after'].map((k) => { const x = q[k]; unknownKeys(x, ['rows', 'hash'], `raw.quarantine.${k}`, refuse); return isObj(x) && isCount(x.rows) && typeof x.hash === 'string' && HASH.test(x.hash) ? x : null; });
      if (sides.some((x) => x === null)) refuse('QUARANTINE_INVALID', 'raw.quarantine before and after each need an integer rows and a lowercase hex hash (8 to 64 chars)');
      else if (sides[0].hash === sides[1].hash && !(sides[1].hash.startsWith(ctx.pinHash) || ctx.pinHash.startsWith(sides[1].hash))) refuse('QUARANTINE_HASH_PIN', `raw.quarantine hash differs from the manifest-pinned value ${ctx.pinHash} (equal before and after is not enough; a before/after drift is refused by the record check)`);
      else { qRows = sides[1].rows; qEqual = sides[0].rows === sides[1].rows && sides[0].hash === sides[1].hash ? 1 : 0; }
    }
    const list = Array.isArray(input.reports) ? input.reports : [];
    const seen = new Map();
    for (const r of list) {
      if (!isObj(r) || !Object.hasOwn(REPORT_DBS, r.db)) { refuse('REPORT_DB', `unknown or malformed report entry ${isObj(r) ? String(r.db) : ''}`); continue; }
      if (seen.has(r.db)) { refuse('REPORT_DUPLICATE', `duplicate report for ${r.db}`); continue; }
      seen.set(r.db, r);
    }
    let nonowned = 0; let complete = true;
    for (const db of Object.keys(REPORT_DBS)) {
      const r = seen.get(db);
      if (!r) { refuse('REPORT_MISSING', `missing report for ${db} (unknown is never zero)`); complete = false; continue; }
      const rep = loadJson(r, readFile, refuse, `report ${db}`);
      const n = rep ? reportCount(rep, REPORT_DBS[db], `report ${db}`, refuse) : null;
      if (n === null) complete = false; else nonowned += n;
    }
    if (complete && qRows !== null && refusals.length === 0) {
      measured = { nonowned_tables_undocumented: nonowned, quarantine_rows: qRows, quarantine_hash_equal: qEqual };
      const c = meta?.claimed;
      if (!isObj(c)) refuse('CLAIM_MISSING', 'meta.claimed is required (cross-check against the recomputation)');
      else if (Object.keys(measured).some((k) => c[k] !== measured[k])) refuse('CLAIM_MISMATCH', 'claimed counts differ from the recomputation');
    }
  }
  const { shaSet, vs } = checkShaAndVerifiers(meta, ctx, opts, refuse);
  if (refusals.length || !measured || executedMs === null) return { ok: false, refusals: refusals.length ? refusals : [{ code: 'INCOMPLETE', message: 'raw files could not be evaluated' }] };

  const evidence = {
    criterion: CRITERION, kind: 'MEASURED', environment: 'TEST', mockOnly: false, skipped: 0, runId: doc.runId,
    command: isStr(meta.command) ? meta.command : 'catalog-ownership-diff.mjs x3 (PROVIDER, MARKETPLACE, PLATFORM) and the P5a quarantine before/after comparison (TEST window)',
    expected: 'nonowned_tables_undocumented == 0 and quarantine_rows == 9663 and quarantine_hash_equal == 1',
    actual: `nonowned_tables_undocumented == ${measured.nonowned_tables_undocumented} and quarantine_rows == ${measured.quarantine_rows} and quarantine_hash_equal == ${measured.quarantine_hash_equal}`,
    measured, shaSet, executedAtUtc: new Date(executedMs).toISOString(), validUntilUtc: new Date(executedMs + ctx.maxHours * 3_600_000).toISOString(),
    notes: `${DETAIL_TAG} ${JSON.stringify({
      tool: 'c05-evidence/1.0.0',
      raw: { file: input.raw.file, sha256: input.raw.sha256, runId: doc.runId, targetHost: doc.targetHost, table: doc.quarantine.table },
      reports: input.reports.map((r) => ({ db: r.db, file: r.file, sha256: r.sha256 })),
      verifiers: vs.map((v) => ({ agent: v.agent, session: v.session })),
      limits: ['operator-attested: environment, runId, targetHost and the quarantine counts are self-declared in the raw file; the sha256 proves only that it was not changed after recording', 'the three reports are operator-run tool outputs bound by sha256; their catalogs are not re-read'],
      note: 'Emitted from recorded files; not a verdict. The criterion state comes only from ah-c2-verify with two independent verifiers.',
    })}`,
  };
  const rErrs = [...validateRecord(evidence), ...checkAgainstRow(evidence, ctx.manifest, now).errs];
  if (rErrs.length) return { ok: false, refusals: rErrs.map((e) => ({ code: 'RECORD_INVALID', message: e })) };
  return { ok: true, evidence };
}

function arg(name, argv) { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : undefined; }
function readJson(path) { return JSON.parse(readFileSync(resolve(path), 'utf8')); }

export function main(argv = process.argv.slice(2), io = { out: (s) => process.stdout.write(s), err: (s) => process.stderr.write(s) }) {
  const resultsPath = arg('--results', argv); const outPath = arg('--out', argv);
  if (!resultsPath || !outPath || !arg('--heads', argv)) { io.err('usage: c05-evidence.mjs --results in.json --heads heads.json --out evidence.json [--manifest m.json]\n'); return 2; }
  let input; let ctx; let heads;
  try { input = readJson(resultsPath); ctx = rowContext(readJson(arg('--manifest', argv) ?? DEFAULT_MANIFEST)); heads = readJson(arg('--heads', argv)); } catch (e) { io.err(`usage error: ${e.message}\n`); return 2; }
  const nowArg = arg('--now', argv);
  const testClock = process.env.KIORLY_C05_EVIDENCE_TEST === '1';
  if (nowArg !== undefined && !testClock) io.err('warning: --now ignored outside tests\n');
  const now = new Date(testClock && nowArg !== undefined ? nowArg : Date.now());
  if (Number.isNaN(now.getTime())) { io.err('usage error: --now is not a valid timestamp\n'); return 2; }
  if (existsSync(resolve(outPath))) { io.err('refused: output file already exists, never overwritten\n'); return 1; }
  const baseDir = dirname(resolve(resultsPath));
  const readCapped = (p) => { const f = resolve(baseDir, p); if (statSync(f).size > MAX_FILE_BYTES) return Buffer.alloc(MAX_FILE_BYTES + 1); return readFileSync(f); };
  const r = buildEvidence(input, { now, ctx, heads, readFile: readCapped });
  if (!r.ok) { for (const x of r.refusals) io.err(`REFUSED ${x.code}: ${x.message}\n`); io.err('no evidence file written\n'); return 1; }
  const text = `${JSON.stringify(r.evidence, null, 2)}\n`;
  try { writeFileSync(resolve(outPath), text, { flag: 'wx' }); } catch (e) { io.err(`refused: cannot create output (${e.code ?? e.message})\n`); return 1; }
  io.out(`wrote ${basename(outPath)}\nsha256 ${sha256Hex(text)}\nmeasured ${JSON.stringify(r.evidence.measured)}\nLIMIT operator-attested: environment, runId and targetHost are self-declared in the raw file\nstatus FIXTURE_TESTED tool; this file is evidence input, not a verdict\n`);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = main();
