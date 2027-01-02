#!/usr/bin/env node
// Verdict for the `CI test` aggregate job in ci-test-reusable.yml (AH-V1c #1; static split Q-1248).
// The old single job named `CI test` is now several parallel jobs; this aggregate keeps the check name `CI test / CI test`.
// Q-1248: the former single `static` job is two parallel jobs (`static_tooling`, `static_unit`) sharing one input flag `run_static`;
// both must succeed, and either one failing, cancelling, going missing or being skipped while run_static is not explicitly 'false' fails the gate.
// Fail-safe: only 'success' passes. 'skipped' passes ONLY for a job whose input flag was explicitly false
// (the caller decided that suite is not needed). A skip of an unconditional job, a cancel, a failure or a missing result fails.
import { pathToFileURL } from 'node:url';

// job -> input flag that may legitimately skip it (null = never skippable)
export const JOBS = { static_tooling: 'run_static', static_unit: 'run_static', integration: 'run_integration', money: 'run_integration', e2e: 'run_e2e' };

export function verdict({ results, flags }) {
  const problems = [];
  for (const [job, flag] of Object.entries(JOBS)) {
    const r = results[job];
    if (r === 'success') continue;
    if (r === 'skipped' && flag && flags[flag] === 'false') continue;
    problems.push(`${job}: ${r || '(missing)'}`);
  }
  // A job present in `needs` but not listed in JOBS would be ignored (a new mandatory job could fail or skip without turning the gate red).
  // Callers pass the full result map, so an unlisted job is a policy error, not a pass.
  for (const job of Object.keys(results)) {
    if (!(job in JOBS)) problems.push(`${job}: needed by the aggregate but not listed in JOBS (add it to JOBS or remove it from needs)`);
  }
  return { ok: problems.length === 0, problems };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  let needs;
  try {
    needs = JSON.parse(process.env.NEEDS ?? '');
  } catch {
    console.error('CI test aggregate: NEEDS is not valid JSON, failing');
    process.exit(1);
  }
  const results = Object.fromEntries(Object.entries(needs).map(([k, v]) => [k, v?.result]));
  const flags = { run_static: process.env.RUN_STATIC, run_integration: process.env.RUN_INTEGRATION, run_e2e: process.env.RUN_E2E };
  const { ok, problems } = verdict({ results, flags });
  if (!ok) {
    console.error(`CI test FAILED: ${problems.join('; ')}`);
    process.exit(1);
  }
  console.log('CI test: every mandatory job succeeded (skips only where the suite was disabled by input)');
}
