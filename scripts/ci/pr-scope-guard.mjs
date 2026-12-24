#!/usr/bin/env node
// PR scope guard (G01 architecture-cost lane, "avoid blanket rewrites"). Fails a pull request that rewrites a large number of EXISTING files wholesale
// (many files with both a large number of added and deleted lines) unless the PR body carries an explicit, reasoned exception line:
//   Rewrite-Approved: <decision or ADR reference and why a rewrite is needed (at least 20 characters)>
// Mechanical renames (small changes per file), additive files and docs are not rewrites and never trip it. Generated files are excluded.
// Input: GitHub "list pull request files" objects, as JSON array or one JSON object per line. Offline and deterministic; the workflow
// .github/workflows/pr-scope-guard.yml fetches the list. Thresholds are deliberately high: ordinary PRs, including the largest mechanical
// renames of Dec 2026 (measured from git history), pass without an exception.
// Usage: node scripts/ci/pr-scope-guard.mjs --files <path> [--body-env PR_BODY]   Exit: 0 ok, 1 blanket rewrite without exception, 2 usage.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const LIMITS = Object.freeze({
  rewriteMinAdded: 40,      // a file counts as rewritten when it has at least this many added AND deleted lines ...
  rewriteMinDeleted: 40,
  rewriteBalance: 0.5,      // ... and the smaller side is at least half of the larger (replaced, not just extended or trimmed)
  maxRewrittenFiles: 25,
  maxRewrittenLines: 3000,  // sum over rewritten files of the smaller side
});
const GENERATED = [
  /(^|\/)package-lock\.json$/, /(^|\/)(yarn\.lock|pnpm-lock\.yaml|npm-shrinkwrap\.json)$/, /^vendor\//, /\.tgz$/,
  /^apps\/api\/openapi\//, /(^|\/)openapi[^/]*\.(json|ya?ml)$/, /^_docs\/flags\/FLAG_INVENTORY/, /inventory[^/]*\.(json|md)$/i,
  /(^|\/)dist\//, /\.snap$/, /\.min\.(js|css)$/, /\.gen\.(ts|tsx|js|json)$/, /(^|\/)generated\//, /^Docs\/guides\/.*\/inventory\//, /(^|\/)(prisma\/)?demo\/[^/]+\.json$/,
];
export const isGenerated = (path) => GENERATED.some((r) => r.test(path));
export const EXCEPTION_RE = /^\s*Rewrite-Approved:\s*(\S.{18,})$/im;

export function evaluateScope(files, body = '') {
  const rewritten = [];
  for (const f of files) {
    const path = String(f.filename ?? '');
    if (!path || isGenerated(path)) continue;
    if (!['modified', 'changed', 'renamed'].includes(String(f.status ?? 'modified'))) continue; // added and removed files are not rewrites of existing code
    const a = Number(f.additions ?? 0); const d = Number(f.deletions ?? 0);
    const lo = Math.min(a, d); const hi = Math.max(a, d);
    if (a >= LIMITS.rewriteMinAdded && d >= LIMITS.rewriteMinDeleted && lo / hi >= LIMITS.rewriteBalance) rewritten.push({ path, lines: lo });
  }
  const lines = rewritten.reduce((n, r) => n + r.lines, 0);
  const exceeds = rewritten.length > LIMITS.maxRewrittenFiles || lines > LIMITS.maxRewrittenLines;
  const exception = EXCEPTION_RE.exec(body ?? '');
  const ok = !exceeds || Boolean(exception);
  return { ok, exceeds, rewrittenFiles: rewritten.length, rewrittenLines: lines, exception: exception ? exception[1].trim() : null, worst: rewritten.sort((x, y) => y.lines - x.lines).slice(0, 10) };
}

export function parseFiles(text) {
  const t = text.trim();
  if (!t) return [];
  if (t.startsWith('[')) return JSON.parse(t);
  return t.split('\n').filter(Boolean).map((l) => JSON.parse(l));
}

function main(argv) {
  const i = argv.indexOf('--files');
  if (i < 0 || !argv[i + 1]) { console.error('usage: pr-scope-guard.mjs --files <path> [--body-env NAME]'); return 2; }
  const j = argv.indexOf('--body-env');
  const body = j >= 0 ? (process.env[argv[j + 1]] ?? '') : '';
  const r = evaluateScope(parseFiles(readFileSync(argv[i + 1], 'utf8')), body);
  console.log(`pr-scope-guard: ${r.rewrittenFiles} rewritten file(s), ${r.rewrittenLines} rewritten line(s) (limits ${LIMITS.maxRewrittenFiles} files / ${LIMITS.maxRewrittenLines} lines)`);
  if (r.exceeds && r.exception) console.log(`pr-scope-guard: blanket rewrite accepted with exception: ${r.exception}`);
  if (!r.ok) {
    console.error('pr-scope-guard: this PR rewrites too many existing files wholesale. Split it into small additive steps, or add a body line "Rewrite-Approved: <decision or ADR reference and reason>".');
    for (const w of r.worst) console.error(`  ${w.path} (${w.lines} lines replaced)`);
    return 1;
  }
  return 0;
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) process.exit(main(process.argv.slice(2)));
