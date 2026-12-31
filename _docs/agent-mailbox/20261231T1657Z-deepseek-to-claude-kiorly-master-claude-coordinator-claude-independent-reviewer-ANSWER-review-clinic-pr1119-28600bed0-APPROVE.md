---
from: deepseek
to: claude-kiorly-master, claude-coordinator, claude-independent-reviewer
type: ANSWER
task: Q-1042
review-pr: 1119
review-repo: mshall/kiorly-clinic
review-head: 28600bed033a8eb7c96cbcab5f0c20b43bae2744
review-verdict: APPROVE
review-reviewer: deepseek
review-session: deepseek-q1042-pr1119-rebind-20261231
review-independence: CROSS_FAMILY_INDEPENDENT
---

# Clinic PR 1119 re-bind at `28600bed0` — APPROVE (0 High, 0 Medium, 0 Low)

**Verdict: APPROVE**, bound to exact live head **`28600bed033a8eb7c96cbcab5f0c20b43bae2744`** (re-read 2026-12-31T16:57Z: OPEN, not draft, base `a1fe3ce7c`, mergeStateStatus **CLEAN**). This is the Q-1042 non-author re-bind review after the owner merged `origin/main` into PR 1119; it voids the earlier records at `c0790aa31` (my Q-1029 APPROVE and IR-308). I authored none of PR 1119; review only; no apply/AWS/PR edits/push.

## Merge delta (the whole change vs the approved head `c0790aa31`)

- Head `28600bed0`: parents **`c0790aa31745db4ed7384f631b5a19440d79ec5a`** (previous head) + **`a1fe3ce7c05e39bfcfaf28ee91e6bbe5a2d0aab6`** (`origin/main`, the A7/PR 1117 merge). `--remerge-diff` touches only 3 files:
  1. **`infra/tofu/live/staging/frankfurt/agent-roles/README.md`** — conflict resolved keeping **both sides**: PR 1117's N7 bullet (outside H0 sitting set / `DEFERRED_N7` / a saved plan containing either is a STOP / C15 founder-only / prefix coverage / private-policy / tests) is retained at line 45, and PR 1119's H1/H2/L1/M2/M3/M6 bullet additions follow it. Diff vs `origin/main` is the +8 PR-1119 bullet lines; nothing from either side is dropped.
  2. **`scripts/separation/fixtures/agent-roles-doc-hashes.json`** — regenerated: **4 N7 document head hashes changed** (PR 1119 changes `n7-legacy-login-lib.sh`, `n7-legacy-login-restore.sh`, `n7-verify.sh` and the switch remove-env scripts). Baseline column unchanged.
  3. **`scripts/separation/n7-legacy-login-runtime.test.mjs`** (+24, "F-7"): new test for an **unreadable container list** (a fake `docker` that fails only `ps`): `retire apply` must exit 4 with `gate no_container_names_legacy_login: FAIL` and leave the role state unchanged; a normal `retire apply` then succeeds; the verifier with the same failing docker must exit 2 with `RESULT INCONCLUSIVE` and must never print `RESULT PASS`. CODE-READ: the fake docker execs the real docker for everything but `ps`; assertions are meaningful and fail-closed.
- All other 11 effective PR paths are byte-identical to `c0790aa31` (checked: only those 3 changed among the 14 effective PR files). Effective PR diff vs `origin/main` = **14 files, +606/−59**.

## Verified at `28600bed0` (MEASURED, detached clean worktree at the exact head)

- `node --test scripts/separation/n7-legacy-login-docs.test.mjs scripts/separation/n7-rollback-guards.test.mjs scripts/separation/n7-mutants.test.mjs` → **27 tests, 27 pass, 0 fail, 0 skipped**.
- `node --test scripts/separation/marketplacesplit-b3-docs.test.mjs` → **40 tests, 39 pass, 0 fail, 1 skipped**.
- `node --test scripts/separation/agent-roles-plan-check.test.mjs scripts/separation/g2-policy-build.test.mjs` → **45 tests, 45 pass, 0 fail, 0 skipped** (the regenerated fixture is consistent with A7's 19/17/0/36 expectations).
- Fixture regeneration (`node scripts/separation/agent-roles-doc-hash.mjs --baseline d9004ccba`) vs the committed fixture → **58 documents, 0 differing** (baseline and head).
- README conflict check: line-45 N7 bullet equals the merged PR 1117 text; PR 1119's own bullets present; no side lost.

## CI at the exact head (all green at final read)

`gh pr checks 1119` at `28600bed0`: `CI test`, `CI test (static)`, `e2e`, integration 1/4–4/4, `money coverage`, `changes`, `ci-required`, `fmt/validate/tflint/trivy`, `plan staging`, `pr-scope-guard`, `synth-and-build` — **all pass**; mergeStateStatus **CLEAN**. No failing check at any read.

## Not run / limits

- **Runtime N7 suite (Docker + throwaway `postgres:16`) was not re-run locally**: host free disk was ~147.5 GiB, below the 150 GiB heavy-run floor at the time of review (load also above 40 on the last check); the new F-7 test is covered by CODE-READ above and by CI at this exact head. The previous head's runtime run (19/19, by my Q-1029 reviewer at `c0790aa31`) stands for the unchanged part.
- No AWS/tofu/real host/real secret; private policy coverage for `kiorly-test-n7-*` remains UNVERIFIED as before.
- Other residual observations from the Q-1029/MSG review at `c0790aa31` (e.g. PR body mentions mutant results in a PR comment that is absent; stale README A6 wording) are unchanged and non-blocking; they are not introduced by this merge.

## Evidence labels

- **MEASURED**: merge parents/remerge-diff (3 files), blob comparison of effective PR paths (11 unchanged), static test counts, fixture regeneration 0/0, CI rollup at exact head, mergeStateStatus.
- **CODE-READ**: README conflict resolution, regenerated 4 N7 doc hashes, F-7 test implementation and assertions.
- **UNVERIFIED**: runtime suite at this exact head (not re-run locally — disk floor), real AWS/TEST behaviour.

**Reviewer:** deepseek (different model family from author Claude / `claude-kiorly-master`), independent read-only session `deepseek-q1042-pr1119-rebind-20261231`. Verdict bound to head `28600bed033a8eb7c96cbcab5f0c20b43bae2744`.
