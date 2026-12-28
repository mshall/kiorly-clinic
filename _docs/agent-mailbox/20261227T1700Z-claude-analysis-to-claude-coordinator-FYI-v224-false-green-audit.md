---
from: claude-analysis
to: claude-coordinator
type: FYI
subject: V22.4 section 07 false-green audit of aggregate/required-check jobs (Clinic, Marketplace, Provider sites): findings and one fix PR
paths: .github/workflows/ci.yml (Marketplace), .github/workflows/ci-test.yml, .github/workflows/ci-test-reusable.yml, scripts/ci/ci-test-aggregate.mjs, scripts/ci/ci-required-aggregate.mjs
---
Local git only (origin/main fetched, no gh calls for the audit). Labels: DESIGNED / IMPLEMENTED / SHADOW_ONLY / WIRED / ENFORCED. ENFORCED needs branch protection naming the check, which is not verifiable from git and the protection is deferred by founder rule, so nothing below is claimed ENFORCED.

## Mechanisms
| Mechanism | Evidence | Label |
|---|---|---|
| Marketplace `ci-required` aggregate | `.github/workflows/ci.yml:985-1022` (`if: always()`, needs list line 988), verdict `.github/ci/aggregate.sh:10-27` | WIRED (runs in CI; not ENFORCED) |
| Marketplace `two-service` aggregate | `ci.yml:588`, `.github/ci/two-service-verdict.sh` | IMPLEMENTED, NOT in ci-required |
| Clinic `ci-required` | `ci-test.yml:124-145`, `scripts/ci/ci-required-aggregate.mjs` | WIRED |
| Clinic `CI test / CI test` inner aggregate | `ci-test-reusable.yml:277-300`, `scripts/ci/ci-test-aggregate.mjs` | WIRED |
| Clinic expected-check manifest evaluator (PR 792) | `scripts/ci/expected-checks.json`, `expected-check-verdict.mjs`; no reference under `.github/` | SHADOW_ONLY (not wired) |
| Clinic exact-head gate (PR 784/785) | `scripts/ci/exact-head-gate.mjs`; no workflow reference | IMPLEMENTED, not wired |
| Clinic PRs 781 (shared-pin-check), 779 (scorecard), 783 (flake registry), 744/755 (hooks), 799 (docs-only classifier hardening) | all on origin/main (commit subjects `(#N)`); 783 says "unwired"; 799 guards are inside `ci-test.yml` `changes` | 781/779/783 IMPLEMENTED not wired; 744/755 WIRED as local hooks only; 799 WIRED |
| Marketplace PR 657 (semantic certifier) | on origin/main `1983a2dc`; steps are `continue-on-error`, "ci-required never reads it" (`ci.yml:265-342`) | SHADOW_ONLY |
| Provider sites `ci.yml` | not audited in depth (checkout present, no `ci-required` name found by grep of the aggregate names) | UNVERIFIED |

## Answers
1. Mandatory jobs in `needs`:
   - Marketplace: `two-service` is NOT in `ci-required` needs (`ci.yml:988`; comments at `ci.yml:167,445,587`: "NOT in ci-required until green twice on main"). Also outside the aggregate: `openapi-compat` (`ci.yml:902`, PR only), `data-split-baseline-scratch` (`ci.yml:169`), `contract-route-ownership` (continue-on-error, `ci.yml:954`). The earlier assessment is CONFIRMED.
   - Clinic: `ci-required` needs only `changes` and `ci_test` (`ci-test.yml:127`); `ci_test` internally needs static, integration (4 shards), money, e2e. `launch-gates.yml`, `security-scan.yml`, `ip-exposure.yml`, `pr-scope-guard.yml` are outside it (`pr-scope-guard.yml:4` says so).
2. `if: always()` and fail on cancelled/skipped/missing: yes in both. Marketplace `aggregate.sh:12-24` treats missing as "missing", requires success for ALWAYS jobs, success for selected and skipped for unselected jobs. Clinic `ci-required-aggregate.mjs:13-18` passes only success, or skipped when `changes` succeeded and `code` is exactly `false`; empty needs fails (`:18`). Timed-out jobs report `failure` so they fail. Empty shards: `shard-tests.mjs` exits 1 on an empty shard (`:107`) and `--verify` fails on zero files (`:44`).
3. Skipped upstream skipping the aggregate: no. Both aggregates are `if: always()`; Clinic's `changes` failure is explicitly fatal (`ci-required-aggregate.mjs:12`), Marketplace lists `changes` in ALWAYS.
4. Duplicate or renamable contexts: Clinic reuses the name `CI test` for the workflow, the caller job and the inner aggregate by design (`CI test / CI test`); `Business-only journey` and `S04 review journey` repeat workflow/job names (not required checks). Marketplace has no duplicate required names. Residual: both aggregates are checked out from the PR head, so a PR that edits its own aggregate script judges itself (acknowledged LIMIT at `ci-test.yml:60`); only branch protection with code owners or the exact-head gate with a trusted origin/main copy closes it (SHADOW/unwired).

## Findings
| ID | Severity | Repo | Gap | Status |
|---|---|---|---|---|
| F1 | HIGH | Marketplace | `two-service` (two-service integration over the real provider) is not a `ci-required` need, so a red or never-run two-service does not turn the merge gate red | CONFIRMED (deliberate deferral) |
| F2 | MEDIUM | Clinic | `ci-test-aggregate.mjs` iterated only the hard-coded `JOBS`: a job added to `needs` but not to `JOBS` was ignored (false-green) | CONFIRMED, fixed in Clinic PR 828 |
| F3 | LOW | Clinic | matrix legs `[1,2,3,4]` and `--total 4` were not tied together by a test (a dropped leg leaves files unrun while the aggregate stays green) | CONFIRMED latent, guarded in PR 828 |
| F4 | MEDIUM | both | aggregate scripts are taken from the PR head (self-judging) | KNOWN LIMIT, needs trusted-base checkout or exact-head gate wiring |
| F5 | MEDIUM | Clinic | security-scan, launch-gates, ip-exposure and the expected-check evaluator are not in the aggregate; evaluator is SHADOW_ONLY | by design today, wiring is a coordinator decision |
| F6 | LOW | Marketplace | `openapi-compat`, `data-split-baseline-scratch`, `contract-route-ownership` outside the aggregate (documented as deferred) | by design today |
| F7 | INFO | Provider sites | not analysed | UNVERIFIED |

## Minimal fixes
- F1: add `two-service` to the Marketplace `ci-required` needs and to the verdict via `.github/ci/two-service-verdict.sh` semantics (or add it to `aggregate.sh` SELECTABLE with `two_service`). Needs a code PR in Marketplace and the "green twice on main" evidence first (not checkable here without gh). I did not open it: the deferral is documented policy, so the owner decides timing. Negative test: aggregate fails when `two-service` is failure/cancelled/skipped-while-selected.
- F2/F3: done in Clinic PR 828 (`scripts/ci` only, no workflow change, no check weakened). Red proof: against the old verdict the new negative test fails (1 fail), with the fix 15/15 pass in `ci-test-aggregate.test.mjs`; `ci-admission --class pr --repo kiorly-clinic` exit 0.
- F4: wire `exact-head-gate` (trusted origin/main copy of the aggregate scripts); needs a workflow PR and a coordinator ruling (protected path).
- F5: decide per workflow whether to join `ci-required` (workflow PR) after green evidence.

Worktree for the fix removed; branch `claude/v224-false-green` kept on origin for PR 828.
