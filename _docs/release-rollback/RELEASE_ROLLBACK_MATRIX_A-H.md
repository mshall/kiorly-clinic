# Independent release and rollback matrix A-H on AWS TEST: runbook, dry-run harness, status (W185, V20.2 section 14)

Prepared 24 Dec 2026. **Nothing here was deployed. AWS TEST was not contacted.** Public repo: no hosts, account ids, IPs or secrets; the TEST window steps are written so the operator supplies those from the environment.

Evidence labels used: **BUILT** (code exists), **FIXTURE_TESTED** (run locally against a fake object store, no AWS), **CODE-READ**, **DEPLOYED_RUN** (a real workflow run id exists for a deploy; it proves the deploy ran, NOT that the case passed), **UNVERIFIED**. `DEPLOYED_TEST` is never used for a case: a case needs a REAL_TEST record (section 6).

## 0. Where the cases A-H come from (read this first)

The V20.2 founder text for section 14 is **not recorded anywhere in the repo or its mailbox**. The steering mailbox file (`_docs/agent-mailbox/20261225T2100Z-claude-coordinator-to-deepseek-V20-2-steering.md`) names sections 02-15 but never lists a release/rollback matrix, and a full search of `_docs/`, `launch-gates/`, `Docs/` and the mailbox finds no "cases A-H" for release/rollback. The nearest recorded definitions are:

| Source | What it says |
|---|---|
| Gate **G13** (`launch-gates/launch-manifest.json`) | Deploy and roll back Marketplace and Provider Services individually, **in both orders**, unchanged opposite release, N-1 compatibility, on `aws-test`, evidence kind `REAL_TEST`, record `launch-gates/evidence/G13.json` |
| `_docs/architecture-hardening/DIRECTIVE_2026-12-23.md` section 11 | current/current, previous consumer with current provider, current consumer with previous provider, partial rollouts, **rollback after additive DB changes**, no synchronized deployment |
| `AH-C2_BUSINESS_INDEPENDENCE_TEST_PLAN_2026-12-24.md` IND-16, IND-17 (founder bullet h) | independent deploy and rollback of the Business side with Marketplace absent; fresh install and upgrade; migrations additive |
| `scripts/failure-isolation/README.md` experiment **K** | one service on the previous tag, mixed versions, migrations additive, previous tag re-released |

W185 therefore **derived** eight cases from those four sources (`scripts/release-rollback/case-matrix.json`, single source for this document and the harness). The lettering is **NOT confirmed** against the founder text and the file says so (a test fails if it claims otherwise). **Action for the coordinator: confirm or re-letter A-H before a TEST window is requested.** Re-lettering is a data edit in `case-matrix.json`; the harness and the evidence builder follow it.

## 1. The eight cases

| | Case | Released | Rolled back | Other side | Window? |
|---|---|---|---|---|---|
| **A** | Marketplace releases alone | Marketplace (`PLATFORM_TAG`) | none | Provider untouched | yes |
| **B** | Provider Services releases alone | Provider (`PLATFORM_PROVIDER_TAG`) | none | Marketplace untouched | yes |
| **C** | Marketplace rolls back alone | Marketplace NEW then OLD | Marketplace | Provider untouched, no schema down-migration | yes |
| **D** | Provider Services rolls back alone | Provider NEW then OLD | Provider | Marketplace untouched | yes |
| **E** | Both orders, order 1 | Marketplace then Provider | Provider then Marketplace | opposite side unchanged at every step | yes |
| **F** | Both orders, order 2 | Provider then Marketplace | Marketplace then Provider | opposite side unchanged at every step | yes |
| **G** | N-1 compatibility | one side current, other previous, both directions | n/a | no rebuild for the test | yes |
| **H** | Rollback after an additive schema change, Business without Marketplace (IND-16, IND-17) | Provider NEW with migration | Provider image only, DB never migrated down | Marketplace stopped for the whole case | yes |

"Marketplace" = service role `marketplace` of the platform image (compose `platform-api`, `platform-jobs`). "Provider" = `platform-provider` (role `provider`, same image repository, **own tag key**). Both are CODE-READ in `kiorly-workspace` `infra/tofu/deploy/compose/docker-compose.yml`.

## 2. Rules that apply to every case (found while reading the release path, CODE-READ)

- **R1. Rollback is a re-release of the previous pinned tag, never `deploy.sh --rollback`.** `deploy.sh test --rollback` promotes `releases/previous` to `releases/current`, i.e. it undoes the **last release of any product**. FIXTURE_TESTED here: after a provider release followed by a pharmacy release, `--rollback` reverts pharmacy and keeps the provider NEW (harness finding, section 4). The host-side `kx-deploy --rollback` does the same. A per-service rollback is `deploy.sh test --tag <product>=<previous tag>`, which carries every other key over from `releases/current` (FIXTURE_TESTED, cases A-H).
- **R2. One release at a time.** `gha-kx-test-release.sh` takes the create-only S3 lock `locks/gha-deploy.lock`; the window must not overlap another agent's deploy. Marketplace `Deploy to kx-test` runs automatically after every green main CI (`workflow_run`), so during a window the coordinator must hold Marketplace main merges (mechanism UNVERIFIED) or the window queues behind them.
- **R3. No schema down-migration, ever.** Migrations between OLD and NEW must pass `k-migration-check` (additive only). The Marketplace image runs `PRISMA_MIGRATE_ON_BOOT=true`, so a rolled-back older image boots against a ledger that already holds newer migrations: whether the older boot-migrate tolerates that is UNVERIFIED and is a stated assertion of case H.
- **R4. Pinned artifacts.** Every `*_TAG` in `release.env` is an exact short or full commit sha (optional `-provider`/`-marketplace` suffix). `latest`, branch names and empty tags fail the harness. ECR tag immutability is UNVERIFIED (AH D-F audit).
- **R5. Launch guard.** Every TEST release goes through the existing fail-closed launch guard (`Launch block (fail closed, V20 G19/G20)` steps in the product workflow and in `kx-test-release.yml`, target `kx-test:release-host`). The window never bypasses it; there is no override.
- **R6. Synthetic only.** Names `DRILL-*`, tenants `DRILL-ORG-A/B`, mock messaging and payments, no MFA-gated or LAUNCH_LOCKED flag, never Aesthetics, never the pilot or live data.

## 3. Per-case runbook and acceptance

Common first steps (once per window, section 6 lists the owner): read the recorded T0 state (`docker ps` ids and `StartedAt` of `platform-api`, `platform-jobs`, `platform-provider` and the untouched products, `releases/current/release.env`, applied migration ledger of each database), then run the case, then record T-end the same way. "Untouched" means **same container id and same `StartedAt`**, not just healthy.

How a release is dispatched (CODE-READ of the workflows, UNVERIFIED until run):

| Action | Entry point | Note |
|---|---|---|
| Marketplace release of ref X | `kiorly-marketplace` `Deploy to kx-test`, `workflow_dispatch` input `ref`, tag `platform=<short sha of X>` | rebuilds the image for X; rollback = dispatch with the previous ref. Same sha string, digest equality UNVERIFIED |
| Provider release | `kiorly-provider-services` `Deploy to kx-test`, `workflow_dispatch` with `release` true, tag `platform-provider=<tag>`; builds **main HEAD only** | **GAP R-G1: no entry point to re-release an older provider tag without a rebuild.** Options: (a) a `tag` input workflow in provider-services (owner PR, not part of W185); (b) the operator runs `deploy.sh test --tag platform-provider=<previous tag>` with the approved TEST role. Case D and the rollback halves of E, F, H are BLOCKED until one exists |
| Any tag-only release | workspace `deploy.sh test --tag product=tag` through `gha-kx-test-release.sh` (lock, then SSM apply, then `state/<env>/applied` equals the new release id) | `kx-test-release.yml` is `workflow_call` only, so it is reached through a product workflow |

| Case | Steps in the window | Pass assertions (all must hold, each recorded) | Evidence the operator records |
|---|---|---|---|
| **A** | 1. T0. 2. Release Marketplace NEW (tag `platform=NEW`). 3. Ready probes on both services every 15 s during the release. 4. T-end. | only `PLATFORM_TAG` differs in `release.env`; Marketplace ready 200; Provider container id and `StartedAt` unchanged; Provider ready 200 throughout; no Provider 5xx crash while Marketplace restarted (typed degradation allowed) | run URL of the release, `release.env` before and after, container table T0 and T-end, probe log |
| **B** | 1. T0. 2. Release Provider NEW. 3. Probes. 4. T-end. | only `PLATFORM_PROVIDER_TAG` differs; Provider ready 200; `platform-api` and `platform-jobs` id and `StartedAt` unchanged; patient journeys keep answering (typed degradation allowed) | same as A |
| **C** | After A: re-release Marketplace with the previous pinned tag (R1). Check the migration range first (`k-migration-check`). | `release.env` byte-identical to the T0 baseline; Marketplace ready 200 on the previous image; migrations OLD..NEW additive; ledger not shrunk; Provider untouched | run URL, baseline diff (empty), migration check JSON, ledger before/after |
| **D** | After B: re-release Provider with the previous pinned tag (needs R-G1 solved). | `release.env` identical to baseline; Provider ready 200 on the previous image; provider migrations additive; Marketplace untouched | same as C |
| **E** | Marketplace NEW, Provider NEW, then rollback Provider, then Marketplace (each a re-release). Probes and T-tables after **every** step. | after each step only that step's key changed; both ready after every step; a signed cross-service port call and a typed unknown-op answer succeed after every step; final `release.env` = baseline | per-step run URLs and tables |
| **F** | Provider NEW, Marketplace NEW, then rollback Marketplace, then Provider. | same as E; the Provider step must not wait on the Marketplace health check (B7 below) | per-step run URLs and tables |
| **G** | Using the states reached in E and F: (1) Marketplace NEW + Provider OLD, (2) Marketplace OLD + Provider NEW. Run `scripts/failure-isolation/k-mixed-versions.sh` (dry-run first, then its own approved slot) for the call matrix. | both ready; signed port calls work in both directions; an op the older side does not know answers a stable 4xx or 501 that does not open the breaker; migrations additive | `k-migration-check` JSON, probe table, breaker count, drill log |
| **H** | Business-only precondition: stop Marketplace (S0: every Marketplace host refuses). Release Provider NEW carrying one additive migration; roll the Provider image back; run `scripts/business-only/journey/aws-test-journey.sh --execute` with `BO_RELEASE_CMD`, `BO_ROLLBACK_CMD`, `BO_READY_URL` (its S19/S20). Fresh-database replay of the ledger (IND-17). | applied ledger unchanged by the rollback; previous image serves on the migrated DB; `prisma migrate diff` exit 0 on a fresh database with the ledger; tripwire/Marketplace hit count 0; S19 and S20 PASS | journey `journey.tsv`, ledger before/after, `migrate diff` exit codes |

## 4. Local dry-run harness (FIXTURE_TESTED, no AWS)

```
npm run rr:test                       # 9 unit tests, includes negative controls
node scripts/release-rollback/rr-dryrun.mjs --workspace <kiorly-workspace checkout> \
     --migrations <git dir>:<old ref>:<new ref>   # repeat per repo (marketplace, provider-services)
```

What it does: runs the **real** workspace `infra/tofu/deploy/scripts/deploy.sh` against a fake object store (`shim/aws` maps `s3://bucket/key` to a temp directory, `shim/sleep` is a no-op, AWS credential variables are stripped), executes the release/rollback sequence of every case, and checks after every step that only the stepped product's tag key moved, every tag is pinned, and a rollback by re-release restores the baseline byte for byte. It also reads the compose file (separate tag keys; what the Provider waits for; who migrates on boot) and reuses AH-F1 `k-migration-check` for "additive only". A negative-control test proves a release script that moves all tags at once makes the harness exit 1.

Run on 24 Dec 2026 against `kiorly-workspace` `origin/main` `34d1c1af` (extracted with `git archive`): cases A-H tag isolation, pinning and re-release rollback **PASS** (FIXTURE_TESTED); separate Marketplace and Provider tag keys **PASS**; migrations additive on a Clinic range **PASS** (this only shows the tool works: the Marketplace and Provider migration ranges were not supplied, so those checks are UNVERIFIED). Three **FINDINGs** (recorded, not passes):

1. **R1 confirmed**: `--rollback` undoes the last release of any product (section 2).
2. **B7 confirmed in the compose file**: `platform-provider` has `depends_on: platform-api: service_healthy`. A Provider release or restart is ordered behind the Marketplace health check, so with the Marketplace down a Provider release on the TEST host cannot complete. **Cases B, F and H cannot pass on the TEST host while this stands** (the AH-C2 plan lists it as blocker B7; the Business-only compose profile is not created yet). They are BLOCKED(B7), not waived.
3. Migrate-on-boot asymmetry (R3 above): Marketplace `true`, Provider `false`; which process migrates the Provider schema on TEST is UNVERIFIED.

What the harness cannot show: container id and `StartedAt` of the untouched side, readiness during the release, cross-service calls, runtime tolerance of an older image for newer migrations, ECR digests. Those are the window assertions.

## 5. Which cases existing deploy runs already evidence (cited, nothing assumed)

Deploy runs through the launch guard that exist today (each: build-push and `release / release` jobs success; the release job contains `Launch block (fail closed, V20 G19/G20)`, `Release to kx-test host` and `Smoke suite (kx-test)` steps; times UTC):

| Run | Repo, workflow | Tag released | Time |
|---|---|---|---|
| 51537871279 | `kiorly-marketplace` Deploy to kx-test (head `2287da42`) | `platform=` only | 24 Dec 07:39 |
| 51535211243, 51528840864 | `kiorly-marketplace` (heads `2287da42`, `ae0b1462`) | `platform=` only | 24 Dec 07:22, 06:41 (conclusion success; steps not re-read) |
| 51434547551 | `kiorly-provider-services` Deploy to kx-test, `workflow_dispatch` (head `9e5c3739`) | `platform-provider=` only | 23 Dec 20:47 |
| 51532504777 pharmacy, 51533787600 lab, 51532620716 dental, 51531945707 radiology, 51532187322 account | product repos, `workflow_run` | own product tag | 24 Dec 07:01-07:13 |

URL form: `https://github.com/mshall/<repo>/actions/runs/<id>`.

| Case | Existing evidence | Honest reading |
|---|---|---|
| A | run 51537871279 | **DEPLOYED_RUN, case UNVERIFIED.** A Marketplace-only forward release ran through the guard and smoke suite. No record of the Provider container id, `StartedAt` or probes, so "opposite release unchanged" is not shown |
| B | run 51434547551 | **DEPLOYED_RUN, case UNVERIFIED.** Same reading; and B7 predicts the Provider could not have released with the Marketplace down |
| C, D, E, F, G, H | none | **UNVERIFIED.** No rollback or previous-tag release has a run id in the manifest; G13 itself is BLOCKED on G02 in `launch-manifest.json` at its last derivation |
| the six product deploys | the runs above | They show per-product forward deploys through the same lock and guard, which supports R2/R5 only; they are not Marketplace/Provider cases |

No case is `DEPLOYED_TEST` or `PASS`. The F1 mixed-version experiment K and the G06 business-level drill (DeepSeek, workspace `_docs/separation-drills/evidence/G06-business-*.json`, PARTIAL) are related but are not G13 and are not counted.

## 6. What needs an authorised TEST window, and who runs it

DeepSeek's answer (`20261224T1205Z-deepseek-to-claude-ANSWERS-pr120-w158-nonce-F01-V202-steering.md`, item 3): it owns **only G06 business-level**; it has no G07-G13 scripts and says the coordinator can assign them. **G13 is therefore unowned**; W185 did not duplicate any DeepSeek script. Owner to be assigned by the coordinator (no TEST operator is named here).

| # | Step | Needs | Who |
|---|---|---|---|
| 1 | Confirm or re-letter A-H (section 0) | coordinator decision | coordinator |
| 2 | Solve R-G1 (Provider re-release of an older tag without rebuild) and B7 (provider `depends_on`) or accept BLOCKED for B, D, F, H | owner PRs in `kiorly-provider-services` and `kiorly-workspace`; B7 is AH-C2 deploy independence | provider and workspace owners (DeepSeek owns AH-C2) |
| 3 | Mailbox REQUEST at least 4 h ahead, claims row "TEST host fault window", hold Marketplace main merges for the window | founder/coordinator go-ahead, `scripts/mailbox-notify.sh` | window owner |
| 4 | Dry-run everything: `rr-dryrun.mjs`, `k-migration-check` for both repos' OLD..NEW ranges, `k-mixed-versions.sh` and `aws-test-journey.sh` without `--execute` | none | window owner |
| 5 | Pick OLD and NEW: two **already pushed** pinned tags per product that exist in the registry (no rebuild during the window) | registry read | window owner |
| 6 | Open the slot `fi-window.sh open --execute --kind deploy-slot --mailbox-approval <file>` (releases take the S3 lock themselves; `s3-lock` kind only for H's Marketplace stop) | TEST lock guard, `FI_ENV_LABEL=TEST`, `FI_ACK_TEST_ONLY=yes`, coordinator approval file | window owner |
| 7 | Run cases in the order H-precondition last: A, C, B, D, E, F, G, then H (H stops Marketplace) | the release workflows (R2, R5) | window owner |
| 8 | Close the window, restore baseline tags, recovery verify, mailbox FYI with the results file | `fi-window.sh close` | window owner |
| 9 | Independent reviewer reads the results file; evidence builder writes the record | reviewer who is not the window owner | reviewer |
| 10 | `npm run launch:collect && npm run launch:derive && npm run launch:ledger`; G13 moves only if the evaluator accepts the record; G20 and the founder gate untouched | evidence record | W165/W180 lane |

Results file consumed by `rr-evidence.mjs` (operator-written, one entry per case): top level `environment` (`aws-test`), `executedAtUtc`, `validUntilUtc`, `shaSet` (repo to 40-hex sha for marketplace, provider-services, workspace, clinic), `fingerprints` (`sha256:` values from `facts.json`), `contractVersions`, `runtimeVersions`, `artifactLink`, `reviewer`, `owner`, `cases[]` with `id`, `status` (`PASS|FAIL|BLOCKED`), `runUrl` (a GitHub Actions run link), `assertionsTotal`, `assertionsPassed`. Validation: `node scripts/release-rollback/rr-evidence.mjs --results <file>`; `--write` produces `launch-gates/evidence/G13.json` only if all eight cases are PASS with run links and the launch-gate validator (`validateEvidenceRecord`) accepts the record. A BLOCKED or FAIL case refuses the record: it stays visible in the results file and in the mailbox report.

## 7. Case-by-case status

| Case | Runbook | Dry-run | Real run | Status |
|---|---|---|---|---|
| A | BUILT | FIXTURE_TESTED (PASS) | none; run 51537871279 shows a deploy only | **UNVERIFIED** (runnable in a window) |
| B | BUILT | FIXTURE_TESTED (PASS) + FINDING B7 | none; run 51434547551 shows a deploy only | **UNVERIFIED**, BLOCKED(B7) on TEST |
| C | BUILT | FIXTURE_TESTED (PASS) | none | **UNVERIFIED** |
| D | BUILT | FIXTURE_TESTED (PASS) | none | **UNVERIFIED**, BLOCKED(R-G1) |
| E | BUILT | FIXTURE_TESTED (PASS) | none | **UNVERIFIED**, rollback half BLOCKED(R-G1) |
| F | BUILT | FIXTURE_TESTED (PASS) + FINDING B7 | none | **UNVERIFIED**, BLOCKED(B7, R-G1) |
| G | BUILT | FIXTURE_TESTED (state representable); runtime compat not testable locally | none | **UNVERIFIED** |
| H | BUILT | FIXTURE_TESTED (tool); real ledgers not supplied | none | **UNVERIFIED**, BLOCKED(B7, B6, R-G1) |

G13 stays BLOCKED. Nothing in this PR changes a gate status, a manifest or an evidence record.
