# PR train trial (W145, 25 Dec 2026)

Founder-approved trial: combine the waiting Clinic PRs into ONE local branch, test the combination once, confirm it works. Additive verification only. No PR was merged, no gate changed, nothing was pushed except this doc, and the local train branch is deleted. Evidence labels: FIXTURE_TESTED = ran locally on a private DB with synthetic seed data; UNVERIFIED = not measured.

## 1. PRs in the train (13 considered, 10 still open at the end)
Base `origin/main` 1ac3630c (+ W145 claim d11747b9). Skipped: #490 (draft), #478 and #477 (DIRTY), #466 (DIRTY, same title as #426).

| # | Owner lane | Head (8) | Type | Files | State at end |
|---|---|---|---|---|---|
| 507 | W129 | 5f5b6949 | docs evidence | 3 | open |
| 506 | W132 | 1cb43464 | docs evidence | 12 | open |
| 504 | W128 | 2b28ca56 | docs + `tools/ci-speed` | 7 | open |
| 435 | deepseek | 8c247807 | docs | 1 | open, CLEAN, green at start |
| 510 | W142 | 2ae3e38a | docs + `infra/tofu` module | 13 | open |
| 508 | W133 | dfe27d96 | scripts + docs | 21 | open |
| 505 | W106 | cb67a8a0 | `.github` workflows, dependabot | 5 | open |
| 426 | cursor | f80cbbb1 | workflows, `launch-gates`, scripts | 8 | open, CLEAN, green at start |
| 509 | W137 | 166865d7 | api direct-site + marketplace services | 7 | open |
| 503 | W117 | f88d67a1 | api feature-flags | 4 | open |
| 499 | W116 | 9fdfc564 | api test + docs | 2 | MERGED during trial (fa05606e) |
| 500 | W119 | a8a7ef58 | api feature-flags | 4 | MERGED during trial (78d7910b) |
| 501 | W118 | 81512040 | api feature-flags | 5 | MERGED during trial (e7d66d05) |

Check state of each head at the start was a mix of green and still-running (GitHub API rate limit hit later, so no re-read at the end): owners must read their own exact-head result before merging.

## 2. Overlap matrix
Only two shared files across all 13 PRs (everything else is disjoint, and docs additions are new files):

| File | PRs | Resolution |
|---|---|---|
| `apps/api/src/feature-flags/feature-flags.service.ts` | 501, 503 | auto-merged, no conflict (different hunks) |
| `apps/api/src/feature-flags/kiorly-flag-snapshot.service.ts` | 500, 503 | auto-merged, no conflict |

Groups: A docs/infra/scripts/workflows (507, 506, 504, 435, 510, 508, 505, 426): disjoint, any order. B direct-site (509): disjoint from the rest. C flags (499, 500, 501, 503): 3-way real overlap, order 500, 501, 503. No schema, `app.module.ts`, lockfile, flag catalogue or migration file was touched by any PR, so no generated file needed regenerating.

## 3. Merge order and conflicts
Order used: docs (507, 506, 504, 435), infra/scripts (510, 508), workflows (505, 426), api (509, 499, 500, 501, 503). `git merge --no-ff` of each PR head: 13 of 13 clean, 0 conflicts, 0 files hand-edited. No CONFLICT mailbox needed.

Staleness finding: during the ~1 h trial, owners merged #499, #500, #501 by squash. A re-sync of the train onto the new main then hit an add/add conflict in `_docs/agent-knowledge/w116.md` (same file, PR-head version vs squash version). This is an artifact of merging heads (not squashes) into a train. Lesson: a train is a snapshot; after any member merges, rebuild it from the new main instead of merging main into it. I aborted the re-sync and did not resolve it.

## 4. Results on the combined branch (FIXTURE_TESTED, private Postgres 16 on a private port, synthetic seed)
| Check | Result |
|---|---|
| Secret scan, passport gates (actions, scope, guidance, 41 tests) | PASS |
| `scripts/ci` tests 28, shard coverage (294 files in 4 shards) | PASS |
| `npm run typecheck` (api + web) | PASS (about 59 s) |
| `npm run test:unit` web | 402 tests, 399 pass, 0 fail (3 skipped/todo) |
| `test:unit` api | 3675 tests, 3672 pass, 1 fail, 2 skipped. The 1 fail is `provider-links.node.test.ts` "collision-free at scale" (birthday collision in 50k random codes, 49999 !== 50000). File untouched by any PR; 3 of 3 reruns pass. PRE-EXISTING FLAKE, roughly 0.1% per run by the birthday bound (my estimate) |
| `@kiorly/field-visit` tests | 48/48 PASS (same on origin/main) |
| `test:unit --prefix infra` | 15 tests, 12 pass, 3 fail (`cdk synth` subprocess exits 1). IDENTICAL on clean origin/main (12/3), so PRE-EXISTING in this laptop environment, not caused by the train (cause not investigated; probably needs asset bundling) |
| `prisma validate` | PASS |
| `launch-gates` tests 50/50, ledger check PASS | PASS |
| Targeted integration (40 files touching direct-site, slot-hold, marketplace access/booking, feature-flags) | 211/211 PASS |
| Full `npm run test:integration -w api` (serial, one DB) | 1898 tests, 1897 pass, 0 fail, 1 skipped, 641 s |
| OpenAPI export | output differs from the committed `openapi.json` by 408 moved lines (path ORDER only, same 1325 paths, semantically equal). Reproduced on clean origin/main after `prisma generate` in this environment, so NOT caused by any PR; ordering depends on the local generated client. No CI step in this repo compares it. UNVERIFIED cause |
| Naming gate, route-classification lint, flag-inventory check | Not present in this Clinic repo's workflows or tests (they live in marketplace/workspace). Not run |
| e2e (Playwright), money-coverage gate, Docker/AWS build | Not run (not needed for a docs/api-flags diff; UNVERIFIED) |

Conclusion: the 13 heads combine without conflict and the combination passes everything the Clinic CI runs that I could run locally, except two failures that also exist on origin/main alone (infra cdk synth) or are an unrelated random flake (link code).

## 5. Cost comparison
Measured locally on one laptop: merge 13 PRs under 1 min; typecheck 59 s; all unit about 3 min; DB setup 14 s; full integration 641 s serial; whole trial about 40 min of wall time including attribution runs on a second clean-main worktree. Per-PR CI (ESTIMATE, not measured): static job plus 4 integration shards plus money coverage is roughly 25 runner-minutes for a code PR and a few minutes for a docs PR, so about 10 code-or-workflow PRs is about 150 to 250 runner-minutes, while the train ran the same suite once. The saving is real only for the "does the combination break" question; it does not replace the per-PR exact-head result, which is still what gates each merge.

## 6. Recommendation: standing "light train" rule (no gate change)
1. Conductor (coordinator) keeps a train list: open, non-draft, non-DIRTY PRs with an owner "ready" declaration in the mailbox (owner states exact head SHA and that the paths are claimed).
2. Conductor orders merges: docs and disjoint first, then overlapping groups in a stated order (here 500, 501, 503). Disjoint PRs need no order and no rebase.
3. Rebase or merge main ONLY on real file overlap with a PR that merged first (compare `gh pr diff --name-only` sets; the script for this is the overlap computation in this trial). Squash merges mean the next owner in an overlapping group merges main and regenerates.
4. Each PR still merges only on its own exact-head green CI with `--match-head-commit` and `[skip ci]`; the train result is advisory evidence, never a substitute.
5. Optional pre-merge dry run: the conductor builds a throwaway local train (as here, cost about 15 min once typecheck, unit and one targeted integration slice run) before a large merge wave, and rebuilds it after any member merges.
6. Owners keep their worktrees until their PR merges; ordering messages go through the mailbox.

## 7. What a full integration-branch CI would need (NOT enabled; founder gate)
A persistent `train` branch that auto-merges ready PR heads and runs the full Clinic CI on the combination would change exact-head semantics (a PR could be judged green on a head that is not the merged head, and a red train could block unrelated PRs). It needs: a founder decision on that semantics change; a rule that exact-head per-PR CI remains the merge gate; a bot or workflow identity with push rights to a non-main branch only; per-PR rebuild after every merge (the squash add/add finding above); a rule to drop a failing PR from the train without blocking others (bisect or pairwise merge); GitHub Free minute budget (the train adds one full run per rebuild, no paid runners); and the launch guard staying on for every deploy path. Do not enable without the founder gate.

## 8. Cleanup
Worktrees `w145-train` and `w145-base` and local branches `w145/train`, `w145/claim`, refs `refs/w145/*` and the private Postgres container were removed at the end.
