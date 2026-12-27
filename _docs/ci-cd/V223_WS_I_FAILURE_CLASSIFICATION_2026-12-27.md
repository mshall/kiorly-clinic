# V22.3 workstream I+14: CI failure classification and deterministic flake registry (analysis only)

Date: 2026-12-27. Author: W904. Scope: read-only analysis; nothing pushed, no workflow changed. Companion data: `V223_WS_I_FAILURE_CLASSIFICATION_2026-12-27.evidence.json` (one row per run, same content as the table). Prior records used: W864 PR 594 root cause (`20261226T1742Z-claude-w864-...ANSWER-v222-ws-a-pr594-investigation.md`), V22.3 steer row I+14, scorecard `V223_BOTTLENECK_SCORECARD_2026-12-27.md` (branch `claude/w880-scorecard`, only used for context).

## 1. Method

- Source: GitHub Actions API, read only. Pipelines: Marketplace `ci` (`ci.yml`), Clinic `CI test` (`ci-test.yml`, aggregate job `ci-required`), backend-components `ci`. Window: newest failed runs, 2026-12-23 to 2026-12-26 (12 Marketplace, 12 Clinic, 6 backend-components = 30 runs; both PR and default-branch runs).
- Calls: 58 `gh api` calls in total (3 + 3 listings, 30 jobs lists, 12 per-branch run lists for fix evidence, 6 job logs, 4 check-run annotations); no 403 or rate-limit response was seen.
- Failing job and step names come from the jobs API (`filter=latest`). Logs were read for 6 runs only (marked MEASURED); the rest is classified from step name, annotation, attempt number and what the next run on the same branch did.
- Classes: **real** = a change in the PR broke something and the next sha fixed it; **flake** = same failure signature on unrelated PRs or runs, or a root cause that is non-deterministic by construction; **infra** = runner, network, measurement environment; **policy** = a deliberate gate (generated-file drift, shrink-only register, secret scan) tripped; **unclassified** = no evidence either way (kept visible, never guessed).
- Honest limits: a "same sha passes on rerun" check was possible for none of the runs (every failed sha stayed failed or was superseded), so flake claims rest on signature recurrence (W864 data) or on a log. Only 10 of 30 rows are MEASURED; 20 are UNVERIFIED. `ci-required` also fails whenever the job it depends on fails, so most rows show two or three red jobs; the table lists the originating job.

## 2. Counts

| Class | All 30 | MEASURED (log or recorded signature) | UNVERIFIED |
|---|---|---|---|
| flake | 6 | 5 | 1 |
| real regression (2 MEASURED, 7 suspected) | 9 | 2 | 7 |
| policy gate | 5 | 2 | 3 |
| infra | 2 | 1 | 1 |
| unclassified | 8 | 0 | 8 |

Per repo: Marketplace 12 (flake 5, policy 3, real 2, infra 2), Clinic 12 (real 5, unclassified 7), backend-components 6 (flake 1, real 2, policy 2, unclassified 1).

Note on the 7 UNVERIFIED "real" rows: they rest on "the next sha on the branch passed", which a flake also satisfies. Treat them as suspected real, not as measured; the same-sha rerun check that would separate the two was not possible here.

Reading: flakes and infra together are 8 of 30 runs (27%), and 5 of the 6 flakes are on Marketplace main or PR runs, so they directly cost reruns and the missed-regression class W864 documented. Clinic is dominated by two things: the `ci-required` self-test step (5 runs) and API integration shards with no recorded signature (7 runs).

## 3. Table

| # | Repo | Run | Ev | Failing job / step | Sig | Class | Evidence | Label |
|---|---|---|---|---|---|---|---|---|
| 1 | marketplace | 51981648849 | pr | two-service shard 10/10 | S1 | flake | log-of-sibling-run+W864 | MEASURED |
| 2 | marketplace | 51980117369 | pr | lint + typecheck (api) / ownership-registry --check | S5 | policy | own log: GENERATED_MISMATCH registry drift | MEASURED |
| 3 | marketplace | 51979474442 | pr | lint + typecheck (api) / split historical artifacts guard | S5 | policy | step name only | UNVERIFIED |
| 4 | marketplace | 51970682895 | pr | api / unit | S5 | policy | own log: vertical-booking register shrink-only gate, 1 of 3692 tests | MEASURED |
| 5 | marketplace | 51967711466 | main | two-service shard 1/10 | S2 | flake | W864 record: engagement.int.spec.ts:86 | MEASURED |
| 6 | marketplace | 51957983111 | main | api-integration (1) | S2 | flake | same job family as S2, no log read | UNVERIFIED |
| 7 | marketplace | 51954744062 | pr | two-service shard 10/10 | S1 | flake | W864 record: identical Socket signature on an unrelated manifest-only PR | MEASURED |
| 8 | marketplace | 51951992635 | pr | api / unit | S6 | real | next sha on the branch passed (run 51955953052); test name not read | UNVERIFIED |
| 9 | marketplace | 51950834286 | pr | two-service shard 1/10 | S2 | flake | W864 record: engagement.int.spec.ts | MEASURED |
| 10 | marketplace | 51948914214 | pr | lint + typecheck (api) | S6 | real | next sha passed (run 51958782078); step output not read | UNVERIFIED |
| 11 | marketplace | 51946598501 | main | SEO audit + Lighthouse | S7 | infra | own log: perf 0, LCP 0 ms, FCP 0 ms (no measurement) | MEASURED |
| 12 | marketplace | 51945405585 | main | SEO audit + Lighthouse | S7 | infra | same step as the verified run, 11 min earlier | UNVERIFIED |
| 13 | clinic | 51991794184 | pr | changes / docs-only classification self-test | S3 | real | PR changes the classifier; test names not read | UNVERIFIED |
| 14 | clinic | 51949065901 | pr | ci-required / aggregate logic self-test | S3 | real | own log: 10 ensure-hooks tests fail inside the PR that introduces/fixes them | MEASURED |
| 15 | clinic | 51946858466 | pr | ci-required / aggregate logic self-test | S3 | real | next sha passed 20 min later (51949084803); test names not read | UNVERIFIED |
| 16 | clinic | 51937699690 | pr | ci-required / aggregate logic self-test | S3 | real | two later shas passed; test names not read | UNVERIFIED |
| 17 | clinic | 51707261624 | pr | ci-required / aggregate logic self-test | S3 | real | next sha passed (51710900030); test names not read | UNVERIFIED |
| 18 | clinic | 51788780951 | pr | integration 1/4 | S4 | unclassified | attempt 2 also failed (persistent); no signature | UNVERIFIED |
| 19 | clinic | 51784813327 | pr | integration 1/4 + 4/4 | S4 | unclassified | two shards failed together, suggests a shared cause | UNVERIFIED |
| 20 | clinic | 51709264397 | pr | integration 1/4 | S4 | unclassified | annotation is exit code 1 only | UNVERIFIED |
| 21 | clinic | 51647619867 | pr | static / unit tests (api) | S4 | unclassified | no signature | UNVERIFIED |
| 22 | clinic | 51618856510 | pr | integration 3/4 | S4 | unclassified | no signature | UNVERIFIED |
| 23 | clinic | 51531359119 | pr | integration 2/4 | S4 | unclassified | attempt 2 failed; unrelated PR 51530970875 failed same shard 3 min earlier | UNVERIFIED |
| 24 | clinic | 51530970875 | pr | integration 2/4 | S4 | unclassified | attempt 2 failed; see sibling | UNVERIFIED |
| 25 | backend-components | 51990232702 | main | unit | S8 | flake | own log: correlation.unit.spec.ts expects a random UUID not to contain the text bad | MEASURED |
| 26 | backend-components | 51954714022 | pr | pack-and-boot-proof | S9 | real | own log: comms-entry-closure AssertionError, next sha passed (51955988856) | MEASURED |
| 27 | backend-components | 51953147513 | pr | pack-and-boot-proof | S9 | real | same step 13 min earlier on the same branch; log not read | UNVERIFIED |
| 28 | backend-components | 51755615358 | main | unit | S8 | unclassified | same step as S8; log not read | UNVERIFIED |
| 29 | backend-components | 51674737098 | pr | gitleaks | S10 | policy | annotation exit code 1 only | UNVERIFIED |
| 30 | backend-components | 51237123608 | main | gitleaks | S10 | policy | same step; not read | UNVERIFIED |

Signature ids (column Sig) are defined in section 4. Run numbers are in the repository named in the Repo column (`mshall/kiorly-<repo>`).

## 4. Top 5 recurring signatures and owner suggestion

| Rank | Sig | Signature | Runs (this sample) | Class | Suggested owner | Label |
|---|---|---|---|---|---|---|
| 1 | S4 | Clinic API integration / static shard exits 1 with no recorded signature (integration 1/4, 2/4, 3/4, 4/4, unit api) | 7 | unclassified | Clinic API test owner, with workstream I+14 adding signature capture | UNVERIFIED |
| 2 | S3 | Clinic `ci-required` step "aggregate logic self-test" runs `node --test scripts/ci/*.test.mjs`, so any failing own test of a CI-script PR (one log: 10 ensure-hooks tests) turns the required gate red | 5 | real (test-in-gate) | Clinic CI workstream (G+11 owner) | MEASURED for 1 run, UNVERIFIED for 4 |
| 3 | S2 | `engagement.int.spec.ts:86` NT-03, `Expected "APPLIED", Received undefined`, Marketplace two-service shard 1/10 and api-integration (1) | 3 | flake | Marketplace engagement spec owner (PR 609 already added diagnostics) | MEASURED (W864) for 2, UNVERIFIED for 1 |
| 4 | S5 | Policy gates tripped by stale generated or shrink-only files: `ownership-registry --check` GENERATED_MISMATCH, vertical-booking register, split historical artifacts guard | 3 | policy | PR authors; platform CI owner for a pre-push regenerate command | MEASURED for 2, UNVERIFIED for 1 |
| 5 | S1 | Marketplace two-service shard 10/10 Jest teardown race: `Cannot read properties of undefined (reading 'Socket')` in `lab-correction-wallet.int.spec.ts` after a late `PortServerController.handle` from `growth-market-zy-ssr.int.spec.ts` | 2 (+51951394982 from W864) | flake | Marketplace test infra; provider port / `KvPortStateStore` owner for the root fix | MEASURED (W864 logs); mechanism UNVERIFIED |

Next in line (2 runs each): S6 Marketplace PR-fixed lint/unit failures with unread cause, S7 Lighthouse run with zero metrics (perf 0, LCP 0 ms, FCP 0 ms for `mobile ar clinic`; two main runs in 11 minutes; a measurement that did not happen is not a performance finding), S8 backend-components `correlation.unit.spec.ts` (random request id is asserted not to contain the text `bad`; a v4 UUID is hex and contains `bad` by chance, about 1 in 137 for 32 hex digits, about 1 in 187 for a real 36-character v4 UUID, per assertion; a MEASURED deterministic-by-construction flake), S9 backend-components `comms-entry-closure` import-closure assertion (a real regression the gate caught, fixed by the next sha), S10 backend-components gitleaks.

Two single-run observations worth acting on: (a) a failed attempt 2 on the same sha (clinic 51788780951, 51531359119, 51530970875) is evidence AGAINST a flake, so these three should not be quarantined; two unrelated PRs failing integration 2/4 within 3 minutes points to a shared cause on the base (UNVERIFIED). (b) S8 has a one-line fix (derive the id from a fixed seed or assert on shape), so it needs no quarantine at all.

## 5. What the sample says about the V22.3 goals

- The hidden cost is not the flake count but the missing signature: 7 of 30 runs (23%) and every Clinic integration failure cannot be classified today without opening a log. A step that prints one machine-readable line `FAILSIG <suite>|<test>|<first assertion line>` and writes it to the job summary would turn most UNVERIFIED rows into counted rows. Zero extra runner minutes.
- S3 is a gate-design issue: PR-owned tests execute inside the required aggregate job. Separating "own tests" (a normal job in `needs`) from "aggregate logic" keeps the gate semantics and makes the failing test name appear as a job name. No gate is weakened; the same tests still block.
- Order of work, matching the steer ("flake first, then gate"): fix S1 root cause (await in-flight port handlers in test teardown), fix S8 (one line), then add signature capture, then the registry below.

## 6. Proposal: deterministic flake registry

Goal: a known flake never hides a regression, never silently disables a check, and never lives forever.

Rules. Enforced today by the validator `scripts/ci/ci-flake-registry.mjs` (tests in `scripts/ci/ci-flake-registry.test.mjs`, 9 tests): rules 1, 2 and the first sentence of 3 (required fields, signature at least 12 characters and not a catch-all, key allowlist so unknown keys such as `required: false` are refused, `createdAt` not in the future, expiry after creation, at most 14 days from creation and at most 14 days from now, not expired, no `removesFromRequired`/`skip`/`countsAsPass`), plus the matching helper that ignores expired entries. **Doc-only today (no code enforces them):** the retry-once and KNOWN-FLAKE labelling in rule 3, `flake-observed` recording and escalation (rule 4), never matching failures on changed test files (rule 5), the CODEOWNERS and CI-check wiring (rule 6), and the MEASURED/UNVERIFIED label (rule 7). The rule 1 requirement that `evidenceRun` really shows a later pass is also not checked, only that it is present.

1. An entry needs `id`, `repo`, `job`, `test`, `owner`, a concrete `signature` (text of at least 12 characters, never a catch-all), `evidenceRun` (a run id showing the failure on a sha that later passes, or the same signature on two unrelated PRs), `createdAt` and `expires`.
2. Expiry is at most 14 days after creation (a pre-launch evidence gate, not a calendar wait: renewal needs new evidence, and a fixed test deletes the entry). An expired entry is invalid and stops matching, so the failure is red again.
3. Quarantine never removes the check from `ci-required`, never skips the test, never counts a quarantined failure as a pass (`removesFromRequired`, `skip`, `countsAsPass` are refused). What quarantine changes is only the label and the response: a failure whose text matches an active signature is reported as KNOWN-FLAKE with the entry id, the job is retried once automatically with the same sha, and the job is still red if the retry fails. Never green on the first failure.
4. A retry that passes records `flake-observed` (sha, run id, entry id) so the flake rate is measured, not guessed. Three observations in 14 days with no owner action escalates to the coordinator (mailbox), not to a weaker gate.
5. A failure that matches no active signature is never labelled flake. A failure on a changed test file is never matched (a new test that fails is a regression).
6. The registry file is hand-written, reviewed under CODEOWNERS of the CI workstream, one entry per PR line, and validated in the existing fast static checks (cheap, no extra runner).
7. Evidence labels apply: an entry must say MEASURED or UNVERIFIED for its mechanism.

Initial entries I would seed (all need owner confirmation before adding): S1 (Socket teardown, expiry covered by the root fix), S2 (engagement NT-03). S8 should be fixed, not quarantined. S4 stays out of the registry until signatures exist.

Not done here: no workflow edit, no wiring of the validator into CI, no seeded registry file (that is an owner decision), no reruns. Sample size is 30 runs from one window; counts are indicative.

## 7. Verification of this deliverable

- `node --test scripts/ci/ci-flake-registry.test.mjs`: 9 tests, 9 pass, 0 fail (unit only; the C1 and allowlist tests each fail when their check is removed).
- Table and counts are generated from the evidence JSON; per-repo counts were recomputed from the same file.
