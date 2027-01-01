#!/usr/bin/env node
// AH-C2 criterion 12 (Marketplace-disabled Business E2E) evidence emitter. Sibling of c03-evidence.mjs. Pure and offline: no database, no network,
// no AWS; reads local files, writes at most one new file. Never edits the manifest and never says MET.
//
// Turns the raw step log of a test-window run (scripts/business-only/journey/evidence.mjs, schema kiorly-business-without-marketplace-evidence/1)
// plus the Marketplace-held access log into steps_pass, steps_non_pass, marketplace_requests. All three are COMPUTED from the two raw files, never typed.
// Input results file:
//   { journey: { file, sha256 }, marketplaceLog: { file, sha256, declaredCount },
//     meta: { environment: "TEST", shaSet: { clinic, marketplace }, verifiers: [{agent, session} x2, one foreign family], command? } }
// Marketplace access log (c12-mp-access/1, NDJSON, my definition, the collector owner must confirm it):
//   line 1 header { schema, environment: "TEST", held: true, runId (= journey runId, case-insensitive), targetHost (named, non-local TEST host), coverageFromUtc, coverageToUtc }; then one { at, method, route, status } per request
//   seen by the held Marketplace; last line { end: true, count }. No footer = truncated = refused.
// Fail closed (exit 1, no file): UNKNOWN is never zero. A missing step, a duplicate step, a step log not finalised, a Marketplace log that does not
// cover the whole journey window, a truncated log, a declared count that differs from the log, a non-TEST environment in either file, any step not PASS,
// any Marketplace request, a FAIL in an auxiliary step (PREFLIGHT, RESTORE, ROLLBACK-OP, CLEANUP-*), a summary or verdict that disagrees with the steps,
// typed measured values or time, hash mismatch, stale or future run, missing heads, or verifiers missing or not of a foreign family.
// BINDING LIMIT: both files declare `environment: TEST` themselves and carry no host or database identity. The recomputed sha256 proves only that the
// files were not changed after the operator recorded the hashes. This is operator-attested TEST, not forge-proof; the record says so.
// Usage: node scripts/separation/c12-evidence.mjs --results r.json --heads heads.json --out evidence/c12.json [--manifest m.json]
// Exit: 0 written, 1 refused (nothing written), 2 usage or unreadable input.
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve, basename } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { validateRecord, checkAgainstRow } from './ah-c2-evidence-record.mjs';

export const CRITERION = 12;
export const JOURNEY_SCHEMA = 'kiorly-business-without-marketplace-evidence/1';
export const MP_LOG_SCHEMA = 'c12-mp-access/1';
export const MAX_FILE_BYTES = 5 * 1024 * 1024;
export const COVERAGE_MARGIN_MS = 10 * 60_000;
export const DETAIL_TAG = 'c12-evidence/1 detail';
const HERE = dirname(fileURLToPath(import.meta.url));
const DEFAULT_MANIFEST = join(HERE, '..', '..', '_docs', 'separation', 'ah-c2-manifest.json');
const DEFAULT_STEPS = join(HERE, '..', 'business-only', 'journey', 'steps.json');
const HEX40 = /^[0-9a-f]{40}$/;
const HEX64 = /^[0-9a-f]{64}$/;
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;
const strictIso = (v) => { const m = typeof v === 'string' ? ISO.exec(v) : null; if (!m) return false; const [y, mo, d] = v.slice(0, 10).split('-').map(Number); const dt = new Date(Date.UTC(y, mo - 1, d)); return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d && !Number.isNaN(Date.parse(v)); };
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isStr = (v) => typeof v === 'string' && v.trim().length > 0;
const isCount = (v) => Number.isInteger(v) && v >= 0;
const placeholder = (s) => /^(.)\1{39}$/.test(s);
export const sha256Hex = (b) => createHash('sha256').update(b).digest('hex');
const familyOf = (agent, families) => families.find((f) => f.prefixes.some((p) => String(agent).startsWith(p)))?.family ?? null;
const BY_STATUS = (steps) => { const by = {}; for (const s of steps) by[s.status] = (by[s.status] ?? 0) + 1; return by; };
const sameCounts = (a, b) => { const ka = Object.keys(a).sort(); const kb = Object.keys(b).sort(); return ka.length === kb.length && ka.every((k, i) => k === kb[i] && a[k] === b[k]); };

/** Row 12 and policy from the manifest, or throws (fail closed). */
export function rowContext(manifest) {
  const row = Array.isArray(manifest?.rows) ? manifest.rows.find((r) => r.id === CRITERION) : undefined;
  const hours = manifest?.policy?.maxEvidenceAgeHours;
  if (!row || !Array.isArray(row.applicableRepos) || row.applicableRepos.length === 0) throw new Error('manifest has no usable row 12');
  if (!(Number.isFinite(hours) && hours > 0)) throw new Error('manifest policy.maxEvidenceAgeHours missing');
  if (!row.allowedEnvironments?.includes('TEST') || !row.requiredEvidenceKinds?.includes('MEASURED')) throw new Error('row 12 no longer asks for MEASURED evidence in TEST');
  const checks = row.threshold?.checks ?? [];
  const want = { steps_pass: 20, steps_non_pass: 0, marketplace_requests: 0 };
  const okShape = checks.length === 3 && Object.entries(want).every(([m, v]) => checks.some((c) => c.metric === m && c.op === '==' && c.value === v));
  if (!okShape) throw new Error('row 12 threshold changed shape; this tool only emits steps_pass == 20, steps_non_pass == 0 and marketplace_requests == 0');
  const minVerifiers = row.verifierRequirement?.minVerifiers;
  const minForeign = row.verifierRequirement?.minForeignFamily;
  if (!(Number.isInteger(minVerifiers) && Number.isInteger(minForeign))) throw new Error('row 12 verifierRequirement missing');
  const authorFamilies = (row.authors ?? []).map((a) => familyOf(a.agent, manifest.policy.families ?? []));
  return { repos: row.applicableRepos, maxHours: hours, minVerifiers, minForeign, authorFamilies: new Set(authorFamilies), families: manifest.policy.families ?? [], manifest };
}

/** Reads one bound file. Returns { buf } or { refusal }. */
function bindFile(ref, label, readFile) {
  if (!isObj(ref) || !isStr(ref.file) || !HEX64.test(ref.sha256 ?? '')) return { refusal: { code: `${label}_MISSING`, message: `${label.toLowerCase()} file and a 64-hex sha256 are required` } };
  let buf;
  try { buf = readFile(ref.file); } catch { return { refusal: { code: `${label}_MISSING`, message: `${ref.file} cannot be read` } }; }
  if (buf.length > MAX_FILE_BYTES) return { refusal: { code: `${label}_TOO_LARGE`, message: `${ref.file} is larger than ${MAX_FILE_BYTES} bytes` } };
  if (sha256Hex(buf) !== ref.sha256) return { refusal: { code: `${label}_HASH_MISMATCH`, message: `sha256 of ${ref.file} differs from the recorded sha256` } };
  return { buf };
}

/** Parses and checks the journey step log. Pushes refusals; returns { pass, nonPass, startedMs, finishedMs } or null. */
function checkJourney(doc, stepIds, now, maxHours, refuse) {
  if (!isObj(doc) || doc.schema !== JOURNEY_SCHEMA) { refuse('JOURNEY_SCHEMA', `journey file must be ${JOURNEY_SCHEMA}`); return null; }
  if (doc.environment !== 'TEST') refuse('ENV_NOT_TEST', `journey file environment is "${doc.environment}", need TEST (Demo, LOCAL_PRIVATE and scratch runs are never criterion 12 evidence)`);
  if (doc.finishedAt === null || doc.finishedAt === undefined || doc.verdict === null || doc.verdict === undefined) { refuse('JOURNEY_UNFINISHED', 'journey file was never finalised (finishedAt or verdict missing); a crashed run proves nothing'); return null; }
  if (!strictIso(doc.startedAt) || !strictIso(doc.finishedAt) || Date.parse(doc.finishedAt) < Date.parse(doc.startedAt)) { refuse('BAD_TIMESTAMP', 'journey startedAt and finishedAt must be ISO UTC times ending in Z, finish not before start'); return null; }
  const steps = Array.isArray(doc.steps) ? doc.steps : null;
  if (!steps || steps.some((s) => !isObj(s) || !isStr(s.id))) { refuse('JOURNEY_MALFORMED', 'journey steps must be an array of objects with an id'); return null; }
  const bad = steps.filter((s) => !isStr(s.status));
  for (const s of bad) refuse('STEP_STATUS_INVALID', `step ${s.id} has no status`);
  if (bad.length) return null;
  if (!isStr(doc.runId)) refuse('JOURNEY_RUN_ID_MISSING', 'journey file has no runId; the Marketplace log cannot be bound to this run');
  const finishedMs = Date.parse(doc.finishedAt); const startedMs = Date.parse(doc.startedAt);
  if (finishedMs > now.getTime()) refuse('FUTURE_TIMESTAMP', 'journey finishedAt is in the future');
  else if ((now.getTime() - finishedMs) / 3_600_000 > maxHours) refuse('STALE_TIMESTAMP', `journey finishedAt is older than ${maxHours} h`);
  const ids = new Set(stepIds);
  const byId = new Map();
  for (const s of steps) if (ids.has(s.id)) { if (byId.has(s.id)) refuse('DUPLICATE_STEP', `step ${s.id} listed twice`); else byId.set(s.id, s); }
  for (const id of stepIds) if (!byId.has(id)) refuse('STEP_MISSING', `step ${id} is absent from the journey file (missing is UNKNOWN, never a pass)`);
  for (const s of steps) if (!ids.has(s.id)) { if (s.status === 'FAIL') refuse('AUX_STEP_FAILED', `auxiliary step ${s.id} FAILED`); else if (s.status !== 'PASS') refuse('AUX_STEP_NOT_PASS', `auxiliary step ${s.id} has status ${JSON.stringify(s.status)}; only PASS counts`); }
  // declared summary and verdict must match what the steps really say
  if (!isObj(doc.summary) || !sameCounts(doc.summary, BY_STATUS(steps))) refuse('SUMMARY_MISMATCH', 'journey summary is missing or does not match the counted step statuses');
  const anyFail = steps.some((s) => s.status === 'FAIL'); const anyNonPass = steps.some((s) => s.status !== 'PASS');
  const expect = anyFail ? 'FAIL' : anyNonPass ? 'PASS_WITH_NON_GREEN_STEPS' : 'PASS';
  if (doc.verdict !== expect) refuse('VERDICT_MISMATCH', `journey verdict "${doc.verdict}" but the steps say ${expect}`);
  if (doc.verdict === 'FAIL' || anyFail) refuse('JOURNEY_FAILED', 'journey verdict is FAIL');
  const complete = stepIds.every((id) => byId.has(id)) && stepIds.length > 0;
  const pass = stepIds.filter((id) => byId.get(id)?.status === 'PASS').length;
  if (complete && pass !== stepIds.length) refuse('STEPS_NOT_ALL_PASS', `${pass} of ${stepIds.length} steps PASS; ${stepIds.length - pass} not PASS`);
  return complete ? { pass, nonPass: stepIds.length - pass, startedMs, finishedMs, runId: typeof doc.runId === 'string' ? doc.runId.trim() : '' } : null;
}

// Host predicate ported from c11-evidence.mjs (C11 head 8e92475df) so both emitters share one contract; C12 additionally refuses every IP literal and trailing-dot names.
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

const LOCAL_HOST = /^(localhost|127(\.\d{1,3}){3}|\[?::1\]?|0\.0\.0\.0)(:\d+)?$|\.(localhost|local|test)(:\d+)?$/i; // anchored exact local forms; a name merely starting with localhost or 127. is a normal DNS name
const BARE_IP = /^(\d{1,3}\.){3}\d{1,3}(:\d+)?$|^\[[0-9a-f:]+\](:\d+)?$/i;
/** Parses the Marketplace-held access log. Returns { count } or null after pushing refusals. */
function checkMpLog(text, declaredCount, jr, now, maxHours, refuse) {
  const lines = text.split('\n'); if (lines[lines.length - 1] === '') lines.pop();
  const parsed = [];
  for (let i = 0; i < lines.length; i++) { try { const o = JSON.parse(lines[i]); if (!isObj(o)) throw new Error('x'); parsed.push(o); } catch { refuse('MP_LOG_MALFORMED', `marketplace log line ${i + 1} is not a JSON object`); return null; } }
  if (!parsed.length) { refuse('MP_LOG_MALFORMED', 'marketplace log is empty'); return null; }
  const head = parsed[0];
  if (head.schema !== MP_LOG_SCHEMA) { refuse('MP_LOG_SCHEMA', `marketplace log header must be ${MP_LOG_SCHEMA}`); return null; }
  if (head.environment !== 'TEST') refuse('ENV_NOT_TEST', `marketplace log environment is "${head.environment}", need TEST`);
  if (!isStr(head.runId) || !isStr(head.targetHost)) refuse('MP_LOG_UNBOUND', 'marketplace log header needs runId and targetHost (no binding to the journey run or to a TEST host otherwise)');
  else {
    if (jr && jr.runId && head.runId.trim().toLowerCase() !== jr.runId.toLowerCase()) refuse('MP_RUNID_MISMATCH', 'marketplace log runId differs from the journey runId');
    const h = head.targetHost;
    if (isNonTestHost(h) || LOCAL_HOST.test(h) || BARE_IP.test(h) || !isRfc1123HostPort(h) || !h.includes('.')) refuse('MP_LOG_NOT_TEST', `marketplace log targetHost ${h} is not a named non-local TEST host`);
  }
  if (head.held !== true) refuse('MP_NOT_HELD', 'marketplace log does not say the Marketplace was held');
  if (!strictIso(head.coverageFromUtc) || !strictIso(head.coverageToUtc)) { refuse('BAD_TIMESTAMP', 'marketplace log coverageFromUtc and coverageToUtc must be ISO UTC times ending in Z'); return null; }
  const from = Date.parse(head.coverageFromUtc); const to = Date.parse(head.coverageToUtc);
  if (from > to) refuse('BAD_TIMESTAMP', 'marketplace log coverage ends before it starts');
  if (jr && (from > jr.startedMs || to < jr.finishedMs)) refuse('MP_COVERAGE_GAP', 'marketplace log does not cover the whole journey window, so "no requests" is UNKNOWN');
  if (jr && (jr.startedMs - from > COVERAGE_MARGIN_MS || to - jr.finishedMs > COVERAGE_MARGIN_MS)) refuse('MP_COVERAGE_TOO_WIDE', `marketplace log coverage extends more than ${COVERAGE_MARGIN_MS / 60000} min beyond the journey window; a wide window does not vouch for this run`);
  if (to > now.getTime()) refuse('MP_COVERAGE_FUTURE', 'marketplace log coverageToUtc is in the future');
  else if ((now.getTime() - to) / 3_600_000 > maxHours) refuse('MP_COVERAGE_STALE', `marketplace log coverage ended more than ${maxHours} h ago`);
  const last = parsed[parsed.length - 1];
  if (parsed.length < 2 || last.end !== true) { refuse('MP_LOG_TRUNCATED', 'marketplace log has no footer line { end: true, count }'); return null; }
  const reqs = parsed.slice(1, -1); let bad = false;
  for (const r of reqs) {
    if (r.end === true || !strictIso(r.at) || !isStr(r.method) || !Number.isInteger(r.status) || Date.parse(r.at) < from || Date.parse(r.at) > to) bad = true;
  }
  if (bad) { refuse('MP_LOG_MALFORMED', 'marketplace log has a request line without a valid timestamp, method or status, a line after the footer, or a request outside the coverage'); return null; }
  if (!isCount(declaredCount)) { refuse('MP_COUNT_MISSING', 'marketplaceLog.declaredCount must be a non-negative integer'); return null; }
  if (last.count !== reqs.length || declaredCount !== reqs.length) { refuse('MP_COUNT_MISMATCH', `log has ${reqs.length} request line(s), footer says ${last.count}, declared ${declaredCount}`); return null; }
  if (reqs.length > 0) refuse('MP_REQUESTS_NONZERO', `${reqs.length} request(s) reached the held Marketplace`);
  return { count: reqs.length, runId: head.runId, targetHost: head.targetHost };
}

/** Returns { ok: true, evidence } or { ok: false, refusals: [{code, message}] }. Never throws on bad data. opts: { now, ctx, heads, readFile(path) -> Buffer, stepIds } */
export function buildEvidence(input, opts) {
  const refusals = [];
  const refuse = (code, message) => refusals.push({ code, message });
  const { ctx } = opts;
  const now = opts.now instanceof Date ? opts.now : new Date(opts.now);
  if (!isObj(input)) return { ok: false, refusals: [{ code: 'BAD_INPUT', message: 'results input is not an object' }] };
  for (const k of ['steps_pass', 'steps_non_pass', 'marketplace_requests', 'measured']) if (k in input) refuse('TYPED_MEASURED', `input.${k} is refused: the metrics are computed from the raw files`);
  const meta = isObj(input.meta) ? input.meta : null;
  if (!meta) refuse('META_MISSING', 'input.meta is required');
  const stepIds = opts.stepIds;
  if (!Array.isArray(stepIds) || stepIds.length === 0 || new Set(stepIds).size !== stepIds.length) refuse('STEP_LIST_INVALID', 'the list of journey step ids (steps.json) is missing or invalid');

  const j = bindFile(input.journey, 'JOURNEY', opts.readFile ?? (() => { throw new Error('no reader'); }));
  if (j.refusal) refuse(j.refusal.code, j.refusal.message);
  const m = bindFile(input.marketplaceLog, 'MP_LOG', opts.readFile ?? (() => { throw new Error('no reader'); }));
  if (m.refusal) refuse(m.refusal.code, m.refusal.message);

  let jr = null; let mp = null; let doc = null;
  if (j.buf) {
    try { doc = JSON.parse(j.buf.toString('utf8')); } catch { refuse('JOURNEY_MALFORMED', 'journey file is not valid JSON'); }
    if (doc !== null && Array.isArray(stepIds) && stepIds.length) jr = checkJourney(doc, stepIds, now, ctx.maxHours, refuse);
  }
  if (m.buf) mp = checkMpLog(m.buf.toString('utf8'), input.marketplaceLog.declaredCount, jr ?? (doc && strictIso(doc.startedAt) && strictIso(doc.finishedAt) ? { startedMs: Date.parse(doc.startedAt), finishedMs: Date.parse(doc.finishedAt), runId: isStr(doc.runId) ? doc.runId.trim() : '' } : null), now, ctx.maxHours, refuse);

  if (meta) {
    if (meta.environment !== 'TEST') refuse('ENV_NOT_TEST', 'meta.environment must be exactly TEST (scratch, local and Demo runs are never criterion 12 evidence)');
    if (meta.mockOnly !== undefined && meta.mockOnly !== false) refuse('MOCK', 'meta.mockOnly must be absent or false');
    if ('executedAtUtc' in meta) refuse('TYPED_TIME', 'meta.executedAtUtc is refused: the time is derived from the journey finishedAt');
    if ('measured' in meta) refuse('TYPED_MEASURED', 'meta.measured is refused: the metrics are computed from the raw files');
    if (meta.command !== undefined && !isStr(meta.command)) refuse('NO_COMMAND', 'meta.command, when given, must be a non-empty string');
    const vs = Array.isArray(meta.verifiers) ? meta.verifiers : [];
    const okV = vs.filter((v) => isObj(v) && isStr(v.agent) && isStr(v.session));
    if (okV.length !== vs.length || new Set(okV.map((v) => v.session)).size < ctx.minVerifiers) refuse('VERIFIERS_MISSING', `meta.verifiers needs at least ${ctx.minVerifiers} entries with agent and distinct session`);
    else if (new Set(okV.map((v) => v.agent)).size < ctx.minVerifiers) refuse('VERIFIERS_NOT_FOREIGN', `meta.verifiers needs ${ctx.minVerifiers} distinct agents, not one agent twice`);
    else {
      const fams = okV.map((v) => familyOf(v.agent, ctx.families));
      const foreign = okV.filter((v, i) => fams[i] !== null && !ctx.authorFamilies.has(fams[i]));
      if (foreign.length < ctx.minForeign) refuse('VERIFIERS_NOT_FOREIGN', `${foreign.length} verifier(s) of a family foreign to the row authors, need ${ctx.minForeign}`);
    }
  }

  if (!opts.heads) refuse('HEADS_REQUIRED', 'candidate heads are required (--heads); a self-declared shaSet is never accepted alone');
  if (meta && isObj(meta.shaSet)) for (const k of Object.keys(meta.shaSet)) if (!ctx.repos.includes(k)) refuse('SHASET_EXTRA', `meta.shaSet.${k} is not a row 12 repo`);
  const shaSet = {};
  for (const repo of ctx.repos) {
    const v = meta?.shaSet?.[repo];
    if (!HEX40.test(v ?? '') || placeholder(v)) refuse('SHASET_INVALID', `meta.shaSet.${repo} must be 40 lowercase hex and not a placeholder`);
    else { shaSet[repo] = v; if (opts.heads && opts.heads[repo] !== v) refuse('SHASET_MISMATCH', `meta.shaSet.${repo} differs from the supplied head`); }
    if (opts.heads && (!HEX40.test(opts.heads[repo] ?? '') || placeholder(opts.heads[repo]))) refuse('HEADS_INVALID', `supplied heads file has no valid head for ${repo}`);
  }
  if (refusals.length || !jr || !mp) return { ok: false, refusals: refusals.length ? refusals : [{ code: 'INCOMPLETE', message: 'journey or marketplace log could not be evaluated' }] };

  const executed = jr.finishedMs;
  const measured = { steps_pass: jr.pass, steps_non_pass: jr.nonPass, marketplace_requests: mp.count };
  const text = `steps_pass == 20, steps_non_pass == 0 and marketplace_requests == 0`;
  const evidence = {
    criterion: CRITERION, kind: 'MEASURED', environment: 'TEST', mockOnly: false, skipped: 0,
    command: isStr(meta.command) ? meta.command : 'test-window.sh run (Business-only journey, Marketplace held)',
    expected: text, actual: `steps_pass == ${measured.steps_pass}, steps_non_pass == ${measured.steps_non_pass} and marketplace_requests == ${measured.marketplace_requests}`,
    measured, shaSet, executedAtUtc: new Date(executed).toISOString(), validUntilUtc: new Date(executed + ctx.maxHours * 3_600_000).toISOString(),
    notes: `${DETAIL_TAG} ${JSON.stringify({
      tool: 'c12-evidence/1.0.0',
      journey: { file: input.journey.file, sha256: input.journey.sha256, startedAt: doc.startedAt, finishedAt: doc.finishedAt, verdict: doc.verdict },
      marketplaceLog: { file: input.marketplaceLog.file, sha256: input.marketplaceLog.sha256, coverage: 'whole journey window', runId: mp.runId, targetHost: mp.targetHost },
      verifiers: meta.verifiers.map((v) => ({ agent: v.agent, session: v.session })),
      operatorAssertions: ['mockOnly false', 'operator-attested: the Marketplace access log is an operator-supplied file; header, runId, targetHost and footer are self-declared, not signed by the TEST host'],
      limits: ['operator-attested: the Marketplace access log is not signed by the TEST host; a reviewer must confirm the collector ran against the held TEST Marketplace', 'environment TEST is self-declared in both raw files; there is no verifiable host or database binding (operator-attested, not forge-proof)', 'the recomputed sha256 proves only that the files are unchanged since the operator recorded the hashes'],
      note: 'Emitted from recorded files; not a verdict. Criterion 12 is MET only when ah-c2-verify computes it with two independent verifiers.',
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
  if (!resultsPath || !outPath || !arg('--heads', argv)) { io.err('usage: c12-evidence.mjs --results results.json --heads heads.json --out evidence.json [--manifest m.json]\n'); return 2; }
  let input; let ctx; let heads; let stepIds;
  try {
    input = readJson(resultsPath); ctx = rowContext(readJson(arg('--manifest', argv) ?? DEFAULT_MANIFEST)); heads = readJson(arg('--heads', argv));
    stepIds = readJson(DEFAULT_STEPS).steps.map((s) => s.id);
  } catch (e) { io.err(`usage error: ${e.message}\n`); return 2; }
  const nowArg = arg('--now', argv);
  const testClock = process.env.KIORLY_C12_EVIDENCE_TEST === '1';
  if (nowArg !== undefined && !testClock) io.err('warning: --now ignored outside tests\n');
  const now = new Date(testClock && nowArg !== undefined ? nowArg : Date.now());
  if (Number.isNaN(now.getTime())) { io.err('usage error: --now is not a valid timestamp\n'); return 2; }
  if (existsSync(resolve(outPath))) { io.err('refused: output file already exists, never overwritten\n'); return 1; }
  const baseDir = dirname(resolve(resultsPath));
  const readCapped = (p) => { const f = resolve(baseDir, p); if (statSync(f).size > MAX_FILE_BYTES) return Buffer.alloc(MAX_FILE_BYTES + 1); return readFileSync(f); };
  const r = buildEvidence(input, { now, ctx, heads, stepIds, readFile: readCapped });
  if (!r.ok) { for (const x of r.refusals) io.err(`REFUSED ${x.code}: ${x.message}\n`); io.err('no evidence file written\n'); return 1; }
  const text = `${JSON.stringify(r.evidence, null, 2)}\n`;
  try { writeFileSync(resolve(outPath), text, { flag: 'wx' }); } catch (e) { io.err(`refused: cannot create output (${e.code ?? e.message})\n`); return 1; }
  io.out(`wrote ${basename(outPath)}\nsha256 ${sha256Hex(text)}\nmeasured ${JSON.stringify(r.evidence.measured)}\nLIMIT operator-attested: the Marketplace access log binding is a hash plus a self-declared header (runId, targetHost), not signed by the TEST host; a reviewer must confirm the collector ran against the held TEST Marketplace\nstatus FIXTURE_TESTED tool; this file is evidence input, not a MET verdict\n`);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = main();
