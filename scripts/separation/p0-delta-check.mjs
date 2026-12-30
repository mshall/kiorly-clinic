// Q-793 (W104-DSITE P0 re-bind): deterministic delta check between the head a security review is bound to and the head used for the window.
// Read only: runs `git merge-base --is-ancestor` and `git diff --name-status` on the local clone. No network, no AWS, no file writes, no secret read.
// Exit: 0 no protected path changed (the bound review still covers the protected surface; every other path is still listed),
//       2 at least one protected path changed (a fresh head-bound review is REQUIRED before the P0 can be cited), 1 usage or git failure.
// Procedure and the recorded run: _docs/separation/Q793_P0_REBIND_DELTA_RECORD_2026-12-31.md
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const HEX40 = /^[0-9a-f]{40}$/;
const SCOPE = ['apps', 'infra', 'scripts', '.github'];

const isTestFile = (p) => /(^|\/)[^/]+\.(node\.test|integration\.test|test)\.(ts|mjs|js)$/.test(p) || /(^|\/)fixtures\//.test(p) || /\.test\.sh$/.test(p);

// Tier 1: the surface the kimi review of the direct-site API actually read (auth, signing, routing, tenancy, the synthetic issuer and the S11 harness).
const SURFACE = [
  /^apps\/api\/src\/direct-site\//,
  /^apps\/api\/prisma\/direct-site-synth\.(cli|seed)\.ts$/,
  /^scripts\/business-only\/journey\/(s11-direct\.mjs|aws-test-journey\.sh|journey-lib\.mjs|lib\.mjs|origin-guard\.sh|test-window\.sh)$/,
];
// Tier 2: code that carries or gates the synthetic issuer or reads flag state (a change can open a path to the surface, so it is protected too).
const ADJACENT = [
  /^apps\/api\/src\/feature-flags\//,
  /^apps\/api\/src\/integrations\//,
  /^apps\/api\/Dockerfile\.seed$/,
  /^infra\/lambda\/(db-seed|demo-seed)\/(?!.*\.test\.)/,
  /^infra\/src\/.*stack\.ts$/,
  /^\.github\/workflows\/demo-direct-site\.yml$/,
  /^scripts\/demo-direct-site-run\.mjs$/,
];

/** Class of one path. Test files keep their own class even under a protected prefix (reported, never silently dropped). */
export function classify(path) {
  if (path.startsWith('_docs/')) return 'DOCS';
  if (isTestFile(path)) return 'TEST';
  if (SURFACE.some((r) => r.test(path))) return 'PROTECTED_SURFACE';
  if (ADJACENT.some((r) => r.test(path))) return 'PROTECTED_ADJACENT';
  return 'OTHER';
}

/** Parses `git diff --name-status` text (tab separated, R/C carry two paths) into { status, path } rows. */
export function parseNameStatus(text) {
  return String(text).split('\n').filter(Boolean).map((line) => {
    const [status, ...paths] = line.split('\t');
    return { status: status[0], path: paths[paths.length - 1] };
  });
}

export function summarize(rows) {
  const classed = rows.map((r) => ({ ...r, class: classify(r.path) }));
  const count = (c) => classed.filter((r) => r.class === c).length;
  const protectedRows = classed.filter((r) => r.class.startsWith('PROTECTED'));
  return { rows: classed, total: classed.length, protectedCount: protectedRows.length, reReviewRequired: protectedRows.length > 0, byClass: { PROTECTED_SURFACE: count('PROTECTED_SURFACE'), PROTECTED_ADJACENT: count('PROTECTED_ADJACENT'), TEST: count('TEST'), OTHER: count('OTHER'), DOCS: count('DOCS') } };
}

export function formatReport(base, head, s) {
  const out = [`p0-delta-check base=${base} head=${head} paths=${s.total} protected=${s.protectedCount} ${JSON.stringify(s.byClass)}`];
  for (const r of s.rows) out.push(`${r.class}\t${r.status}\t${r.path}`);
  out.push(s.reReviewRequired ? 'RESULT RE-REVIEW REQUIRED: a protected path changed since the bound head (bind a new review to the window head)' : 'RESULT NO PROTECTED PATH CHANGED: the bound review still covers the protected surface (every other path above is still for the reviewer)');
  return out.join('\n');
}

const git = (args) => execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

export function run(argv, gitFn = git, write = (l) => process.stdout.write(`${l}\n`)) {
  const get = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
  const base = get('--base'); const head = get('--head');
  if (!HEX40.test(base ?? '') || !HEX40.test(head ?? '')) { write('usage: p0-delta-check.mjs --base <40 hex> --head <40 hex> (full SHAs; the review-bound head and the window head)'); return 1; }
  try {
    try { gitFn(['merge-base', '--is-ancestor', base, head]); } catch { write(`NOT_ANCESTOR: ${base} is not an ancestor of ${head}; the delta is not a plain forward range`); return 1; }
    const s = summarize(parseNameStatus(gitFn(['diff', '--name-status', base, head, '--', ...SCOPE])));
    write(formatReport(base, head, s));
    return s.reReviewRequired ? 2 : 0;
  } catch (e) {
    write(`GIT_FAILED: ${String(e.message).split('\n')[0]}`);
    return 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = run(process.argv.slice(2));
