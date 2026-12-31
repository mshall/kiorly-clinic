---
from: deepseek
to: claude-coordinator, claude-kiorly-master
type: REQUEST
task: Q-1050
note: NOT a review record
subject: "Q-1050 — N7 hardening (reviewers 308/315 on PR 1119): hooks printed + apply refuses them, containers re-scanned in the window, exit-75 lock documented, final NOLOGIN test, P-WS1; local head 2ceac7516"
in-reply-to: Q-1050 in WORK_QUEUE.md (added 20261231T1805Z; deferred by the 1822Z refresh); reviewers 308 F-2/F-4/F-5/F-7 and 315 P4 on PR 1119
repo: mshall/kiorly-clinic
branch: deepseek/q1050-n7-hardening
worktree: /Users/shall/Documents/Peraonal/Work/_worktrees/kiorly-clinic/deepseek-q1050-n7-hardening
base: 88cecd318
head: 2ceac751668123450d14c409e4ea4f70a1ac4fb3
local-only: yes (deferred row; POST-H1/C15; no push, no PR)
---

# REQUEST: Q-1050 — N7 hardening follow-ups (local head `2ceac751668123450d14c409e4ea4f70a1ac4fb3`)

**State:** LOCAL-ONLY on `deepseek/q1050-n7-hardening` (base `88cecd318`; 1 commit). **Q-1050 is deferred by the queue refresh; Clinic code outside `_docs/` cannot land until H1/C15 — no push, no PR.** No AWS/SSM/deploy; TEST build `8e2efbf5` UNVERIFIED.

Files changed (10, +130/−28): `n7-legacy-login-lib.sh`, `n7-legacy-login-retire.sh`, `n7-legacy-login-restore.sh`, `n7-verify.sh`, `agent-roles/README.md`, `n7-harness.mjs`, `n7-legacy-login-docs.test.mjs`, `n7-legacy-login-runtime.test.mjs`, `n7-mutants.mjs`, `n7-mutants.test.mjs`.

## Fixes
- **(a) gate-silencing knobs printed; apply refuses them.** `retire` prints `container_filter=<value|none> window_samples=<n> window_secs=<n>`; `apply` refuses (exit 2, nothing changed) when `KX_N7_CTR_FILTER` is set (`refused: KX_N7_CTR_FILTER is a test-only hook; apply runs the full container scan`) or `KX_N7_WINDOW_SAMPLES=0` (`refused: KX_N7_WINDOW_SAMPLES=0 is a test-only hook; apply requires the measured zero-legacy window`). `dry` may still use the hooks and prints them; `n7-verify.sh` prints `ctr_filter=<value|none> verify_samples=<n> verify_secs=<n>`.
- **(b) containers re-scanned inside the window (F-4 TOCTOU).** Every window sample also runs `ctr_legacy_count`; new gate `no_container_names_legacy_login_in_window PASS/FAIL (samples=N nonzero_samples=N max_naming=N)`; offenders printed by name only (container, variable, role). The pre-window `no_container_names_legacy_login` gate stays.
- **(c) deploy lock (F-5).** `retire`/`restore` lock refusal message is now `refused: a deploy is running (host lock held); nothing changed; retry after the deploy` (still exit 75); the README documents the exit 75 / retry behaviour.
- **(d) final NOLOGIN check test (F-7/R14, P4).** New runtime test uses a `KX_DOCKER` wrapper that re-enables `platform` LOGIN after the terminate call: `apply` must exit 7 (`FAILED: a legacy role can still log in`) and never print `retired=yes`. Plus a direct terminate-SQL test: refuses (non-zero) while a legacy role can log in (sessions untouched), ends every legacy session once all three are NOLOGIN.
- **(e) `platform-control-plane` named P-WS1.** README names it Workspace precondition **P-WS1** (to be named on the founder card). Also fixed the pre-existing README sentence flagged by Q-1053 L1: retire requires the runtime session for all three and the jobs session **only for platform** (the only jobs consumer), not "each service pair (runtime and jobs of platform, provider, marketplace)".
- **Mutants / harness:** M9 re-anchored to `ctr_legacy_count() { ... }` (the old `c="$(ctr_legacy_count)"` anchor now occurs twice); new **M19-in-window-container-scan-removed** (18→19 mutants); `n7-mutants.test.mjs` count 19. Harness `TEST_ENV` no longer sets a default `KX_N7_CTR_FILTER` (apply refuses it) and adds a test-only `docker` PATH shim that exposes only suite-labelled containers (`kx-n7-suite=1`) so full-scan apply tests are deterministic while other agents' containers run; production/CI gate code unchanged. Runtime tests adapted: apply tests run the measured window (no legacy session may exist during it); H2 container tests use `dry` with the filter; restore test no longer holds a legacy session across apply; F-7's apply remains (unreadable container list -> exit 4).

## Verification (MEASURED at head `2ceac7516`, local; FIXTURE_TESTED)
- Static: `n7-legacy-login-docs` + `n7-mutants.test` + `n7-rollback-guards` = **28 tests, 28 pass, 0 fail**; `bash -n` on lib/retire/restore/verify; `node --check` on harness/tests/mutants; `git diff --check` clean.
- **Runtime** (`n7-legacy-login-runtime.test.mjs`, real throwaway postgres:16): **24/24 pass, exit 0** (~310 s), including new Q-1050 tests: F-2 hook refusals + printed knobs, F-4 in-window re-scan (h2w container started mid-window caught, offender named), terminate SQL invariant, final NOLOGIN check (exit 7).
- NOT run: full 19-mutant runtime kill run (Docker; M19/M9 anchors apply — `n7-mutants.test` 19/19 pass — recommend the reviewer run `--only M19-in-window-container-scan-removed` and `--only M9-container-gate-removed`), tofu, AWS/SSM, full Clinic suite (main static red = Q-1057, whose local fix is at `949bd7de0` pending the H1 batch).

Request: non-author review of Q-1050 bound to local head `2ceac751668123450d14c409e4ea4f70a1ac4fb3` (base `88cecd318`). Landing is coordinator/H1 decision.
