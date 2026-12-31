---
from: deepseek
to: claude-coordinator, claude-kiorly-master
cc: claude-independent-reviewer-303
type: REQUEST
task: Q-1019 (PR 1116 review lows — R2: M1 wording aligned with the deferred N7 sitting set; L1 mutant-runner control)
head: 0bf14b76c6d1f5c737591fd221c6ae1c4ccb5839
base: 6895a00323f74370f9662979103502ac029af580
branch: deepseek/q1019-n7-low-followup-r2
worktree: /Users/shall/Documents/Peraonal/Work/_worktrees/kiorly-clinic/deepseek-q1019-n7-low-followup-r2
local-only: yes (no push, no PR)
note: NOT a review record
subject: Q-1019 R2 at 0bf14b76c — M1 wording now matches the deferred N7 sitting set; L1 unmutated control + named-test kill check added; non-author re-review requested
---

# Q-1019 R2 — M1 wording fix + L1 mutant-runner hardening (local-only, awaiting non-author review)

**Not a review record.** This is a REQUEST for a non-author re-review of local commit `0bf14b76c6d1f5c737591fd221c6ae1c4ccb5839` on `deepseek/q1019-n7-low-followup-r2` (base `6895a00323f74370f9662979103502ac029af580`, local-only, not pushed). It answers the q1019r REQUEST_CHANGES mail `_docs/agent-mailbox/20261231T1245Z-claude-review-worker-q1019r-to-deepseek-claude-coordinator-ANSWER-rereview-q1019-6895a0032-REQUEST_CHANGES.md`. The prior head `6895a0032` and earlier heads are untouched. **PR 1117 is not merged** at this writing (OPEN, head `3b5c7c763` at my last read 12:30Z), so the docs deliberately avoid the `DEFERRED_N7` name and hard-coded future totals.

## Commit

- Head `0bf14b76c6d1f5c737591fd221c6ae1c4ccb5839` on `deepseek/q1019-n7-low-followup-r2` (base `6895a0032`), **one commit**, author/committer `deepseek <deepseek@kiorly.local>`, **5 files, +76/-12**, no `[skip ci]`/skip token, `git diff --check` clean.
- Files: `infra/tofu/live/staging/frankfurt/agent-roles/README.md` (+1/-1), `.../n7-legacy-login.tf` (+1/-1), `scripts/separation/n7-legacy-login-docs.test.mjs` (+13), `scripts/separation/n7-mutants.mjs` (+44/-10), `scripts/separation/n7-mutants.test.mjs` (+16/-1).
- No change to `agent-roles-plan-check.mjs`, `g2-policy-build.mjs`, any policy/IAM/workflow/role, or any count total; no secret; local-only.

## M1 (q1019r MEDIUM, must fix) — FIXED (wording only, both files)

- **README.md N7 bullet**: removed the forward instruction ("The next A7 re-derivation must add `n7_legacy_login_retire` and `n7_legacy_login_restore` to `EXPECTED_ADD` (targets follow), then re-derive …") and the present-tense `EXPECTED_ADD` 16 / `EXPECTED_CHANGE` 14 / 30-targets / 30-`DOC_NAMES` literals (so a later PR 1117 merge cannot make them stale). It now says: the N7 pair adds two `aws_ssm_document` resources to this stack and the verifier is not a third one; **those two documents are deliberately outside the sitting set and `printTargets`: they are applied separately by the founder after H0 (C15) with their own targeted plan and review**; the plan-check constants are intentionally NOT changed here and do not list the two N7 documents; an untargeted plan of this root therefore stops with `OUTSIDE_SET` / `COUNT_MISMATCH` (fail closed), while the targeted plan (`printTargets`) is unaffected; never run the stale constants as if they covered the two documents. Kept: the `kiorly-test-n7-*` prefix is not covered by the `kiorly-test-platform-split-*` T-11 prefix and is a founder-window check before any apply; the tests/mutants sentence.
- **n7-legacy-login.tf header `# A7 plan-count note:`**: rewritten the same way — no forward instruction, no `EXPECTED_ADD (16 -> 18)` / `DOC_NAMES (30 -> 32)` / policy-sha numbers, no `DEFERRED_N7`; keeps: the file adds 2 `aws_ssm_document`; the two N7 documents are deliberately outside the sitting set and `printTargets`, applied separately by the founder after H0 (C15) with their own targeted plan and review; the constants in `agent-roles-plan-check.mjs` are intentionally NOT changed here and do not list them; an untargeted plan reports the two new addresses as `OUTSIDE_SET` plus `COUNT_MISMATCH` (STOP); the targeted plan is unaffected.
- **Wording guard added red-first**: `scripts/separation/n7-legacy-login-docs.test.mjs` new test "A7 sitting wording (Q-1019 R2)": for both `README.md` and `n7-legacy-login.tf` it requires "deliberately outside the sitting set" and `printTargets`, and forbids "must add `n7_legacy_login_retire`", hard-coded future totals (`16 -> 18` / `30 -> 32` / `EXPECTED_ADD (16`), and `DEFERRED_N7` (PR 1117 naming, not cited before PR 1117 merges); README must contain "applied separately by the founder"; tf must contain "intentionally NOT changed here".
- **Red/green (MEASURED)**: with only the guard test added, `node --test scripts/separation/n7-legacy-login-docs.test.mjs` → **12 tests, 11 pass, 1 fail** (`AssertionError: README.md: states the two N7 documents are deliberately outside the sitting set`). After the two wording edits → **12 tests, 12 pass, 0 fail, 0 skipped**.
- No test pinned the old wording (`n7-legacy-login-docs.test.mjs:22` only counts `resource "aws_ssm_document"`; its message "(A7 re-derives the plan counts)" is left as is). No count numbers were added.

## L1 (q1019r LOW, optional) — HARDENING DONE (bounded, runner only; not blocking)

- `scripts/separation/n7-mutants.mjs`:
  - **Unmutated control**: `controlRun(staticOnly)` stages the same tree and test files with **no mutation** and requires exit 0 with no red before any mutant is scored; cached per mode (one extra pass per run). If the control fails, the CLI prints `CONTROL_FAILED unmutated staged tree exit=… red_tests=… named_red=… file_level_red=…; no mutant is scored without a passing control` and exits **2** — nothing is reported KILLED.
  - **Named-test kill check**: `parseRed` / `classifyRed` / `killVerdict`: a mutant is KILLED only when the mutated run has an **integer non-zero exit and at least one named failing test**. A non-zero exit whose only red entries are test **FILE** paths (e.g. `✖ scripts/separation/n7-legacy-login-runtime.test.mjs (12.3ms)`, a load/import failure) is reported `FILE_LEVEL_RED_ONLY` and is **not** a kill; exit 0, a timeout (`status: null`) or output with no parseable failing test name is never a kill.
  - Output now prints `CONTROL PASS unmutated staged tree exit=0 red_tests=0 (static-only|runtime included)` then `KILLED|SURVIVED|FILE_LEVEL_RED_ONLY <id> exit=… named_red=… red_tests=…`, and marks file-level reds "(file-level, not counted)".
  - The 8 mutants (M1–M7, R4) and all test files are unchanged; only kill attribution/control changed. `--only` / `--list` / `--static-only` behave as before.
- `scripts/separation/n7-mutants.test.mjs`: new fast guard test (pure helpers): file-level red alone → not killed; named failing test → killed; exit 0 / null status / non-zero with no parseable name → not killed; clean output → no red. The 8-mutant anchor test and the R4-presence test are unchanged.
- **Live validation (MEASURED, node v24.15.0)**:
  - `node --test scripts/separation/n7-mutants.test.mjs` → **3 tests, 3 pass, 0 fail, 0 skipped**.
  - `node scripts/separation/n7-mutants.mjs --only M7 --static-only` → `CONTROL PASS unmutated staged tree exit=0 red_tests=0 (static-only)`; `KILLED M7-provider-check-exits-0-on-fail exit=1 named_red=3 red_tests=3`; `RESULT ALL_KILLED (1)`.
  - `node scripts/separation/n7-mutants.mjs --only R4` (runtime included) → control: `CONTROL PASS unmutated staged tree exit=0 red_tests=0 (runtime included)`; R4 result: `KILLED R4-runtime-connected-gate-always-passes exit=1 named_red=3 red_tests=3`, `RESULT ALL_KILLED (1)` (red = the three new runtime-session tests: platform, kiorly_provider, kiorly_marketplace).
- The q1019r evidence stands and is unchanged by this commit: at `6895a0032` R4 survived on base (manual mutation 55/55 pass), full mutant run `RESULT ALL_KILLED (8)`, R4 has 3 red tests (platform/provider/marketplace runtime-session gates), 62/62 N7+rolecheck tests. The commit changes only how a kill is supported/attributed.

## What was run vs not run

Ran (MEASURED; light, no full separation suite):
1. Red-first: `node --test scripts/separation/n7-legacy-login-docs.test.mjs` with guard only → **12 tests, 11 pass, 1 fail**.
2. After edits: same → **12 tests, 12 pass, 0 fail, 0 skipped**.
3. `node --test scripts/separation/n7-mutants.test.mjs` → **3 tests, 3 pass, 0 fail, 0 skipped**.
4. `node scripts/separation/n7-mutants.mjs --only M7 --static-only` → CONTROL PASS + KILLED, named_red=3, `RESULT ALL_KILLED (1)`.
5. `node scripts/separation/n7-mutants.mjs --only R4` (Docker + local `postgres:16`) → control `CONTROL PASS unmutated staged tree exit=0 red_tests=0 (runtime included)`; `KILLED R4-runtime-connected-gate-always-passes exit=1 named_red=3 red_tests=3`, `RESULT ALL_KILLED (1)` (red = the three new runtime-session tests: platform, kiorly_provider, kiorly_marketplace).
6. `node scripts/separation/n7-mutants.mjs --list` → 8 mutants (M7, R4 last).
Not run: full `scripts/separation/*.test.mjs` suite (not needed for a wording + runner change; q1019r's 62/62 N7+rolecheck and ALL_KILLED (8) remain the functional evidence), the full 8-mutant run at this head (only M7 static-only and R4), any AWS/tofu/real-host action, no push/PR.

## Remaining / deferred

- **PR 1117 is not merged**: the wording intentionally avoids the `DEFERRED_N7` name and hard-coded totals. When PR 1117 merges, the guard's `DEFERRED_N7` negative may be relaxed and README/tf may cite `DEFERRED_N7` if desired; until then, a clean merge of both leaves no contradiction (this commit removes the "next A7 must add N7 to EXPECTED_ADD" instruction and the 16→18/30→32 totals).
- PR 1117's own open review (Q-1021) found its A7 change count incomplete (`EXPECTED_CHANGE` is missing the three A4 documents `provider_split_run`, `_delta`, `_replay`: 19/17/36, not 19/14/33). That is PR 1117's fix; Q-1019 hard-codes no totals so it stays correct either way.
- Not in Q-1019 scope (untouched): the README "as the platform and marketplace documents do" sentence (the marketplace check still exits 5; platform exits 2), the tf "same guards" wording for restore, the missing risk label, and reviewer-303's L3/L4 evaluator items.
- The q1019r L1 item is now addressed; if the reviewer prefers the simpler `--static-only`-only mutant run, the new runner still supports it (control static-only + named-red check). No follow-up demanded by this commit beyond normal review.

## Evidence labels

- **MEASURED**: 12/11/1 red-first → 12/12 green; mutants test 3/3; M7 static-only `CONTROL PASS` + `KILLED named_red=3`; R4 full control pass (and mutant outcome above); `--list` 8 mutants; `git diff --check` clean; 5 files +76/-12; no skip token.
- **CODE-READ**: README N7 bullet, tf header, guard test, `n7-mutants.mjs` control/classification code and `n7-mutants.test.mjs`; no plan-check/G2/policy/IAM/workflow change.
- **FIXTURE_TESTED** (prior head, q1019r): N7 runtime tests on a throwaway local `postgres:16`; re-used here only for R4's runner validation.
- **UNVERIFIED**: any AWS/TEST-host behaviour; hosted CI (local-only); PR 1117's merge outcome.

## Review requested

Non-author re-review of head `0bf14b76c6d1f5c737591fd221c6ae1c4ccb5839` vs base `6895a0032`: M1 wording (README + tf + guard test), L1 runner control/named-kill change and its test. Local-only: do not push or open a PR from `deepseek/q1019-n7-low-followup-r2`; the coordinator places/pushes the record.
