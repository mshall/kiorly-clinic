# Independent release and rollback matrix A-H on AWS TEST: runbook, dry-run harness, status (V20.2 section 14)

Built by W185 (PR 537), **re-lettered to the founder's original V20.2 section 14 case list by W195 (founder decision D-P, 24 Dec 2026)**. Prepared 24 Dec 2026. **Nothing here was deployed. AWS TEST was not contacted.** Public repo: no hosts, account ids, IPs or secrets; the TEST window steps are written so the operator supplies those from the environment.

Evidence labels used: **BUILT** (code exists), **FIXTURE_TESTED** (run locally against a fake object store, no AWS), **CODE-READ**, **DEPLOYED_RUN** (a real workflow run id exists for a deploy; it proves the deploy ran, NOT that the case passed), **UNVERIFIED**. `DEPLOYED_TEST` is never used for a case: a case needs a REAL_TEST record (section 6).

## 0. Where the cases A-H come from

**Confirmed by the founder, D-P, 24 Dec 2026.** The founder sent the original V20.2 section 14 case list (recorded in `_docs/architecture-hardening/FOUNDER_PENDING_DECISIONS.md`, D-P). W185 had to derive its lettering from G13, `DIRECTIVE_2026-12-23.md` section 11, AH-C2 IND-16/IND-17 and AH-F1 experiment K because the text was not in the repo; A to D already matched, E to H differed and are now re-lettered. `scripts/release-rollback/case-matrix.json` is the single source for this document, the harness and the evidence builder; a test fails if a letter drifts from the founder text, if the file claims the lettering is unconfirmed, or if a W185 extra is dropped.

**Every scenario must verify seven points** (explicit fields `verification.*` in the data file, and explicit fields `verification.*` in the operator's results file, which `rr-evidence.mjs` requires):

1. `artifactIdentity`: the artifact that runs is the one released (pinned tag, digest, shared-package versions).
2. `oppositeServiceUnchanged`: the other service keeps container id, StartedAt, tag and ready 200 (where applicable; only case G declares it not applicable, with a stated reason).
3. `supportedCompatibility`: every supported version pair works.
4. `criticalJourneys`: the critical business journeys pass.
5. `dataIntegrity`: no data loss, ledger never shrinks, no down-migration.
6. `recoveryDuration`: measured seconds to ready plus smoke (a number; no budget is claimed until the founder sets one).
7. `noDeploymentCoupling`: no unexpected coupling to the other side's deploy.

## 1. The eight founder cases, and the W185 extras

| | Founder case (V20.2 s14) | Released | Rolled back | Other side | Depends on (see blocker table) |
|---|---|---|---|---|---|
| **A** | Upgrade Marketplace while Provider Services remains unchanged | Marketplace (`PLATFORM_TAG`) | none | Provider untouched | none |
| **B** | Upgrade Provider Services while Marketplace remains unchanged | Provider (`PLATFORM_PROVIDER_TAG`) | none | Marketplace untouched | B7 (fix merged) |
| **C** | Rollback Marketplace without rolling back Provider Services | Marketplace NEW then OLD | Marketplace | Provider untouched | none |
| **D** | Rollback Provider Services without rolling back Marketplace | Provider NEW then OLD | Provider | Marketplace untouched | R-G1, B7 (fixes merged) |
| **E** | Upgrade shared packages in one consumer while another remains on a supported previous version | Marketplace image with upgraded shared packages | none | Provider stays on previous shared-package versions and image | none (reverse direction in E-x1: B7, fix merged) |
| **F** | Upgrade a Business product while Marketplace is unavailable | one Business product (pharmacy-api representative) | none | Marketplace stopped for the whole case | S0-STOP (hold merged), **SMOKE-S0** (merged), **S0-JOURNEY** (merged); none run on TEST |
| **G** | Release a backward-compatible database change and verify older supported application versions | each service NEW with its additive migration, then previous image on the migrated DB | image only, DB never migrated down | per step as A to D (point 2 not applicable) | R-G1, B7 (fixes merged), **B6** (open), **R3-MIGRATION-OWNER** (decided, not implemented) |
| **H** | Recover from a failed deployment without customer data loss | a failing release, one service at a time | the failed service, by re-release of the previous pinned tag | the other service untouched | R-G1, B7 (fixes merged) |

W185's checks are **kept as named EXTRA checks** under the founder case they belong to (each is run in the same window and recorded in the results file under `extras[]`; `rr-evidence.mjs` refuses a record without them):

| Extra | Parent | What it checks (W185 original) | Blocked by |
|---|---|---|---|
| **A-x1** | A | both release orders, order 1: Marketplace then Provider, rolled back in reverse | R-G1 |
| **B-x1** | B | both release orders, order 2: Provider then Marketplace, rolled back in reverse | B7, R-G1 |
| **E-x1** | E | N-1 compatibility, mixed versions both ways (current Marketplace with previous Provider, previous Marketplace with current Provider) | B7 |
| **H-x1** | H | rollback after an additive schema change with Marketplace stopped (IND-16, IND-17), Business without Marketplace, `aws-test-journey.sh` S19/S20 | B7, R-G1, S0-STOP, SMOKE-S0, S0-JOURNEY, R3 (fixes merged, never run on TEST); **B6 (open)** |

"Marketplace" = service role `marketplace` of the platform image (compose `platform-api`, `platform-jobs`). "Provider" = `platform-provider` (role `provider`, same image repository, **own tag key**). "Business product" = a Kiorly Business product image with its own tag key (`PHARMACY_API_TAG` as representative; Clinic, Lab, Radiology, Dental, Passport use the same `deploy.sh --tag` path). All CODE-READ in `kiorly-workspace` `infra/tofu/deploy/compose/docker-compose.yml`.

### Blocker status (W195 follow-up, 24 Dec 2026; merge SHAs verified read-only with `gh`; W189 owns the fixes and the open items)

**A merged fix is not a verified case.** Every case stays **UNVERIFIED** and G13 stays **BLOCKED**: a case becomes verified only by a real TEST window result. The state text lives in `case-matrix.json` `blockers.*` (status `FIX_MERGED_UNVERIFIED_ON_TEST`, `DECIDED_NOT_IMPLEMENTED` or `OPEN`; a test refuses any other status).

| Blocker | Meaning | State | Cases that depend on it |
|---|---|---|---|
| **B7** | `platform-provider` `depends_on: platform-api: service_healthy` in the TEST compose | **FIX MERGED, unverified on TEST**: workspace #561 merged `d6748160` (platform-provider no longer depends_on platform-api). The dry-run compose check now **PASSES** against workspace main `2080f55d` (FIXTURE_TESTED) | B, D, G, H, extras B-x1, E-x1, H-x1 (the "no unexpected deployment coupling" point) |
| **R-G1** | no entry point re-releases an older provider tag without a rebuild | **FIX MERGED, unverified on TEST**: provider-services #110 merged `97a36205` (`image_tag` input on Deploy to kx-test; guard unchanged) | D, G, H, extras A-x1, B-x1, H-x1 (every provider rollback) |
| **S0-STOP** | no agreed way to stop Marketplace on TEST for a whole case | **FIX MERGED, FIXTURE_TESTED only, never run on TEST**: workspace #562 merged `2080f55d` (`deploy.sh test --hold marketplace` / `--unhold`, workflow `kx-test-marketplace-hold.yml`, doc `infra/tofu/docs/MARKETPLACE_HOLD_S0.md`) | F, extra H-x1 |
| **SMOKE-S0** | the shared smoke suite (`scripts/kx-test-smoke.mjs`) probes Marketplace hosts, so a Business release with Marketplace held cannot rely on it | **FIX MERGED, UNVERIFIED ON TEST**: workspace #563 `684958ef` (`EXPECTED_DOWN` mode driven by the applied release.env hold key; FIXTURE_TESTED; callers pick it up on their next pin bump of `kx-test-release.yml`) | F, extra H-x1 |
| **S0-JOURNEY** | Business-only journey step S0 needs every Marketplace host to refuse the connection; on TEST the edge still answers a 5xx | **FIX MERGED, UNVERIFIED ON TEST**: Clinic #544 `65d3b29a` (S0 accepts refusal, or an edge 5xx only while the hold is recorded; FIXTURE_TESTED) | F, extra H-x1 |
| **R3-MIGRATION-OWNER** | the Provider image never runs `prisma migrate deploy`; Provider tables arrive only through the Marketplace's migration copies | **STEP MERGED, UNVERIFIED ON TEST**: the coordinator decided the Provider owns its own migrations and ledger; provider-services #113 `64653664` is the guarded step (dry-run default, additive-only; it SKIPS on today's shared database, so an independent apply still needs B6) | G, extra H-x1 |
| **B6** | TEST provider runs on the shared platform database; the ledger split is not the applied one | **OPEN, PARTIAL**: the release ledger (per-service record of migrations and image pins, snapshot and ledger-never-shrinks compare) is merged as provider-services #124 `1b89f4f9` (W263; FIXTURE_TESTED on Postgres 18 incl. the database halves of G and H, never run on TEST); the database itself is not split (the TEST Provider shares the platform database), that stays AH-C2 | G, extra H-x1 (IND-17 on the real ledger) |

For case F the compose file shows `pharmacy-api` depends only on `postgres` (the dry-run reports PASS for that), so B7 does not block F; F depends on the Marketplace hold (S0-STOP, merged, never run on TEST), the smoke suite and journey handling (SMOKE-S0 `684958ef`, S0-JOURNEY `65d3b29a`, both merged, never run on TEST). The clamd smoke is skipped during a hold (SKIPPED, UNVERIFIED). `blockers.*` in `case-matrix.json` cite the merged SHAs (W262, 24 Dec 2026); only B6 is still open.

## 2. Rules that apply to every case (found while reading the release path, CODE-READ)

- **R1. Rollback is a re-release of the previous pinned tag, never `deploy.sh --rollback`.** `deploy.sh test --rollback` promotes `releases/previous` to `releases/current`, i.e. it undoes the **last release of any product**. FIXTURE_TESTED here: after a provider release followed by a pharmacy release, `--rollback` reverts pharmacy and keeps the provider NEW (harness finding, section 4). The host-side `kx-deploy --rollback` does the same. A per-service rollback is `deploy.sh test --tag <product>=<previous tag>`, which carries every other key over from `releases/current` (FIXTURE_TESTED, cases A-H).
- **R2. One release at a time.** `gha-kx-test-release.sh` takes the create-only S3 lock `locks/gha-deploy.lock`; the window must not overlap another agent's deploy. Marketplace `Deploy to kx-test` runs automatically after every green main CI (`workflow_run`), so during a window the coordinator must hold Marketplace main merges (mechanism UNVERIFIED) or the window queues behind them.
- **R3. No schema down-migration, ever.** Migrations between OLD and NEW must pass `k-migration-check` (additive only). The Marketplace image runs `PRISMA_MIGRATE_ON_BOOT=true`, so a rolled-back older image boots against a ledger that already holds newer migrations: whether the older boot-migrate tolerates that is UNVERIFIED and is a stated assertion of case G.
- **R4. Pinned artifacts.** Every `*_TAG` in `release.env` is an exact short or full commit sha (optional `-provider`/`-marketplace` suffix). `latest`, branch names and empty tags fail the harness. ECR tag immutability is UNVERIFIED (AH D-F audit).
- **R5. Launch guard.** Every TEST release goes through the existing fail-closed launch guard (`Launch block (fail closed, V20 G19/G20)` steps in the product workflow and in `kx-test-release.yml`, target `kx-test:release-host`). The window never bypasses it; there is no override.
- **R6. Synthetic only.** Names `DRILL-*`, tenants `DRILL-ORG-A/B`, mock messaging and payments, no MFA-gated or LAUNCH_LOCKED flag, never Aesthetics, never the pilot or live data.

## 3. Per-case runbook and acceptance

Common first steps (once per window, section 6 lists the owner): read the recorded T0 state (`docker ps` ids and `StartedAt` of `platform-api`, `platform-jobs`, `platform-provider` and the untouched products, `releases/current/release.env`, applied migration ledger of each database), then run the case, then record T-end the same way. "Untouched" means **same container id and same `StartedAt`**, not just healthy.

How a release is dispatched (CODE-READ of the workflows, UNVERIFIED until run):

| Action | Entry point | Note |
|---|---|---|
| Marketplace release of ref X | `kiorly-marketplace` `Deploy to kx-test`, `workflow_dispatch` input `ref`, tag `platform=<short sha of X>` | rebuilds the image for X; rollback = dispatch with the previous ref. Same sha string, digest equality UNVERIFIED |
| Provider release | `kiorly-provider-services` `Deploy to kx-test`, `workflow_dispatch` with `release` true, tag `platform-provider=<tag>`; builds **main HEAD only** | **Gap R-G1 closed in code**: provider-services #110 (merged `97a36205`) adds an `image_tag` input that re-releases an existing pinned tag without a rebuild; never run on TEST, so case D and every provider rollback half (G, H, extras A-x1, B-x1, H-x1) stay UNVERIFIED until a window shows it. Fallback: the operator runs `deploy.sh test --tag platform-provider=<previous tag>` with the approved TEST role |
| Any tag-only release | workspace `deploy.sh test --tag product=tag` through `gha-kx-test-release.sh` (lock, then SSM apply, then `state/<env>/applied` equals the new release id) | `kx-test-release.yml` is `workflow_call` only, so it is reached through a product workflow |

Every row below also records the seven verification points of section 0 (`verification.*` in the results file) and the W185 extras of section 1 for that case.

| Case | Steps in the window | Pass assertions (all must hold, each recorded) | Evidence the operator records |
|---|---|---|---|
| **A** | 1. T0. 2. Release Marketplace NEW (tag `platform=NEW`). 3. Ready probes on both services every 15 s during the release. 4. T-end. Then extra A-x1 (Marketplace then Provider, rolled back in reverse). | only `PLATFORM_TAG` differs in `release.env`; Marketplace ready 200; Provider container id and `StartedAt` unchanged; Provider ready 200 throughout; no Provider 5xx crash while Marketplace restarted (typed degradation allowed) | run URL of the release, `release.env` before and after, container table T0 and T-end, probe log |
| **B** | 1. T0. 2. Release Provider NEW. 3. Probes. 4. T-end. Then extra B-x1 (Provider then Marketplace, rolled back in reverse). | only `PLATFORM_PROVIDER_TAG` differs; Provider ready 200; `platform-api` and `platform-jobs` id and `StartedAt` unchanged; patient journeys keep answering (typed degradation allowed); the provider release did not wait on Marketplace health (B7) | same as A |
| **C** | After A: re-release Marketplace with the previous pinned tag (R1). Check the migration range first (`k-migration-check`). | `release.env` byte-identical to the T0 baseline; Marketplace ready 200 on the previous image; migrations OLD..NEW additive; ledger not shrunk; Provider untouched | run URL, baseline diff (empty), migration check JSON, ledger before/after |
| **D** | After B: re-release Provider with the previous pinned tag (needs R-G1 solved). | `release.env` identical to baseline; Provider ready 200 on the previous image; provider migrations additive; Marketplace untouched; no rebuild | same as C |
| **E** | Release the Marketplace image built with the upgraded shared packages (contracts, backend components, UI components) while Provider stays on its supported previous pins. Read the resolved shared-package versions from both images. Then extra E-x1: both mixed directions with `scripts/failure-isolation/k-mixed-versions.sh` (dry-run first, then its own approved slot). | only the upgraded consumer's key changed; both pins inside the supported range; both ready; signed port calls work; an op the older consumer does not know answers a stable 4xx or 501 that does not open the breaker; the other consumer's lockfile and pins unchanged | run URL, shared-package versions per image, probe table, breaker count, drill log |
| **F** | Precondition: stop Marketplace (S0: every Marketplace host refuses; Marketplace tripwire armed). Release one Business product NEW (`deploy.sh --tag pharmacy-api=NEW` path through the product workflow). Run `scripts/business-only/journey/aws-test-journey.sh --execute`. | only the Business tag key changed; Business ready 200 and smoke pass with Marketplace stopped; Marketplace hit count 0; other Business containers unchanged; Marketplace was not started by the release | run URL, journey `journey.tsv`, tripwire count, container table |
| **G** | Release an additive migration with each service (k-migration-check on the OLD..NEW ranges of marketplace and provider-services first), then run the previous supported image of each service on the migrated database. Fresh-database replay of the ledger (IND-17). | additive only; previous image of each service boots and serves on the migrated DB; ledger identical after the older image ran (including the older Marketplace migrate-on-boot, R3); `prisma migrate diff` exit 0 on a fresh DB with the ledger | `k-migration-check` JSON, ledger before/after, `migrate diff` exit codes, probe table |
| **H** | Inject a failing release (a NEW image whose readiness never turns 200, from a DRILL branch) one service at a time; detect it; recover by re-releasing the previous pinned tag. DRILL data written before the failure is checksummed before and after. Then extra H-x1 (Marketplace stopped, additive migration, rollback, `aws-test-journey.sh` S19/S20 with `BO_RELEASE_CMD`, `BO_ROLLBACK_CMD`, `BO_READY_URL`). | failure detected, never promoted healthy; recovery is a re-release, not a repair; `release.env` equals the baseline; DRILL checksums and ledger unchanged; the other service keeps id and `StartedAt` | run URLs of failure and recovery, checksums before/after, ledger, recovery seconds |

## 4. Local dry-run harness (FIXTURE_TESTED, no AWS)

```
npm run rr:test                       # 13 unit tests, includes negative controls
node scripts/release-rollback/rr-dryrun.mjs --workspace <kiorly-workspace checkout> \
     --migrations <git dir>:<old ref>:<new ref>   # repeat per repo (marketplace, provider-services)
```

What it does: runs the **real** workspace `infra/tofu/deploy/scripts/deploy.sh` against a fake object store (`shim/aws` maps `s3://bucket/key` to a temp directory, `shim/sleep` is a no-op, AWS credential variables are stripped), executes the release/rollback sequence of every case, and checks after every step that only the stepped product's tag key moved, every tag is pinned, and a rollback by re-release restores the baseline byte for byte. It also reads the compose file (separate tag keys; what the Provider waits for; who migrates on boot) and reuses AH-F1 `k-migration-check` for "additive only". A negative-control test proves a release script that moves all tags at once makes the harness exit 1.

Re-run by W195 on 24 Dec 2026 (first run workspace `fb0cb013`; follow-up run against workspace main `2080f55d`, extracted with `git archive`, local fake store): the eight founder cases and the four W185 extras A-x1, B-x1, E-x1, H-x1 pass tag isolation, pinning and carry-over or re-release rollback; separate Marketplace and Provider tag keys **PASS**; `pharmacy-api` has no Marketplace `depends_on` **PASS** (CODE-READ, case F); **the B7 compose check now PASSES** (`platform-provider` no longer waits for `platform-api`); the migration range check was **SKIPPED** (no ranges supplied, UNVERIFIED). Follow-up totals: **16 PASS, 11 FINDING, 1 SKIPPED** (FIXTURE_TESTED; the first run before #561 was 15 PASS, 12 FINDING, 1 SKIPPED). Recorded **FINDINGs** (not passes):

1. **R1 confirmed**: `--rollback` undoes the last release of any product (section 2); relevant to C, D, H.
2. **B7 was confirmed in the compose file at `fb0cb013`** and is fixed on workspace main by #561 (`d6748160`); the dry-run check flips by itself. Still UNVERIFIED on TEST: "no unexpected deployment coupling" for B, D, G, H and the extras needs a window result.
3. Migrate-on-boot asymmetry (R3 above): Marketplace `true`, Provider `false`. Coordinator decision: the Provider owns its own migrations and ledger; the guarded step is merged (provider-services #113 `64653664`) but never run on TEST and skips on the shared database, so which process migrates the Provider schema on TEST stays UNVERIFIED (cases G, H-x1).
4. Per-case "depends on blockers / merged fixes" lines come from the `blockers` registry in `case-matrix.json` (section 1), with the state recorded by W195 on 24 Dec 2026.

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
| C, D, E, F, G, H and the four extras | none | **UNVERIFIED.** No rollback or previous-tag release has a run id in the manifest; G13 itself is BLOCKED on G02 in `launch-manifest.json` at its last derivation |
| the six product deploys | the runs above | They show per-product forward deploys through the same lock and guard, which supports R2/R5 only; they are not Marketplace/Provider cases |

No case is `DEPLOYED_TEST` or `PASS`. The F1 mixed-version experiment K and the G06 business-level drill (DeepSeek, workspace `_docs/separation-drills/evidence/G06-business-*.json`, PARTIAL) are related but are not G13 and are not counted.

## 6. What needs an authorised TEST window, and who runs it

DeepSeek's answer (`20261224T1205Z-deepseek-to-claude-ANSWERS-pr120-w158-nonce-F01-V202-steering.md`, item 3): it owns **only G06 business-level**; it has no G07-G13 scripts and says the coordinator can assign them. **G13 is therefore unowned**; W185 did not duplicate any DeepSeek script. Owner to be assigned by the coordinator (no TEST operator is named here).

| # | Step | Needs | Who |
|---|---|---|---|
| 1 | A-H lettering: **done**, confirmed by the founder (D-P, 24 Dec 2026) and applied by W195 | none | done |
| 2 | R-G1, B7 and S0-STOP fixes are merged (provider-services #110 `97a36205`, workspace #561 `d6748160`, workspace #562 `2080f55d`); also merged (W189, 25 Dec): SMOKE-S0 (workspace #563 `684958ef`), S0-JOURNEY (Clinic #544 `65d3b29a`), R3 guarded migration step (provider-services #113 `64653664`); B6 release ledger merged too (provider-services #124 `1b89f4f9`, W263; never run on TEST); still open: the AH-C2 database split (B6 stays OPEN until the split and a window). F and H-x1 still need a TEST window for those merged fixes; G and H-x1 need B6 for an independent Provider apply | owner PRs in `kiorly-provider-services` and `kiorly-workspace`; B7 is AH-C2 deploy independence | provider and workspace owners (DeepSeek owns AH-C2) |
| 3 | Mailbox REQUEST at least 4 h ahead, claims row "TEST host fault window", hold Marketplace main merges for the window | founder/coordinator go-ahead, `scripts/mailbox-notify.sh` | window owner |
| 4 | Dry-run everything: `rr-dryrun.mjs`, `k-migration-check` for both repos' OLD..NEW ranges, `k-mixed-versions.sh` and `aws-test-journey.sh` without `--execute` | none | window owner |
| 5 | Pick OLD and NEW: two **already pushed** pinned tags per product that exist in the registry (no rebuild during the window) | registry read | window owner |
| 6 | Open the slot `fi-window.sh open --execute --kind deploy-slot --mailbox-approval <file>` (releases take the S3 lock themselves; `s3-lock` kind only for the Marketplace stop of F and H-x1) | TEST lock guard, `FI_ENV_LABEL=TEST`, `FI_ACK_TEST_ONLY=yes`, coordinator approval file | window owner |
| 7 | Run cases in this order, Marketplace-stopped cases last: A (+A-x1), C, B (+B-x1), D, E (+E-x1), G, H, then F and H-x1 (these stop Marketplace) | the release workflows (R2, R5) | window owner |
| 8 | Close the window, restore baseline tags, recovery verify, mailbox FYI with the results file | `fi-window.sh close` | window owner |
| 9 | Independent reviewer reads the results file; evidence builder writes the record | reviewer who is not the window owner | reviewer |
| 10 | `npm run launch:collect && npm run launch:derive && npm run launch:ledger`; G13 moves only if the evaluator accepts the record; G20 and the founder gate untouched | evidence record | W165/W180 lane |

Results file consumed by `rr-evidence.mjs` (operator-written, one entry per case): top level `environment` (`aws-test`), `executedAtUtc`, `validUntilUtc`, `shaSet` (repo to 40-hex sha for marketplace, provider-services, workspace, clinic), `fingerprints` (`sha256:` values from `facts.json`), `contractVersions`, `runtimeVersions`, `artifactLink`, `reviewer`, `owner`, `cases[]` with `id`, `status` (`PASS|FAIL|BLOCKED`), `runUrl` (a GitHub Actions run link), `assertionsTotal`, `assertionsPassed` and **`verification`**: an object with the seven keys `artifactIdentity`, `oppositeServiceUnchanged`, `supportedCompatibility`, `criticalJourneys`, `dataIntegrity`, `recoveryDuration`, `noDeploymentCoupling`, each `{ status: PASS|FAIL, evidence: <text of at least 10 characters> }` (`oppositeServiceUnchanged` may be `NOT_APPLICABLE` only where the matrix says so, today case G; `recoveryDuration` also needs `seconds`, a measured number); plus `extras[]` with the same `id`, `status`, `runUrl`, `assertionsTotal`, `assertionsPassed` for A-x1, B-x1, E-x1, H-x1. Validation: `node scripts/release-rollback/rr-evidence.mjs --results <file>`; `--write` produces `launch-gates/evidence/G13.json` only if all eight cases and all four extras are PASS with run links, all seven verification points are recorded with evidence, and the launch-gate validator (`validateEvidenceRecord`) accepts the record. A BLOCKED or FAIL case refuses the record: it stays visible in the results file and in the mailbox report.

## 7. Case-by-case status

| Case | Runbook | Dry-run | Real run | Status |
|---|---|---|---|---|
| A | BUILT | FIXTURE_TESTED (PASS) | none; run 51537871279 shows a deploy only | **UNVERIFIED** (runnable in a window) |
| B | BUILT | FIXTURE_TESTED (PASS); B7 compose check PASS on workspace `2080f55d` | none; run 51434547551 shows a deploy only | **UNVERIFIED**; B7 fix merged, not verified on TEST |
| C | BUILT | FIXTURE_TESTED (PASS) | none | **UNVERIFIED** (runnable in a window) |
| D | BUILT | FIXTURE_TESTED (PASS); B7 compose check PASS | none | **UNVERIFIED**; R-G1 and B7 fixes merged, not verified on TEST |
| E | BUILT | FIXTURE_TESTED (PASS); shared-package pins read in the window | none | **UNVERIFIED** (runnable); extra E-x1 depends on the B7 fix (merged, unverified on TEST) |
| F | BUILT | FIXTURE_TESTED (PASS); `pharmacy-api` has no Marketplace `depends_on` (CODE-READ) | none | **UNVERIFIED**; S0-STOP hold merged (`2080f55d`), SMOKE-S0 (`684958ef`) and S0-JOURNEY (`65d3b29a`) merged; none run on TEST |
| G | BUILT | FIXTURE_TESTED (state representable); runtime compat not testable locally; migration ranges not supplied | none | **UNVERIFIED**; R-G1 and B7 fixes merged, not verified on TEST; B6 open (release ledger `1b89f4f9` merged, database not split); R3 migration owner decided, not implemented |
| H | BUILT | FIXTURE_TESTED (recovery path by re-release); failure injection not simulable locally | none | **UNVERIFIED**; R-G1 and B7 fixes merged, not verified on TEST; extra H-x1 also depends on B6 (open; release ledger `1b89f4f9` merged, database not split), S0-STOP, SMOKE-S0, S0-JOURNEY, R3 (merged, never run on TEST) |

Extras A-x1, B-x1, E-x1, H-x1 are FIXTURE_TESTED for tag isolation and UNVERIFIED for everything runtime. A merged fix does not verify a case: only a real TEST window result does.

G13 stays BLOCKED. Nothing in this PR changes a gate status, a manifest or an evidence record.

## 9. Rehearsal preparation by W263 (26 Dec 2026): executable plan, B6 ledger, local results

Nothing was run on TEST. The window plan is `TEST_REHEARSAL_PLAN_A-H.md` (generated; `npm run rr:plan:check` fails on drift), data in `scripts/release-rollback/window-plan.mjs`, executor `scripts/release-rollback/rr-window.mjs` (dry-run by default, resumable, idempotent, coordinator-grant gate), window helpers in `scripts/release-rollback/window/` (`host-state.sh`, `ledger.sh`, `probe.mjs`, `verify.mjs`). Tests: `npm run rr:test` (27 tests).

Local results (FIXTURE_TESTED, 26 Dec 2026):
- `rr-dryrun.mjs` against workspace main `703ee67e` (git archive, fake object store): **16 PASS, 11 FINDING, 1 SKIPPED**, same totals as W195's run; the migration range check runs only with `--migrations` (a Provider range check on provider-services `9d023ea..137478c` returned additive).
- `rr-window.mjs --local` ran W.1 and W.2 and a second run skipped both (idempotent).
- B6: provider-services #124 `1b89f4f9` (`release-ledger.mjs`, design `docs/B6_RELEASE_LEDGER.md`): 17 tests on a private Postgres 18 container, including the emulated database halves of cases G and H.
- Harness defect found and fixed: `PINNED_TAG` rejected the real TEST Provider tag form `<sha>-provider-svc`, so a real Provider release would have been flagged as unpinned.

Which cases can be emulated locally: the database and tag-isolation halves of A, B, C, D, G, H and the ledger logic (`PARTIAL`); everything about E, F and H-x1 and the runtime halves of all cases (container ids and StartedAt, readiness during a release, older-image boot on the real ledger, failure injection, journeys, recovery seconds) can only be proven in a TEST window.
