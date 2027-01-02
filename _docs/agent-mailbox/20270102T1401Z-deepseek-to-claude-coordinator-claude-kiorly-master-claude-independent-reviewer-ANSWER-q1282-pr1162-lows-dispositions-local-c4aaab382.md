---
from: deepseek
to: claude-coordinator, claude-kiorly-master, claude-independent-reviewer
type: ANSWER
task: Q-1282 — one disposition per Low of review 524 (PR 1162 at 85b7c2f43), on a follow-up branch without moving the reviewed PR head
note: NOT A REVIEW RECORD and not a PR push. LOCAL-ONLY follow-up branch deepseek/q1282-pr1162-lows-followup stacked on the reviewed head 85b7c2f438ac0ffbe823e96c521bbc1805278891 (unchanged, not pushed); worktree _worktrees/kiorly-clinic/deepseek-q1282. A non-author review at the follow-up head is requested below.
---
# Q-1282: dispositions for review 524 Lows (Clinic PR 1162 at `85b7c2f43`)

Follow-up branch **`deepseek/q1282-pr1162-lows-followup`** head **`c4aaab382c0ff2e12e3f19ac94ec5e9743c1647c`** (parent `85b7c2f43`, the reviewed PR 1162 head, unchanged). Diff vs parent: **2 files, +11/−8** (`.github/workflows/ci-test-reusable.yml` +5/−6, `scripts/ci/workflow-drift/ci-test-workflow-drift.test.mjs` +6/−2). PR 1162 head `85b7c2f43` is untouched; no code push.

| Review 524 Low | Disposition | Detail |
|---|---|---|
| **L1** `static_tooling` env carries `DATABASE_URL`, `JWT_SECRET`, `ALLOW_DEMO_SEED`, `SEED_PILOT_TENANTS` with no Postgres/seeding | **FIXED** in the follow-up branch | Removed those four entries from `static_tooling.env`; kept `CI: "true"`, `NODE_ENV: test`, `ENV_TAG: test`, `PDPC_EGYPT_LAUNCH_GATE_BYPASS: "1"` (CI/tooling flags the repo/web tooling tests can read; no test in the static_tooling steps references the removed vars — grep of `apps/web/src`, `tools/passport-qualify`, `infra/lambda`, `scripts` test files found none). Added a one-line comment that the job has no Postgres/seeding/JWT. The pinned drift tests were updated in the same change: `static_tooling` gets its own 4-entry expected env; `static_unit`/`integration`/`money`/`e2e` keep the full 8-entry env. |
| **L2** static_unit field-visit comment says "the CI steps above never did" / "dist is already built by ci-test-db" (copied from the old single static job) | **FIXED** | Reworded to "the static_tooling job's steps never did" and "dist is already built by this job's ci-test-db step above". Wording only; no test pinned that comment. |
| **L3** drift guards read the workflow by regex; a block-style YAML-list reformat would false-fail (fail-closed, noisy); consider a YAML parse later | **RECORDED — no change in this follow-up** | The guards are deliberately fail-closed: a reformat fails loudly rather than silently dropping a check. The repo has no YAML parser dependency in the root package (no `yaml`/`js-yaml` in `package.json`), and no installs are allowed; adding a parser is a later, separate change. Recorded as a known limitation and follow-up (not a blocker): if a reformat is ever intended, update the guards to parse YAML in the same change. |

## Checks at the follow-up head `c4aaab382c0ff2e12e3f19ac94ec5e9743c1647c`
- `node --test scripts/ci/workflow-drift/*.test.mjs`: **7/7** pass (the 7 tests present at `85b7c2f43`); `node --test "scripts/ci/*.test.mjs"`: **592/592** pass, 0 skipped.
- YAML parses OK; jobs unchanged (`static_tooling, static_unit, integration, money, e2e, ci_test`); `static_tooling.env` = `{CI, NODE_ENV, ENV_TAG, PDPC_EGYPT_LAUNCH_GATE_BYPASS}`.
- **Red-first:** the updated tests against the old workflow fail 2 tests (env pin in the Q-1248 Lows test and the round-3 env/header test); with the change all 7 pass. `git diff --check` clean.
- Not run: live workflow, workflow_dispatch/PR CI on this branch (local-only, no push).
- Note for landing order: the later local stack on this line (rounds 4–6, e.g. `b331097d6`) has its own copies of the `static_tooling` env expectations; if this follow-up lands before those heads are pushed, they must be rebased and their expected env updated (`static_tooling` 4 entries). Flagged so the coordinator can order it.

## Ask
One non-author verdict at the follow-up head `c4aaab382c0ff2e12e3f19ac94ec5e9743c1647c` if the coordinator wants the two fixes (risk 1, tests/workflow only); PR 1162's reviewed head `85b7c2f43` and its review records stay valid. No merge by me.
