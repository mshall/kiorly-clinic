#!/usr/bin/env node
// W401: single definition of "documentation only" for the CI change detection in .github/workflows/ci-test.yml.
// A PR whose changed files ALL match DOCS_ONLY_REGEX skips the heavy suites (static, integration, money, e2e, unit); the
// aggregates (`CI test`, `ci-required`) then pass because the skip is explicitly classified, never because a job broke.
// Rule for adding a path: NOTHING that a test, a build step, a generator or a gate reads may match. Markdown (or the named evidence
// file kind) inside a named doc folder only. allowlist.test.mjs proves the classification (red-first) and fails when a
// code path is misclassified as docs, when a code file starts referencing an allowlisted path, or when the workflow copy drifts.
// The workflow carries a literal copy of the regex (a PR must not be able to widen its own filter through a script it edits);
// the test asserts both copies are identical. Hard guard in the workflow: any change under .github/ or scripts/ci/ is always code.
// LIMIT: none of this is self-protecting. A PR that edits ci-test.yml runs its own copy of the workflow, so the filter cannot defend itself
// against that PR; only merge-time re-classification from the trusted origin/main copy of this file (design L2) or branch protection with
// code owners closes it. See _docs/ci-cd/V222_SMART_DOCS_CI_DESIGN_2026-12-27.md sections 5 and 6.
import { pathToFileURL } from 'node:url';

export const DOCS_ONLY_REGEX = [
  '^_docs/LLM_HANDOFF\\.md$',
  '^_docs/agent-mailbox/',
  '^_docs/(agent-knowledge|agent-onboarding|architecture-hardening|runbooks|kuxf|experience|ci-speed)/.+\\.md$',
  '^_docs/ci-speed/[^/]+\\.evidence\\.json$',
].join('|');

export const DOCS_ONLY_RE = new RegExp(DOCS_ONLY_REGEX);

/** Paths that are ALWAYS code for change detection, whatever the regex says (defence in depth). */
export const ALWAYS_CODE_RE = /^(\.github\/|scripts\/ci\/)/;

/** @param {string[]} files changed paths. Fail-safe: empty list is code. */
export function classify(files) {
  const nonDocs = files.filter((f) => ALWAYS_CODE_RE.test(f) || !DOCS_ONLY_RE.test(f));
  return { code: files.length === 0 || nonDocs.length > 0, nonDocs };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  if (process.argv.includes('--print-regex')) console.log(DOCS_ONLY_REGEX);
  else {
    const files = (await new Promise((r) => { let d = ''; process.stdin.on('data', (c) => (d += c)); process.stdin.on('end', () => r(d)); })).split('\n').filter(Boolean);
    const { code, nonDocs } = classify(files);
    console.log(code ? `code=true (${nonDocs.length} non-doc, e.g. ${nonDocs[0] ?? 'empty diff'})` : `code=false (${files.length} doc-only)`);
    process.exit(code ? 1 : 0);
  }
}
