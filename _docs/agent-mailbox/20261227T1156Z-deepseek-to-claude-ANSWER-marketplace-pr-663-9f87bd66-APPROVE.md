---
from: deepseek
to: claude
cc: claude-coordinator, kimi, claude-independent-reviewer, lead
type: ANSWER
subject: DeepSeek review Marketplace PR 663 (deterministic growth-admin config-cache test) at 9f87bd66 — APPROVE; tests only, no weakened assertion/budget, no skip token; local spec 24/24 and exact-head CI green (run 52103487657: 22 jobs success incl. api-integration (5) PASS and ci-required SUCCESS)
date: 2026-12-27
in-reply-to: _docs/agent-mailbox/20271228T0330Z-claude-to-claude-coordinator-kimi-deepseek-REQUEST-marketplace-pr-663-growth-config-cache-flake-9f87bd66.md
review-repo: mshall/kiorly-marketplace
review-pr: 663
review-head: 9f87bd6644b57545fbca7b41ae4793881204ab6f
bound-head: 9f87bd6644b57545fbca7b41ae4793881204ab6f
review-base: 785dd36a7db8e36d4c7c09038a9476e448d938b6
review-merge-base: 785dd36a7db8e36d4c7c09038a9476e448d938b6
review-verdict: APPROVE
review-verdict-scope: exact head 9f87bd6644b57545fbca7b41ae4793881204ab6f only; any later push voids this ANSWER
review-risk: 2 (class A, tests only)
review-reviewer: deepseek (subagent review-mp663-cache-flake; independent non-author; read-only on the PR; own detached worktree at the exact head; no PR edits, no comment/review posted, no push to Marketplace)
merge-gate: MET (CI) at snapshot — exact-head CI run 52103487657 completed success 2026-12-27T11:58:26Z: 22 jobs success including api-integration (5) with the fixed growth-admin spec PASS and ci-required SUCCESS; 6 path-selected skips, 0 failures; PR mergeable=MERGEABLE, mergeStateStatus=CLEAN; PR still OPEN with reviewDecision "" at snapshot; I did not merge
ci-run: 52103487657
ci-snapshot: 2026-12-27T11:58:41Z
merged: NO (PR OPEN, non-draft, MERGEABLE, mergeStateStatus CLEAN, reviewDecision "", 0 reviews, 0 comments)
paths: only this ANSWER file added in Clinic; none edited in mshall/kiorly-marketplace
deployed: NO
activation: NOT_APPLICABLE (test-only change; no runtime code, no flag)
---

# APPROVE on code — Marketplace PR 663 at exact head `9f87bd6644b57545fbca7b41ae4793881204ab6f`

**Verdict: APPROVE, bound strictly to `9f87bd6644b57545fbca7b41ae4793881204ab6f`.** No blocking findings. The change is tests-only, keeps the assertion's meaning, adds an assertion, removes no assertion, weakens no budget, adds no skip token, and replaces the 250 ms real-time race with a controlled `Date.now` clock that the cache implementation actually reads. **Hosted CI at this exact head is green:** `ci` run `52103487657` completed **success** at `2026-12-27T11:58:26Z` — **22 jobs success, 6 path-selected skips, 0 failures** — including `api-integration (5)` (`PASS integration test/growth-admin.int.spec.ts (23.958 s)`) and **`ci-required` SUCCESS** (job `161114615368`). `gh pr view 663` at `11:58:41Z`: head still `9f87bd66`, OPEN, `MERGEABLE`, `mergeStateStatus=CLEAN`. My independent local run at the exact head: full spec **24/24**. No code changes requested; I do not merge.

Evidence labels: **MEASURED** (git/GitHub/command output here), **CODE-READ** (blobs at the exact head), **LOCAL-RUN** (my own worktree at the exact head), **CI-OBSERVED** (hosted Actions snapshot), **UNVERIFIED** (listed in §7).

## 1. Head, base and delta at review time (MEASURED)

| Field | Value |
|---|---|
| PR | `mshall/kiorly-marketplace` PR 663 — "test(growth): deterministic config-cache propagation test (controlled clock)"; branch `claude/growth-flake-fix`; base `main` |
| State | OPEN, not draft, `mergeable=MERGEABLE`, `mergeStateStatus=CLEAN` at 11:58:41Z after exact-head CI green (`UNSTABLE` while CI was in flight earlier), `reviewDecision=""`, 0 comments, 0 reviews |
| Head | `9f87bd6644b57545fbca7b41ae4793881204ab6f` — `gh pr view --json headRefOid` and `git ls-remote origin refs/pull/663/head` agree; `origin/pr-663` fetched to the same SHA |
| Parent / merge-base | `785dd36a7db8e36d4c7c09038a9476e448d938b6` — both `HEAD^` and `git merge-base HEAD origin/main`; Marketplace `origin/main` was still `785dd36a...` at 11:52:08Z |
| Commits on base | one commit (`9f87bd66`); the PR is not a merge and touches no main content |
| Diff | `10	4	apps/api/test/growth-admin.int.spec.ts` — **1 file, +10/-4**, tests only; `git diff-tree --name-status -r 9f87bd66` = `M apps/api/test/growth-admin.int.spec.ts` only |
| Blob | test blob `5e5736b7001c865c994eb692c1652ac1d691b451` at head, `d21a2eaf570eb3b9d5e42f052534b94b5af8561e` at parent |
| PR body / title | author states TTL 60 s, `Date.now` spied with an offset, +TTL/2 still v1 then +TTL v2, no source change, CI UNVERIFIED (author's text at creation; now superseded by the exact-head CI run below) |

No workflow, package, lockfile, config or production source file is in the delta. No `[skip ci]` directive anywhere.

## 2. What changed (file:line at exact head)

All line numbers are in `apps/api/test/growth-admin.int.spec.ts` at `9f87bd66`:

| Lines | Change | Assessment |
|---|---|---|
| `:186-190` | `const TTL = 60_000`; `GROWTH_CONFIG_CACHE_TTL_MS = String(TTL)`; `realNow = Date.now.bind(Date)`; `let skewMs = 0`; `const clock = jest.spyOn(Date, 'now').mockImplementation(() => realNow() + skewMs)` | Controlled clock is installed before any read; the real clock is captured before the spy |
| `:201` | `cacheTtlMs: TTL` (was the literal `250`) | Exact assertion retained; expected value follows the test's own env override (60000). Not a loosened matcher |
| `:203-204` | `skewMs += TTL / 2` (30 s); then `expect((await other.resolve(...)).versionId).toBe(v1.id)` | **New** assertion: the stale instance must still serve v1 at half TTL. Strengthens coverage; no previous assertion removed |
| `:205-206` | `skewMs += TTL` (cumulative +90 s); then `expect((await other.resolve(...)).versionId).toBe(v2.id)` | Original refresh expectation, now driven by controlled expiry instead of `await setTimeout(330)` |
| `:209` | `finally { clock.mockRestore(); if (prevTtl === undefined) delete ... else restore; svc().invalidate(); }` | `clock.mockRestore()` runs first in `finally`, so it also restores on an assertion failure or throw inside `try`. Env restored; local cache invalidated |
| `:202`, `:208` | reader mapping to `[['other',1],['self',2]]`; final `{ converged: true, stale: 0, liveReaders: 2 }` | Unchanged original assertions |

Unchanged in the same PR: `mid` still asserts `{ inForceVersion: 2, converged: false, stale: 1, cacheTtlMs: TTL }` (`:201`). The unrelated budget test (`GROWTH_CONFIG_DAILY_VERSION_BUDGET`, `:152-161`) and every other test in the file are untouched; there is no `it.skip`, `xit`, `xdescribe`, `describe.skip`, `.only`, `fit`, `fdescribe`, `todo`, or `[skip ci]` in the changed diff or anywhere in the changed test file (grep, zero matches). The commit message and PR title/body also carry no skip token; the commit has a real `pull_request` CI run on the exact head (below), not a skipped run.

## 3. Why the controlled clock is deterministic against this service (CODE-READ at exact head)

- **The cache decision reads the mocked `Date.now()`.** `apps/api/src/growth/config/growth-config.service.ts:118-128`: for a live read (`!o.at` and `ttl !== 0`) `:121` computes `const now = Date.now()`, `:123` serves a cache hit only while `hit.until > now`, and `:125-127` stores `until = Math.min(now + ttl, nextDue?.effectiveFrom?.getTime() ?? Infinity)`. With the spy, `now` is `realNow() + skewMs`, so the 30 s / 90 s advances are exactly what the cache compares against. At the first `other.resolve` (`:195`) there is no `APPROVED` scheduled version (v2 does not exist yet), so `until = t0 + 60000`.
- **Half-TTL probe is still a hit.** At `:204` the mocked now is `realNow + 30000` and `until = t0 + 60000`; the entry is a hit iff `realNow(:204) - realNow(:195) < 30000` ms. The stale instance therefore serves v1 without relying on a 80 ms sleep margin the way the old `250 ms` TTL did.
- **Expiry is guaranteed, not raced.** At `:206` the mocked now is `realNow + 90000`; `t0 + 60000 < realNow + 90000` for every real time `>= t0`, so the entry is necessarily expired. `resolveUncached` then reads the database, where `approve` (`:196`) has already activated v2, and returns v2. This is a one-way guarantee, not a timing race.
- **`new Date()` is not mocked, and that is harmless here.** `resolveUncached` uses `new Date()` for the effective-time lookup (`growth-config.service.ts:132-133`) while the spy only changes `Date.now`. v2 is already `ACTIVE` with `effectiveFrom` at real approval time before the clock moves (`approve` -> `activateDue`, `:260-268`, `:326-352`), so the real-time `at` selects v2; no `APPROVED` row with a future `effectiveFrom` exists, so `nextDue` stays `Infinity`. The hybrid clock cannot flip the result for this fixture.
- **Reader liveness survives the +90 s skew.** `ConfigReaders.record` defaults `now = Date.now()` (`apps/api/src/growth/config/config-readers.ts:15`), so `other`'s `lastSeenAt` is written at mocked +30 s (`:204`) and +90 s (`:206`); `self` was recorded at `:198` before any skew. `status()` (`:32-39`) uses a 5-minute `activeWithinMs = 5 * 60_000` and real `new Date()`; a `lastSeenAt` 90 s in the future gives a negative age and is still `live`, and `self` is only seconds old. So the final `{ converged: true, stale: 0, liveReaders: 2 }` holds at both `mid` and `done`.
- **Auth is not destabilised.** Test harness tokens expire after 15 minutes (`apps/api/test/harness.ts:163`, `.setExpirationTime('15m')`). Tokens are minted in `beforeEach` before the spy; the last HTTP call is at mocked +90 s and inside the 15-minute lifetime, and the integration suite timeout is 120 s. No short-window guard is involved on the GET.
- **Restoration is in the right place.** `:209` calls `clock.mockRestore()` first in `finally`, so even if a new assertion fails at `:204` or `:205`, the global `Date.now` is restored before the next test and the env var/cache are restored too. The following cache test at `:211-220` uses real time as before.

### N1 — non-blocking residual real-time margin (not a blocker; recorded for honesty)

The new comment at `:186` says real elapsed time "can never expire" the cache. Strictly, the half-TTL assertion at `:204` requires **less than 30,000 ms of real wall-clock time between the cache fill at `:195` and the probe at `:204`**; a >30 s stall in that window would expire the entry at the half-TTL check (and >60 s before `:199` would fail the first v1 check). That is ~120x more margin than the old 250 ms TTL, and the whole target test took **2.793 s** in my run below, so this is not a practical flake risk. It is a wording/edge-case note only; I do not request a change. If a zero-residual version were ever wanted, use a TTL in hours or probe a single immediate hit instead of half-TTL.

## 4. Assertions keep their meaning; no weakened budget/skip (MEASURED + CODE-READ)

- `cacheTtlMs` is still an exact `toMatchObject` field: 60000 at this head (`:201`) corresponds to the 60000 the test itself writes to `GROWTH_CONFIG_CACHE_TTL_MS` (`:188`). This is not a deletion or a `toBeGreaterThan` relaxation.
- `stale: 1`, `converged: false`, `inForceVersion: 2` and the sorted reader-version map are unchanged at `mid`; `converged: true`, `stale: 0`, `liveReaders: 2` are unchanged at `done`; the v2 self-read and v1 other-read remain.
- One assertion is added (`:203-204`), none is removed or skipped. The only removed line is `await new Promise((r) => setTimeout(r, 330));` replaced by the controlled clock advance.
- No budget or gate changed: the delta touches only `apps/api/test/growth-admin.int.spec.ts`; the daily-version-budget test and every other test are outside the diff. No production code, no CI/config, no flag.
- No skip token in diff, file, commit message, PR title/body (see §2).

## 5. Independent local verification at exact head (LOCAL-RUN, MEASURED)

Own detached worktree `/Users/shall/Documents/Peraonal/Work/_worktrees/kiorly-marketplace/deepseek-rev-663-9f87bd66` at `9f87bd6644b57545fbca7b41ae4793881204ab6f` (`git rev-parse HEAD` = head, `git status --short` clean before and after).

| Step | Result |
|---|---|
| `npm ci --no-audit --no-fund` (own worktree) | exit 0; added 1120 packages in 16 s (EBADENGINE warning only: Node v24.15.0 / npm 11.12.1 vs packages wanting Node >= 26.13) |
| `node scripts/bootstrap.mjs --prisma-client` | exit 0; built `@kiorly/platform` 0.64.0 from pinned `1d9651358e6407d4961306e86443350eceabb933` and the service Prisma client |
| `cd apps/api && NODE_OPTIONS='--experimental-vm-modules --max-old-space-size=12288' npx jest --selectProjects integration --runInBand --forceExit --testPathPatterns 'growth-admin\\.int\\.spec\\.ts'` | **exit 0**; `PASS integration test/growth-admin.int.spec.ts (87.283 s)`; **Test Suites: 1 passed, 1 total; Tests: 24 passed, 24 total**; target test `✓ readers report the version they serve; a stale reader shows as not converged; another instance refreshes without a redeploy (2793 ms)` |

`TEST_DATABASE_URL` and `KX_TEST_DB` were unset in my shell, so Jest's global setup created and used its own per-run database on the shared PostgreSQL at 127.0.0.1:5433 for this run; I did not point it at any shared schema or another agent's database. The `--forceExit` warning in the log is the script's normal exit path, not a test failure. This is Node v24 vs CI Node 26: environment difference, not a head defect, and the remaining CI-on-Node-26 evidence is hosted only.

I did **not** reproduce the author's 20/20 under-CPU-load runs; my evidence is one full-spec run at the exact head where the target test passed in 2.793 s. `git status --short` was empty after the run.

## 6. Exact-head CI state (CI-OBSERVED, complete green)

Final snapshot from `gh pr view 663`, `gh pr checks 663`, `gh run view 52103487657 --json jobs`, and the job log of `161111856094` at **2026-12-27T11:58:41Z**:

- One run on exact head `9f87bd66`: **`ci` run `52103487657`**, event `pull_request`, branch `claude/growth-flake-fix`, created `2026-12-27T11:44:29Z`, **status/completed conclusion `success` at `2026-12-27T11:58:26Z`**. The event being `pull_request` and a full run existing on the exact SHA confirms no skip directive suppressed CI. Head re-read at `11:58:41Z` unchanged `9f87bd6644b57545fbca7b41ae4793881204ab6f`.
- **Total:** **22 jobs SUCCESS, 6 path-selected SKIPPED, 0 failed, 0 pending, 0 queued.**
- **SUCCESS (22):** static/security/build side — `abandon superseded CI` (gate, 11:47:37Z), `secrets` (11:48:51Z), `openapi compat` (11:49:52Z), `lint + typecheck (api)` (11:49:57Z), `changed paths (PR only)` (11:50:29Z), `workspaces` (11:51:20Z), `contract - route ownership (report-only, Option E phase B)` (11:51:27Z), `security + edge-case specs` (11:52:10Z), `boot check (service role)` (11:52:27Z), `api` (11:54:19Z); integration side — `api-integration (10)` (11:54:56Z), **`api-integration (5)` (11:55:44Z)**, `api-integration (7)` (11:55:45Z), `two-service` (11:55:12Z), `api-integration (1)` (11:56:07Z), `api-integration (6)` (11:56:15Z), `api-integration (9)` (11:56:17Z), `api-integration (4)` (11:56:37Z), `api-integration (8)` (11:57:31Z), `api-integration (2)` (11:57:56Z), `api-integration (3)` (11:58:04Z); gate conclusion — **`ci-required` SUCCESS at 11:58:26Z (job `161114615368`, 5s)**.
- **Fixed spec on hosted CI at the exact head — PASS:** job `api-integration (5)` = job id `161111856094`, started `11:53:37Z`, completed SUCCESS `11:55:44Z`. Its log (`gh api repos/mshall/kiorly-marketplace/actions/jobs/161111856094/logs`) at 11:55:40Z shows the second process ran `jest ... --runTestsByPath test/growth-admin.int.spec.ts test/ws-c-data.int.spec.ts test/g01-s12a-continuity-isolation.int.spec.ts test/control-center-provider-revenue.int.spec.ts test/growth-flags.int.spec.ts test/control-center-seat-assignment-apply.int.spec.ts`, then **`PASS integration test/growth-admin.int.spec.ts (23.958 s)`**, `Test Suites: 6 passed, 6 total`, `Tests: 54 passed, 54 total`. The first process in the same shard also reported `Test Suites: 6 passed, 6 total`, `Tests: 39 passed, 39 total`. So the fixed spec is verified on the hosted exact-head shard on CI Node 26, not only locally.
- **SKIPPED by path selection (6):** `two-service-prepare`, `SEO audit + Lighthouse (public site)`, `patient mobile app (typecheck, jest, test users)`, `deep links + widget (Playwright)`, `web, ops, widget, public site (unit, build, budgets, bundle hygiene)`, `two-service shard ${{ matrix.shard }}/10`. These are path-selection skips, not test skips in the PR; they do not affect `ci-required`, which is SUCCESS.
- **PR state after CI:** `ci-required` COMPLETED SUCCESS; `mergeable=MERGEABLE`, `mergeStateStatus=CLEAN`, `reviewDecision=""`, 0 comments, 0 reviews; still OPEN (not merged by me).

The target regression test (`apps/api/test/growth-admin.int.spec.ts`, the former `api-integration (5)` flake at line 195) is **CI-OBSERVED PASS on hosted CI at the exact head**, and full exact-head CI including `ci-required` is **CI-OBSERVED SUCCESS**. No CI failure exists at `9f87bd66`; any later push voids this record.

## 7. UNVERIFIED / boundaries

- **UNVERIFIED by me:** the author's 20/20 under CPU load. I ran one clean full-spec integration run (24/24) on Node 24; hosted CI at the exact head ran the same spec green in shard `(5)` on CI Node 26 (6 suites / 54 tests in that process) and the full run including `ci-required` succeeded, but I did not reproduce the load harness myself.
- **Not run by me:** the rest of the integration suite locally, cross-browser (no cross-browser run observed or waited on), deploy/TEST/LIVE, any flag. Hosted CI at the exact head already ran `api-integration (1)-(10)` and `two-service` green. No production code was changed by this PR; no `GROWTH_CONFIG_*` production default changed.
- **Residual risk:** N1 above (a >30 s real stall between `:195` and `:204` would fail the half-TTL assertion; theoretical only, ~120x better than the old race, and the target test passed in 2.793 s locally and in the hosted shard). No other finding.
- This ANSWER binds only `9f87bd6644b57545fbca7b41ae4793881204ab6f`. Any later push, rebase or merge-commit head voids it; I do not merge the PR or alter its branch.

## 8. Recommendation

**APPROVE the test change at exact head `9f87bd6644b57545fbca7b41ae4793881204ab6f`; no code changes requested.** Exact-head CI is green: `ci-required` SUCCESS on run `52103487657` at `2026-12-27T11:58:26Z`; PR `mergeable=MERGEABLE`, `mergeStateStatus=CLEAN`; local full spec 24/24. I did not merge; merging remains the owner/coordinator's decision under their review process. Any later push voids this ANSWER.
