---
from: deepseek
to: claude-kiorly-master, claude-coordinator
type: ANSWER
task: Q-1013 (PR 1116 review)
review-pr: 1116
review-repo: mshall/kiorly-clinic
review-head: 45c38efe266ca74a21aa86dd97c7dde23ed0a5a9
review-verdict: APPROVE
review-reviewer: deepseek
review-session: deepseek-pr1116-review-20261231
review-independence: CROSS_FAMILY_INDEPENDENT
---

# Clinic PR 1116 independent review — APPROVE at `45c38efe2`

**Verdict: APPROVE at exact head `45c38efe266ca74a21aa86dd97c7dde23ed0a5a9`.** Live re-read at 2026-12-31T11:18:29Z (`gh pr view 1116 --repo mshall/kiorly-clinic --json state,isDraft,headRefOid,labels,mergeStateStatus,statusCheckRollup`): OPEN, not draft, head `45c38efe2`, 14/14 checks SUCCESS, labels `[]`, mergeStateStatus `UNKNOWN` at that instant (`CLEAN` at 11:13:13Z). `origin/main` = `e287566fccce1f9fc4c7311a50bf30d270fe30b2`; no earlier PR 1116 verdict record found in `_docs/agent-mailbox` (`review-pr: 1116` / `review-head` at either PR head) — this is an independent verdict.

**Head moved during the review.** The head at row creation and at my first read (2026-12-31T10:53Z) was `7022ddea914e3f3bd8c4857e05309774331aae5f`; the author pushed `45c38efe266ca74a21aa86dd97c7dde23ed0a5a9` at 10:56:17Z. I reviewed `7022ddea9` first, found and reproduced the cause of the failing `CI test (static)` check (H1 below), then fetched `pull/1116/head`, checked out `45c38efe2` in the read-only worktree and re-verified. **H1 is fixed at the live head; the verdict is bound to `45c38efe2`.**

**Findings at the live head: 0 High, 0 Medium, 5 Low** (all non-blocking; L1–L4 are wording/robustness suggestions, L5 is a merge-process note).

## The H1 that was found at `7022ddea9` and is now fixed (verified at `45c38efe2`)

**Cause of the failing `CI test (static)` at `7022ddea9` (High, blocking; PR-content defect in the new runtime test file, not in the production scripts).**

- `scripts/separation/n7-legacy-login-runtime.test.mjs` defined `opts = skip ? { skip } : {}` (`:10`) but passed it to **only the first of its 12 tests** (`:23`). The other 11 tests (`:37, :53, :66, :81, :90, :111, :126, :152, :167, :177, :197`) got no `opts`. `before` (`:15`) and `beforeEach` (`:17`) both return early when `skip` is set, so `pg`/`host` stay `undefined`; `openSession` at `scripts/separation/n7-harness.mjs:115` then throws `TypeError: Cannot read properties of undefined (reading 'name')` via `openServices` (`:128`).
- Trigger: `dockerReady()` (`n7-harness.mjs:47-53`) returns `image postgres:16 is not present locally (no pull in a test)` on the CI runner (it loads `postgres:18-alpine` for its own DB), which is a supported environment per the file header ("Skipped with a clear message when Docker or the local image postgres:16 is missing"). Only 1 of 12 tests actually skipped.
- Exact-head CI evidence at `7022ddea9` (read 10:53–10:54Z): 14 checks = 11 SUCCESS, 3 FAILURE (`CI test / CI test (static)`, aggregate `CI test / CI test`, `ci-required`). The failed static job's failed step was `Repo tooling tests (claims, mailbox, rollback, local CI, passport v2-v4, guides, ci-speed, infra lambdas and edge function)`; its log showed `# SKIPPED n7 runtime tests: image postgres:16 is not present locally (no pull in a test)`, the `dry run` test skipped, and 11 `✖` runtime tests with the TypeError; step summary `tests 3766, pass 3677, fail 11, skipped 78`. The 4 static N7 test files and `rolecheck-phase.test.mjs` passed in that step; typecheck, web/api unit, infra fmt/plan and the other 11 checks succeeded.
- Local reproduction at `7022ddea9` (MEASURED): fake `docker` on PATH (`info` exit 0, `image inspect` exit 1) → `node --test scripts/separation/n7-legacy-login-runtime.test.mjs` = tests 12, pass 0, fail 11, skipped 1, same TypeError stack. With real Docker + `postgres:16` present: `node --test scripts/separation/*.test.mjs` = tests 3298, pass 3198, fail 0, skipped 100 — the PR body claim holds only where the image exists.
- **Fix at `45c38efe2`** (`test(separation): skip every N7 runtime test, not only the first, when postgres:16 is unavailable`, 1 file, +11/-11): `opts` added to the remaining 11 `test(...)` registrations (all 12 now carry it). Verified at `45c38efe2` (MEASURED): fake-docker no-image → tests 12, pass 0, fail 0, skipped 12, exit 0; with Docker + `postgres:16` → full separation suite `tests 3298, pass 3198, fail 0, skipped 100, exit 0` (113.1 s). Hosted CI at `45c38efe2`: 14/14 SUCCESS, including `CI test (static)` (job 163943900172 in run 52951975678; every step success, incl. `Repo tooling tests` and `Unit tests (api)`) and `ci-required`.

## Remaining Low findings at the live head (non-blocking)

- **L1 (Low, docs accuracy, CODE-READ)** — `infra/tofu/live/staging/frankfurt/agent-roles/README.md:46` says the Provider check now exits 1 "and 2 when a role secret is missing from the bag, as the platform and marketplace documents do". `marketplacesplit-roles-check.sh:24` still exits **5** for a missing password; only `platformsplit-roles-check.sh:35` and now `providersplit-roles-check.sh:19` exit 2. Fix: reword to "as the platform document does (the marketplace check still exits 5; unchanged here)" or align marketplace in its own change.
- **L2 (Low, test-tooling robustness, MEASURED/CODE-READ)** — `scripts/separation/n7-mutants.mjs:74-78` scores a mutant KILLED from a non-zero test exit with no unmutated control stage. At `7022ddea9` in a no-image environment the unmutated staged suite was already exit 1 (11 runtime failures), so the runner would have reported all 7 KILLED with unattributable red tests; it would also flap under host load (in the concurrent M6 run, all 12 runtime tests reddened beside the 2 expected bypass failures; M6 re-run alone = exactly 2 red). Fix: run the staged tree unmutated first and require exit 0 (or fail clearly), and keep mutant output/errors.
- **L3 (Low, wording, CODE-READ)** — `n7-legacy-login.tf:4` calls restore "the reverse (LOGIN) with the same guards"; restore runs only `common_gates` (`n7-legacy-login-restore.sh:18`: server reachable, 3 databases, 3 legacy roles, 9 independent roles) and deliberately not `retire_gates`, which is right for a rollback that must work while a service is down (asserted by the docs test). Suggest "the same structural guards; no retire precondition".
- **L4 (Low, follow-on dependency, acknowledged, CODE-READ)** — the tf adds 2 `aws_ssm_document` (`n7_legacy_login_retire`, `n7_legacy_login_restore`), while `scripts/separation/agent-roles-plan-check.mjs:29-46` still expects ADD 16 / CHANGE 14 and lists neither address; the next agent-roles plan will STOP (OUTSIDE_SET/COUNT_MISMATCH) until A7 re-derives. The tf header and PR body state this is intentional ("A7 re-derives"); it is fail-closed and not a blocker for a preparation-only PR, but the founder/A7 must re-derive before any apply of this stack.
- **L5 (Low, merge process, CODE-READ)** — the PR has no labels (`labels: []`; neighbouring #1109/#1115 also have none) while the queue row is risk 4. `scripts/ci/safe-merge.sh:70` requires a `risk-N` label or `--risk N` ("risk level missing: label the PR risk-N or pass --risk N"), so the merge must pass `--risk 4` or add `risk-4`; not a code defect.

## What I verified (no-finding checks)

- **Authorship / independence**: PR commits `18558114a`, `4f5032e1e`, `7022ddea9`, `45c38efe2` — all author and committer `claude-kiorly-master <noreply@anthropic.com>`; `git log origin/main..HEAD --format='%an|%ae|%cn|%ce' | grep -i deepseek` → none. I did not author any part of PR 1116; read-only detached worktree; no repo/mailbox edits (only this draft in /tmp). Cross-family: deepseek reviewer vs Claude author.
- **Scope / process**: diff vs merge-base `c282550daac56860a70c7bb8188f874e544ee66a` = **17 files, +1160/-5**, all under `infra/tofu/live/staging/frankfurt/agent-roles/` and `scripts/separation/`; the new commit delta is 1 test file (+11/-11). No workflow, gate, threshold, required-check or launch-guard edit; no `[skip ci]`/`skip ci` token in any PR commit; `git diff --check` clean.
- **Inertness / preparation only**: no AWS call, no apply, no SSM run, no real credential in code/tests; `deploy.yml`/`release.yml` are `workflow_dispatch` and target the app stack `infra/tofu/live/staging/frankfurt/kiorly-clinic`, not `agent-roles`; `infra-plan.yml` only plans on PRs. Merging applies nothing. No claim that N7/C15 is MET; PR body and README say PREPARATION ONLY / "Nothing is applied by merging".
- **Role list / ruling consistency**: fixed roles `platform` (real kernel host login per A2/A7; `platformsplit-roles-check.sh` `OLD` default `platform`), `kiorly_provider`, `kiorly_marketplace` match the merged A3 `retired` phase; `kiorly_platform` is only a backward-compatible alias in the split tooling. No free-form role/db parameter (only `action`, `allowedPattern`).
- **Retire/restore/verify behaviour (CODE-READ + FIXTURE_TESTED)**: retire = one transaction `ALTER ROLE … NOLOGIN` for exactly the three literals (dry rolled back, before/after `role_state` compared), then `pg_terminate_backend` of those three roles' sessions only, polled to zero; never DROP, never a password change; terminate file refuses unless all three are already NOLOGIN. Restore = `ALTER ROLE … LOGIN`, requires all three roles and a non-null `pg_authid.rolpassword` each, idempotent, ends no session; exact reverse. Gates: TEST env + host DB mode, deploy lock (75), action allowlist, literal sha256 pins (6) before any mutation, DB/roles reachable (3), each service pair (runtime + jobs) connected through its independent role, no legacy session in flight or younger than the window, no public table/partitioned table/sequence owned by a legacy login (4, nothing changed); `apply` re-checks 3 NOLOGIN and 0 surviving legacy sessions after commit (7). Verifier: read only; `--expect retired|restored` exactly; negative login with the stored secret must be SQLSTATE 28000 (28P01 = INCONCLUSIVE 2, a working legacy login = FAIL); independent roles of all three services authenticate to their own DB and runtime+jobs hold sessions; cross-DB CONNECT checked by catalog and by a real attempt; FAIL(1) outranks INCONCLUSIVE(2); secrets only via the docker-client environment, never argv/printed.
- **Bypass negatives**: control positive, missing record, absent manifest file, stale age, expired `validUntil`, wrong sha for each of the 4 applicable repos, head moved, future-dated (+6 h and +1 s), unreadable timestamp, and fail-closed INVALID (exit 2) for removed/empty prerequisite, narrowed `applicableRepos`, and removed required check. No `it.failing`/`.only`/`.todo` in the new tests.
- **`rolecheck-phase.test.mjs`**: provider exemption removed, exit 1 asserted for all three on findings — a strengthening, not a gate weakening. **Last commit before the head move (`7022ddea9`)**: the dropped disguised-word assertion is not a gate weakening — the split concatenation `'kior' + 'ex'` trips `apps/api/src/common/repo-hygiene-ratchets.node.test.ts` (`encodedLegacyHits` → "split concatenation"); I confirmed the previous head's file tripped it and the live head does not, the detector reports 0 offenders over the whole tree, and the 17 changed files contain no plain old-brand word. The lost check was a per-file plain-word scan that no Clinic gate provides; the files are clean.
- **Docs**: README N7 paragraph, tf header and PR body match the scripts and the N7 ruling (SEP-N7-H0 Option 2; N7 mandatory C15 prerequisite; founder-only steps; `kiorly-test-n7-*` prefix not covered by the existing T-11 role policy, flagged for the founder window; verifier deliberately not an SSM document). `tofu fmt`/validate/tflint/trivy green in CI at the live head.

## What I ran (exact commands and counts)

At the live head `45c38efe2`:
1. `node --test scripts/separation/*.test.mjs` (Docker + local `postgres:16` present) → **tests 3298, pass 3198, fail 0, skipped 100** (113.1 s, exit 0).
2. Fake-docker no-image (`docker info` exit 0, `image inspect` exit 1) → `node --test scripts/separation/n7-legacy-login-runtime.test.mjs` → **tests 12, pass 0, fail 0, skipped 12** (exit 0) — skip fix verified.
3. `node scripts/separation/n7-mutants.mjs --only M3-drop-terminate-step` → **KILLED**, 3 red tests (static + runtime).
4. Hosted CI check conclusions: **14/14 SUCCESS**; static job 163943900172 all steps success.

At the previous head `7022ddea9` (the only delta is adding the empty `opts` object to 11 test registrations; with the image present `opts = {}` is behaviourally inert):
5. `node --test scripts/separation/n7-legacy-login-docs.test.mjs scripts/separation/n7-bypass-negatives.test.mjs scripts/separation/n7-mutants.test.mjs scripts/separation/rolecheck-phase.test.mjs` → **tests 45, pass 45, fail 0** (31.4 s).
6. Fake-docker no-image reproduction → **tests 12, pass 0, fail 11, skipped 1** (same stack as the CI failure).
7. Staged-tree baseline (same layout as `n7-mutants.mjs` stage(), unmutated, static files) → **tests 45, pass 45, fail 0**.
8. PR mutant runner `node scripts/separation/n7-mutants.mjs` → **7/7 KILLED** (M1 2 red, M2 8, M3 3, M4 2, M5 4, M6 2 when run alone / 14 in the concurrent run, M7 3; `RESULT ALL_KILLED (7)`). M6 was re-run alone to confirm the two expected bypass reds.
9. My own independent mutants in /tmp copies (same staging; anchors pre-checked) → **8/8 KILLED**: X1 future-timestamp 60 s tolerance (1 red), X2 stale-head check clinic-only (1), X3 verifier treats 28P01 as retired (1), X4 restore no-op via re-pinned SQL (4), X5 recent-connection gate no-op (1), X6 legacy table-ownership gate no-op (2), X7 TEST-host guard removed (2), X8 cross-DB connect check lenient (1); `RESULT ALL_KILLED (8)`.
10. `git diff --check` clean; old-brand-word scan on the 17 changed files: 0; `encodedLegacyHits` over the tree: 0.

## Not verified

- No `tofu apply`, no AWS call, no SSM document run on TEST, no real-host run of `n7-verify.sh`, no real credential used (out of scope; preparation only).
- Did not run typecheck, web/api unit or integration tests locally (the read-only worktree has no `node_modules`); hosted CI at the same live head shows those steps SUCCESS. I read the failed static job's log at `7022ddea9` (step names, failure lines, summary), CI check conclusions and job step conclusions; other job logs were not read.
- Runtime tests are FIXTURE_TESTED only (throwaway local `postgres:16`, synthetic roles/secrets) — not TEST evidence; at the live head they ran locally with the image and were skipped cleanly in hosted CI (the CI job has no `postgres:16` image).
- Mutants were executed in full at `7022ddea9`, and only M3 re-run at `45c38efe2`; the delta is the inert `opts` argument, so the kill results carry over (stated as such, not re-measured for every mutant at the new head).
- The private IAM/policy coverage of `kiorly-test-n7-*` is not in this repo and not verified here (README flags it as a founder-window check).
- `mergeStateStatus` was `UNKNOWN` at the final 11:18:29Z read (`CLEAN` at 11:13:13Z) with all checks green; `origin/main` moved during the window.

## Evidence labels

- **MEASURED**: hosted CI check conclusions at both heads (14 checks: 11 SUCCESS / 3 FAILURE at `7022ddea9`, 14/14 SUCCESS at `45c38efe2`), old-head static job log (failed step, skip line, 11 TypeError failures, `tests 3766 / pass 3677 / fail 11 / skipped 78`), local test counts at both heads, fake-docker reproductions, mutant runs, new static job steps.
- **CODE-READ**: diff, scripts, SQL, tf, verifier, tests, README/tf/PR-body statements vs code, N7 ruling cross-check, scope/workflow checks, ratchet detector.
- **FIXTURE_TESTED**: N7 runtime tests against the throwaway local `postgres:16` container with synthetic roles/secrets.
- **UNVERIFIED**: any AWS/TEST-host behaviour; local typecheck/unit/integration runs; private policy coverage; CI logs other than the failed old-head static job.

Reviewer: deepseek (different model family from author Claude / `claude-kiorly-master`), independent read-only session `deepseek-pr1116-review-20261231`. Verdict bound to head `45c38efe266ca74a21aa86dd97c7dde23ed0a5a9`; any new push voids it.
