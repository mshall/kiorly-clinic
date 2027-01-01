#!/usr/bin/env node
// AH-C2 criterion 6 (One ledger per database) evidence record emitter. Pure and offline: no database, no network, no AWS; reads local files,
// writes at most one new file. Never edits the manifest and never says MET (ah-c2-verify computes that with two independent verifiers).
// c6-ledger-check.mjs is a gate, not a record emitter; this tool re-runs that exact logic (runCheck) on the RAW ledger rows and derives every metric itself.
// Operator-typed metrics are refused; meta.claimed must equal the recomputation (a claim never replaces it).
// Input results file: { raw: { file, sha256 }, meta: { shaSet: { <row repos> }, verifiers: [{agent, session} x2, one foreign family], claimed: { dirs_per_database, unfinished_rows, checksum_mismatches, not_valid_constraints }, command? } }
// Raw file: { environment: "TEST", runId, targetHost (named non-local TEST host), executedAtUtc (strict ISO), databases: { kiorly_provider|kiorly_marketplace|platform: { rows: "name|checksum|finished_at|rolled_back_at" lines or array, expected: ["name|sha256"...], expectRows: int, notValid: int } } }
// `tree` is refused: the expected checksums must sit inside the sha-bound raw file.
// Fail closed (exit 1, no file): non-TEST, non-named host, missing/unknown database, unknown field, any failed ledger gate (empty ledger, row count, duplicate, unknown,
// missing, unfinished, checksum mismatch, not_valid != 0), stale (> policy hours) or future time, hash mismatch, connection string, typed metrics, bad shaSet or heads, bad verifiers.
// BINDING LIMIT: the raw file declares environment, runId and host itself; the sha256 proves only that it was not changed after recording. The record says operator-attested.
// Usage: node scripts/separation/c06-evidence.mjs --results in.json --heads heads.json --out evidence/c06.json [--manifest m.json]
// Exit: 0 written, 1 refused (nothing written), 2 usage or unreadable input.
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve, basename } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { validateRecord, checkAgainstRow } from './ah-c2-evidence-record.mjs';
import { runCheck, InputError } from './c6-ledger-check.mjs';

export const CRITERION = 6;
export const MAX_FILE_BYTES = 5 * 1024 * 1024;
export const DETAIL_TAG = 'c06-evidence/1 detail';
export const DATABASES = ['kiorly_provider', 'kiorly_marketplace', 'platform'];
const HERE = dirname(fileURLToPath(import.meta.url));
const DEFAULT_MANIFEST = join(HERE, '..', '..', '_docs', 'separation', 'ah-c2-manifest.json');
const HEX40 = /^[0-9a-f]{40}$/;
const HEX64 = /^[0-9a-f]{64}$/;
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;
const strictIso = (v) => { const m = typeof v === 'string' ? ISO.exec(v) : null; if (!m) return false; const [y, mo, d, h, mi, s] = [v.slice(0, 4), v.slice(5, 7), v.slice(8, 10), v.slice(11, 13), v.slice(14, 16), v.slice(17, 19)].map(Number); if (h > 23 || mi > 59 || s > 59) return false; const dt = new Date(Date.UTC(y, mo - 1, d)); return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d; };
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isStr = (v) => typeof v === 'string' && v.trim().length > 0;
const placeholder = (s) => /^(.)\1{39}$/.test(s);
export const sha256Hex = (b) => createHash('sha256').update(b).digest('hex');
const familyOf = (agent, families) => families.find((f) => f.prefixes.some((p) => String(agent).startsWith(p)))?.family ?? null;
const TYPED_KEYS = ['dirs_per_database', 'unfinished_rows', 'checksum_mismatches', 'not_valid_constraints', 'measured', 'executedAtUtc', 'validUntilUtc'];
const METRICS = ['dirs_per_database', 'unfinished_rows', 'checksum_mismatches', 'not_valid_constraints'];

/** Row 6 and policy from the manifest, or throws (fail closed). */
export function rowContext(manifest) {
  const row = Array.isArray(manifest?.rows) ? manifest.rows.find((r) => r.id === CRITERION) : undefined;
  const hours = manifest?.policy?.maxEvidenceAgeHours;
  if (!row || !Array.isArray(row.applicableRepos) || row.applicableRepos.length === 0) throw new Error('manifest has no usable row 6');
  if (!(Number.isFinite(hours) && hours > 0)) throw new Error('manifest policy.maxEvidenceAgeHours missing');
  if (!row.allowedEnvironments?.includes('TEST') || !row.requiredEvidenceKinds?.includes('MEASURED')) throw new Error('row 6 no longer asks for MEASURED evidence in TEST');
  const checks = row.threshold?.checks ?? [];
  const want = { dirs_per_database: 1, unfinished_rows: 0, checksum_mismatches: 0, not_valid_constraints: 0 };
  if (!(checks.length === 4 && Object.entries(want).every(([m, v]) => checks.some((c) => c.metric === m && c.op === '==' && c.value === v)))) throw new Error('row 6 threshold changed shape; this tool only emits the four == metrics');
  const minVerifiers = row.verifierRequirement?.minVerifiers;
  const minForeign = row.verifierRequirement?.minForeignFamily;
  if (!(Number.isInteger(minVerifiers) && Number.isInteger(minForeign))) throw new Error('row 6 verifierRequirement missing');
  const authorFamilies = (row.authors ?? []).map((a) => familyOf(a.agent, manifest.policy.families ?? []));
  return { repos: row.applicableRepos, maxHours: hours, minVerifiers, minForeign, authorFamilies: new Set(authorFamilies), families: manifest.policy.families ?? [], manifest };
}

// Host predicate ported textually from c08-evidence.mjs (same rule as C11/C12).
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
  if (h === '') return true; // equivalent mutant: also covered by isBareHostSyntax (:107 length>=1) at the :157 guard
  const br = /^\[([^\]]*)\](?::\d+)?$/.exec(h);
  if (br) h = br[1]; else if ((h.match(/:/g) ?? []).length === 1) h = h.replace(/:\d+$/, '');
  h = h.replace(/\.$/, ''); // equivalent mutant: trailing dot also refused by isRfc1123HostPort empty label (:107)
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
  if (!isObj(ref) || !isStr(ref.file) || !HEX64.test(ref.sha256 ?? '')) return { refusal: { code: 'RAW_MISSING', message: 'raw file and a 64-hex sha256 are required' } }; // equivalent mutant: isStr(ref.file) also covered by the :123 try/catch around readFile
  let buf;
  try { buf = readFile(ref.file); } catch { return { refusal: { code: 'RAW_MISSING', message: `${ref.file} cannot be read` } }; }
  if (buf.length > MAX_FILE_BYTES) return { refusal: { code: 'RAW_TOO_LARGE', message: `${ref.file} is larger than ${MAX_FILE_BYTES} bytes` } };
  if (sha256Hex(buf) !== ref.sha256) return { refusal: { code: 'RAW_HASH_MISMATCH', message: `sha256 of ${ref.file} differs from the recorded sha256` } };
  return { buf };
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
  unknown(input.meta?.claimed, METRICS, 'input.meta.claimed');
  unknown(input.meta?.shaSet, ctx.repos, 'input.meta.shaSet');
  if (Array.isArray(input.meta?.verifiers)) input.meta.verifiers.forEach((v, n) => unknown(v, ['agent', 'session'], `input.meta.verifiers[${n}]`));
  const meta = isObj(input.meta) ? input.meta : null;
  if (!meta) refuse('META_MISSING', 'input.meta is required');
  const b = bindFile(input.raw, opts.readFile ?? (() => { throw new Error('no reader'); }));
  if (b.refusal) refuse(b.refusal.code, b.refusal.message);
  let doc = null;
  if (b.buf) { try { doc = JSON.parse(b.buf.toString('utf8')); } catch { refuse('RAW_MALFORMED', 'raw file is not valid JSON'); } }
  if (doc !== null && !isObj(doc)) { refuse('RAW_MALFORMED', 'raw file is not a JSON object'); doc = null; }
  let executedMs = null; let measured = null; const perDb = {};
  if (doc) {
    unknown(doc, ['environment', 'runId', 'targetHost', 'executedAtUtc', 'databases', ...TYPED_KEYS.filter((k) => k !== 'executedAtUtc' && k !== 'validUntilUtc')], 'raw');
    for (const k of TYPED_KEYS) if (k in doc && k !== 'executedAtUtc') refuse('TYPED_MEASURED', `raw.${k} is refused: metrics are computed from the rows`);
    if (doc.environment !== 'TEST') refuse('ENV_NOT_TEST', 'raw environment must be exactly TEST');
    if (!isStr(doc.runId)) refuse('RUN_ID_MISSING', 'raw runId is required');
    const h = typeof doc.targetHost === 'string' ? doc.targetHost : '';
    if (!h || !isBareHostSyntax(h) || isNonTestHost(h) || h.includes('[') || (h.match(/:/g) ?? []).length > 1 || h.replace(/:\d+$/, '').split('.').every((x) => /^(0x[0-9a-f]+|\d+)$/i.test(x)) || !h.includes('.')) refuse('HOST_NOT_TEST', 'raw targetHost is not a named non-local TEST host'); // equivalent mutants: `!h` (covered by isBareHostSyntax :157/:107 and isNonTestHost('') :81) and `!h.includes('.')` (covered by single-label :99 and the IPv6 clauses)
    if (!strictIso(doc.executedAtUtc)) refuse('TIME_INVALID', 'raw executedAtUtc must be a strict ISO UTC time ending in Z');
    else {
      executedMs = Date.parse(doc.executedAtUtc);
      if (executedMs > now.getTime()) refuse('RUN_FUTURE', 'run time is in the future');
      else if (now.getTime() - executedMs > ctx.maxHours * 3_600_000) refuse('RUN_STALE', `run is older than ${ctx.maxHours} hours`);
    }
    if (/postgres(ql)?:\/\//i.test(JSON.stringify(doc))) refuse('CONNECTION_STRING', 'raw file contains a connection string; never record URLs');
    const dbs = isObj(doc.databases) ? doc.databases : null;
    if (!dbs) refuse('DATABASES_MISSING', 'raw databases object is required');
    else {
      for (const n of Object.keys(dbs)) if (!DATABASES.includes(n)) refuse('DATABASE_UNKNOWN', `unknown database ${n}`);
      for (const n of DATABASES) if (!(n in dbs)) refuse('DATABASE_MISSING', `missing database ${n} (unknown is never zero)`);
      for (const [n, d] of Object.entries(dbs)) {
        if (!isObj(d)) { refuse('DATABASE_MALFORMED', `${n} must be an object`); continue; }
        unknown(d, ['rows', 'expected', 'expectRows', 'notValid'], `raw.databases.${n}`);
        if ('tree' in d) refuse('TREE_REFUSED', `${n}.tree is refused: expected checksums must be listed in the bound raw file`);
      }
      if (!refusals.length) {
        try {
          const res = runCheck({ databases: dbs }, process.cwd());
          for (const n of DATABASES) {
            const r = res.databases[n];
            perDb[n] = r.metrics;
            if (!r.pass) refuse('LEDGER_GATE_FAIL', `${n}: ${r.fails.join('; ')}`);
          }
          if (!refusals.length) { // equivalent mutant: the measured gate is also covered by the :208 refusals.length check
            const sum = (k) => DATABASES.reduce((a, n) => a + perDb[n][k], 0);
            measured = { dirs_per_database: DATABASES.every((n) => perDb[n].dirs_per_database === 1) ? 1 : 0, unfinished_rows: sum('unfinished'), checksum_mismatches: sum('checksum_mismatches'), not_valid_constraints: sum('not_valid') };
          }
        } catch (e) { if (!(e instanceof InputError)) throw e; refuse('LEDGER_INPUT', e.message); }
      }
    }
    if (measured) {
      const claimed = meta?.claimed;
      if (!isObj(claimed)) refuse('CLAIM_MISSING', 'meta.claimed (four metrics) is required (cross-check against the recomputation)');
      else if (METRICS.some((k) => claimed[k] !== measured[k])) refuse('CLAIM_MISMATCH', 'claimed metrics differ from the metrics recomputed from the raw rows');
    }
  }
  const shaSet = {};
  for (const repo of ctx.repos) {
    const v = meta?.shaSet?.[repo];
    if (!HEX40.test(v ?? '') || placeholder(v)) refuse('SHASET_INVALID', `meta.shaSet.${repo} must be 40 lowercase hex and not a placeholder`);
    else { shaSet[repo] = v; if (opts.heads && opts.heads[repo] !== v) refuse('SHASET_MISMATCH', `meta.shaSet.${repo} differs from the supplied head`); }
    if (opts.heads && (!HEX40.test(opts.heads[repo] ?? '') || placeholder(opts.heads[repo]))) refuse('HEADS_INVALID', `supplied heads file has no valid head for ${repo}`); // equivalent mutant: HEADS_INVALID also covered by the :199 shaSet-vs-heads comparison
  }
  if (!opts.heads) refuse('HEADS_MISSING', 'a heads file is required');
  const vs = Array.isArray(meta?.verifiers) ? meta.verifiers : [];
  const fam = vs.map((v) => (isObj(v) && isStr(v.agent) && isStr(v.session) ? familyOf(v.agent, ctx.families) : null)); // isStr(v.agent) is load-bearing: without it agent=['deepseek'] passes via String() coercion in familyOf (test F1)
  const foreign = fam.filter((f) => f && !ctx.authorFamilies.has(f)).length;
  if (vs.length < ctx.minVerifiers || fam.some((f) => f === null) || new Set(vs.map((v) => v?.session)).size !== vs.length || foreign < ctx.minForeign) refuse('VERIFIERS_INVALID', `need ${ctx.minVerifiers} named verifiers with distinct sessions, at least ${ctx.minForeign} of a family that did not author the row`);
  if (refusals.length || !measured || executedMs === null) return { ok: false, refusals: refusals.length ? refusals : [{ code: 'INCOMPLETE', message: 'raw file could not be evaluated' }] };

  const evidence = {
    criterion: CRITERION, kind: 'MEASURED', environment: 'TEST', mockOnly: false, skipped: 0, runId: doc.runId,
    command: isStr(meta.command) ? meta.command : 'ledger rows read per database (C6 window runbook), re-checked by c6-ledger-check logic',
    expected: 'dirs_per_database == 1, unfinished_rows == 0, checksum_mismatches == 0, not_valid_constraints == 0',
    actual: `dirs_per_database == ${measured.dirs_per_database}, unfinished_rows == ${measured.unfinished_rows}, checksum_mismatches == ${measured.checksum_mismatches}, not_valid_constraints == ${measured.not_valid_constraints}`,
    measured, shaSet, executedAtUtc: new Date(executedMs).toISOString(), validUntilUtc: new Date(executedMs + ctx.maxHours * 3_600_000).toISOString(),
    notes: `${DETAIL_TAG} ${JSON.stringify({
      tool: 'c06-evidence/1.0.0',
      raw: { file: input.raw.file, sha256: input.raw.sha256, runId: doc.runId, targetHost: doc.targetHost, databases: DATABASES.map((n) => ({ name: n, ledgerRows: perDb[n].ledger_rows })) },
      verifiers: vs.map((v) => ({ agent: v.agent, session: v.session })),
      limits: ['operator-attested: environment, runId and targetHost are self-declared in the raw file; the sha256 proves only that it was not changed after recording', 'not_valid counts are operator-read from the catalog view and are not recomputable offline', 'expected checksums are operator-supplied and are not bound to the candidate tree here'],
      note: 'Emitted from a recorded file; not a verdict; closure of criterion 6 is computed only by ah-c2-verify with two independent verifiers.',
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
  if (!resultsPath || !outPath || !arg('--heads', argv)) { io.err('usage: c06-evidence.mjs --results in.json --heads heads.json --out evidence.json [--manifest m.json]\n'); return 2; } // equivalent mutant: the usage check is also covered by the :236 try/catch (unreadable input exits 2)
  let input; let ctx; let heads;
  try { input = readJson(resultsPath); ctx = rowContext(readJson(arg('--manifest', argv) ?? DEFAULT_MANIFEST)); heads = readJson(arg('--heads', argv)); } catch (e) { io.err(`usage error: ${e.message}\n`); return 2; }
  const nowArg = arg('--now', argv);
  const testClock = process.env.KIORLY_C06_EVIDENCE_TEST === '1';
  if (nowArg !== undefined && !testClock) io.err('warning: --now ignored outside tests\n');
  const now = new Date(testClock && nowArg !== undefined ? nowArg : Date.now());
  if (Number.isNaN(now.getTime())) { io.err('usage error: --now is not a valid timestamp\n'); return 2; }
  if (existsSync(resolve(outPath))) { io.err('refused: output file already exists, never overwritten\n'); return 1; }
  const baseDir = dirname(resolve(resultsPath));
  const readCapped = (p) => { const f = resolve(baseDir, p); if (statSync(f).size > MAX_FILE_BYTES) return Buffer.alloc(MAX_FILE_BYTES + 1); return readFileSync(f); }; // equivalent mutant: the size cap is also enforced by bindFile (:124); the memory bound itself is untested
  const r = buildEvidence(input, { now, ctx, heads, readFile: readCapped });
  if (!r.ok) { for (const x of r.refusals) io.err(`REFUSED ${x.code}: ${x.message}\n`); io.err('no evidence file written\n'); return 1; }
  const text = `${JSON.stringify(r.evidence, null, 2)}\n`;
  try { writeFileSync(resolve(outPath), text, { flag: 'wx' }); } catch (e) { io.err(`refused: cannot create output (${e.code ?? e.message})\n`); return 1; } // equivalent mutant: flag wx also covered by the :242 existsSync check
  io.out(`wrote ${basename(outPath)}\nsha256 ${sha256Hex(text)}\nmeasured ${JSON.stringify(r.evidence.measured)}\nLIMIT operator-attested: environment, runId and targetHost are self-declared in the raw file\nstatus FIXTURE_TESTED tool; this file is evidence input, not a verdict\n`);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = main();
