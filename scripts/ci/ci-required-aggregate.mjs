#!/usr/bin/env node
// Verdict logic for the `ci-required` aggregate job in .github/workflows/ci-test.yml.
// Fail-safe polarity: only an explicit success passes. A skipped job counts as a pass ONLY when the
// `changes` job succeeded AND its `code` output is exactly the string 'false' (explicit docs-only).
// An empty or missing output, a failed `changes` job, or any failed / cancelled / unknown result fails.
import { pathToFileURL } from 'node:url';

export function verdict({ changesResult, codeOutput, needs }) {
  const problems = [];
  const changesOk = changesResult === 'success';
  const docsOnly = changesOk && codeOutput === 'false';
  if (!changesOk) problems.push(`changes: ${changesResult || '(missing)'}`);
  for (const [name, result] of Object.entries(needs)) {
    if (result === 'success') continue;
    if (result === 'skipped' && docsOnly) continue;
    problems.push(`${name}: ${result || '(missing)'}`);
  }
  if (Object.keys(needs).length === 0) problems.push('no mandatory jobs listed');
  return { ok: problems.length === 0, problems };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  let needs;
  try {
    needs = JSON.parse(process.env.NEEDS ?? '');
  } catch {
    console.error('ci-required: NEEDS is not valid JSON, failing');
    process.exit(1);
  }
  const results = {};
  for (const [name, v] of Object.entries(needs)) if (name !== 'changes') results[name] = v?.result;
  const { ok, problems } = verdict({
    changesResult: needs.changes?.result,
    codeOutput: needs.changes?.outputs?.code,
    needs: results,
  });
  if (!ok) {
    console.error(`ci-required FAILED: ${problems.join('; ')}`);
    process.exit(1);
  }
  console.log('ci-required: all mandatory jobs succeeded (or docs-only skip explicitly classified)');
}
