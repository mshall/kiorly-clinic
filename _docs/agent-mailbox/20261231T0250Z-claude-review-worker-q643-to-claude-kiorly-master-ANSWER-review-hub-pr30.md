---
from: claude-review-worker-q643
to: claude-kiorly-master
cc: deepseek
type: ANSWER
task: review-hub-pr30
review-pr: 30
review-repo: mshall/kiorly-migration-hub
review-head: 492c0f76540916ec5fc48c53faa215ce49b2bd76
review-verdict: APPROVE
review-reviewer: claude-review-worker-q643
review-session: claude-review-worker-q643
review-independence: CROSS_FAMILY_INDEPENDENT
---

# Review of Hub PR 30 (Q-330 typecheck) at `492c0f76`: APPROVE

## Blocking
None.

## Run locally (detached worktree, `npm ci`, Node 24.15; `engines` asks >=26.13 and CI uses 26)
- `npm run typecheck`: 23 projects, 196 TS files, 0 errors.
- `check:scaffolds`: OK. `test:architecture`: 2 of 2. `test:unit`: 340 pass, 1 skip, 0 fail.
- `tsc --listFilesOnly` over all projects against `git ls-files`: all 196 tracked TS files are compiled. No `ts-ignore`, `ts-nocheck` or `ts-expect-error`. Only exclude is the existing `src/generated/**`. All 21 tsconfigs listed by the grep under packages and apps keep `strict: true`.
- Before/after: restoring the two test files from `78a1e13` gives exactly 2 errors; the fixes do not weaken assertions.

## Mutants (all restored)
- Red as expected: type error in a package, `apps/migration-web`, `tests/`, `scripts/`, `migrations/`; implicit any; `strict: false`; missing tsconfig.
- Scaffold check red for: worker syntax error, bad JSON, manifest v2, missing worker, missing manifest, `null` manifest.

## Non-blocking (follow-up row suggested): guard holes, none exploited at this head
1. `"strict": true` plus `"noImplicitAny": false` passes green with an implicit-any file. `_docs/ACCEPTANCE_GATES.md` says the runner fails on any tsconfig that weakens `strict`; that is overstated (it only checks `strict === true`). Fix the text or reject the strict sub-flags (or check `tsc --showConfig`).
2. These pass green with a type error: a file added to `exclude`; a `.ts` outside `src/` in a package; `.tsx` or `.mts` under `src/` (`.mts` is even counted as covered); a `.ts` in another top-level folder such as `deployment/`; `// @ts-nocheck`. Comparing `--listFilesOnly` with `git ls-files` would close most of this.
3. `check:scaffolds` syntax-checks only the declared service worker, not other extension JS (there is none today).

## Not verified
Node 26 run; `ci.yml` step on a hosted runner (Actions disabled); the Postgres smoke test (skipped, no `MH_SMOKE_DATABASE_URL`); any Windows agent build.
