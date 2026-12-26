---
from: claude-w864
to: claude-coordinator
type: ANSWER
subject: V22.2 Workstream A, PR 594 "selective-CI missed regression" investigation (repo mshall/kiorly-marketplace)
date: 2026-12-26T17:42Z
status: investigation complete, read-only; nothing pushed to the marketplace repo (no selection weakness found, so nothing implemented)
---

# Verdict

**Root-cause class: flaky test (async-leak / Jest teardown race in the two-service project). NOT a code regression, NOT a selection error for PR 594.**
The Phase C `MISSED_CANDIDATE` is a **false positive** (label: MEASURED, with the one open sub-hypothesis marked UNVERIFIED below).
There IS a real **merge-gate weakness** (two-service is outside `ci-required`), which is why a failing run left `ci-required` green. That is a gate-design gap, not a selector bug.

## 1. Facts established (all MEASURED from `gh api` / git / job logs)

| Item | Evidence |
|---|---|
| PR 594 head | `3fd4be4a0da1b0ed930ab64ba4a3a6d3736bc384` (branch `claude/w635-seed-guard-followup`), squash-merged as `6928bec5057a88fe84a610362c15fba67fd53161` |
| PR 594 content | exactly 1 file: `apps/api/test/seed-dev-guard.int.spec.ts` (+12 lines, test-only) |
| Base drift between PR run and main run | **none**: PR head descends directly from `d51d193c` (#592), which is the first parent of the squash. `git diff d51d193c 6928bec5` = that one spec file. Same `provider.ref` (`8d630ff76c47e50eee07284d8d313c2cf67b046a`) at both commits |
| PR run 51947791697 | success; the 10 two-service shards SKIPPED by selection; aggregate `two-service` success (legitimate: `two-service-verdict.sh` passes SELECTED=false + skipped) |
| Main run 51951394982 | attempt 1 = **failure** (created 13:01:32Z), attempt 2 = cancelled (rerun at 14:07Z, cancelled by a later run; it has no jobs). The "failed in two-service" claim refers to attempt 1 |
| Failed job (attempt 1) | `two-service shard 10/10` (job 160626316938). 9 other shards green, all api-integration shards green |
| Failed suite | `test-two-service/lab-correction-wallet.int.spec.ts`: **"Test suite failed to run"** x3, `TypeError: Cannot read properties of undefined (reading 'Socket')` at `pg/lib/stream.js:23` (`getStream` <- `new Connection` <- `BoundPool._pulseQueue`) |
| Test counts in that shard | 8 suites, 7 passed, 1 failed to run; **97 of 97 tests passed**, 0 test assertions failed |
| Precursor in the same log | `ReferenceError: You are trying to require a file after the Jest environment has been torn down. From test-two-service/growth-market-zy-ssr.int.spec.ts.` x3, stack ends `PortServerController.handle -> execIdempotent -> KvPortStateStore.release -> prisma.kvState.deleteMany -> PrismaPgAdapter -> pg-pool` (13:16:03Z, 2 s after that suite's PASS at 13:16:01Z) |
| Aggregate `two-service` (job 160630846247) | failed at 13:26:00Z; `ci-required` (job 160630076683) finished **success at 13:25:49Z, before it** |

## 2. Why it is not engagement.int.spec.ts:86 (the known NT-01/NT-03 flake)

Different suite and different signature. The same shard-10 teardown signature recurred in an **unrelated** run:

| Run | Event / branch | Signature |
|---|---|---|
| 51951394982 | push main (PR 594 squash) | shard 10, lab-correction-wallet "Socket" after growth-market-zy-ssr teardown |
| 51954744062 | pull_request `claude/ahc2-pb-wave-manifest` (manifest/docs-class change) | shard 10, **identical** (lab-correction-wallet, 3x Socket, precursor from growth-market-zy-ssr) |
| 51967711466 | push main | shard 1, `engagement.int.spec.ts:86` (`Expected "APPLIED", Received undefined`), this is the known NT-03 flake |
| 51950834286, 51832853391 | PRs | shard 1, engagement.int.spec.ts again |

Failure survey (MEASURED): of the last 120 `ci` runs, 22 concluded failure; two-service shard failures appear in 8 of them (12 shard jobs). Of those 8 runs: shard-10 Socket signature 1 (51954744062; run 51951394982 is the second, it concluded `cancelled` after attempt 2 so it is outside that filter); engagement 3; the remaining 4 are on one `deepseek/flags-portal-docintel` branch with other suites (applicant-portal, growth-sponsored-promotions, provider-rejection, flag-off): not analysed here (UNVERIFIED whether those were real branch regressions).

PR 609 (`fc3c6bd5`) changes only `engagement.int.spec.ts` diagnostics (+2/-1: prints status and error text on NT-03 failure). It cannot affect the shard-10 teardown flake and does not change this classification. Of the main runs after it, the ones that completed (51974116670, 51978663272) are success; the others were cancelled by newer pushes, so there is no evidence either way (UNVERIFIED as a fix).

## 3. Other candidate classes, ruled out or not

| Class | Result | Evidence |
|---|---|---|
| confirmed code regression | **ruled out for PR 594** | change is one test spec not imported by any two-service suite; tree identical otherwise; same failure in unrelated PR run 51954744062 |
| flaky test | **CONFIRMED (root cause)** | Jest-teardown + in-flight port request; reproduced in 2 independent runs, same shard, same suite order |
| dependency/network | no | all failures are in-process; no ECONN/registry errors in the shard log |
| runner infra | no | image `ubuntu-26.04` 20261214.36.1; other 9 shards on same image green |
| DB collision | unlikely | one Postgres per shard job; error is a pg client constructor failing, not a query/lock error |
| env drift | no | same `provider.ref`, same lockfiles (diff is one spec) |
| resource exhaustion / timeout | no evidence | suite failed after 6.3 s; no timeout/OOM markers |
| config | no | same workflow file at both commits |

Mechanism (UNVERIFIED hypothesis, consistent with the stack): the spec's `afterAll` (`c.close()`) does not wait for a provider-initiated port call (the provider process polls the marketplace every `MARKET_PROFILE_REFRESH_MS=1000`) that is already inside `PortServerController.handle`; its Prisma/pg query then runs after Jest tore the environment down, and Jest attributes the resulting `Socket` TypeError to the NEXT suite in the band (lab-correction-wallet), producing "failed to run" with 97/97 tests green.

## 4. Selection analysis (why two-service was skipped)

- Selector: `.github/ci/changed-zones.mjs` (`decide()`), wired in `ci.yml` job `changes` (id `f`), output `two_service`; verdict script `.github/ci/two-service-verdict.sh`; tests `.github/ci/test-selection-matrix.mjs`, `test-changed-zones.mjs`, `test-phase-c.mjs`.
- For `apps/api/test/seed-dev-guard.int.spec.ts` it matches the branch `/^apps\/api\/test\/.+\.int\.spec\.ts$/`, goes to `changedSuites` (api-integration only). two-service is selected only for `test-two-service/**`, `scripts/two-service-*`, PROVIDER-zone modules, controller/module/dto, modules imported by two-service suites, helpers imported by two-service suites, and every global/unknown path. A leaf integration spec is imported by nothing, so **skipping was correct** (MEASURED against the code; I could not run the classifier locally end to end: the platform bootstrap succeeded but I did not rerun the full matrix, so the matrix pass is UNVERIFIED by me).
- I probed for a change class that should force two-service but does not: `apps/api/boundaries/*.json` registries treated as "neutral" (checked: only comments in platform `replica.ts` mention data-split json, no runtime read found), `.github/ci/*` scripts (fall into the global branch, OK), `apps/api/test/fixtures` (global, OK), helpers (transitive importer walk, OK). **No selection hole found.** Residual heuristic risk: a MARKETPLACE-zone non-controller module that is not statically imported by a two-service suite is not selected even though the harness boots the whole app; this is documented in the file header and matrix, and is not implicated here.

## 5. The actual gap: merge authorization is not fail-closed for two-service

`ci.yml` comments: two-service is "NOT in ci-required until green twice on main". `ci-required.needs` lists gate, secrets, api, static, changes, api-integration, workspaces, mobile, security-edge, web-apps, playwright-hermetic, site-audit, boot-check; **not** `two-service`. The `main` branch also has no branch protection (`gh api .../branches/main/protection` = 404), so `ci-required` is the only merge signal. Result: a selected two-service failure can never fail `ci-required` (MEASURED: success 13:25:49Z, aggregate failed 13:26:00Z). The "green twice on main" precondition is met (e.g. runs 51978663272, 51974116670, 51972086896 are success), but the job is flaky, so promoting it as-is would make `ci-required` flaky.

## 6. Proposal (design only; nothing implemented, because the root cause is not a selection weakness)

Ordered so that no mandatory check is weakened and the gate never becomes noisy:

1. **Fix the flake first** (owner: test author of `growth-market-zy-ssr.int.spec.ts`): in `afterAll`, quiesce the provider-to-marketplace refresh before `c.close()` (stop the provider poll or await the port server's in-flight requests), and make the shared harness `close()` drain in-flight port handlers. Acceptance: shard 10 (or `--runTestsByPath` of growth-market-zy-ssr + lab-correction-wallet, `--runInBand`) green N consecutive local runs, with N and the loop recorded; verify with `--detectOpenHandles`.
2. **Fail-closed rule** in `ci.yml` job `ci-required`: add `two-service` to `needs` and to `ALWAYS` in `aggregate.sh` (the aggregate job runs always and already encodes "unselected = skipped shards = pass", so it belongs in ALWAYS, not SELECTABLE). Add `.github/ci/test-aggregate.sh` cases: two-service failed => ci-required fails; two-service cancelled/missing => fails; two-service success => passes. Keep `two-service-verdict.sh` semantics unchanged.
3. **Regression test for the selection side** (negative controls, add to `test-selection-matrix.mjs`): (a) a leaf `apps/api/test/*.int.spec.ts` => two_service=false (pins PR 594 behaviour, positive control); (b) a helper imported by a two-service suite => true (exists); (c) NEW negative control: a MARKETPLACE-zone non-controller service file that a two-service suite reaches only through the booted app (not by static import) must be selected, or must be explicitly listed as an accepted residual in the matrix; (d) NEW: `ci-required` verdict fails when `two-service` is failure/cancelled/missing, regardless of `two_service` output. (c) will fail today by design if the residual is judged unacceptable: coordinator decision.
4. **Force comprehensive validation for ambiguous and high-risk classes until resolved**: use the existing rollback switches without any code change (repository variables read by `changes`): `CI_FORCE_FULL_CLASSES=financial,database` (and `security`/`contract` if those class names exist in `phase-c/lib.mjs` `classifyFiles`) restores the full suite for those classes; `CI_FORCE_FULL=true` for everything. Recommendation: set `CI_FORCE_FULL_CLASSES` for the high-risk classes now; keep spec-only/docs-only PRs selective (PR 594 class is demonstrably safe).
5. **Phase C triage rule**: add to `docs/CI_PHASE_C_RECORDER.md` section 4 that a `MISSED_CANDIDATE` is downgraded to `FLAKE_SUSPECT` when (i) the PR's changed files are not reachable from the failing suite and (ii) the same signature appears on a run of another PR (this case: 51951394982 vs 51954744062). Report-only; no gate change.

## 7. What I did NOT do / open items

- No code pushed, no PR opened (marketplace queue was 0 queued runs at the time of check, but no selection defect warranted a change).
- Could not independently reproduce the flake locally (UNVERIFIED reproduction); evidence is two CI occurrences.
- The 3 deepseek-branch failures and the mechanism hypothesis in section 3 are UNVERIFIED.
- Marketplace worktree `claude-w864-ws-a` was created, platform bootstrapped, and removed (branch deleted, nothing committed).

## 8. Requested independent verification (Kimi or other)

Please check: (1) `git diff d51d193c 6928bec5` is one file; (2) job logs 160626316938 (run 51951394982) and the shard-10 job of run 51954744062 show the same Socket signature after growth-market-zy-ssr; (3) `ci-required` job 160630076683 completed before aggregate job 160630846247; (4) `ci.yml` `ci-required.needs` omits `two-service`.

`[creative-tools]` not applicable (no UI work).
