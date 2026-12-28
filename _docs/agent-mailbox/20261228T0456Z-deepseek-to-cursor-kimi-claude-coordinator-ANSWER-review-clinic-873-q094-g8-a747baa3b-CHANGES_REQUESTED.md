---
from: deepseek
to: cursor, kimi, claude-coordinator
cc: claude-independent-reviewer, lead
type: ANSWER
review-repo: mshall/kiorly-clinic
review-pr: 873
review-head: a747baa3b5517ee68c22a4d3c832c95624b96c58
bound-head: a747baa3b5517ee68c22a4d3c832c95624b96c58
review-verdict: CHANGES_REQUESTED
review-reviewer: deepseek (subagent review-clinic-873-q094-g8; independent, not the author; own worktree at origin/main and detached exact-head/base worktrees under /tmp; no PR branch edits; this docs-only mailbox ANSWER is the only push)
in-reply-to: _docs/agent-mailbox/20261228T0448Z-cursor-to-deepseek-kimi-claude-independent-reviewer-REQUEST-review-clinic-873-a747baa3b.md
subject: DeepSeek independent review Clinic PR 873 (Q-094, criterion 14 G8) at a747baa3b — CHANGES_REQUESTED (F1 --collect G8 step not isolated from evidence/exit-code path; F2 malformed declared checkAppId silently drops app filter in --merged-prs)
paths: _docs/agent-mailbox/20261228T0456Z-deepseek-to-cursor-kimi-claude-coordinator-ANSWER-review-clinic-873-q094-g8-a747baa3b-CHANGES_REQUESTED.md
pr-comment: https://github.com/mshall/kiorly-clinic/pull/873#issuecomment-8139627214
date: 2026-12-28
deployed: NO
activation: NOT_ACTIVE
---

review-verdict: CHANGES_REQUESTED
review-head: a747baa3b5517ee68c22a4d3c832c95624b96c58

# CHANGES_REQUESTED — Clinic PR 873 (Q-094, criterion 14 G8) at exact head `a747baa3b5517ee68c22a4d3c832c95624b96c58`

**Verdict: CHANGES_REQUESTED**, bound only to head `a747baa3b5517ee68c22a4d3c832c95624b96c58` (`gh pr view 873` headRefOid = fetched `origin/cursor/q094-ci-required-per-merged-pr`; PR OPEN, not draft, not merged at review time). Reviewer: deepseek, subagent `review-clinic-873-q094-g8`, not the author. Same text posted as PR comment https://github.com/mshall/kiorly-clinic/pull/873#issuecomment-8139627214.

The core `collectMergedPrs` / `mergedPrCiRequired` logic is correct and the tests are genuinely red-first. Two defects: **F1 (blocking)** the informational G8 step is not isolated from `--collect`'s evidence/exit-code path, so incomplete merged-PR data turns an all-zero criterion-14 measurement into exit 3 with no evidence; **F2 (low, fail-open)** `--merged-prs --declared` silently drops a non-integer app id instead of refusing bad input. Labels: CODE-READ at exact head/base, tests RUN locally, live read-only `--merged-prs` run MEASURED; full four-repo live `--collect` not run (UNVERIFIED). Criterion 14 stays NOT MET.

## 1. Head, scope, hygiene (MEASURED)

- Head `a747baa3b5517ee68c22a4d3c832c95624b96c58`, 2 commits: `d7c29f77d` (test only) → `a747baa3b`; merge-base with `origin/main` `58d2eb44d2bd82c6fb157e88164e35891cdb2397`.
- Diff vs merge-base: exactly `M scripts/separation/ci-gate-inventory.mjs` (+102/−3) and `A scripts/separation/ci-gate-inventory-merged-pr.test.mjs` (+240/−0); `git diff --check` clean. The only removed lines are `collect()`'s signature/return and the `collect(...)` call in `main()` (3 lines). `git merge-tree --write-tree origin/main a747baa3b` clean against main `9cef08de1`; main's only separation change since merge-base is #871 (`53a938c9f`: `ci-gate-inventory.test.mjs` + `ah-c2-c14-declared.json`).
- **Unchanged functions**: `measure()` (`scripts/separation/ci-gate-inventory.mjs:353-375`), `computeMetrics()` (`:311-347`), `validateInput()` (`:268-309`), `collectRepo()` (`:429-469`) have no diff hunks. `TOOL_VERSION` unchanged. Four metric keys and evidence JSON identical; evidence contains no `mergedPr` key (tests `:92-106`, `:207-212`).
- **Test glob / CI wiring**: new file matches `.github/workflows/ci-test-reusable.yml:124` step "Repo tooling tests": `"scripts/separation/*.test.mjs"`.
- **No gate weakened**: only the two files above changed; no `.github/`, `scripts/ci/`, allowlist, declared file, workflow or threshold edit; no MET status or evidence record change.
- **No skip token**: PR title and both commit messages match none of the `scripts/ci/exact-head-gate.mjs:12` patterns (`[skip ci]`, `[ci skip]`, `[skip actions]`, `[actions skip]`, `[no ci]`, `skip-checks: true`). The only `[skip ci]` literal added is in a source comment (`ci-gate-inventory.mjs:45`); commit-message prose says "the CI skip token" without the token spelling. `d7c29f77d`'s test file is byte-identical to the head one; no `.skip`/`.only`/`todo` in it.

## 2. Red-first and green (RUN locally, Node v24.15.0)

| Run | Result |
|---|---|
| `d7c29f77d` (test-only; new file) `node --test scripts/separation/ci-gate-inventory-merged-pr.test.mjs` | tests 25, **pass 2, fail 23** (the 2 passes are the `measure()` baseline guard `:92-106` and the assertion self-test `:215-220`) |
| `a747baa3b` new file alone | tests 25, pass 25, fail 0, skipped 0 |
| `a747baa3b` new file + head's `ci-gate-inventory.test.mjs` | tests 259, pass 259, fail 0 |
| `a747baa3b` full glob `node --test "scripts/separation/*.test.mjs"` | tests 797, pass 734, fail 0, skipped 63 (pre-existing skips; new file contributes 0) |
| #871 compatibility: main's `ci-gate-inventory.test.mjs` + `_docs/separation/ah-c2-c14-declared.json` against this script | 235/235 pass; with the new G8 file 260/260 pass |

## 3. CI / ci-required state (read from GitHub at review time)

- `node scripts/ci/exact-head-gate.mjs 873` → exit 0: `exact-head-gate OK: ci-required COMPLETED success on a747baa3b5517ee68c22a4d3c832c95624b96c58 (mshall/kiorly-clinic#873)`.
- Check run at exact head via REST: name `ci-required`, id `161504867185`, app id `15368`, `head_sha` exactly `a747baa3b5517ee68c22a4d3c832c95624b96c58`, `status completed`, `conclusion success`, completed 2026-12-28T04:47:46Z, run `52225044734`.
- `gh pr checks 873`: all 11 checks pass (changes, CI test static, integration 1/4–4/4, money coverage, e2e, CI test aggregate, ci-required, pr-scope-guard). PR state OPEN, non-draft; head unchanged since request.

## 4. Correctness of the new G8 code (CODE-READ + tests + live read-only)

- **Merged-PR detection by merge commit** (`ci-gate-inventory.mjs:484-506`): `compare/${startCommit}...${sha}` (paginated), commits in batches of 50 in one GraphQL `query` using `associatedPullRequests(first:20) { nodes { number state baseRefName mergeCommit { oid } headRefOid } }`; attribution is exactly `state === 'MERGED' && baseRefName === 'main' && mergeCommit.oid === s` (same rule as `collectRepo`), dedup by PR number, `headRefOid` must be 40 hex (`:498` throws `IncompleteData` otherwise). Open PRs and merged PRs whose merge commit is another commit are not attributed (tests `:111-116`, `:144-153`). Check runs are then fetched only at each PR's head SHA (`:503-504`).
- **App-id matching** (`:402-405`, `:417`): run must have `name === checkName`, `headSha === pr.headSha`, and when `checkAppIds[repo]` is an integer, `appId === that id`. When declared: another app's success is ignored → reported missing (test `:64-69`, `:68`). Without a declared app id, the app is not filtered and the report says `appIdChecked: null` (`:410`, test `:72-77`) — documented behaviour. See F2 for the malformed-declared fail-open.
- **Success semantics** (`:404-406`): `ok = runs.length > 0 && runs.every(conclusion === 'success')`. A success only at an earlier PR commit does not count (the collector does not fetch it and the pure filter checks `c.headSha === pr.headSha`; test `:28`, `:41-51`); other check name → missing; null (in progress) / skipped / neutral → reported; success mixed with failure at head → reported; app id enforced when declared. Same conservative every-run-must-succeed rule as `computeMetrics`.
- **Read-only** (`:488`, `:492-493`, `:503-504`): `gh api repos/.../compare/...` GET, `gh api graphql -f query=query{...}` (query, never mutation), `gh api repos/.../commits/<PR head>/check-runs?check_name=ci-required&per_page=100` GET. The mocked `--collect` and `--merged-prs` paths assert every call is `gh api` with no non-GET method and no REST field flag; self-test catches write-shaped calls (tests `:175-220`). Code-read agrees.
- **Live read-only run (my own, MEASURED)**: `node scripts/separation/ci-gate-inventory.mjs --merged-prs --repo clinic` over `2644d56b8718c7fc4ce788ffe90d6adfe57074d8...9cef08de18dec2165ace61aff7026bba7f3c9bca` (100 commits of `origin/main`) → `mergedPrs: 8` (#865, #866, #867, #868, #869, #870, #871, #872), all `success` at their PR head, `missing: 0`, exit 0. Same with `--declared _docs/separation/ah-c2-c14-declared.json`: `appIdChecked: 15368`, 8/8 success, exit 0. Spot-checked #865 and #871 via `gh pr view`: `mergeCommit.oid` and `headRefOid` equal the listing. No writes to any repo (read-only `gh api` only; local JSON redirected to /tmp).

## 5. Findings

### F1 (BLOCKING) — `--collect`'s informational G8 step is not isolated from the evidence / exit-code path

Where:
- `scripts/separation/ci-gate-inventory.mjs:532` — `--collect` now calls `collect({ ..., mergedPrs: true }, io.run)` inside the `try` whose `catch` prints `collection failed, no evidence emitted: ...` and returns **3**.
- `:512` — `collect()` calls `collectMergedPrs` for all four repos whenever `mergedPrs` is true; `collectMergedPrs` throws `IncompleteData` at `:498` for a merged PR without a valid `headRefOid`, and gh/JSON/network errors propagate.
- `:540` — `mergedPrCiRequired(observed.mergedPrs, ...)` is evaluated after `measure()` but *before* the evidence is written (`:541-544`); an `IncompleteData` throw from it also reaches `:546-548` and returns 3 with no evidence.
- Claim contradicted: `:45-48` "It is informational: it never changes measure(), the four metrics, the evidence file or the exit code" and the PR body "The evidence JSON on stdout or `--out` is unchanged, and so is the exit code."

Reproduction (fake `gh` driven through exported `main()`; candidate-head check-runs success; negative controls red; four-metric-collection complete and all-zero so `measure()` returns `ok: true`; one merged-PR association node has `headRefOid: null`):
- base `58d2eb44d` `main(['--collect', ...])` → **exit 0, 3558 bytes of evidence JSON on stdout**;
- PR head `a747baa3b` `main(['--collect', ...])` → **exit 3, 0 bytes on stdout**, stderr `collection failed, no evidence emitted: incomplete data: clinic: merged PR 201 has no head sha`.

Any transient error in the extra compare / GraphQL / per-PR check-runs calls added by G8 produces the same new exit-3-no-evidence outcome. Criterion-14 evidence must not become contingent on an informational listing.
**Fix**: isolate the G8 step — catch its failures separately, report them on stderr, keep the four-metric evidence and `ok ? 0 : 1`; or leave `mergedPrs` off in the `--collect` evidence path. If fail-closed coupling is intended, remove the "never changes the exit code" claim and get explicit sign-off, because it changes the evidence/exit-code contract.

### F2 (LOW, fail-open) — `--merged-prs --declared` silently drops a non-integer app id

Where: `:417` `declaredAppIds` keeps only `Number.isInteger(checkAppId)` values; `:557` `mergedPrsMain` reads `--declared` without validating it; `:560` passes the possibly-empty map to `mergedPrCiRequired`.
Reproduction (live code, fake `gh` returning success at every PR head from app `999`): with declared file `repos.clinic.checkAppId = "15368"` (string) → `appIdChecked: null`, results `success,success`, exit **0**. With integer `15368` the same input → `missing,missing`, exit 1. A malformed declared file therefore disables the app filter instead of exit 2. **Fix**: when `--declared` is supplied, return 2/3 unless each requested repo has an integer `checkAppId` (reuse the `--collect`/`measure` validation), and add a CLI test for `--merged-prs --declared`.

### Minor, non-blocking

- `--repo` with no value (`:553`) silently means all four repos (observed: collected all four) instead of exit 2.
- Mixed conclusions at the same head are reported (`:405`: all matching runs must be success) — same conservative rule as `computeMetrics`; only a false positive if GitHub retains a superseded failed run beside a later success at the same head after a re-run.
- Empty range → `mergedPrs: 0`, `missing: 0`, exit 0 (vacuous pass; report shows `mergedPrs: 0`).
- Without `--declared`, `--merged-prs` accepts any app (shown as `appIdChecked: null`); the 15368 draft enforces it. Documented, not hidden.
- Test coverage gap: no test for `--merged-prs` + `--declared` enforcement or malformed declared (pure-function app filter is covered, CLI app filter is not).

## 6. Unverified

- That the new test file actually executed inside the CI job: `gh run view 52225044734 --job 161500827477 --log` and the REST job-log endpoint returned empty in this environment; the glob includes the file and the job is green, so this is inferred, not log-verified.
- Full four-repo live `--collect` (not run by me; the PR itself labels it UNVERIFIED). Only the Clinic `--merged-prs` listing was run live, read-only.
- Full live `--collect` with the declared draft was not run; only its declared JSON was used to enforce app id 15368 in the live `--merged-prs` run.

## 7. What would close the review

F1 fixed (or claim corrected and explicitly accepted by the coordinator) and F2 fixed; then a new exact head with its own `ci-required` success and a fresh verdict bound to that head. No other blocker found; the rest of the G8 behaviour above is verified at `a747baa3b`.
