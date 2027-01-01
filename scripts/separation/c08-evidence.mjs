#!/usr/bin/env node
// AH-C2 criterion 8 (Reconciliation) evidence converter. Pure and offline: no database, no network, no AWS; reads local files, writes at most one
// new file. Never edits the manifest and never says MET (ah-c2-verify computes that with two independent verifiers).
//
// Row 8 (manifest) wants MEASURED evidence, environment TEST, metrics databases_checked == 3 and bad_tables == 0, repos clinic, marketplace,
// provider-services, two verifiers (one foreign family). The local aggregator (branch claude/c8-harness, c8-reconcile-aggregate.mjs) produces the same two
// metric names but is marked notEvidence and carries no environment, host, run id, time, shaSet or raw-source binding, so its output can never be a record.
// This converter therefore takes the RAW window results (the same {lines:[...]} shape the harness reads, plus a run header) bound by sha256, recomputes both
// metrics itself, and requires the operator's claimed counts to equal the recomputation (a claim never replaces it).
// Input results file: { raw: { file, sha256 }, meta: { shaSet: { <row repos> }, verifiers: [{agent, session} x2, one foreign family], claimed: { databases_checked, bad_tables }, command? } }
// Raw file: { schema?, environment: "TEST", runId, targetHost (named non-local TEST host), executedAtUtc (strict ISO), lines: [ { id, db, cmd, exit, json | text } x 7 ] }
// Fail closed (exit 1, no file): UNKNOWN is never zero. Missing, duplicate or unknown line, exit not 0 (incl. 4 REFUSED, 5 verdict), status mismatch, bad[] missing or
// not empty, orphans counts[] missing, empty (vacuous scan), non-integer or > 0, text without exactly one orphan_rows=0, a connection string, a fixture marker
// (notEvidence true or kind local_fixture_aggregate), typed metrics, hash mismatch, oversize, non-TEST environment, missing runId, a local or non-named host,
// non strict ISO time, future or stale run, claim missing or different, shaSet missing or not the supplied head, verifiers missing or same family.
// BINDING LIMIT: the raw file declares environment, runId and host itself; the sha256 proves only that it was not changed after the operator recorded it. The record says operator-attested.
// Usage: node scripts/separation/c08-evidence.mjs --results in.json --heads heads.json --out evidence/c08.json [--manifest m.json]
// Exit: 0 written, 1 refused (nothing written), 2 usage or unreadable input.
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve, basename } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { validateRecord, checkAgainstRow } from './ah-c2-evidence-record.mjs';

export const CRITERION = 8;
export const MAX_FILE_BYTES = 5 * 1024 * 1024;
export const DETAIL_TAG = 'c08-evidence/1 detail';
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
const TYPED_KEYS = ['databases_checked', 'bad_tables', 'measured', 'executedAtUtc', 'validUntilUtc'];
export const DATABASES = ['kiorly_provider', 'kiorly_marketplace', 'platform'];
export const EXPECTED_LINES = [
  { id: 'p-verify', db: 'kiorly_provider', cmd: 'verify', status: 'VERIFIED' },
  { id: 'p-orphans', db: 'kiorly_provider', cmd: 'orphans', status: 'CLEAN' },
  { id: 'm-verify', db: 'kiorly_marketplace', cmd: 'verify', status: 'VERIFIED' },
  { id: 'm-orphans', db: 'kiorly_marketplace', cmd: 'orphans', status: 'CLEAN' },
  { id: 'k-orphans', db: 'platform', cmd: 'orphans', status: 'CLEAN' },
  { id: 'k-covered-p', db: 'platform', cmd: 'verify', status: 'VERIFIED' },
  { id: 'k-covered-m', db: 'platform', cmd: 'verify', status: 'VERIFIED' },
];

/** Row 8 and policy from the manifest, or throws (fail closed). */
export function rowContext(manifest) {
  const row = Array.isArray(manifest?.rows) ? manifest.rows.find((r) => r.id === CRITERION) : undefined;
  const hours = manifest?.policy?.maxEvidenceAgeHours;
  if (!row || !Array.isArray(row.applicableRepos) || row.applicableRepos.length === 0) throw new Error('manifest has no usable row 8');
  if (!(Number.isFinite(hours) && hours > 0)) throw new Error('manifest policy.maxEvidenceAgeHours missing');
  if (!row.allowedEnvironments?.includes('TEST') || !row.requiredEvidenceKinds?.includes('MEASURED')) throw new Error('row 8 no longer asks for MEASURED evidence in TEST');
  const checks = row.threshold?.checks ?? [];
  const want = { databases_checked: 3, bad_tables: 0 };
  if (!(checks.length === 2 && Object.entries(want).every(([m, v]) => checks.some((c) => c.metric === m && c.op === '==' && c.value === v)))) throw new Error('row 8 threshold changed shape; this tool only emits databases_checked == 3 and bad_tables == 0');
  const minVerifiers = row.verifierRequirement?.minVerifiers;
  const minForeign = row.verifierRequirement?.minForeignFamily;
  if (!(Number.isInteger(minVerifiers) && Number.isInteger(minForeign))) throw new Error('row 8 verifierRequirement missing');
  const authorFamilies = (row.authors ?? []).map((a) => familyOf(a.agent, manifest.policy.families ?? []));
  return { repos: row.applicableRepos, maxHours: hours, minVerifiers, minForeign, authorFamilies: new Set(authorFamilies), families: manifest.policy.families ?? [], manifest };
}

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

const ORPHAN_OK_LINE = /^(?:checked;\s*|foreign_keys=\d+ foreign_keys_with_orphans=0 )?orphan_rows=0$/; // harness fixture shapes and marketplace b2-verify.sh output
// Benign success-path shapes of marketplacesplit-b2-verify.sh view=fk (echo lines of v_fk/fin plus b2-lib.sh g/gv guard lines). Every failure shape (guard value<>expected, PROBE_FAILED, b2_verify_fk=FAIL|PROBE_FAILED, b2_verify=FAIL|DRIFT, refused:, info) stays unlisted and is refused.
const ORPHAN_NEUTRAL_LINE = /^(?:checking\.\.\.|checked|view=fk target_db=[A-Za-z0-9_]+ source_db=[A-Za-z0-9_]+ listed_tables=\d+|guard orphan_rows value=0 expected=0|guard foreign_keys_checked_nonzero value=yes expected=yes|b2_verify_fk=PASS|b2_verify=PASS)$/;
const JSON_KEYS = {
  verify: ['status', 'mode', 'tables', 'sourceAbsent', 'excluded', 'asOf', 'since', 'rows', 'tablesDigest', 'bad'], // provider-group-sync.mjs verify
  orphans: ['status', 'command', 'tables', 'foreignKeys', 'orphans', 'counts'], // provider-group-sync.mjs orphans
};
const COUNT_KEYS = ['child', 'parent', 'columns', 'count'];

/** Why one line is not a clean, finished check (or null when clean). Only exit 0 with the expected status and zero bad/orphans counts. */
function lineProblem(e, l) {
  if (l.db !== e.db || l.cmd !== e.cmd) return `must be ${e.cmd} on ${e.db}`;
  if (l.exit !== 0) return `exit ${l.exit} is not 0 (4 is a tool refusal, 5 a verdict; never counted as clean)`;
  const hasText = typeof l.text === 'string' && !isObj(l.json);
  if (e.cmd === 'orphans' && hasText) {
    // only plain ASCII space, tab and CR are stripped at line edges (CRLF accepted on purpose); NBSP and every other unicode space stay and fail the allowlist
    const tl = l.text.split('\n').map((x) => x.replace(/^[ \t\r]+|[ \t\r]+$/g, '')).filter((x) => x.length > 0);
    const okLine = tl.filter((x) => ORPHAN_OK_LINE.test(x));
    // strict allowlist: every line must be one of the known shapes, exactly one carries orphan_rows=0
    if (!(okLine.length === 1 && tl.every((x) => ORPHAN_OK_LINE.test(x) || ORPHAN_NEUTRAL_LINE.test(x)))) return 'text needs exactly one anchored orphan_rows=0 line and only known line shapes (anything else is refused)';
    // a whole b2-verify.sh view=fk run always prints the view line, both guards and both PASS lines: once the view line is present all must be there, once each.
    // A count-only paste (no view= line) is a harness/partial shape; there the guard and PASS lines stay optional.
    if (tl.some((x) => x.startsWith('view='))) {
      const once = (re) => tl.filter((x) => re.test(x)).length === 1;
      const whole = [/^view=fk /, /^guard orphan_rows value=0 expected=0$/, /^guard foreign_keys_checked_nonzero value=yes expected=yes$/, /^b2_verify_fk=PASS$/, /^b2_verify=PASS$/].every(once);
      if (!whole) return 'a whole b2-verify.sh paste (view= line present) needs the view line, both guard lines, b2_verify_fk=PASS and b2_verify=PASS exactly once each';
    }
    return null;
  }
  const j = isObj(l.json) ? l.json : null;
  if (!j) return 'no json result';
  if (j.status !== e.status) return `status ${String(j.status)} is not ${e.status}`;
  if (e.cmd === 'verify') return Array.isArray(j.bad) && j.bad.length === 0 ? null : 'bad[] missing or not empty';
  if (!Array.isArray(j.counts) || j.counts.length === 0) return 'counts[] missing or empty (a vacuous scan is not a clean scan)';
  if (j.counts.some((f) => !isObj(f) || !isCount(f.count) || f.count !== 0)) return 'counts[] has a row that is not an integer 0';
  return j.orphans === 0 ? null : 'orphans is not 0';
}

export function buildEvidence(input, opts) {
  const refusals = [];
  const refuse = (code, message) => refusals.push({ code, message });
  const { ctx } = opts;
  const now = opts.now instanceof Date ? opts.now : new Date(opts.now);
  if (!isObj(input)) return { ok: false, refusals: [{ code: 'BAD_INPUT', message: 'results input is not an object' }] };
  for (const k of TYPED_KEYS) if (k in input) refuse('TYPED_MEASURED', `input.${k} is refused: metrics and time come from the raw file`);
  const unknown = (o, allowed, where) => { if (isObj(o)) for (const k of Object.keys(o)) if (!allowed.includes(k)) refuse('UNKNOWN_FIELD', `${where}.${k} is not a recognised field (unknown fields are refused, not ignored)`); };
  unknown(input, ['raw', 'meta', ...TYPED_KEYS], 'input');
  unknown(input.raw, ['file', 'sha256'], 'input.raw');
  unknown(input.meta, ['shaSet', 'verifiers', 'claimed', 'command'], 'input.meta');
  unknown(input.meta?.claimed, ['databases_checked', 'bad_tables'], 'input.meta.claimed');
  unknown(input.meta?.shaSet, ctx.repos, 'input.meta.shaSet');
  if (Array.isArray(input.meta?.verifiers)) input.meta.verifiers.forEach((v, n) => unknown(v, ['agent', 'session'], `input.meta.verifiers[${n}]`));
  const meta = isObj(input.meta) ? input.meta : null;
  if (!meta) refuse('META_MISSING', 'input.meta is required');
  const b = bindFile(input.raw, opts.readFile ?? (() => { throw new Error('no reader'); }));
  if (b.refusal) refuse(b.refusal.code, b.refusal.message);
  let doc = null;
  if (b.buf) { try { doc = JSON.parse(b.buf.toString('utf8')); } catch { refuse('RAW_MALFORMED', 'raw file is not valid JSON'); } }
  if (doc !== null && !isObj(doc)) { refuse('RAW_MALFORMED', 'raw file is not a JSON object'); doc = null; }
  let executedMs = null; let measured = null;
  if (doc) {
    unknown(doc, ['schema', 'environment', 'runId', 'targetHost', 'executedAtUtc', 'lines', 'notEvidence', 'kind', 'metrics', 'databases_checked', 'bad_tables', 'measured'], 'raw');
    if (doc.notEvidence !== undefined || doc.kind === 'local_fixture_aggregate' || 'metrics' in doc) refuse('FIXTURE_AGGREGATE', 'raw file carries a fixture aggregate marker or an aggregate result; a local fixture aggregate is never evidence');
    for (const k of ['databases_checked', 'bad_tables', 'measured']) if (k in doc) refuse('TYPED_MEASURED', `raw.${k} is refused: metrics are computed from the lines`);
    if (doc.environment !== 'TEST') refuse('ENV_NOT_TEST', 'raw environment must be exactly TEST');
    if (!isStr(doc.runId)) refuse('RUN_ID_MISSING', 'raw runId is required');
    const h = typeof doc.targetHost === 'string' ? doc.targetHost : '';
    if (!h || !isBareHostSyntax(h) || isNonTestHost(h) || h.includes('[') || (h.match(/:/g) ?? []).length > 1 || h.replace(/:\d+$/, '').split('.').every((x) => /^(0x[0-9a-f]+|\d+)$/i.test(x)) || !h.includes('.')) refuse('HOST_NOT_TEST', 'raw targetHost is not a named non-local TEST host');
    if (!strictIso(doc.executedAtUtc)) refuse('TIME_INVALID', 'raw executedAtUtc must be a strict ISO UTC time ending in Z');
    else {
      executedMs = Date.parse(doc.executedAtUtc);
      if (executedMs > now.getTime()) refuse('RUN_FUTURE', 'run time is in the future');
      else if (now.getTime() - executedMs > ctx.maxHours * 3_600_000) refuse('RUN_STALE', `run is older than ${ctx.maxHours} hours`);
    }
    const list = Array.isArray(doc.lines) ? doc.lines : [];
    if (/postgres(ql)?:\/\//i.test(JSON.stringify(doc))) refuse('CONNECTION_STRING', 'raw file contains a connection string; never record URLs');
    const byId = new Map();
    for (const l of list) {
      if (!isObj(l) || typeof l.id !== 'string' || !EXPECTED_LINES.some((e) => e.id === l.id)) { refuse('LINE_UNKNOWN', `unknown or malformed line ${isObj(l) ? String(l.id) : ''}`); continue; }
      unknown(l, ['id', 'db', 'cmd', 'exit', 'json', 'text'], `line ${l.id}`);
      const ex = EXPECTED_LINES.find((e) => e.id === l.id);
      if (isObj(l.json)) {
        unknown(l.json, JSON_KEYS[ex.cmd], `line ${l.id}.json`);
        if (Array.isArray(l.json.counts)) l.json.counts.forEach((c, n) => unknown(c, COUNT_KEYS, `line ${l.id}.json.counts[${n}]`));
      }
      if (byId.has(l.id)) { refuse('LINE_DUPLICATE', `duplicate line ${l.id}`); continue; }
      byId.set(l.id, l);
    }
    const okDbs = new Set(DATABASES);
    for (const e of EXPECTED_LINES) {
      const l = byId.get(e.id);
      if (!l) { refuse('LINE_MISSING', `missing line ${e.id} (unknown is never zero)`); okDbs.delete(e.db); continue; }
      const p = lineProblem(e, l);
      if (p) { refuse('LINE_NOT_CLEAN', `${e.id} ${p}`); okDbs.delete(e.db); }
    }
    measured = { databases_checked: okDbs.size, bad_tables: 0 };
    const claimed = meta?.claimed;
    if (!isObj(claimed)) refuse('CLAIM_MISSING', 'meta.claimed {databases_checked, bad_tables} is required (cross-check against the recomputation)');
    else if (claimed.databases_checked !== measured.databases_checked || claimed.bad_tables !== measured.bad_tables) refuse('CLAIM_MISMATCH', 'claimed counts differ from the counts recomputed from the raw lines');
  }
  const shaSet = {};
  for (const repo of ctx.repos) {
    const v = meta?.shaSet?.[repo];
    if (!HEX40.test(v ?? '') || placeholder(v)) refuse('SHASET_INVALID', `meta.shaSet.${repo} must be 40 lowercase hex and not a placeholder`);
    else { shaSet[repo] = v; if (opts.heads && opts.heads[repo] !== v) refuse('SHASET_MISMATCH', `meta.shaSet.${repo} differs from the supplied head`); }
    if (opts.heads && (!HEX40.test(opts.heads[repo] ?? '') || placeholder(opts.heads[repo]))) refuse('HEADS_INVALID', `supplied heads file has no valid head for ${repo}`);
  }
  const vs = Array.isArray(meta?.verifiers) ? meta.verifiers : [];
  const fam = vs.map((v) => (isObj(v) && isStr(v.agent) && isStr(v.session) ? familyOf(v.agent, ctx.families) : null));
  const foreign = fam.filter((f) => f && !ctx.authorFamilies.has(f)).length;
  if (vs.length < ctx.minVerifiers || fam.some((f) => f === null) || new Set(vs.map((v) => v?.session)).size !== vs.length || foreign < ctx.minForeign) refuse('VERIFIERS_INVALID', `need ${ctx.minVerifiers} named verifiers with distinct sessions, at least ${ctx.minForeign} of a family that did not author the row`);
  if (refusals.length || !measured || executedMs === null) return { ok: false, refusals: refusals.length ? refusals : [{ code: 'INCOMPLETE', message: 'raw file could not be evaluated' }] };

  const evidence = {
    criterion: CRITERION, kind: 'MEASURED', environment: 'TEST', mockOnly: false, skipped: 0, runId: doc.runId,
    command: isStr(meta.command) ? meta.command : 'provider-group-sync.mjs verify x4 and orphans x3 (C8 window runbook)',
    expected: 'databases_checked == 3 and bad_tables == 0', actual: `databases_checked == ${measured.databases_checked} and bad_tables == ${measured.bad_tables}`,
    measured, shaSet, executedAtUtc: new Date(executedMs).toISOString(), validUntilUtc: new Date(executedMs + ctx.maxHours * 3_600_000).toISOString(),
    notes: `${DETAIL_TAG} ${JSON.stringify({
      tool: 'c08-evidence/1.0.0',
      raw: { file: input.raw.file, sha256: input.raw.sha256, runId: doc.runId, targetHost: doc.targetHost, lines: EXPECTED_LINES.length },
      verifiers: vs.map((v) => ({ agent: v.agent, session: v.session })),
      limits: ['operator-attested: environment, runId and targetHost are self-declared in the raw file; the sha256 proves only that it was not changed after recording', 'no verifiable database identity beyond the operator db labels'],
      note: 'Emitted from a recorded file; not a verdict. Criterion 8 is MET only when ah-c2-verify computes it with two independent verifiers.',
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
  if (!resultsPath || !outPath || !arg('--heads', argv)) { io.err('usage: c08-evidence.mjs --results in.json --heads heads.json --out evidence.json [--manifest m.json]\n'); return 2; }
  let input; let ctx; let heads;
  try { input = readJson(resultsPath); ctx = rowContext(readJson(arg('--manifest', argv) ?? DEFAULT_MANIFEST)); heads = readJson(arg('--heads', argv)); } catch (e) { io.err(`usage error: ${e.message}\n`); return 2; }
  const nowArg = arg('--now', argv);
  const testClock = process.env.KIORLY_C08_EVIDENCE_TEST === '1';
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
  io.out(`wrote ${basename(outPath)}\nsha256 ${sha256Hex(text)}\nmeasured ${JSON.stringify(r.evidence.measured)}\nLIMIT operator-attested: environment, runId and targetHost are self-declared in the raw file\nstatus FIXTURE_TESTED tool; this file is evidence input, not a MET verdict\n`);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = main();
