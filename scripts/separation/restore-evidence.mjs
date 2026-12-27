#!/usr/bin/env node
// AH-C2 criterion 13 evidence emitter (class A, risk 3; approved by the coordinator ANSWER `20261227T2300Z`, item 4).
// Turns the recorded results of the restore drills (the same JSON `restore-gate.mjs eval` reads, plus a small `meta` block) into the ONE
// evidence file that `ah-c2-verify.mjs` row 13 reads. Pure and offline: no database, no network, no AWS; it reads two local files and
// writes at most one new file. It never edits the manifest, the gate or the verifier, and it never says MET (only the verifier computes that).
//
// Fail closed: anything incomplete, stale, unequal or not a daily-uploaded dump exits non-zero and writes NO file.
//  - `databases_equal` is COUNTED from the gate's own per-database verdicts (PASS and counted), never typed.
//  - `restore_rto_seconds` is the WORST measured restore time of the required databases.
//  - the RTO limit is the constant `DEFAULT_RTO_MAX_SECONDS` of `restore-gate.mjs` (imported, not copied); the gate applies it per database.
//  - the repository list, the 72 h window and the threshold metrics come from the real manifest row 13 and policy (read, not copied).
//
// Input: { databases: [...], rollback: {...}, meta: { environment: "TEST", executedAtUtc, shaSet: {<repo>: 40 hex}, command? } }
// Usage: node scripts/separation/restore-evidence.mjs --results results.json --out evidence/c13.json [--manifest m.json] [--heads heads.json] [--now ISO]
// Exit: 0 evidence written (prints its sha256 for the manifest reference), 1 refused (nothing written), 2 usage or unreadable input.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, resolve, basename } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { REQUIRED_DATABASES, DEFAULT_RTO_MAX_SECONDS, evaluate as evaluateGate } from './restore-gate.mjs';

export const CRITERION = 13;
const HERE = dirname(fileURLToPath(import.meta.url));
const DEFAULT_MANIFEST = join(HERE, '..', '..', '_docs', 'separation', 'ah-c2-manifest.json');
const HEX40 = /^[0-9a-f]{40}$/;
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isStr = (v) => typeof v === 'string' && v.trim().length > 0;
export const sha256Hex = (b) => createHash('sha256').update(b).digest('hex');

/** Row 13 and policy from the manifest, or throws (fail closed). */
export function rowContext(manifest) {
  const row = Array.isArray(manifest?.rows) ? manifest.rows.find((r) => r.id === CRITERION) : undefined;
  const hours = manifest?.policy?.maxEvidenceAgeHours;
  if (!row || !Array.isArray(row.applicableRepos) || row.applicableRepos.length === 0) throw new Error('manifest has no usable row 13');
  if (!(Number.isFinite(hours) && hours > 0)) throw new Error('manifest policy.maxEvidenceAgeHours missing');
  if (!Array.isArray(row.allowedEnvironments) || !row.allowedEnvironments.includes('TEST') || !row.requiredEvidenceKinds?.includes('MEASURED')) throw new Error('row 13 no longer asks for MEASURED evidence in TEST');
  return { repos: row.applicableRepos, maxHours: hours, metrics: row.threshold?.checks?.map((c) => c.metric) ?? [] };
}

/**
 * Build the evidence body. Returns { ok: true, evidence } or { ok: false, refusals: [{code, message}] }. Never throws on bad data.
 * opts: { now: Date, ctx: rowContext(...), heads?: {repo: sha} }
 */
export function buildEvidence(input, opts) {
  const refusals = [];
  const refuse = (code, message) => refusals.push({ code, message });
  const { ctx } = opts;
  const now = opts.now instanceof Date ? opts.now : new Date(opts.now);
  if (!isObj(input)) return { ok: false, refusals: [{ code: 'BAD_INPUT', message: 'results input is not an object' }] };

  // 1. the gate itself decides the databases and the rollback; only PASS_SCOPE is accepted
  const gate = evaluateGate(input);
  if (gate.verdict !== 'PASS_SCOPE') {
    const detail = gate.databases.flatMap((d) => d.failures.map((f) => `${d.name}:${f.code}`)).concat(gate.missingDatabases.map((n) => `missing:${n}`));
    if (gate.rollback.state !== 'PASS') detail.push(`rollback:${gate.rollback.state}`);
    if (gate.databases.some((d) => !d.counted)) detail.push(`not-daily-uploaded:${gate.databases.filter((d) => !d.counted).map((d) => d.name).join(',')}`);
    refuse('GATE_NOT_PASS_SCOPE', `restore-gate verdict ${gate.verdict} (${detail.join('; ') || 'incomplete'})`);
  }
  const required = gate.databases.filter((d) => REQUIRED_DATABASES.includes(d.name));
  const equal = REQUIRED_DATABASES.filter((n) => required.some((d) => d.name === n && d.state === 'PASS' && d.counted)).length;
  if (equal !== REQUIRED_DATABASES.length) refuse('DATABASES_NOT_EQUAL', `${equal} of ${REQUIRED_DATABASES.length} required databases are equal daily-uploaded restores`);

  const rawDbs = Array.isArray(input.databases) ? input.databases.filter((d) => REQUIRED_DATABASES.includes(d?.name)) : [];
  const rtos = rawDbs.map((d) => d.rtoSeconds);
  if (rawDbs.length !== REQUIRED_DATABASES.length || !rtos.every((x) => typeof x === 'number' && Number.isFinite(x) && x >= 0)) refuse('RTO_MISSING', 'every required database needs a finite rtoSeconds');
  const worstRto = rtos.length ? Math.max(...rtos) : NaN;
  if (Number.isFinite(worstRto) && worstRto > DEFAULT_RTO_MAX_SECONDS) refuse('RTO_OVER_LIMIT', `worst restore ${worstRto} s is over the gate limit ${DEFAULT_RTO_MAX_SECONDS} s`);
  const skipped = rawDbs.reduce((s, d) => s + (Number.isInteger(d.skipped) ? d.skipped : Number.NaN), 0);
  if (!(skipped === 0)) refuse('SKIPPED', 'skipped steps must be an integer 0 on every database');

  // 2. meta: environment, time, heads
  const meta = isObj(input.meta) ? input.meta : null;
  if (!meta) refuse('META_MISSING', 'input.meta is required');
  if (meta && meta.environment !== 'TEST') refuse('ENV_NOT_TEST', 'meta.environment must be exactly TEST');
  const executed = meta ? Date.parse(meta.executedAtUtc) : Number.NaN;
  if (Number.isNaN(executed) || !/^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(String(meta?.executedAtUtc))) refuse('BAD_TIMESTAMP', 'meta.executedAtUtc must be an ISO UTC time ending in Z');
  else if (executed > now.getTime()) refuse('FUTURE_TIMESTAMP', 'executedAtUtc is in the future');
  else if ((now.getTime() - executed) / 3_600_000 > ctx.maxHours) refuse('STALE_TIMESTAMP', `executedAtUtc is older than ${ctx.maxHours} h`);
  const shaSet = {};
  for (const repo of ctx.repos) {
    const v = meta?.shaSet?.[repo];
    if (!HEX40.test(v ?? '')) refuse('SHASET_INVALID', `meta.shaSet.${repo} must be 40 lowercase hex`);
    else {
      shaSet[repo] = v;
      if (opts.heads && opts.heads[repo] !== v) refuse('SHASET_MISMATCH', `meta.shaSet.${repo} differs from the supplied head`);
    }
  }
  if (opts.heads) for (const repo of ctx.repos) if (!HEX40.test(opts.heads[repo] ?? '')) refuse('HEADS_INVALID', `supplied heads file has no valid head for ${repo}`);
  if (meta?.command !== undefined && !isStr(meta.command)) refuse('NO_COMMAND', 'meta.command, when given, must be a non-empty string');

  if (refusals.length) return { ok: false, refusals };

  const executedAtUtc = new Date(executed).toISOString();
  const validUntilUtc = new Date(executed + ctx.maxHours * 3_600_000).toISOString();
  const measured = { databases_equal: equal, restore_rto_seconds: worstRto };
  const missingMetric = ctx.metrics.filter((m) => !(m in measured));
  if (missingMetric.length) return { ok: false, refusals: [{ code: 'METRIC_UNKNOWN', message: `row 13 now asks for metric(s) this tool does not emit: ${missingMetric.join(', ')}` }] };
  const command = isStr(meta.command) ? meta.command : 'node scripts/separation/restore-gate.mjs eval results.json';
  return {
    ok: true,
    evidence: {
      criterion: CRITERION, kind: 'MEASURED', environment: 'TEST', mockOnly: false, skipped: 0,
      command, expected: 'PASS_SCOPE', actual: gate.verdict,
      measured, shaSet, executedAtUtc, validUntilUtc,
      detail: {
        tool: 'restore-evidence/1.0.0', gateTool: gate.tool, rtoLimitSecondsFromGate: DEFAULT_RTO_MAX_SECONDS,
        databases: required.map((d) => {
          const src = rawDbs.find((r) => r.name === d.name);
          return { name: d.name, dumpKind: d.dumpKind, dumpSha256: src.dumpSha256, tables: src.tables.dump, rows: src.rows.dump, md5Equal: src.md5.equal, rtoSeconds: src.rtoSeconds };
        }),
        rollback: { method: gate.rollback.method, lost: gate.rollback.lost, duplicated: gate.rollback.duplicated },
        note: 'Emitted from recorded results; not a verdict. Criterion 13 is MET only when ah-c2-verify computes it with two independent verifiers.',
      },
    },
  };
}

function arg(name, argv) { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : undefined; }
function readJson(path) { return JSON.parse(readFileSync(resolve(path), 'utf8')); }

export function main(argv = process.argv.slice(2), io = { out: (s) => process.stdout.write(s), err: (s) => process.stderr.write(s) }) {
  const resultsPath = arg('--results', argv);
  const outPath = arg('--out', argv);
  if (!resultsPath || !outPath) { io.err('usage: restore-evidence.mjs --results results.json --out evidence.json [--manifest m.json] [--heads heads.json] [--now ISO]\n'); return 2; }
  let input; let ctx; let heads = null;
  try {
    input = readJson(resultsPath);
    ctx = rowContext(readJson(arg('--manifest', argv) ?? DEFAULT_MANIFEST));
    if (arg('--heads', argv)) heads = readJson(arg('--heads', argv));
  } catch (e) { io.err(`usage error: ${e.message}\n`); return 2; }
  const now = new Date(arg('--now', argv) ?? Date.now());
  if (Number.isNaN(now.getTime())) { io.err('usage error: --now is not a valid timestamp\n'); return 2; }
  if (existsSync(resolve(outPath))) { io.err('refused: output file already exists, never overwritten\n'); return 1; }
  const r = buildEvidence(input, { now, ctx, heads });
  if (!r.ok) {
    for (const x of r.refusals) io.err(`REFUSED ${x.code}: ${x.message}\n`);
    io.err('no evidence file written\n');
    return 1;
  }
  const text = `${JSON.stringify(r.evidence, null, 2)}\n`;
  try { writeFileSync(resolve(outPath), text, { flag: 'wx' }); } catch (e) { io.err(`refused: cannot create output (${e.code ?? e.message})\n`); return 1; }
  io.out(`wrote ${basename(outPath)}\nsha256 ${sha256Hex(text)}\nmeasured ${JSON.stringify(r.evidence.measured)}\nstatus FIXTURE_TESTED tool; this file is evidence input, not a MET verdict\n`);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = main();
