#!/usr/bin/env node
// AH-C2 criterion 13 evaluator (W772): turns the recorded results of restore drills into numeric pass/fail against the thresholds in
// `_docs/separation/AH_C2_C10_C13_C15_HARNESS_SPEC_2026-12-27.md` section 3. Pure and offline: it reads ONE JSON input file, runs no database,
// no network, no AWS, writes nothing. The restore itself is done by `restore-verify.mjs` on a scratch container (counts only, never rows);
// this tool judges its output plus the timing, the per-table md5 comparison and the rollback numbers that the operator records.
//
// Verdict words: PASS_SCOPE (every required database restored and equal inside the stated scope), FAIL, NOT_RUN. NEVER "MET": criterion 13
// stays NOT MET until the TEST-window steps run and two independent verifiers re-derive the numbers (criterion 15).
//
// Usage: node scripts/separation/restore-gate.mjs eval results.json [--rto-max-seconds N]   |   node scripts/separation/restore-gate.mjs selftest
// Exit: 0 PASS_SCOPE, 1 FAIL or NOT_RUN, 2 usage or unreadable input.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const REQUIRED_DATABASES = Object.freeze(['platform', 'kiorly_provider', 'kiorly_marketplace']);
/** PROPOSAL (closure plan); the coordinator has not accepted a figure. Measured restores so far: 8.98 s and 22.17 s. */
export const DEFAULT_RTO_MAX_SECONDS = 300;
const HEX64 = /^[0-9a-f]{64}$/;

/** One database result. Returns {name, state: PASS|FAIL, failures[], counted}. `counted` = may count toward "3 of 3". */
export function evaluateDatabase(d, { rtoMax = DEFAULT_RTO_MAX_SECONDS } = {}) {
  const failures = [];
  const f = (code, msg) => failures.push({ code, message: msg });
  if (!d || typeof d !== 'object') return { name: 'unknown', state: 'FAIL', failures: [{ code: 'BAD_ENTRY', message: 'entry is not an object' }], counted: false };
  const checks = Array.isArray(d.checks) ? d.checks : [];
  if (checks.length < 6) f('CHECKS_MISSING', `restore-verify reports 6 checks, got ${checks.length}`);
  for (const c of checks) if (c.ok !== true) f('CHECK_FAILED', String(c.name));
  if (!Number.isInteger(d.tables?.dump) || d.tables.dump <= 0 || d.tables.dump !== d.tables.restored) f('TABLE_COUNT', `dump ${d.tables?.dump} restored ${d.tables?.restored}`);
  if (!Number.isInteger(d.rows?.dump) || d.rows.dump < 0 || d.rows.dump !== d.rows.restored) f('ROW_COUNT', `dump ${d.rows?.dump} restored ${d.rows?.restored}`);
  if (!(Number.isInteger(d.md5?.checked) && d.md5.checked > 0 && d.md5.equal === d.md5.checked)) f('MD5', `equal ${d.md5?.equal} of ${d.md5?.checked}; threshold 100%`);
  if (d.md5?.checked !== d.tables?.dump) f('MD5_COVERAGE', `md5 compared ${d.md5?.checked} tables, dump has ${d.tables?.dump}`);
  if (typeof d.skipped === 'number' && d.skipped > 0) f('SKIPPED', `${d.skipped} step(s) skipped counts as failure`);
  if (!(typeof d.rtoSeconds === 'number' && d.rtoSeconds >= 0 && d.rtoSeconds <= rtoMax)) f('RTO', `${d.rtoSeconds} s against a maximum of ${rtoMax} s`);
  if (!HEX64.test(d.dumpSha256 ?? '')) f('DUMP_HASH', 'dumpSha256 must be 64 hex characters');
  const counted = d.dumpKind === 'daily-uploaded';
  return { name: String(d.name), state: failures.length ? 'FAIL' : 'PASS', failures, counted, dumpKind: d.dumpKind ?? null };
}

/** Rollback rehearsal: freeze-and-replay method must lose and duplicate 0 rows; a backup-only path reports its loss window as a number. */
export function evaluateRollback(r) {
  if (r === undefined || r === null) return { state: 'NOT_RUN', failures: [] };
  const failures = [];
  if (!Number.isInteger(r.injectedWrites) || r.injectedWrites < 1) failures.push({ code: 'NO_INJECTED_WRITES', message: 'a rehearsal without injected post-cutover writes proves nothing' });
  if (r.method === 'freeze-and-replay') {
    if (r.lost !== 0) failures.push({ code: 'LOST', message: `lost ${r.lost}, threshold 0` });
    if (r.duplicated !== 0) failures.push({ code: 'DUPLICATED', message: `duplicated ${r.duplicated}, threshold 0` });
  } else if (r.method === 'backup-only') {
    if (!Number.isInteger(r.lost)) failures.push({ code: 'LOSS_NOT_REPORTED', message: 'the backup-only loss window must be reported as a number' });
  } else failures.push({ code: 'METHOD', message: 'method must be freeze-and-replay or backup-only' });
  return { state: failures.length ? 'FAIL' : 'PASS', method: r.method ?? null, lost: r.lost ?? null, duplicated: r.duplicated ?? null, failures };
}

export function evaluate(input, opts = {}) {
  const rtoMax = opts.rtoMax ?? input?.rtoMaxSeconds ?? DEFAULT_RTO_MAX_SECONDS;
  const list = Array.isArray(input?.databases) ? input.databases : [];
  const dbs = list.map((d) => evaluateDatabase(d, { rtoMax }));
  const seen = new Set(dbs.map((d) => d.name));
  const missing = REQUIRED_DATABASES.filter((n) => !seen.has(n));
  const duplicates = dbs.length - seen.size;
  const passedCounted = REQUIRED_DATABASES.filter((n) => dbs.some((d) => d.name === n && d.state === 'PASS' && d.counted)).length;
  const rollback = evaluateRollback(input?.rollback);
  let verdict;
  if (dbs.some((d) => d.state === 'FAIL') || rollback.state === 'FAIL' || duplicates > 0) verdict = 'FAIL';
  else if (missing.length || passedCounted < REQUIRED_DATABASES.length || rollback.state === 'NOT_RUN') verdict = 'NOT_RUN';
  else verdict = 'PASS_SCOPE';
  return {
    tool: 'restore-gate/1.0.0-w772', verdict, rtoMaxSeconds: rtoMax, rtoMaxStatus: 'PROPOSAL',
    databasesPassedAsDailyDump: `${passedCounted} of ${REQUIRED_DATABASES.length}`, missingDatabases: missing, duplicateEntries: duplicates,
    databases: dbs, rollback,
    note: 'PASS_SCOPE is not MET: the TEST-window runs and two independent verifiers are still required (criterion 15).',
  };
}

// ---- self-test: 1 positive fixture, 9 negative fixtures, each must flip the verdict ----------------------------------------------------------
const goodDb = (name) => ({
  name, dumpKind: 'daily-uploaded', dumpSha256: 'a'.repeat(64), skipped: 0, rtoSeconds: 9.1,
  checks: Array.from({ length: 6 }, (_, i) => ({ name: `c${i}`, ok: true })), tables: { dump: 293, restored: 293 }, rows: { dump: 26460, restored: 26460 }, md5: { checked: 293, equal: 293 },
});
const goodInput = () => ({ databases: REQUIRED_DATABASES.map(goodDb), rollback: { method: 'freeze-and-replay', injectedWrites: 10, lost: 0, duplicated: 0 } });

export function runSelfTest() {
  const results = [];
  const expect = (name, input, want) => { const got = evaluate(input).verdict; results.push({ name, ok: got === want, got, want }); };
  expect('positive: 3 of 3 daily dumps equal, rto 9.1 s, rollback 0 lost', goodInput(), 'PASS_SCOPE');
  const m = (fn, name, want = 'FAIL') => { const x = goodInput(); fn(x); expect(name, x, want); };
  m((x) => { x.databases[0].rows.restored -= 1; }, 'row count differs by 1');
  m((x) => { x.databases[1].md5.equal -= 1; }, 'one table md5 differs');
  m((x) => { x.databases[2].md5.checked -= 1; x.databases[2].md5.equal -= 1; }, 'md5 covers 292 of 293 tables');
  m((x) => { x.databases[0].rtoSeconds = 301; }, 'rto 301 s over the 300 s proposal');
  m((x) => { x.databases[1].checks[3].ok = false; }, 'restore-verify check failed');
  m((x) => { x.databases[2].skipped = 1; }, 'skipped step counts as failure');
  m((x) => { x.rollback.lost = 1; }, 'rollback lost one row');
  m((x) => { x.databases.push(goodDb('platform')); }, 'duplicate database entry');
  m((x) => { x.databases[1].dumpKind = 'on-demand'; }, 'on-demand dump does not count as the uploaded daily dump', 'NOT_RUN');
  m((x) => { x.databases.pop(); }, 'only 2 of 3 databases', 'NOT_RUN');
  m((x) => { delete x.rollback; }, 'no rollback rehearsal', 'NOT_RUN');
  return results;
}

export function main(argv = process.argv.slice(2), io = { out: (s) => process.stdout.write(s), err: (s) => process.stderr.write(s) }) {
  const [cmd, file] = argv;
  if (cmd === 'selftest') {
    const r = runSelfTest();
    for (const x of r) io.out(`${x.ok ? 'PASS' : 'FAIL'} ${x.name} (got ${x.got}, want ${x.want})\n`);
    io.out(`selftest: ${r.filter((x) => x.ok).length} of ${r.length} expectations hold\n`);
    return r.every((x) => x.ok) ? 0 : 1;
  }
  if (cmd === 'eval' && file) {
    let input;
    try { input = JSON.parse(readFileSync(file, 'utf8')); } catch { io.err('usage error: cannot read or parse the results file\n'); return 2; }
    const i = argv.indexOf('--rto-max-seconds');
    const rtoMax = i >= 0 ? Number(argv[i + 1]) : undefined;
    if (rtoMax !== undefined && !(rtoMax > 0)) { io.err('usage error: --rto-max-seconds must be a positive number\n'); return 2; }
    const rep = evaluate(input, { rtoMax });
    io.out(`${JSON.stringify(rep, null, 2)}\n`);
    return rep.verdict === 'PASS_SCOPE' ? 0 : 1;
  }
  io.err('usage: restore-gate.mjs eval results.json [--rto-max-seconds N] | selftest\n');
  return 2;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = main();
