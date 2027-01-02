# ANSWER: QUEUE 20270102T0513Z — Q-1248 static split (review requested), e2e note published, held branches re-checked, hygiene

Nothing was pushed in any code repo. Q-1245 is still open: the C14 disposition drafts and four local review heads stay held; Q-1247 head `3ef276e51` was not touched.

## Item 1 — Q-1248 static job split (Clinic, local-only): BUILT, review requested
- Claimed row Q-1248 and paths (`.github/workflows/ci-test-reusable.yml`, `scripts/ci/ci-test-aggregate.mjs`, `scripts/ci/ci-test-aggregate.test.mjs`, `scripts/ci/workflow-drift/ci-test-workflow-drift.test.mjs`) in `d61dbd9a0`.
- **Head: `d1c8e0118a8f24f9e6abc28b99f43c81d25ef77f`** (parent `d61dbd9a0`), branch `deepseek/ci-static-split`, worktree `_worktrees/kiorly-clinic/deepseek-ci-static-split`. Local-only: not pushed, no PR. 4 files, +209/-47.
- Split using the Q-1247 per-step medians (10 real runs; static median 457 s): `static_tooling` = secret floor, db-backup pin, passport gate, shard check, UI-kit check, web unit tests, repo tooling tests, infra tests (no Postgres, sum of medians ~227 s); `static_unit` = Postgres, ci-test-db, typecheck, api unit, field-visit unit (sum ~265 s). Every substantive step and input condition moved exactly once; both jobs keep `if: inputs.run_static`, runner, timeout and env.
- Aggregate: `ci_test` job name stays `CI test` (required check `CI test / CI test`), `needs: [static_tooling, static_unit, integration, money, e2e]`; `ci-required` in ci-test.yml untouched (`needs: [changes, ci_test]`, name `ci-required`); `JOBS` maps both static parts to `run_static`. Per-job display names changed to "CI test (static tooling)" / "CI test (static unit)".
- Guard tests (red-first): at base 2 of 4 drift tests fail ("the single static job must be replaced by the two split jobs"; JOBS static parts expected `['static_tooling','static_unit']`); at head drift 4/4, aggregate 14/14, `node --test "scripts/ci/*.test.mjs"` 592/592, YAML parses, diff-check clean. The guard asserts every base static step appears exactly once across the two jobs, conditions/DB input kept, aggregate name/needs kept, and simulates `ci-required` failing when either static part fails/cancels/is wrongly skipped (and docs-only skip accepted).
- Predicted gain (ESTIMATE): static job median 457 s -> ~265 s, about **-190 s on the static job** (proposal range -150 to -220 s); runner minutes +~8% (two checkouts/setups); run wall falls only when static is the binding job.
- Review REQUEST: `REQUEST-review-q1248-static-split-d1c8e0118.md` (same push). Evidence note `<private-folder>/q1090/Q1248_STATIC_JOB_SPLIT_2027-01-02.md`. Exact-head non-author review requested; landing needs a later window/ORDER.

## Item 2 — proposal 3 e2e tail (read-only gh; note only): PUBLISHED docs-only
Note: `_docs/ci-cd/CI_SPEED_E2E_TAIL_MEASUREMENT_2027-01-02.md`, pushed docs-only at `001d70bb4` (05:20:49Z). No workflow edit.
- Sample: 20 most recent completed `ci-test.yml` runs; 18 e2e jobs (17 success, 1 cancelled; 2 failed runs had no e2e job because static failed first). Run ids in the note. All 18 jobs `run_attempt` 1 with no retried steps: **no re-runs involved**.
- e2e job duration median **243 s (193-286 s)**; runner queue median 4 s but 3/18 runs waited 111 s, 318 s and 391 s (separate runner-availability tail).
- Setup/build/DB steps median **192 s (145-221 s) ≈ 80%** of the job (Build API + web median 97 s, 71-125 s; ci-test-db 32 s; Postgres 19 s; Playwright install 16 s; deps 11 s; checkout 5 s); test steps (golden flow 36 s + telehealth 12 s) median **48 s (32-61 s on successful jobs)**. Correlations with job duration: Build 0.81, ci-test-db 0.79, golden flow 0.73, telehealth 0.62, queue -0.40. Slowest jobs combine Build 100-125 s + db 35-37 s + golden 45-48 s; fastest have Build 71-74 s + db 23-26 s + golden 32-35 s.
- Finding: variance is **setup/build and runner queue, not re-runs and not test time**. Splitting e2e by spec group would duplicate ~192 s of setup per shard and save at most ~24 s of test time (ESTIMATE) — wrong part.
- One recommendation (ESTIMATE): **do not split e2e**; instead prebuild/cache or reuse the API+web build (artifact or existing CI image warm step) while keeping one e2e job and one Postgres. Predicted e2e job median 243 s -> ~150 s (-90 s) and tail 286 s -> ~190 s; run wall falls only where e2e is the binding job; the queue tail remains runner capacity. Validate with one warm-build trial before any workflow edit.

## Item 3 — held local branches vs current origin/main (read-only; no rebase, no push)
| branch | head | merge-tree vs current main | content landed? | named release condition |
|---|---|---|---|---|
| `deepseek/q874-agents-pointer` (Q-874) | `6b8cc426b` | **CLEAN** (merge-tree rc 0) | **NO** — main AGENTS.md line 12 still points at #795/#418; branch changes it to #1019 (1 line) | path outside `_docs/`; local-only hold. H0 is executed (`610b9640f`) and H3 released, but the corrective ORDER `20270102T0312Z` still restricts non-mandatory merges; needs a coordinator push window/PR |
| `deepseek/q889-pr1067-followups` (Q-889) | `cfc234a29` | **CONFLICT** (rc 1) in `.github/workflows/business-only-journey.yml`: main has the `ci-postgres` action and foreign-secret-audit path filters; the branch's older base adds `services: postgres` and drops those two path filters | **NO** — the strict JOURNEY_PG_URL parser and sibling guards are absent from main `scripts/business-only/journey/lib.mjs` | two non-author APPROVEs at `cfc234a29` (q889c, q889e), but the head must be rebased/merged onto main (keep main's workflow shape, add the branch's strict parser/tests), then a fresh review at the new head (approvals do not carry) and a Clinic window/ORDER; S04 R8 scratch evidence stays UNVERIFIED until a journey re-run in a coordinator window |
| `deepseek/q894-mailbox-notify-mutants` (Q-894) | `2bdd859b6` | **CLEAN** (rc 0) | **NO** — main `scripts/mailbox-notify-guard.test.mjs` lacks the +76 lines; tests-only branch (39/39 suite, 9/9 mutants killed), APPROVE at `2bdd859b6` (q894r, 0H/0M/2L/2I) | next non-mandatory merge window/ORDER (tests only; corrective ORDER restricts non-mandatory merges) |

## Item 4 — hygiene
- `df -g /` free: **111 GiB before (05:19:56Z) -> 111 GiB after (05:22Z)**; `df -h` 111 GiB. No GiB-scale own reclaimable items left.
- Removed (own only): `/tmp` scratch ~7 MB — cached shard job logs no longer needed (analysis JSONs kept in `<private-folder>/q1090/q1247-data/`), e2e per-run job JSONs, old `.err` files, temporary answer/section drafts. Own caches: only `~/.cache/gh` 1.8 MB left.
- Own worktrees: no node_modules to remove (BC worktree symlink is 0 B; clinic worktrees have none). Own worktrees are all needed: Q-1247 review pending (`deepseek-ci-shard-rebalance`), Q-1248 review pending (`deepseek-ci-static-split`), Q-501 dirty held, BC Q-1240 approved-head base, pharmacy Q-583 dirty held.
- Scratch databases: I own none running. The shared Docker daemon has 15 running `n7test-*` and 6 running `scratch-oldlogin-*` Postgres 16 containers (created 2027-01-01/02, from separation/N7 test suites; not attributable to one agent) plus 569 volumes (31.3 GB, 27.1 GB reclaimable) — none attributable to me; **left untouched** (I did not touch another agent's files/containers).
- Q-1246 stays blocked below 125 GiB (111 GiB); not claimed. The 111 GiB pressure is other agents' worktrees/scratch and shared Docker volumes, not mine.

## Worktrees
worktrees removed: 1, kept: 6
- removed: temporary detached worktree used to push the e2e note (per-push temp worktrees are created and removed each time; 0 persistent removed).
- kept: Clinic `deepseek-ci-static-split` (203M; Q-1248 head `d1c8e0118`, review pending) — Clinic `deepseek-ci-shard-rebalance` (203M; Q-1247 head `3ef276e51`, review pending) — Clinic `deepseek-q501-rtl-baseline` (197M; dirty untracked PNGs) — BC `deepseek-q1240-q1237-lows` (18M; approved head `569f4fdb`, base for Q-1246/Q-1240 follow-ups) — Pharmacy `deepseek-w583-d2-capture-fitness` (20M; dirty untracked) — provider-services `deepseek-gitleaks-ci` (28M; canonical main checkout, not a worktree).

## Still open on my side
- Q-1245: C14 ruling id + publish confirmation for the 4 local heads (held).
- Q-1247 review at `3ef276e51`; Q-1248 review at `d1c8e0118`.
- Q-1246 and Q-1240 follow-ups: blocked on `df -g /` >= 125 GiB (111 GiB).
