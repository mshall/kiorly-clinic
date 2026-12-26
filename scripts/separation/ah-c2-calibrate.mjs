#!/usr/bin/env node
// AH-C2 criterion 15 calibration (W772, tests T15b and T15c of the W639 plan). Runs the independent-verification tool `ah-c2-verify.mjs`
// on the checked-in manifest and states what a CORRECT verifier must report TODAY: 0 of 14 criteria MET, criterion 15 never MET, verdict
// NO_GO. Then repeats with the clock moved 73 h forward (SIMULATED, no wait) and requires that no TEST item can become fresher: still 0 MET.
// If any criterion reads MET the calibration FAILS: either real evidence landed (then re-baseline this expectation in the same PR that adds
// the evidence, with the review record) or the verifier is wrong. Offline: spawns only the verifier (which reads files only).
//
// Usage: node scripts/separation/ah-c2-calibrate.mjs [--manifest path] [--json]      Exit 0 calibrated, 1 calibration failed, 2 the verifier could not run.
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));
const VERIFY = join(HERE, 'ah-c2-verify.mjs');

export function runVerifier(extra) {
  const r = spawnSync(process.execPath, [VERIFY, '--json', ...extra], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  let report = null;
  try { report = JSON.parse(r.stdout); } catch { /* handled by caller */ }
  return { status: r.status, report };
}

/** Pure judgement of one verifier report. */
export function judge(report, status) {
  const problems = [];
  if (!report || !Array.isArray(report.rows)) return { ok: false, problems: ['verifier produced no report'], met: null };
  const rows = report.rows;
  const met = rows.filter((r) => r.id <= 14 && r.state === 'MET').map((r) => r.id);
  if (rows.filter((r) => r.id <= 14).length !== 14) problems.push('expected 14 rows for criteria 1 to 14');
  if (met.length) problems.push(`criteria reported MET: ${met.join(', ')} (expected 0 of 14 today)`);
  const c15 = rows.find((r) => r.id === 15);
  if (!c15) problems.push('criterion 15 row missing');
  else if (c15.state === 'MET') problems.push('criterion 15 reported MET: it can never be MET, only ELIGIBLE_FOR_FOUNDER_SIGNATURE');
  if (report.verdict !== 'NO_GO') problems.push(`verdict ${report.verdict}, expected NO_GO today`);
  if (status !== 1) problems.push(`exit code ${status}, expected 1`);
  return { ok: problems.length === 0, problems, met };
}

export function calibrate({ manifest } = {}) {
  const base = manifest ? ['--manifest', manifest] : [];
  const now = runVerifier(base);
  if (!now.report) return { ok: false, exitCode: 2, steps: [{ name: 'T15b today', ok: false, problems: ['verifier could not run'] }] };
  const t15b = judge(now.report, now.status);
  const later = new Date(Date.now() + 73 * 3600 * 1000).toISOString();
  const sim = runVerifier([...base, '--now', later]);
  const t15c = judge(sim.report, sim.status);
  const steps = [
    { name: 'T15b calibration on today\'s manifest: 0 of 14 MET, C15 never MET, NO_GO', label: 'MEASURED when run', ...t15b },
    { name: `T15c clock moved to ${later} (+73 h, SIMULATED): still 0 of 14 MET`, label: 'SIMULATED', ...t15c },
  ];
  return { ok: steps.every((s) => s.ok), exitCode: steps.every((s) => s.ok) ? 0 : 1, manifestSha256: now.report.manifestSha256, steps };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const i = process.argv.indexOf('--manifest');
  const res = calibrate({ manifest: i >= 0 ? process.argv[i + 1] : undefined });
  if (process.argv.includes('--json')) console.log(JSON.stringify(res, null, 2));
  else { for (const s of res.steps) console.log(`${s.ok ? 'PASS' : 'FAIL'} ${s.name}${s.problems?.length ? ` :: ${s.problems.join('; ')}` : ''}`); console.log(`calibration: ${res.ok ? 'OK' : 'FAILED'}`); }
  process.exitCode = res.exitCode;
}
