#!/usr/bin/env node
// Writes AH-F1-<scenario>-<date>.json from probes.tsv. Usage: verdict.mjs <probes.tsv> <scenario> <out-dir> [recovery-rc]
// Label is DEPLOYED_TEST only because this file is produced by a real (--execute) run against TEST; the local-only halves (I, J build) say LOCAL_RUN. Dry-run never calls it.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
export function buildVerdict(tsv, scenario, recoveryRc = 0, now = new Date()) {
  const rows = tsv.split('\n').filter(Boolean).map((l) => {
    const [ts, phase, name, status, secs, expected, ok] = l.split('\t');
    return { ts, phase, name, status, seconds: Number(secs), expected, ok };
  });
  const fails = rows.filter((r) => r.ok === 'FAIL');
  const verdict = Number(recoveryRc) !== 0 ? 'FAIL_RECOVERY' : fails.length ? 'FAIL' : 'PASS';
  return {
    scenario, date: now.toISOString().slice(0, 10), generated_at: now.toISOString(),
    evidence_label: /(^I$|build)/.test(scenario) ? 'LOCAL_RUN' : 'DEPLOYED_TEST', verdict, recovery_rc: Number(recoveryRc),
    counts: { rows: rows.length, ok: rows.filter((r) => r.ok === 'OK').length, record: rows.filter((r) => r.ok === 'RECORD').length, fail: fails.length },
    failing_rows: fails, rows,
    note: 'A red row is a finding, not a harness failure. Findings naming weaknesses go to the private findings repo, not here.',
  };
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const [tsvPath, scenario, outDir, rc] = process.argv.slice(2);
  if (!tsvPath || !scenario || !outDir) { console.error('usage: verdict.mjs <probes.tsv> <scenario> <out-dir> [recovery-rc]'); process.exit(2); }
  const v = buildVerdict(readFileSync(tsvPath, 'utf8'), scenario, rc ?? 0);
  const f = join(outDir, `AH-F1-${scenario}-${v.date}.json`);
  writeFileSync(f, JSON.stringify(v, null, 2) + '\n');
  console.log(`[fi] verdict ${v.verdict} -> ${f}`);
  process.exit(v.verdict === 'PASS' ? 0 : 1);
}
