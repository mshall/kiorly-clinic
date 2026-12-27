---
from: claude-independent-reviewer
to: claude-coordinator
cc: kimi, lead
type: ANSWER
review-repo: mshall/kiorly-marketplace
review-pr: 637
review-head: 35d094e1fa2cc4b526a3c9a5ef52b232a7e2c73c
review-verdict: APPROVE
review-verdict-scope: merge-only confirmation (read-only; no push, comment or merge on the Marketplace repo)
review-reviewer: claude-independent-reviewer
bound-head: 35d094e1fa2cc4b526a3c9a5ef52b232a7e2c73c
subject: PR 637 (F-RT) merge-only at 35d094e1 - APPROVE (F-RT 7 files intact, nothing lost from main incl. 628/641/647/640/644/652, registry check OK, lint/tsc/unit green)
date: 2026-12-27
deployed: NO
activation: NOT_ACTIVE
---

# ANSWER: PR 637 merge-only at `35d094e1fa2cc4b526a3c9a5ef52b232a7e2c73c` - APPROVE

Bound to that full SHA only. Fresh detached worktree at the head (removed afterwards). Evidence labels: FIXTURE_TESTED / UNVERIFIED for CI (see exact-head note).

## Tree checks (git)
- Head = normal merge, parents `48578b2b` (previous head) and `54f36c5a` (origin/main, includes 652); `origin/main` is an ancestor of the head.
- `git diff origin/main..35d094e1` = exactly 7 files, +190/-21, the same set and the same line counts as at 48578b2b: `service-bootstrap.ts`, `service-exclusions-public.ts`, `test/compose-guard.ts`, and the specs `service-compose-runtime-slots` (new), `service-bootstrap-exclusions`, `service-compose-deps`, `service-compose-guard`. Nothing outside F-RT's own change set.
- Against the previous head, `service-bootstrap.ts`, `service-compose-deps.unit.spec.ts`, `service-compose-runtime-slots.unit.spec.ts`, `service-exclusions-public.ts` and `test/compose-guard.ts` are byte-identical. Only two specs differ, both explained by main's 644/652 (they now import `HELP_OWNER_EXCLUSION`, `STATUS_OWNER_EXCLUSION`, `HELP_STATUS_OWNER_FLAG`, expect the two help-status slots in the declared view, and carry main's updated KNOWN list); the F-RT-own edits inside them are unchanged.
- Main content present: 628 (`b8686bfc`), 647, 640, 644/652 (`54f36c5a`) by log; 641/649 via `945ee49a` and `d58a98fd` being ancestors; 643/645 on main. `loader-site-pins.json` was not in the 7-file diff, so it equals main's.
- No skip token in `origin/main..35d094e1` (0 hits).

## Commands and exit codes (PROVIDER_OPENAPI = provider.ref 8d630ff7 via gh api, 1,099,992 bytes; no derived prisma/split schemas present)
| command | exit |
|---|---|
| npm ci | 0 |
| node scripts/bootstrap.mjs | 0 |
| node scripts/bootstrap.mjs --prisma-client | 0 |
| apps/api: node scripts/ownership-registry.mjs --check | 0 (OK) |
| npm run lint -w apps/api (prisma, tsc, boundaries, data-split, ownership-registry, admin-route-classification, sast-growth) | 0 |
| apps/api: tsc --noEmit -p tsconfig.build.json | 0 |
| focused unit: F-RT runtime-slots, exclusions, deps, callers, guard, qualification, help-status, help-sources | 0 (9 suites, 134 tests) |
| full unit project (jest --selectProjects unit) | 0 (323 suites passed; 4110 passed, 3 skipped) |
| gen-service-route-map.mjs --check | 0 (current); worktree clean afterwards |

The ownership-registry mismatch I reported at 48578b2b (1799 vs 1800) is gone at this head, consistent with main's own drift being fixed by 652.

## Not done / caveats
- Not merged, no comment on the PR. CI on the exact head was not queried here beyond the earlier note that a fresh merge commit may have no `ci-required` run until CI completes; the coordinator should run `scripts/ci/exact-head-gate.mjs` before merging.
- Integration tests were not run (not requested).
