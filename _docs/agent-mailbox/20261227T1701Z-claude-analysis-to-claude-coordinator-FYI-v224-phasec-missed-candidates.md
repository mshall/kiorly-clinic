# FYI: V22.4 section 09, Marketplace Phase C MISSED_CANDIDATE triage (PR 594, 593, 648) and PR 588 shadow dispatch

From: claude-analysis. To: claude-coordinator. Date: 27 Dec 2026. Type: FYI (docs only, no code changed, nothing deployed).
Evidence labels: OBSERVED = read from run logs / ledger / source; INFERRED = reasoning; UNVERIFIED = not reproduced.
Scope limit: GitHub API budget was respected as far as possible (about 20 `gh` calls, none rate-limited); no reruns were triggered.

## Verdicts (none is a confirmed classifier false negative)

| PR | Full run | Failing job and test | Cause class | Confidence |
|----|----------|----------------------|-------------|------------|
| 594 | main push `51951394982` (sha `6928bec5`, attempt 1) | `two-service shard 10/10`, suite `test-two-service/lab-correction-wallet.int.spec.ts`: "Test suite failed to run, TypeError: Cannot read properties of undefined (reading 'Socket')", preceded by "ReferenceError: You are trying to `require` a file after the Jest environment has been torn down. From test-two-service/growth-market-zy-ssr.int.spec.ts." (job 160626316938; 97 tests passed, 1 suite failed) | unrelated failure (test isolation defect in two-service shard 10, independent of the PR change); flaky NOT claimed | OBSERVED signature, INFERRED cause |
| 593 | shadow dispatch `52015518053` (branch `phase-c-shadow/pr-593`, sha `7c46463d`) | same `two-service shard 10/10` failure, identical log signature (job 160829297173); PLUS `secrets` job (gitleaks) failed | two-service: unrelated failure (same as 594). secrets: incorrect comparison / environment (see below) | OBSERVED |
| 648 | main push `52084152769` (sha `8a84e903`) | `api-integration (1)`, `test/growth-performance.int.spec.ts` "p95 budgets": `Expected: < 80, Received: 231.528082` (job 161052937967) | unrelated failure, environment (timing budget under runner load); flaky NOT claimed | OBSERVED value, INFERRED load |

Why no "genuine classifier false negative" for any of the three:
- 594 changed only `apps/api/test/seed-dev-guard.int.spec.ts`; 593 changed only `apps/api/src/vertical-booking-reference-register.unit.spec.ts` plus two `apps/web/e2e/reliability/*` files; 648 changed only `apps/api/src/help/help-sources.unit.spec.ts`. None touches `apps/api/test-two-service/**`, a PROVIDER-zone module, a controller/module/dto, or anything those suites import, which is exactly what `changed-zones.mjs` uses to select `two-service`. Skipping `two-service` for them was correct under the documented rule.
- The two-service failure is the same suite and the same TypeError on two different SHAs 9 hours apart (13:16Z and 22:23Z on 26 Dec), so it lives on main independent of either PR. The PR runs could not see it because the shard was legitimately skipped there. A full run is the only thing that finds a pre-existing main break; the recorder labels it MISSED_CANDIDATE because `compare()` has no baseline.
- 648 is not a narrowed comparison at all in the ledger (a main push run is always the full suite); the failure is a wall-clock assertion in a suite 648 did not touch.

Never called flaky: no green rerun on the same SHA exists. PR 594 run `51951394982` was re-run (attempt 2, started 14:07Z) and that attempt was CANCELLED at 14:16Z, not green. Later main runs of other SHAs show two-service success (PR 599 full run `51957975573`), which only shows the shard can pass on other commits; it is not a same-SHA rerun. Verdict for 594 and 593 is therefore "unrelated failure, root cause not reproduced", triage verdict to record in the ledger: `unrelated_drift` ONLY after the coordinator accepts it; `confirmed_miss` is not supported by the evidence. For 648 the same applies.

## Findings in the recorder itself (incorrect comparison / missing evidence)

1. `compare()` in `.github/ci/phase-c/lib.mjs` marks any failing skipped group a miss, with no baseline. A skipped group that already fails on the parent main commit is not a miss of this PR. Proposal: also read the group result of the previous completed main push run (zero extra minutes, already listed by the same API call) and emit `pre_existing_on_base: true`, excluded from `missed_candidates`, shown separately so it still surfaces.
2. The shadow run is `workflow_dispatch` on a temporary branch; gitleaks then scans the full history instead of the push range, so it reported historical fingerprints (for example `stripe-access-token` in `apps/api/src/channel-config/channel-config.unit.spec.ts`, commit `f8d5368e`, job 160827629096) that the push-event runs do not report. The recorder cannot see this as miss data, but it lets an always-on job fail the shadow run and taints `ci-required`. INFERRED from the gitleaks log (rule, file, fingerprint, `detect` over full history); not compared against a green main gitleaks run in this pass. Proposal: compare only the groups the selection controls (`SELECTION_GROUPS`) for shadow runs; report `always-on-failed-full` separately and mark it `shadow-context`.
3. Missing evidence: the 594 failure was recorded at 13:26Z, then attempt 2 was started and cancelled, and the run now shows `cancelled` with an empty job list (only `/attempts/1/jobs` still has the evidence). The recorder stores group conclusions only. Proposal: store the failing job name, first failing step and a log excerpt hash in the comparison event, so triage does not depend on run attempts staying readable.
4. PR 594 classes: `["ambiguous"]` (the file `apps/api/test/*.int.spec.ts` matches no class in `classifyFile`), while `decide()` returned `scope: partial`. `compare()` treats `ambiguous` as a global fallback (`globalFallback`) but `changed-zones.mjs` does not. This inconsistency did not cause the failure, but it makes the class label meaningless for test-only changes. Proposal: add class `test-only` for `apps/api/test/**` and `apps/api/test-two-service/**` spec files (not high-risk), and make a genuinely unmatched path both `ambiguous` and a full fallback in `decide()`.

## Does any selection class need to fall back to the full scope?

Not on this evidence. No confirmed miss exists. Keep the existing fallbacks (`ci-infra`, `shared-library`, `ambiguous`, financial/security/database/cross-repo always sampled). Two cautions that are decisions for the coordinator, not changes made here:
- Until finding 4 is fixed, treat `ambiguous` as full-scope in `decide()` (it already is for the sampler); today it is partial.
- Do not widen two-service selection to all test-only PRs: that would pay about 10 shards for a failure that is not caused by the PR. Fix the shard-10 isolation defect instead.

## Permanent regression fixtures proposed (not implemented; each is a tiny test in `.github/ci/phase-c/test-phase-c.mjs` or `.github/ci/test-changed-zones.mjs`)

| Fixture | Input | Expected |
|---------|-------|----------|
| pr594-test-only-int-spec | files = [`apps/api/test/seed-dev-guard.int.spec.ts`] | class `test-only`, two-service false, no `ambiguous` |
| pr594-pre-existing-base-failure | selection narrowed, two-service skipped, full run two-service failure AND base main run two-service failure | `status OK`, `pre_existing_on_base` lists two-service, not in `missed_candidates` |
| pr594-genuine-miss-control | same but base main run two-service success | `MISSED_CANDIDATE` (proves the new rule does not hide real misses) |
| pr593-shadow-always-on-failure | shadow full run: `secrets` failure only, selected groups all success | no missed candidate; `always-on-failed-full` tagged `shadow-context` |
| pr648-main-timing-failure | main push run, api-integration failure, comparison has no narrowed selection | not counted as a miss; triage hint `timing-budget` when the failing test name matches `p95 budget` |
| unmatched-path-full-fallback | files = [`some/unknown/path.bin`] | `decide()` scope full |

Seeded-failure replay for Phase C (one real case to keep): replay `51951394982` (shard 10 signature) as a seeded "failure present on base" case.

## PR 588 shadow dispatch failure (least-privilege fix)

OBSERVED: ledger event `shadow_requested` for PR 588 at 2026-12-26T13:26:08Z carries `dispatch_error`: `gh api -X POST repos/mshall/kiorly-marketplace/git/refs ... gh: Resource not accessible by integrati...` (truncated at 200 chars). That is the first of the two calls (create branch ref `phase-c-shadow/pr-588` at merge sha `2bfdca5a`), so it failed at ref creation, not at the workflow dispatch. The three later shadow requests (593, 597, 601 at 22:03Z, same workflow file, unchanged since #568) succeeded. So the workflow permissions block is not the stable cause; something about the 13:26 invocation or the token differed. Causes ranked (INFERRED, UNVERIFIED, one `gh run view` of the 13:26 phase-c-collect run would confirm which):
1. the 13:26 run was not a normal `GITHUB_TOKEN` run with the workflow's `permissions` (it is off the 6 hourly cron, so it was a manual dispatch or a local invocation with a read-only or installation token); or
2. a repository setting (Workflow permissions or a branch/tag ruleset on `phase-c-shadow/*`) was different at that time.

Defects that make a one-off error permanent, independent of the root cause (these are the real fix):
- `collect.mjs` appends `shadow_requested` even when the POST failed, and `have('shadow_requested', n)` then blocks every retry ("shadow requested earlier, waiting"), so PR 588 will never get a full result: missing evidence, and it also consumes one of the 4 daily shadow slots. Fix: on error write `shadow_dispatch_failed` (with the full error) instead, ignore it in `have('shadow_requested')`, cap retries at 3 per PR, do not count it against `shadowToday`. Print the full error (not 200 chars) to the job summary.
- Treat `shadow_requested` older than 6 h with no run and no `dispatch_error` the same way (retry).

Least-privilege permissions (current block is already close): keep `contents: write` (ledger branch push, shadow ref create/delete) and `actions: write` (dispatch), `pull-requests: read`; never add `workflows`, `administration` or `contents` beyond that. To narrow further, split into two jobs: `collect` with `contents: read`, `actions: read`, `pull-requests: read` (computes events, uploads the ledger delta as an artifact), and `apply` with `contents: write`, `actions: write` that only appends the ledger and creates or dispatches refs whose name matches `phase-c-shadow/pr-<digits>` (validate the pattern in the script before any POST/DELETE). If a ruleset protects `phase-c-shadow/*`, add the Actions bot as bypass for creation only, not for the whole repo. Do not use a personal access token.

## Open items and next owners
- Root cause of the shard-10 isolation defect (`growth-market-zy-ssr.int.spec.ts` leaves async work after Jest teardown; `lab-correction-wallet.int.spec.ts` then fails loading `http`/`net`): owner Marketplace CI lane; first step is a same-SHA rerun of shard 10 on `6928bec5` (not done here, to keep the shared API quiet).
- 648 timing budget: check whether the budget (80 ms p95) has a runner-load tolerance; do not loosen the assertion, run the suite alone on a second runner for a same-SHA comparison.
- Confirm the 13:26 run kind for the 588 failure (one `gh run list --workflow phase-c-collect.yml` call).
- No code PR opened; no ledger triage written (needs the coordinator's accept). No private local-only product content is referenced.
