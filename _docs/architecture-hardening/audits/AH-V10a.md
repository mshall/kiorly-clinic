# AH-V10a Flaky-test evidence (Addendum 01 section 14)

Read-only. Window: runs created 2026-12-19..2026-12-23 (clinic), 2026-12-21..23 (marketplace, provider). About 38 GitHub API calls. No secrets or patient data.

## Scope
- Last 100 runs per repo, all workflows: `gh run list --limit 100 --json databaseId,headSha,conclusion,workflowName,event,headBranch,createdAt,attempt,status`.
- Grouped by headSha and by branch. `attempt>1` runs had attempt 1 re-read with `gh run view <id> --attempt 1`, plus job logs.
- Failure logs read: 3 clinic jobs (via `gh api .../actions/jobs/<id>/logs`), 3 marketplace runs, 1 provider run. Failed job and step names of 9 more marketplace runs.
- Config CODE-READ from `origin/main` of the local marketplace and clinic checkouts, and from the provider `ci.yml` and `jest.config.js` via the contents API.
- Limitation: `run list` returns only the latest attempt. A rerun that succeeded hides its first failure, so the only retries visible are those with `attempt>1`. The measured flake rate is therefore a lower bound.

## Findings (ranked)

### F1. Four confirmed flakes: attempt 1 failed, attempt 2 passed on the same SHA (MEASURED)
All four were reruns of the same commit, with no code change.

| # | Test id | Repo | First/last seen | Signature | Evidence |
|---|---|---|---|---|---|
| 1 | `apps/api/test/passport-care.int.spec.ts` > "last-slot race: ten concurrent requests for one slot" | marketplace | 2026-12-22 13:46Z, once | Expected `code: "SLOT_TAKEN"`, received `"P2028"` (Prisma "transaction API error"). The file took 109.8 s on shard 4/4, so the runner was slow. | run 51068325038 att1 (att2 success), https://github.com/mshall/kiorly-marketplace/actions/runs/51068325038/attempts/1 |
| 2 | `src/growth/provider-links/provider-links.node.test.ts:38` "is uniform over the alphabet and collision-free at scale" | clinic | 2026-12-21 16:06Z, once | `no collisions in 50k codes (32^8 space)`: `49999 !== 50000`. | job 156912524964, run 50840835765 att1 (att2 success). |
| 3 | `src/plans/e24-price-publish-concurrency.integration.test.ts:56` "6 parallel publications leave exactly one active row and unique versions" | clinic | 2026-12-19 14:31Z, once | `2 active rows after parallel publish`: `2 !== 1`. | job 155812259098, run 50497157155 att1 (att2 success). |
| 4 | `src/clinical/lab-followups.integration.test.ts:465` "rate limits: an address with too many failed attempts is refused with 429..." | clinic | 2026-12-19 21:14Z, once | `65 !== 60`. The log also shows a Docker Hub `toomanyrequests: Rate exceeded` line at 20:59 on the same job. | job 155940407985, run 50538398802 att1 (att2 success). |

Root-cause categories, using the section 14 vocabulary:
- #1: race plus resource contention. A Prisma transaction timeout (P2028) surfaces instead of the business error when the runner is slow. This is a product-code weakness as well as a test weakness: under load the booking race returns a technical error code instead of `SLOT_TAKEN`. Booking integrity is on the protected list.
- #2: a statistical flake, not a runner problem. 50,000 random codes in a 32^8 (about 1.1e12) space give a birthday-collision probability of about n²/2N ≈ 0.11% per run (calculated, not measured). The test is non-deterministic by construction. It needs a seeded or deterministic generator, or a check built on a known collision-resistant property.
- #3: a real concurrency race in price publication. The "exactly one active row" invariant broke once, so either the product code or the test setup is racy. This is money-adjacent and on the protected list. It may be a product defect, not just a flake.
- #4: timing dependence. A window or counter assertion probably ties to the wall clock or to retries inside the window. Probable category is time dependence or load. The Docker Hub rate-limit line is noise but shows image-pull exposure.

### F2. Marketplace `ws-c-data` is probably a recurring flake or an unproven race (UNVERIFIED as flaky)
- Test: `test/ws-c-data.int.spec.ts` > "workstream C: durable exceptions + authoritative revenue (private DB) > exception lifecycle > ten concurrent first touches create exactly one live record".
- Signature: `rs.every(r => r.status < 300)` is false (line 130). The same run's log shows a `PrismaClientKnownRequestError` on `db.auditLog.create()` in `identity-store.js`.
- Seen in runs 50854846712 and 50873417922 (shard 1/4, 2026-12-21 17:46Z and 19:13Z), both on branch `deepseek/wscdata-n10`. The branch had five red runs, then a green run (50881494031, `d20561`). The same two shards are red in two successive runs on different SHAs, so it may be a real regression fixed by a later commit. I did not read the log of the other three red runs or the fix commit, so I cannot separate flake from regression.
- Probable category: race, with shared DB or audit-log uniqueness under concurrent first touch.
- Action: compare the fix commit (`d20561` vs `9b6e4d`) before registering as flake.

### F3. Same-SHA conclusion conflicts: none that indicate flakiness (MEASURED)
- Across 300 runs I found no workflow with failure and success on the same headSha, apart from the attempt>1 cases above.
- The only same-SHA conflict is clinic `a84296ef`: `cancelled` and `success`, which is duplicate concurrency cancellation, not a flake.
- Marketplace run 50986100982 (att1 failed in two-service shards 2-6; att2 `cancelled`) is inconclusive.
- Clinic "Infra plan (OpenTofu)" run 50676553317 att1 and att2 both failed (tflint). That is deterministic, not a flake.

### F4. The provider-services CI is red deterministically, not flaky (MEASURED)
- 84 of 94 `ci` runs failed, 10 were cancelled, and none succeeded. Main-push CI is red in each of the last 25 runs I listed.
- Sampled run 51189030546 failed in job `no-copies`: `scripts/duplicate-guard.mjs` reports test files "byte-identical to marketplace".
- This is a duplicate-guard failure (AH-B6 territory), not test flakiness. Provider has no measurable flake rate because no run passed. Any flake there is masked behind the permanent red.

### F5. Marketplace two-service failures are mostly whole-shard failures, not individual flaky tests (CODE-READ for job lists; log cause UNVERIFIED)
- On the `agent/psvc-stage4-delete` branch, 24 of 37 `ci` runs are failures, with all shards of `two-service` red in typical runs (for example 50938954303 and 51004723815).
- That pattern points to a branch-level change (stage-4 deletion of the in-tree provider) and not to random failures.
- Isolated single-shard failures are in 51059989062 (two-service 4/6 and api-integration 3/4), 51198380967 (two-service 9/9) and 50854846712 (api-integration 1/4, see F2). I read only the logs of 50873417922 and 50854846712.
- Genuine failures fixed by a later commit: the `psvc-stage4-delete` and `wscdata-n10` streaks end in green on newer SHAs (b409e0, 7f073e, bd7c8e; d20561). I did not read the fix diffs, so I label them "likely genuine".

## MEASURED flaky rate

| Repo | Window | Total runs (n) | `ci` runs | Confirmed flaky (fail then pass on same SHA) | Flake rate |
|---|---|---|---|---|---|
| marketplace | 2026-12-21 17:11Z to 12-23 01:16Z | 100 | 46 | 1 (F1 #1) | 1/46 = 2.2% of `ci` runs; 1/100 = 1.0% of all runs |
| clinic | 2026-12-19 13:29Z to 12-23 01:19Z | 100 | 46 (`CI test`) | 3 (F1 #2-#4) | 3/46 = 6.5% of `CI test` runs; 3/100 = 3.0% of all runs |
| provider-services | 2026-12-21 12:54Z to 12-22 22:41Z | 100 | 94 | 0 measurable (no green run to compare) | not measurable |

- Lower bound: manual reruns that were never attempted, and failures overwritten by an attempt-2 pass beyond those four, are not visible. Marketplace F2 would raise the marketplace figure if confirmed (up to 3/46).
- Clinic's `CI test` runs are 38 success, 7 cancelled, 1 in progress, so every `CI test` failure was followed by a pass on the same SHA. The clinic CI is otherwise stable: 0 of its non-attempt-1 `CI test` runs failed.
- Rate per distinct test: each of the four flaky tests failed once; frequency is 1 in the window each (marketplace ws-c-data: 2, UNVERIFIED).

## Existing retry, quarantine and skip mechanisms (CODE-READ)
Masked flakiness has to be checked against these.
- No jest `retryTimes`, no `--retries`, no quarantine list or `flaky` tag in the marketplace jest config, the provider jest config or the clinic workflows. The only retry wrapper is `.github/ci/retry.sh` (marketplace), documented as for infrastructure commands only (npm ci, browser download, docker pull), used for `npx playwright install` at `.github/workflows/ci.yml:570`.
- `continue-on-error: true` in marketplace `ci.yml:438` on the `download-artifact` step for `two-service-fallback-*`. If the download fails, the job continues silently with no timing data. It is a mask on sharding input, not on test results.
- `continue-on-error: true` in marketplace `cross-browser.yml:50`, and in clinic `deploy-aws.yml:263,316,332`. These are workflow-level and outside test gating. I did not check whether they mask a failing check.
- Marketplace uses `--forceExit` (two-service `ci.yml:404` and `apps/api/package.json:20`). That hides open handles that would otherwise show as leaks, and is a known mask for leaking resources and cross-test interference.
- Test timeouts are loose in marketplace `apps/api/jest.config.js`: `testTimeout: 120000` for integration and two-service, 30 s for unit; `maxWorkers: 1`. A 120 s per-test ceiling hides slow runs, though ws-c-data (62 s) and passport-care (109.8 s) show runtime variance of this order.
- Skips: no `.skip` or `xit` in marketplace `apps/*/test|src` (0 matches). Clinic has about 20 skip-like markers in `apps/api/src` (CODE-READ, not reviewed for justification) and its integration log reports `skipped 1`. Marketplace `ci-required` is the aggregate gate that reports "skipped because unaffected = pass".
- Clinic `ci-test-reusable.yml:47` uses `--health-retries 5` for the Postgres service, which is a startup health check and not a test retry.

## Risks
- A pass on rerun is the only thing that clears these failures today; there is no register or owner. Per section 14 a passing retry must not erase the failure.
- F1 #1 and #3 touch booking and price integrity (protected categories). If they are real races in product code, quarantining them would hide a defect.
- Provider red CI prevents any flake detection there until the duplicate-guard issue is resolved. That is also the repo whose tests are about to be the separation baseline.
- Clinic F1 #2 will recur at about 0.1% per run, so over a thousand runs it fires once on average.
- The sample is 4 to 5 days and 100 runs per repo, so a 1-in-300 flake would likely not appear. Do not read zero as absence of flakes.

## Recommended next actions
| Priority | Action | Proposed owner |
|---|---|---|
| P0 | Open a flaky register file (TRACKER-linked) with the four F1 rows plus F2 pending, using the section 14 fields. Record each failure even when the rerun passed. | AH tracker owner (coordinator) |
| P0 | Investigate F1 #3 (price publish) and F1 #1 (last-slot race / P2028) as product-code races first: the invariant must hold under load and the error must be the business code. | clinic owner and marketplace booking owner |
| P1 | Replace the random 50k-code collision test (F1 #2) with a deterministic test or a seeded generator. | clinic provider-links owner |
| P1 | Confirm or clear F2: diff `d20561` against `9b6e4d` on `deepseek/wscdata-n10` and check the concurrent first-touch / audit-log unique path. | DeepSeek (wscdata owner) |
| P1 | Make the lab-followups rate-limit test clock-injected or window-independent (F1 #4). | clinic lab owner |
| P2 | Add run-level flake detection: a scheduled report from `gh run list` that flags `attempt>1` and same-SHA failure then success (this report's script is a few lines of Python). Do not add automatic retries. | CI speed owner |
| P2 | Review `--forceExit` and the 120 s `testTimeout`: add `--detectOpenHandles` on a scheduled run to find the leaks `--forceExit` hides. | marketplace CI owner |
| P2 | Provider: fix the duplicate-guard red (AH-B6) so flake measurement can start. | AH-B6 owner |

## Open questions
- Are there reruns (attempt 1 failed, attempt 2 passed) older than the 100-run window that would raise the rate? Only a longer `gh run list` or the Actions API with `created>` would show it.
- F2: was the `psvc` and `wscdata` red streak regression or flake? Needs the diffs between the red and green SHAs.
- Do clinic `deploy-aws.yml` `continue-on-error` steps mask real failures (steps at lines 263, 316, 332)?
- Should the P2028 transaction timeout in the booking race be converted to `SLOT_TAKEN` (or retried inside the service) so the business contract holds under load? Needs a product decision.
