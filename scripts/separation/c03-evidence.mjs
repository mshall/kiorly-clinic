#!/usr/bin/env node
// AH-C2 criterion 3 (negative permission tests) evidence emitter. Sibling of restore-evidence.mjs (C13). Pure and offline:
// no database, no network, no AWS; reads local files, writes at most one new file. Never edits the manifest and never says MET.
//
// Input (the recorded `rolecheck view=all` summary of each TEST database):
//   { databases: [{ name: provider|marketplace|platform, view: "all", grants, denials, failures, skipped, measuredAtUtc }],
//     meta: { environment: "TEST", shaSet: {<repo>: 40 hex}, verifiers: [{agent, session} x2, foreign family], command? } }
// Fail closed (exit 1, no file): a missing/unknown/duplicate database, view other than all, denials below the manifest threshold,
// any failure count above 0, skipped steps, a non-TEST environment, mock flag, typed time or typed measured values, stale or
// future measurement, missing heads, placeholder SHAs, or verifiers that are missing or not of a family foreign to the row authors.
// `rolecheck_failures` = SUM of failures; `denials_per_database_min` = MIN of denials; both computed, never typed.
// RAW OUTPUT BINDING: each database entry carries `outputFile` (raw rolecheck output saved from the SSM run, path relative to the results file) and
// `outputSha256` (recorded by the operator). The converter reads the file, recomputes the sha256 and requires a match, then parses the file itself:
// the *-roles-check.sh documents refuse to run off the TEST host (`refused: not the TEST host`, exit 2, no SUMMARY line), so a file that carries
// `SUMMARY view=all grants_checked=.. denials_checked=.. failures=..`, `RESULT PASS` and the `server_version=` note is the declared TEST run; the typed
// counts must equal the SUMMARY counts. The scripts print no explicit environment word; that is all the file can declare (not invented here).
// Usage: node scripts/separation/c03-evidence.mjs --results r.json --heads heads.json --out evidence/c03.json [--manifest m.json]
// Exit: 0 written, 1 refused (nothing written), 2 usage or unreadable input.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve, basename } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { validateRecord, checkAgainstRow } from './ah-c2-evidence-record.mjs';

export const CRITERION = 3;
export const DATABASES = Object.freeze(['provider', 'marketplace', 'platform']);
export const DETAIL_TAG = 'c03-evidence/1 detail';
const HERE = dirname(fileURLToPath(import.meta.url));
const DEFAULT_MANIFEST = join(HERE, '..', '..', '_docs', 'separation', 'ah-c2-manifest.json');
const HEX40 = /^[0-9a-f]{40}$/;
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;
const strictIso = (v) => { const m = typeof v === 'string' ? ISO.exec(v) : null; if (!m) return false; const [y, mo, d] = v.slice(0, 10).split('-').map(Number); const dt = new Date(Date.UTC(y, mo - 1, d)); return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d && !Number.isNaN(Date.parse(v)); };
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isStr = (v) => typeof v === 'string' && v.trim().length > 0;
const isCount = (v) => Number.isInteger(v) && v >= 0;
const placeholder = (s) => /^(.)\1{39}$/.test(s);
export const sha256Hex = (b) => createHash('sha256').update(b).digest('hex');
const familyOf = (agent, families) => families.find((f) => f.prefixes.some((p) => String(agent).startsWith(p)))?.family ?? null;

/** Row 3 and policy from the manifest, or throws (fail closed). */
export function rowContext(manifest) {
  const row = Array.isArray(manifest?.rows) ? manifest.rows.find((r) => r.id === CRITERION) : undefined;
  const hours = manifest?.policy?.maxEvidenceAgeHours;
  if (!row || !Array.isArray(row.applicableRepos) || row.applicableRepos.length === 0) throw new Error('manifest has no usable row 3');
  if (!(Number.isFinite(hours) && hours > 0)) throw new Error('manifest policy.maxEvidenceAgeHours missing');
  if (!row.allowedEnvironments?.includes('TEST') || !row.requiredEvidenceKinds?.includes('MEASURED')) throw new Error('row 3 no longer asks for MEASURED evidence in TEST');
  const checks = row.threshold?.checks ?? [];
  const denial = checks.find((c) => c.metric === 'denials_per_database_min' && c.op === '>=' && Number.isFinite(c.value));
  const fail = checks.find((c) => c.metric === 'rolecheck_failures' && c.op === '==' && c.value === 0);
  if (!denial || !fail || checks.length !== 2) throw new Error('row 3 threshold changed shape; this tool only emits rolecheck_failures == 0 and denials_per_database_min >= N');
  const minVerifiers = row.verifierRequirement?.minVerifiers;
  const minForeign = row.verifierRequirement?.minForeignFamily;
  if (!(Number.isInteger(minVerifiers) && Number.isInteger(minForeign))) throw new Error('row 3 verifierRequirement missing');
  const authorFamilies = (row.authors ?? []).map((a) => familyOf(a.agent, manifest.policy.families ?? []));
  return { repos: row.applicableRepos, maxHours: hours, minDenials: denial.value, minVerifiers, minForeign, authorFamilies: new Set(authorFamilies), families: manifest.policy.families ?? [], manifest };
}

const SUMMARY_RE = /^SUMMARY view=(\S+) grants_checked=(\d+) denials_checked=(\d+) failures=(\d+) catalog_checks=(\d+)(?: skipped_table_absent=(\d+))?\s*$/m;
/** Binds one database entry to its raw rolecheck output file. Returns null when bound, else { code, message }. */
function bindOutput(d, opts) {
  if (!isStr(d.outputFile) || !/^[0-9a-f]{64}$/.test(d.outputSha256 ?? '')) return { code: 'OUTPUT_MISSING', message: 'outputFile and a 64-hex outputSha256 of the raw rolecheck output are required' };
  let buf;
  try { buf = opts.readOutput(d.outputFile); } catch { return { code: 'OUTPUT_MISSING', message: `raw rolecheck output ${d.outputFile} cannot be read` }; }
  if (sha256Hex(buf) !== d.outputSha256) return { code: 'OUTPUT_HASH_MISMATCH', message: `sha256 of ${d.outputFile} differs from outputSha256` };
  const text = buf.toString('utf8');
  if (/refused: not the TEST host/.test(text)) return { code: 'OUTPUT_NOT_TEST', message: 'output says the document refused the host (not TEST)' };
  const m = SUMMARY_RE.exec(text);
  if (!m || !/^RESULT PASS\s*$/m.test(text) || /^RESULT FAIL/m.test(text) || !/^server_version=/m.test(text)) return { code: 'OUTPUT_NOT_TEST', message: 'output lacks SUMMARY line, server_version note or RESULT PASS, so it is not a completed TEST rolecheck run' };
  if (m[1] !== 'all') return { code: 'OUTPUT_MISMATCH', message: `output SUMMARY view=${m[1]}, need all` };
  if (d.grants !== Number(m[2]) || d.denials !== Number(m[3]) || d.failures !== Number(m[4])) return { code: 'OUTPUT_MISMATCH', message: 'typed grants, denials or failures differ from the output SUMMARY line' };
  if (m[6] !== undefined && Number(m[6]) !== 0) return { code: 'OUTPUT_MISMATCH', message: `output skipped_table_absent=${m[6]}, need 0` };
  return null;
}

/** Returns { ok: true, evidence } or { ok: false, refusals: [{code, message}] }. Never throws on bad data. opts: { now, ctx, heads, readOutput(path) -> Buffer } */
export function buildEvidence(input, opts) {
  const refusals = [];
  const refuse = (code, message) => refusals.push({ code, message });
  const { ctx } = opts;
  const now = opts.now instanceof Date ? opts.now : new Date(opts.now);
  if (!isObj(input)) return { ok: false, refusals: [{ code: 'BAD_INPUT', message: 'results input is not an object' }] };
  const meta = isObj(input.meta) ? input.meta : null;
  if (!meta) refuse('META_MISSING', 'input.meta is required');
  const listed = Array.isArray(input.databases) ? input.databases : [];
  if (!Array.isArray(input.databases)) refuse('BAD_INPUT', 'input.databases must be an array');

  const seen = new Set(); const dbs = [];
  for (const d of listed) {
    if (!isObj(d) || !DATABASES.includes(d.name)) { refuse('UNKNOWN_DATABASE', `database "${d?.name}" is not one of ${DATABASES.join(', ')}`); continue; }
    if (seen.has(d.name)) { refuse('DUPLICATE_DATABASE', `database ${d.name} listed twice`); continue; }
    seen.add(d.name); dbs.push(d);
  }
  for (const n of DATABASES) if (!seen.has(n)) refuse('DATABASE_MISSING', `no rolecheck result for database ${n}`);

  let executed = Number.POSITIVE_INFINITY; let failures = 0; let minDenials = Number.POSITIVE_INFINITY;
  for (const d of dbs) {
    if (d.view !== 'all') refuse('VIEW_NOT_ALL', `${d.name}.view must be exactly "all"`);
    if (!isCount(d.grants) || !isCount(d.denials) || !isCount(d.failures)) { refuse('BAD_COUNT', `${d.name}: grants, denials and failures must be non-negative integers`); continue; }
    if (d.skipped !== 0) refuse('SKIPPED', `${d.name}.skipped must be the integer 0`);
    if (d.failures > 0) refuse('FAILURES_NONZERO', `${d.name}: ${d.failures} rolecheck failure(s)`);
    const bound = bindOutput(d, opts);
    if (bound) refuse(bound.code, `${d.name}: ${bound.message}`);
    if (d.denials < ctx.minDenials) refuse('DENIALS_BELOW_THRESHOLD', `${d.name}: ${d.denials} denials, need at least ${ctx.minDenials}`);
    failures += d.failures; minDenials = Math.min(minDenials, d.denials);
    const ts = Date.parse(d.measuredAtUtc);
    if (!strictIso(d.measuredAtUtc)) refuse('BAD_TIMESTAMP', `${d.name}.measuredAtUtc must be an ISO UTC time ending in Z`);
    else if (ts > now.getTime()) refuse('FUTURE_TIMESTAMP', `${d.name}.measuredAtUtc is in the future`);
    else if ((now.getTime() - ts) / 3_600_000 > ctx.maxHours) refuse('STALE_TIMESTAMP', `${d.name}.measuredAtUtc is older than ${ctx.maxHours} h`);
    else executed = Math.min(executed, ts);
  }

  if (meta) {
    if (meta.environment !== 'TEST') refuse('ENV_NOT_TEST', 'meta.environment must be exactly TEST (scratch and local runs are never criterion 3 evidence)');
    if (meta.mockOnly !== undefined && meta.mockOnly !== false) refuse('MOCK', 'meta.mockOnly must be absent or false');
    if ('executedAtUtc' in meta) refuse('TYPED_TIME', 'meta.executedAtUtc is refused: the time is derived from the per-database measuredAtUtc');
    if ('measured' in meta) refuse('TYPED_MEASURED', 'meta.measured is refused: the metrics are computed from the databases');
    if (meta.command !== undefined && !isStr(meta.command)) refuse('NO_COMMAND', 'meta.command, when given, must be a non-empty string');
    const vs = Array.isArray(meta.verifiers) ? meta.verifiers : [];
    const okV = vs.filter((v) => isObj(v) && isStr(v.agent) && isStr(v.session));
    if (okV.length !== vs.length || new Set(okV.map((v) => v.session)).size < ctx.minVerifiers) refuse('VERIFIERS_MISSING', `meta.verifiers needs at least ${ctx.minVerifiers} entries with agent and distinct session`);
    else if (new Set(okV.map((v) => v.agent)).size < ctx.minVerifiers) refuse('VERIFIERS_NOT_FOREIGN', `meta.verifiers needs ${ctx.minVerifiers} distinct agents (different models), not one agent twice`);
    else {
      const fams = okV.map((v) => familyOf(v.agent, ctx.families));
      const foreign = okV.filter((v, i) => fams[i] !== null && !ctx.authorFamilies.has(fams[i]));
      if (foreign.length < ctx.minForeign) refuse('VERIFIERS_NOT_FOREIGN', `${foreign.length} verifier(s) of a family foreign to the row authors, need ${ctx.minForeign}`);
    }
  }

  if (!opts.heads) refuse('HEADS_REQUIRED', 'candidate heads are required (--heads); a self-declared shaSet is never accepted alone');
  if (meta && isObj(meta.shaSet)) for (const k of Object.keys(meta.shaSet)) if (!ctx.repos.includes(k)) refuse('SHASET_EXTRA', `meta.shaSet.${k} is not a row 3 repo`);
  const shaSet = {};
  for (const repo of ctx.repos) {
    const v = meta?.shaSet?.[repo];
    if (!HEX40.test(v ?? '') || placeholder(v)) refuse('SHASET_INVALID', `meta.shaSet.${repo} must be 40 lowercase hex and not a placeholder`);
    else { shaSet[repo] = v; if (opts.heads && opts.heads[repo] !== v) refuse('SHASET_MISMATCH', `meta.shaSet.${repo} differs from the supplied head`); }
    if (opts.heads && (!HEX40.test(opts.heads[repo] ?? '') || placeholder(opts.heads[repo]))) refuse('HEADS_INVALID', `supplied heads file has no valid head for ${repo}`);
  }
  if (refusals.length) return { ok: false, refusals };

  const executedAtUtc = new Date(executed).toISOString();
  const validUntilUtc = new Date(executed + ctx.maxHours * 3_600_000).toISOString();
  const evidence = {
    criterion: CRITERION, kind: 'MEASURED', environment: 'TEST', mockOnly: false, skipped: 0,
    command: isStr(meta.command) ? meta.command : 'rolecheck view=all per database (TEST window)',
    expected: 'rolecheck_failures == 0 and denials_per_database_min >= ' + ctx.minDenials, actual: 'rolecheck_failures == 0 and denials_per_database_min >= ' + ctx.minDenials,
    measured: { rolecheck_failures: failures, denials_per_database_min: minDenials }, shaSet, executedAtUtc, validUntilUtc,
    notes: `${DETAIL_TAG} ${JSON.stringify({
      tool: 'c03-evidence/1.0.0',
      databases: dbs.map((d) => ({ name: d.name, grants: d.grants, denials: d.denials, failures: d.failures, measuredAtUtc: d.measuredAtUtc, outputFile: d.outputFile, outputSha256: d.outputSha256 })),
      verifiers: meta.verifiers.map((v) => ({ agent: v.agent, session: v.session })),
      operatorAssertions: ['mockOnly false'],
      note: 'Emitted from recorded results; not a verdict. Criterion 3 is MET only when ah-c2-verify computes it with two independent verifiers.',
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
  if (!resultsPath || !outPath || !arg('--heads', argv)) { io.err('usage: c03-evidence.mjs --results results.json --heads heads.json --out evidence.json [--manifest m.json]\n'); return 2; }
  let input; let ctx; let heads;
  try { input = readJson(resultsPath); ctx = rowContext(readJson(arg('--manifest', argv) ?? DEFAULT_MANIFEST)); heads = readJson(arg('--heads', argv)); } catch (e) { io.err(`usage error: ${e.message}\n`); return 2; }
  const nowArg = arg('--now', argv);
  const testClock = process.env.KIORLY_C03_EVIDENCE_TEST === '1';
  if (nowArg !== undefined && !testClock) io.err('warning: --now ignored outside tests\n');
  const now = new Date(testClock && nowArg !== undefined ? nowArg : Date.now());
  if (Number.isNaN(now.getTime())) { io.err('usage error: --now is not a valid timestamp\n'); return 2; }
  if (existsSync(resolve(outPath))) { io.err('refused: output file already exists, never overwritten\n'); return 1; }
  const baseDir = dirname(resolve(resultsPath));
  const r = buildEvidence(input, { now, ctx, heads, readOutput: (p) => readFileSync(resolve(baseDir, p)) });
  if (!r.ok) { for (const x of r.refusals) io.err(`REFUSED ${x.code}: ${x.message}\n`); io.err('no evidence file written\n'); return 1; }
  const text = `${JSON.stringify(r.evidence, null, 2)}\n`;
  try { writeFileSync(resolve(outPath), text, { flag: 'wx' }); } catch (e) { io.err(`refused: cannot create output (${e.code ?? e.message})\n`); return 1; }
  io.out(`wrote ${basename(outPath)}\nsha256 ${sha256Hex(text)}\nmeasured ${JSON.stringify(r.evidence.measured)}\nstatus FIXTURE_TESTED tool; this file is evidence input, not a MET verdict\n`);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = main();
