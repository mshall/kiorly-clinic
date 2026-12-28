# Full independence proof status (W567, 26 Dec 2026)

Status: **DOCS ONLY.** Nothing was deployed, applied, flagged or changed on TEST or LIVE by this task. TEST was not contacted (W561, W563, W565 and W566 hold TEST windows). LIVE untouched. Synthetic data only; no hosts, account ids, secrets or private findings in this file.
Labels: MEASURED (run by W567 or recorded with a run id), FIXTURE_TESTED (local or CI fixture), CODE-READ (file or PR read on `origin/main`), UNVERIFIED (not observed). Nothing here is VERIFIED (no independent review). Approval is not completion; TEST and LIVE are separate statuses and LIVE has none.
Sources: `scripts/business-only/journey/steps.json` (the 20 steps of directive V20.2 section 9; the section text itself is not in any repo, so the requirement column quotes `steps.json`), `_docs/separation/BUSINESS_STANDALONE_TEST_WINDOW_W529_2026-12-25.md` (including the W535 update), `_docs/runbooks/BUSINESS_ONLY_TEST_WINDOW.md`, `_docs/release-rollback/TEST_WINDOW_CHECKLIST.md`, `_docs/separation/AH_C2_TEST_DATABASE_SPLIT_PLAN_2026-12-25.md` sections 10 and 15 to 18, `AH-C2-W267-CRITERIA-TRIAGE-2026-12-25.md`, `_docs/governance/FOUNDER_DECISION_RESOLUTION_2026-12-26.md`, `R3_PRISMA_COMPATIBILITY_MATRIX_2026-12-25.md`, `_docs/runbooks/PRISMA_8_ROLLOUT_PLAN.md`.

## 0. Verdict

| Measure | Value |
|---|---|
| Steps with a PASS on TEST Demo (non-narrower, 25 Dec Demo stack evidence) | **14 of 20**: S01 (Demo plus local; S01 alone also covered local), S02, S03, S05, S06, S07, S08, S09, S12, S13, S14, S15, S17, S18. S16 is NOT counted here (S16T is a complement, not a replacement, per coordinator decision recorded at section 8.2 and `10.1` line on S16). |
| Steps with a PASS on TEST that is narrower than the requirement | **2 of 20**: S19, S20 (25 Dec Provider Sites runs in repo `mshall/kiorly-provider-sites`: `51780890590` on `ad5d572a` and `51784054288` on `3cb372dc`; both GitHub workflow runs concluded `failure` at `release / release` while static-host smoke rows failed — see section 11 for exact check-job output — so these are step-level narrower evidence only, not Clinic API release/rollback proof) |
| Steps PARTIAL (TEST Demo) | **2 of 20**: S04 (applicant PENDING; review decision not run), S16 (seeded org subscription unpriced by design; coordinator decision L183: seeded-org verdict stands; S16T re-run on Demo FAILed in W568 until PR 702 image is deployed) |
| Steps BLOCKED on a founder or human privileged auth (labelled BLOCKED / BLOCKED-HUMAN) | **2 of 20**: S10, S11 |
| Mutually exclusive partition check (TEST Demo non-narrower / narrower / PARTIAL / BLOCKED) | **14 + 2 + 2 + 2 = 20** — 20 distinct steps, zero double-counting (corrects the old `15 / 2 / 2 / 2` buckets that summed to 21 by counting S16 in two buckets) |
| Steps passing in ONE complete run on the Business-only target configuration | 0 of 20 (not run; window W-3 not granted; Marketplace not held in W568 run) |
| LOCAL / CI journey evidence (separate from TEST Demo; never counted as TEST closure) | 18 LOCAL-kind steps (`kind == "LOCAL"` in `steps.json`, measured count 18; S10 and S11 are the 2 `NOT_LOCAL` steps) plus S16T FIXTURE_TESTED green on exact main commit `5d0c8718e491d429c53e1a099ca0c5dc569d9263` in `Business-only journey` run `51929295062` (`workflow_dispatch`, conclusion `success`, verified via `gh run view 51929295062 --repo mshall/kiorly-clinic`); earlier PR-head run `51788780793` (`success` on head `68431006f8b70d1d5604eb7fa949cfec4244923f`) |
| Founder authentications vs pre-founder engineering prerequisites | **3 founder authentications** inside FOUNDER-MFA-SESSION-1 (S04 review, S10 `tofu apply`, S11 launch-locked flag approval). **Two engineering prerequisites must exist BEFORE the founder click** (not previously listed in §2.1/§2.3): (a) a provisioned Demo-only platform reviewer identity with a founder-set password and MFA enrolment because Demo is password-only and has no known platform-admin credential (§8.5); (b) an additive TEST-only db-seed action to issue the DIRECT_SITE client credential via `DirectSiteClientService.create` (no HTTP route exists today, `10.2` S11 table) |
| AH-C2 criteria MET | **0 of 15** overall: criteria 1 to 14 are **0 of 14 MET** (C3) and criterion 15 is **PENDING** (C4, signature path). State cells carrying a PARTIAL annotation in §6: **11** rows (1, 2, 3, 4, 6, 7, 8, 11, 12, 13, 14 — earlier §0 list omitted 4 and 14) |
| LIVE separation evidence (separate status) | **None (0 steps proven on LIVE)**; C8 NOT STARTED. TEST Demo and local fixture results are never LIVE evidence |
| R3 Prisma CLI rename | prerequisites pass; **not started**: workstation load gate fails (section 5); R3 does not block C1 to C8 (L130) |

LOCAL (all 18 LOCAL-kind steps, private PostgreSQL, Marketplace absent) is FIXTURE_TESTED in CI: workflow `Business-only journey` run `51788780793` `success` on PR head `68431006f8b70d1d5604eb7fa949cfec4244923f` (`pull_request`, verified via `gh run view`) and main dispatch run `51929295062` `success` on main commit `5d0c8718e491d429c53e1a099ca0c5dc569d9263` (verified ancestor of `origin/main`). It is path-triggered, NOT in `ci-required`, and is not run on `[skip ci]` main pushes. Path coverage of `apps/api/**` is audited in `_docs/separation/BUSINESS_ONLY_JOURNEY_TRIGGER_AUDIT_2026-12-27.md` (W592-K2, PR 716).

## 1. S01 to S20

"Remaining blocker" is what stops the step from counting in the closure run (section 4). "Founder" is yes only when the founder is the sole possible actor.

| Step | Requirement (`steps.json`) | Status | Evidence | Remaining blocker | Founder |
|---|---|---|---|---|---|
| S01 | Start from an empty environment with the Marketplace absent | PASS (TEST Demo, local) | local `run.mjs` CI run `51788780793`; TEST phase A (W529, 25 Dec), Marketplace held (hold run `51780170618`) | closure run must use the Business-only manifest (the TEST Clinic manifest still carries Marketplace env keys; `kx-test.business-only.json` exists, never applied: a deploy) | no |
| S02 | Authenticate a Business provider | PASS | same as S01 | none beyond the closure run | no |
| S03 | Register a provider | PASS | same (seed path creates the clinician VERIFIED) | none beyond the closure run | no |
| S04 | Verify documents with synthetic fixtures | **PARTIAL** | local FIXTURE_TESTED: upload (bad kind 400, two documents 201), submit PENDING, provider 403 on the review queue, local reviewer approves, provider VERIFIED (`run.mjs`). TEST Demo: applicant uploaded and submitted, PENDING (W529); national-id 201 after the W535 fix (PR 678, run `51796405450`) | two prerequisites before the founder click: (1) provision a Demo-only platform reviewer with founder-set credential and MFA enrolment (no known Demo platform-admin credential exists, section 8.5), then (2) the founder review decision with step-up MFA in the Demo queue | **yes** (section 2.1, prerequisites in 8.5 and 10.3) |
| S05 | Create branches | PASS | same as S01 (plan limit 402 then upgrade then create) | none | no |
| S06 | Add staff with permissions | PASS | same | none | no |
| S07 | Configure hours | PASS | same | none | no |
| S08 | Configure products and services | PASS | same | none | no |
| S09 | Register a patient and link to Passport | PASS | same | none | no |
| S10 | Publish a provider site in the authorised TEST configuration | **BLOCKED** | `aws-test-journey.sh` S10 FIXTURE_TESTED (30 script checks pass, MEASURED by W567 on 26 Dec); no provider-site host on TEST (W529: DNS not applied) | privileged `kiorly.sites` additions (tofu apply) need the founder MFA session | **yes** (section 2.2) |
| S11 | Accept a direct booking | **BLOCKED** | integration tests in CI (FIXTURE_TESTED); flag `clinic.direct_site_api_v1` is launch-locked and untouched | control-plane security approval (W104) and a DIRECT_SITE credential; also needs S10 | **yes** (section 2.3) |
| S12 | Manage appointments | PASS | TEST phase B (W529/W535) | none beyond the closure run | no |
| S13 | Run a clinical and operational workflow | PASS | TEST phase B | same | no |
| S14 | Create an invoice | PASS | TEST phase B | same | no |
| S15 | Record an authorised synthetic payment | PASS | TEST phase B after W535: `/health/providers` 200 with the health token (403 without it), mock payment provider, one synthetic 300 EGP card payment (PR 678 squash `701fbac5`, run `51796405450`). The earlier BLOCKED (internal-only route) is closed | closure run on Business-only manifest with Marketplace held on current main (PR 675 is MERGED squash `afeeb8f1f05b03493f7262ddcd6df1d9869f3a1a` per `gh pr view 675`, mergedAt `2026-12-25T23:16:56Z`; Demo currently runs build `701fbac5`, so Demo redeploy of current main needs a coordinator window) | no |
| S16 | Manage subscriptions and top-ups | **PARTIAL** | seeded e2e subscription is unpriced so seat preview is `PARTIAL` by design on TEST Demo. Coordinator decision recorded in section 8.2 (L183): **S16 stays the seeded-org verdict and S16T is a complement, not a replacement**. S16T (fixture `kx-test-only-plan.seed.ts`, plan `XTS`) passes locally FIXTURE_TESTED after PR 702 merge `c60392ef7d3cb6a3fb549274a919a5ac4663f473` (`gh pr view 702` MERGED); on TEST Demo the W568 re-run FAILed (`CANCELLED/PRO`, §8.2 L184) and Demo still runs pre-fix build `701fbac5` until seed Lambda image is rebuilt | coordinator keeps seeded-org S16 PARTIAL verdict and C1 threshold note (section 4 C1 says S16 counted through S16T — reconcile at C1 row below); for S16T itself on TEST, deploy rebuilt Demo seed image via coordinator window | no |
| S17 | Process notification fixtures | PASS | TEST phase B after W535: templated-channel rule, SMS queued on the mock provider (PR 675 merged `afeeb8f1`, so no script PR blocker remains) | closure run on Business-only manifest with Marketplace held on current deployed head | no |
| S18 | Generate reports | PASS | TEST phase B | none beyond the closure run | no |
| S19 | Independent product upgrade | **PASS, narrower than required** | TEST: Provider Sites release run `51780890590` in repo `mshall/kiorly-provider-sites` (`head ad5d572a296a1036873af3a9bc1ee72dbf1590e6`, route off) with the Marketplace held, Clinic ready 200 (W529; measured via `gh run view`: run status `completed`, conclusion `failure`, jobs `build=success, release / release=failure` — step-level release PASS is narrower than a green workflow run). Local: build A to B, only the Clinic API process replaced, data and ledger identical (FIXTURE_TESTED). The smoke FAIL rows for the static hosts `app` and `admin` while held are a smoke classification issue, not a release failure | decision of which product `BO_RELEASE_CMD` releases in the closure run (W287 checklist section 5 recommends a Provider build without a new migration), the verify chain (ready, owner signs in, counts identical) run by `test-window.sh` | no |
| S20 | Rollback | **PASS, narrower than required** | TEST: revert commit `3cb372dcf178629cd4037dcf5107b9370f5a14ab` in repo `mshall/kiorly-provider-sites`, run `51784054288` (measured via `gh run view`: `completed`, conclusion `failure`, jobs `build=success, release / release=failure`); Provider rollback R1 to R7 and re-apply MEASURED (RPO 0, 209.9 s down; W559) but with the Marketplace running, not held. Local FIXTURE_TESTED | the same decision as S19; rollback under hold (case H-x1) is not run | no |

Counting rule used above: PASS means the step's own assertions passed in the named environment; it never means the full requirement was proven in one run on the target configuration (column "Remaining blocker").

## 2. Founder authentication inputs (prepared, never executed)

All three belong to the single consolidated session FOUNDER-MFA-SESSION-1 (`FOUNDER_DECISION_RESOLUTION_2026-12-26.md`, Part 3 item 1). No password, code or token is requested or stored here. The coordinator grants the window; agents prepare, the founder authenticates, agents then verify.

### 2.1 S04 platform review (privileged, step-up MFA)

| Item | Value |
|---|---|
| Action | In the platform review queue of the Clinic Demo stack on TEST, open the pending verification of the synthetic journey applicant (fixture applicant of the journey tenant, stamp ending `fx`, never a real person) and approve it with the checklist `documents_readable`, `syndicate_card`, `specialty_match`, `national_id_present` |
| Who and how | The founder's privileged platform-admin identity with step-up MFA; the agent never holds it |
| Environment | TEST only (Clinic Demo stack). Not LIVE. Synthetic applicant only |
| Expected outcome | decision endpoint answers 200 or 201; `GET /clinicians/me/verification` for the applicant answers `VERIFIED`; the provider still gets 403 on the review queue. Then the agent reruns `remote-journey.mjs` phase `S04` and the closure run records S04 PASS |
| Stop conditions | the queue shows an applicant that is not synthetic (do not decide it); any 5xx on the decision |
| Rollback | none needed (a synthetic verification on a retirable fixture tenant; retire with the seed payload `{"kxTestOnlyPlan":"retire"}` or `{"kxE2eOrg":"retire"}`) |

### 2.2 S10 provider-site host (privileged apply)

| Item | Value |
|---|---|
| Action | `tofu plan` then `tofu apply` of the `kiorly.sites` additions only (provider-site DNS and edge on TEST) with the `kx-test-tofu-apply` role through the founder MFA session helper (local operator helper, ROLE=apply); targeted saved plan, stop on any destroy |
| Environment | TEST only; LIVE untouched |
| Expected outcome | saved plan shows only additions for the sites records (0 destroy, 0 change of existing records); after apply a re-plan says `No changes`; the synthetic site host (`bo-synth-*`) answers through the edge. The agent then runs `BO_STEPS=S10` and the closure run records S10 PASS (or a named FAIL, never green by assumption) |
| Preconditions the agent verifies first | one TEST apply at a time (no other window open); targeted plan only (an untargeted plan of `envs/test` is known to fail on the `user_data` size, W553/W555) |
| Rollback | revert the additions with a targeted plan; records are additive |

### 2.3 S11 direct booking flag (control-plane approval)

| Item | Value |
|---|---|
| Action | The control-plane security approval (W104) of the launch-locked flag `clinic.direct_site_api_v1`, and a DIRECT_SITE credential for the synthetic site. The flag is MFA-gated and `LAUNCH_LOCKED`: agents never flip it |
| Environment | TEST only |
| Expected outcome | flag evaluates ON for the synthetic tenant on TEST; a direct booking through the synthetic site is accepted and listed; the agent records S11 PASS. The flag stays `UNMANAGED_KEEP_LOCKED` until then |
| Depends on | S10 (the site must be served) and W154 (merged, per `aws-test-journey.sh` precondition 7) |
| Rollback | lock the flag again through the same gate |

Order inside the session: S10 apply, then S11 approval, then S04 review. Estimated founder time is UNVERIFIED.

## 3. What can be done without the founder, and its state

| # | Work | State |
|---|---|---|
| 1 | Journey script tests run by W567 (26 Dec, workstation under load): `evidence.test.mjs`, `journey-lib.test.mjs`, `pricing-fixture.test.mjs`, `remote-journey.test.mjs` 19 of 19 pass; `test-window.test.sh` 37 passed 0 failed; `aws-test-journey.test.sh` 30 passed 0 failed | MEASURED |
| 2 | Window W-3 (one Marketplace hold; F, H-x1 and the Business journey) prepared in `_docs/release-rollback/TEST_WINDOW_CHECKLIST.md`; waits for the coordinator's grant and the S19/S20 product decision | BUILT, not run |
| 3 | Business-only manifest apply and the db-seed Lambda carrying `kxE2eBusinessOnly` (both deploys) | coordinator authorisation, one TEST deploy at a time; not requested here because W561, W563, W565 and W566 hold TEST |
| 4 | PR 675 (journey script fixes) is MERGED (squash `afeeb8f1`) and PR 695 (exact extra TEST host in `test-window.sh` and `aws-test-journey.sh`) is MERGED (`d241cbbc`) (MEASURED `gh pr view`, 26 Dec, W568) | done |
| 5 | Archive of the evidence JSON: the journey evidence stays outside the repo by design (metadata only). The closure run adds one table row with the run id and the file hash to this document | open |
| 6 | Smoke classification of the static hosts `app` and `admin` during a Marketplace hold (workspace smoke) | open, engineering, no founder |

No code change was needed or made for S15, S16 or S17: the remaining gaps are windows, decisions and the three founder items.

## 4. Closure checklist: separation complete (all measurable, no calendar wait)

Separation is declared complete only when every row is checked with its evidence recorded in this file. TEST and LIVE each prove their own; LIVE has no evidence today.

| # | Criterion | Measurable threshold | State |
|---|---|---|---|
| C1 | One complete journey run on the target configuration | one `test-window.sh run` on TEST with the Business-only manifest and the Marketplace held; evidence JSON with 20 step rows; 0 FAIL; S04, S10, S11 PASS; no `BLOCKED`, `PARTIAL` or `NOT_EXERCISED` row (S16 policy: coordinator decision at L183 says seeded-org S16 stays the verdict; coordinator must explicitly confirm in the window record whether C1 accepts priced S16T in place of seeded S16 — never count both S16 and S16T); run id, evidence JSON sha256 and exact manifest commit recorded here | NOT MET (not run) |
| C2 | S19 and S20 on the product chosen for the window, under the hold | release then verify (ready 200, owner signs in, counts identical, ledger unchanged), then rollback then verify; each step PASS in the C1 file | NOT MET (not run under hold; 25 Dec narrower rows stand) |
| C3 | AH-C2 criteria 1 to 14 | each criterion MET with its own check output (section 6); 0 PARTIAL | NOT MET (0 of 14 MET; section 8.3) |
| C4 | AH-C2 criterion 15 | signed independent verification report after C3 | PENDING (founder signature path, after C3) |
| C5 | P5 intensive validation gate | V1 to V12 each pass on the exact head, TEST and LIVE each prove their own (`VERTICAL_BOOKING_P5_READINESS_2026-12-25.md` section 7a) | NOT MET (0 of 12 MET; V1, V2, V11 PASS on TEST on earlier head W561 only; see section 9 W591 P5 V1 to V12 table) |
| C6 | Closure evaluator | verdict GO with every gate row at its required rung (re-run on updated candidate `observed-main-heads-2026-12-26` with current remote heads 26 Dec: `NO_GO`, `PASS 0`, `FAIL 1` (**G19**, NOT G01 — G01 is `NOT_RUN`), `BLOCKED 5` (G06, G07, G13, G18, G20), `STALE 0`, `NOT_RUN 14` — counts sum to 20, `declaredMismatches 0`; prior W244 24 Dec record had the same summary counts on old candidate SHAs with 13 behind-head issues) | NO_GO |
| C7 | Business independence regression | the local `Business-only journey` workflow green on the exact merge head (plus route classification, boundary and naming guards green — not re-run as a group here; `Business-only journey` is path-filtered and NOT part of `ci-required`) | FIXTURE_TESTED (green on PR heads and main dispatch run `51929295062` on `5d0c8718`; local job only, not LIVE) |
| C8 | LIVE | the same C1 to C7 evidence for LIVE through the governed path; routine LIVE needs no further approval, safeguards, launch guard, G01 to G20 and MFA-gated flags stay founder-only | NOT STARTED (LIVE evidence: none) |

## 5. R3: Prisma CLI rename (pin `da5d7d01`)

| Check | Result | Label |
|---|---|---|
| Row status | R3 approved as routine engineering (25 Dec, class A); programme NOT STARTED | CODE-READ |
| R1: backend-components PR 161 merged | squash `da5d7d01450ec3c22a7ee8208e3ad52b44c1c206` (the tool picks `prisma7` when `@prisma/prisma7` resolves, else `prisma`) | MEASURED (`gh pr list`: MERGED) |
| R0 pharmacy pilot, R2 lab | pharmacy PR 109 merged 25 Dec, lab PR 83 merged 25 Dec | MEASURED |
| Consumers already pin a lib that contains R1 | marketplace `libs.lock.json` ref `fd781ba1`, version 0.32.1; provider-services ref `b523484e`, version 0.32.0 (both after 0.26.0) | CODE-READ |
| Existing claims or open PRs for the rename | none found in the claims table or in open PRs of the two repos | MEASURED (`gh pr list`) and CODE-READ |
| Scope to change per consumer | provider-services: `apps/api/package.json` (scripts `build`, `typecheck`, `prisma:generate` call `prisma`; dependency `prisma` ^7.10.1), `apps/api/prisma.config.ts`, root `Dockerfile`, workflows `ci.yml`, `deploy-kx-test.yml`. marketplace: same package scripts plus `prisma:generate:all` (three split configs under `apps/api/prisma/split/`), `db:migrate`, `db:deploy`, `lint`, `pretest:unit`, `apps/api/prisma.config.ts`, `Dockerfile`, `Dockerfile.seed`, `Dockerfile.service`, workflows (names only, which of them call the CLI was not read): `ci.yml`, `cross-browser.yml`, `deploy-kx-test*.yml`, `drift.yml`. Recipe: pharmacy PR 109 (`@prisma/prisma7` 7.10.1 replaces `prisma` as the CLI; `prisma.config.ts` becomes `prisma7.config.ts`; scripts call `prisma7`; the `prisma-pin` check stays on) | CODE-READ (file names from the repository trees, scripts from `package.json`) |
| Can it start now? | **No.** The workstation load gate is below 40 and the measured load average during this task was 97 to 127 (MEASURED, `uptime`, 26 Dec 02:56 to 02:59). Each consumer needs an install, a 570-model client generation and a type-check with an 8 GB heap, plus CI lanes; running them under that load risks the shared TEST and CI work. Free disk was 104 GB (above the 100 GB floor, below the 150 GB target) | MEASURED |
| Start condition | load gate below 40 and free disk at least 150 GB, then one consumer at a time (provider-services first, then marketplace), each as an additive PR on a worktree under `_worktrees/<repo>/`, `node_modules` cloned copy-on-write from a sibling where package files are unchanged, exact-head `ci-required` green and `exact-head-gate` before the squash merge; marketplace titles carry no skip token; no deploy in the PR; TEST through each repo's own workflow with a coordinator window; revert the PR to roll back (the old CLI keeps working because the tool falls back) | plan |
| Not part of R3 | no route moves to Prisma 8, no `db sign`, no migration or history edit, no schema edit (R6, R7 are separate and R7 is a founder gate per database) | CODE-READ |

R3 does not block separation closure: no C-row above depends on it.

## 6. AH-C2: the 15 criteria

State after W553, W554, W558 and W559 (Provider switched to its own database `kiorly_provider` on TEST with the runtime role, rolled back and re-applied, restart cycles measured). The rule of section 10 of the split plan stands: one database on one environment proves no criterion by itself, so **0 of 15 MET**, and LIVE is separate and untouched. "Agent-doable" = no founder and no new window design decision, only a coordinator window.

| # | Criterion | State | Current evidence | Precise remaining gap |
|---|---|---|---|---|
| 1 | Three independent databases on TEST | NOT MET (PARTIAL: 1 of 3 service databases in use) | Provider runs on `kiorly_provider` (W558 `switch-verify`: `role=kiorly_provider_runtime database=kiorly_provider`, MEASURED); `platform-api` on `platform`, where it stays (kernel and Pay owner, ruling A7 item 1); three empty `split_*` databases untouched | B1 to B4 not yet run on TEST; Marketplace and platform still on the shared `platform` database. Only the dormant `platform-marketplace` container moving to `kiorly_marketplace` is the gap; target is Provider on `kiorly_provider`, Marketplace on `kiorly_marketplace`, platform on `platform`, every service naming exactly its own database (Q-315 text refresh); agent-doable after the Provider evidence gate and a window |
| 2 | Runtime credentials isolated | NOT MET (PARTIAL for the Provider) | roles owner (NOLOGIN), migrator, runtime, jobs on `kiorly_provider`; secret container imported into OpenTofu state (W553 N2, MEASURED); the Provider boots on the runtime role (W558) | same roles and secrets for the Marketplace and platform databases; an audit that no service holds another database's secret; old login roles retired |
| 3 | Negative permission tests | NOT MET (PARTIAL for the Provider) | `rolecheck view=all`: 26 grants, 123 denials, 0 failures on TEST; offline IAM evaluation 16 allow, 47 deny, 0 failures; FIXTURE_TESTED on PostgreSQL 16.16 and 18.7, 10 of 10 mutations killed; WS3 conditions C1 to C7 closed on scratch (25 Dec) | the matrix rows of the other two databases run on TEST with each identity; finding: a session can switch the pay ledger guard off, mitigated by read-only privileges on the 14 money tables (decision for the coordinator, reversible) |
| 4 | All non-owned models accounted for | NOT MET (PARTIAL) | 152 non-owned models: 149 transitional, 3 contract, 0 unowned, 0 without expiry (MEASURED: `node scripts/separation/ah-c2-c4-independent.mjs`; V3.1 table `_docs/architecture-hardening/AH-C2-WS1-NONOWNED-CLASSIFICATION-V3-1-2026-12-27.md`, digest fa0b8bc9...); criterion 4 stays NOT MET until an independent verifier record is accepted (W267 earlier count: 153) | an independent verifier script (does not reuse the derive script) recomputing the list; every transitional model has an owner and an expiry. **Agent-doable now; the verifier exists and ran** |
| 5 | Zero unauthorized authoritative copies | NOT MET | `no-copies` ceiling 4, immutable artifacts under G02 Option B; copies of Provider tables remain in `platform` | catalog diff against the ownership manifest with non-owned tables empty or documented; needs Phase B plus the removals (P5 for VerticalBooking is approved Option A, executes only when the intensive validation gate passes) |
| 6 | One active ledger per database | NOT MET (PARTIAL) | `kiorly_provider` ledger 8 finished rows (W558 before values); `platform` 233 rows, unchanged by the switch (md5 equal, 606 tables) | per database one migration directory, no unfinished rows, checksums equal files, for all three; the Marketplace and platform ledgers after their split; open finding `not_valid_constraints=1` on `kiorly_provider` |
| 7 | Fresh install and upgrade | NOT MET (PARTIAL) | restore half proven on scratch (PostgreSQL 18.7); Provider migrations run in FIXTURE on 16.16 and 18.7 | scratch run per database: fresh ledger and restored dump plus new ledgers, `prisma migrate diff` exit 0, services boot; R1 review finding 2 (15-table drift) explained and recorded (UNVERIFIED whether closed) |
| 8 | Data reconciliation | NOT MET (PARTIAL) | tool `restore-verify.mjs` BUILT; Provider group: final delta `VERIFIED`, `bad=[]`, 123 tables, twice (W558, W559), digest recorded; `platform` catalog and ledger equal before and after | the same comparison for the Marketplace and platform groups after their split (counts, digests, sequences, zero orphans) |
| 9 | Payment ledger integrity | NOT MET | Pay ledger stays in `platform`, unchanged (md5 equal); 14 money tables read-only for the Provider runtime and jobs roles (MEASURED); the before-baseline harness is BUILT and MERGED (Marketplace PR 669, `974f1f83`, 27 Dec; see section 6a); dump-restore drill on scratch passes with 9 negative controls (MEASURED-SCRATCH, not a TEST run) | the BEFORE baseline recorded on the restored copy (and later on TEST in a window); the after comparison needs Phase B and the Pay owner evidence; money-table count is 19 (RefundDestinationChoice is Marketplace-owned, section 6a) |
| 10 | Identity and consent integrity | NOT MET | the same baseline harness covers identity and consent hashes (Marketplace PR 669, `974f1f83`, BUILT and MERGED 27 Dec; MEASURED-SCRATCH drill, 9 negative controls); no TEST or LIVE measurement | ordered hash of subject, pseudonymous id and consent rows per tenant BEFORE recorded, and AFTER Phase B |
| 11 | Independent deployment | NOT MET (PARTIAL) | Provider alone: 3 graceful and 3 kill restarts (down 4.7 to 7.0 s), real rollback R1 to R7 (RPO 0, 209.9 s) and re-apply (178.7 s), `platform-api` never restarted and ready every time (MEASURED, W559). Provider Sites release and revert with the Marketplace held (W529) | the other direction: the Marketplace alone redeployed and restored while the Provider keeps serving; a database revoke test; the Provider restart under load (graceful exit under load UNVERIFIED) |
| 12 | Marketplace-disabled Business E2E | NOT MET (PARTIAL) | Business journey: 15 steps PASS on TEST with the Marketplace held, S19/S20 narrower, local FIXTURE_TESTED (section 1) | C1 of the closure checklist (one complete run) with the Marketplace stopped and its database revoked: needs the split target (criterion 1) and the three founder items |
| 13 | Backup restore and rollback rehearsed | NOT MET (PARTIAL) | restore of six TEST dumps into PostgreSQL 18.7, repeated, equal; host restore 17.17 s (606 tables, 144,360 rows equal); real rollback R1 to R7 and re-apply MEASURED (W559) | first uploaded daily dump of `kiorly_provider` restored alone (UNVERIFIED); rollback rehearsal for the other two databases; host-measured RTO accepted against a stated target; comparison with live TEST |
| 14 | CI passes without unjustified bypasses | NOT MET (PARTIAL) | guards green on PR heads; `no-copies` 4 under Option B | every WS6 guard green at the exact head on all repos with negative controls red; the 4 immutable artifacts documented as the only exception |
| 15 | Independent verification | PENDING | none | signed report after 1 to 14 are MET (signature path is founder-owned) |

Candidate agent-doable next lanes (none needs a decision): criterion 4 verifier, before-baselines for 9 and 10 on the restored copy, per-database scratch rehearsal for 6 and 7, the Marketplace-alone redeploy measurement for 11 (needs a window).

### 6a. Milestones of 27 Dec 2026 (status-refresh pass; merged is not deployed; no criterion changed, 0 of 15 MET; the offline evaluator stays NO_GO)

Labels: MERGED and commit existence MEASURED with `gh pr view` and `gh api repos/mshall/<repo>/commits/<sha>` in this pass; scratch results are MEASURED-SCRATCH or SIMULATED as stated, taken from the mailbox records, not repeated here; items without a repo record are UNVERIFIED.

| Repo | PR | Merge SHA | What | Criterion effect |
|---|---|---|---|---|
| Marketplace | 655 | `16b4b3ce` | P12-04 PolicySetting S5 slot | none |
| Marketplace | 660 | `7eb4eba0` | P12-11e fail-closed matrix (tests only) | none |
| Marketplace | 664 | `bb67c204` | ledger baseline pair drift check, scratch job, red controls | supports 6 and 7 (none MET) |
| Marketplace | 666 | `9efec088` | P12-02-5a slice 3 (cost-cap alerts via DirectSend, flag OFF); TEST admin build id reads this SHA (O-4) | none |
| Marketplace | 667 | `7f24fec3` | P12-02-5d lead alerts via DirectSend, flag OFF | none |
| Marketplace | 669 | `974f1f83` | Phase B PR 3 read-only baseline harness for criteria 9 and 10 | tool BUILT; 9 and 10 stay NOT MET |
| provider-services | 189 | `2a192288` | criterion 7 scoped migrate-diff gate; 34 recorded statements, Option B strict | 7 stays NOT MET until the rehearsal re-runs |
| backend-components | 221 | `7bc76daa` | 0.68.0, P12-19 B4 gate 1 (delivery topology, subscription-only claim filter); mode `off`, nothing wired | none |
| Clinic | 805, 810 | open | 805 head `db42de3d`; 810 (criteria 1 to 3 grant draft) is DRAFT at `8e63c85d`, risk 4, awaiting a non-Claude review (CHANGES_REQUESTED at that head in the mailbox) | none |

Scratch rehearsals (not TEST): criteria 6 and 7: 3 databases pass fresh and upgrade on PostgreSQL 16.16 and 18.7 (MEASURED-SCRATCH); criteria 9 and 10: dump-restore drill passes with 9 negative controls (MEASURED-SCRATCH); criterion 13: restore timing 5 to 18 s local (SIMULATED, not a host-measured RTO); criteria 1 to 3: grant draft in Clinic PR 810, scratch matrix 13 allow and 60 deny (MEASURED-SCRATCH, draft, not run on TEST).

Decisions of 27 Dec (coordinator, class A unless stated; mailbox `20261227T1405Z`, `20261227T1440Z`): (1) Phase B PR 4 writer-proof guard Option B: guard 14 plus `RefundDestinationChoice` (15), 5 recorded exclusions (`PayFraudAssessment`, `PayKillSwitch`, `PayMatchSignal`, `PayOrgProviderPref`, `PspSetting`) with owner, reason and a measurable expiry; (2) money-table count is 19 (`RefundDestinationChoice` is Marketplace-owned); (3) O-1: new `kiorly_platform` database from the generated K3 baseline only after the Marketplace switch (B5) and a scratch rehearsal, no in-place rename; dropping the old `platform` database stays reg P5, founder-conditional; (4) O-4 MEASURED: TEST admin build id `9efec088` contains W688 (`e004775a`), but the flag snapshot route answers 404 on the API host, so O-2 (flag control plane) is urgent; (5) B4 gate 2 (one `PrismaService` provider) owner Kimi, gate 3 (`metadata IS NULL`) DeepSeek writes and Kimi reviews, replay fix for `OUTBOX_CLAIM_SCOPE=all` owner Kimi; (6) backend-components version-clash merge order and the P12-16 closure definition were decided in the coordinator brief; no mailbox file for them was located in this pass (UNVERIFIED in repo).

Open items: provider-services PR 66 (F1 and F2 fixed at `e17b1509`, re-review pending); backend-components 219, 220 and 222 re-reviews; Marketplace 665, 670, 671 and 672 in the review queue; `providersplit.tf` hash constants are stale (`ps_migrate_sha`, `ps_sync_sha`) and `GrowthActivityPolicyVersion` is missing on `kiorly_provider` TEST: founder/MFA-gated (class D), not an agent action. Nothing here is DEPLOYED or VERIFIED on TEST or LIVE.

## 7. Non-claims

No criterion, step or gate is marked VERIFIED. The W529/W535 results are TEST on the synthetic Demo stack, not the shared TEST host with the Business-only manifest. The evidence JSON files are outside the repo and were not re-read by W567. S19 and S20 PASS rows are for the products named in the table. LIVE has no separation evidence.

## 8. Closure run W-3 (W568, 26 Dec 2026): verification only, TEST only

Status: **VERIFICATION RUN, nothing deployed, released, held, recreated, pruned or flagged.** Labels: MEASURED (this run), CODE-READ, UNVERIFIED. LIVE untouched, no Huawei, synthetic data only, no real credential or PHI. Evidence JSON outside the repo (`~/kiorly-fi-evidence/w568-w3/`, run id `w568-w3`, metadata only).
Constraints that shaped the run (all coordinator orders of 26 Dec): the TEST host root disk had about 6.5 GiB free, below the 8 GiB deploy preflight floor (W565, MEASURED earlier), so no container change, no Marketplace hold (a hold is an SSM release), no release and no rollback were run; the founder was asleep; S10, S11 stay founder-only. One window: no deploy or apply in flight (MEASURED: `gh run list --status in_progress` empty on Clinic, workspace, provider-sites, marketplace and provider-services at the start; W565 released its claim, W570 held).

### 8.1 Where the run happened
| Item | Value |
|---|---|
| Stack | the Clinic Demo stack (CloudFormation `kiorly-clinics-management-demo`, exact host named in `BO_EXTRA_TEST_HOSTS`), seeded through the existing db-seed Lambda (`{"kxE2eOrg":"ensure","kxE2eBusinessOnly":true}` and `{"kxTestOnlyPlan":"ensure"}`, both answered 200, no function error) |
| Driver | `remote-journey.mjs` phases A, B, P, S04, snapshot, `verify:closure` from main at `d241cbbc` plus later docs commits |
| Read-only TEST probes | Demo `/health/ready` 200 `{"status":"ok","database":"ok"}`; Marketplace-facing hosts `app`, `admin`, `business` 200 (NOT held); `clinics.test.kiorly.com` ready 200 |
| Finding F1 (stack identity) | `clinics.test.kiorly.com` is served by the main Clinic stack `kiorly-clinics-management` (its CloudFront origin is the main Clinic App Runner service, not the Demo one), which the handoff of 18 Dec records as **the live pilot** ("there is no separate Clinic TEST", cc-clinic-link; mailbox 17 Dec). Its data is Dr Ahmed's tenant. This run therefore did **not** seed or submit anything there (the standing rule: never touch Dr Ahmed's live data). The S04 applicant was kept on the synthetic Demo stack where it already sat PENDING. A founder click in `https://clinics.test.kiorly.com/platform/verifications` would NOT see the synthetic applicant. See 8.4 |

### 8.2 S01 to S20 in this run
| Step | Verdict | Evidence (MEASURED) |
|---|---|---|
| S01 | PASS (Demo, Marketplace not held) | ready 200, database ok; the held precondition S0 NOT satisfied (see C1) |
| S02, S03 | PASS | 401 without token, wrong password refused, owner login, 1 branch |
| S04 | **PARTIAL** | applicant already PENDING from W529, provider gets 403 on the review queue, review decision NOT performed (founder, privileged MFA) |
| S05 to S09 | PASS | plan limit typed refusal, staff created, hours stored, service priced 175 EGP, patient plus Passport claim and replay |
| S10 | **BLOCKED-HUMAN** | no provider-site host: founder `tofu apply` of the `kiorly.sites` additions (FOUNDER-MFA-SESSION-1). `sites-origin.test.kiorly.com` answers 404, `book.test.kiorly.com` 404 (read-only probe). Not simulated |
| S11 | **BLOCKED-HUMAN** | `clinic.direct_site_api_v1` launch-locked, W104 approval and a DIRECT_SITE credential. Flag not touched, MFA not bypassed |
| S12 to S15 | PASS | booking, overlap refusal, reschedule, cancel; check-in and encounter; invoice 300 EGP; mock provider confirmed, one synthetic 300 EGP card payment (health token read from the stack's own secret, 200 with it, never printed) |
| S16 | **PARTIAL** (decision: the seeded-org verdict stands) | seat preview refused, `Subscription has no plan price`; wallet read ok; top-up 403 (flag off). Coordinator decision recorded: S16 stays the seeded-org verdict, the priced fixture S16T is a complement, not a replacement |
| S16T (complement) | **FAIL on re-run** (PASS 25 Dec, W529) | `fixture subscription must start ACTIVE on LITE, got CANCELLED/PRO`: the fixture lifecycle ends the subscription CANCELLED on PRO and `ensure` never resets an existing subscription (`kx-test-only-plan.seed.ts` creates it only when absent). A harness idempotency defect, not a product defect; engineering follow-up (reset the fixture subscription in `ensure`). Not worked around: no direct database write, and a `retire` would deactivate the S04 applicant |
| S17, S18 | PASS | templated-channel rule and SMS queued on the mock provider; seven report routes 200 |
| S19 | **NOT RE-RUN** (25 Dec PASS stands, narrower) | a release changes containers or the Demo stack; forbidden with the disk below the floor. Decision recorded: S19 runs on Provider Sites with the Marketplace held, plus the Clinic Business-only build once PR 675 is merged (it is). Last measured: run `51780890590`, Marketplace held, Clinic ready 200 |
| S20 | **NOT RE-RUN** (25 Dec PASS stands, narrower); **Clinic: NOT EXERCISED** | last measured: revert `3cb372dc`, run `51784054288`. Open gap G-CR: the Clinic Demo deploy runs only from `main`, so there is no re-release path for a Clinic rollback (a revert commit plus a deploy would be needed); S20 for the Clinic is not exercised |
| Upgrade safety | PASS | `snapshot` then `verify:closure`: ready 200, owner signs in, counts identical (patients 4, appointments 6, invoices 3). There was no release between them, so this proves the check works, not S19 |

Run result: 17 steps PASS or PARTIAL as listed, 1 FAIL (S16T re-run), 2 BLOCKED-HUMAN (S10, S11), 2 NOT RE-RUN (S19, S20). Evidence files (sha256 prefixes): `1ac81972f382` (A), `842571ec09fc` (B), `a014f5c82bde` (P), `43091db6d03d` (S04), `f9e75d18e3fd` (snapshot), `4d7524cfeb4c` (verify).

### 8.3 Closure checklist C1 to C8 after this run
| # | Verdict | Why |
|---|---|---|
| C1 | NOT MET | not one `test-window.sh run` with the Business-only manifest and the Marketplace held: no hold, no apply of `kx-test.business-only.json`, 20-row file has S04 PARTIAL, S10 and S11 BLOCKED, S16T FAIL, S19 and S20 not run |
| C2 | NOT MET | S19 and S20 not run under the hold (disk floor); 25 Dec rows stand as narrower evidence |
| C3 | NOT MET | AH-C2 criteria unchanged (0 of 14 MET, section 6); this run adds nothing to them |
| C4 | PENDING | after C3 |
| C5 | NOT MET | 0 of 12 V checks MET; per-check evidence and exact blocker in section 9 (W591 P5 V1 to V12 table, 26 Dec) |
| C6 | NO_GO | unchanged (evaluator last recorded NO_GO; not re-run) |
| C7 | green on PR heads | `Business-only journey` workflow; PR 675 and PR 695 merged green; not re-run here |
| C8 | NOT STARTED | LIVE untouched |
**Overall: NO_GO**, as expected: S04 (founder review), S10 (founder apply), S11 (flag approval) are founder-only, and C1 and C2 need a window with disk above the floor.

### 8.4 What the founder (and the coordinator) must still do
| # | Item | Detail |
|---|---|---|
| 1 | S04 review | The synthetic applicant (`applicant@kx-test-only.kiorly.test`, fixture tenant, PENDING) is on the Demo stack, not on `clinics.test.kiorly.com`. Either review it on the Demo stack (needs a platform-admin identity there: UNVERIFIED that one exists) or the coordinator decides whether a synthetic applicant may be created on the pilot stack (this run did not, per the Dr Ahmed rule). Then rerun `remote-journey.mjs` phase `S04` and record PASS |
| 2 | S10 | `tofu plan` then `apply` of the `kiorly.sites` additions only, via the founder MFA session helper (section 2.2) |
| 3 | S11 | W104 approval of `clinic.direct_site_api_v1` and a DIRECT_SITE credential (section 2.3), after S10 |
| 4 | Window W-4 | free the TEST host root disk above 8 GiB (W563 lane), then the real closure run: hold, Business-only manifest, S19 and S20 on Provider Sites, rollback verify |
| 5 | Engineering | S16T `ensure` must reset the fixture subscription; a Clinic re-release path for rollback (or accept revert plus deploy) |

### 8.5 S04 follow-up (coordinator decision: option (a), Demo stack only)
| Item | Finding (MEASURED read-only, 26 Dec) |
|---|---|
| Where S04 happens | **Not** the pilot-stack queue. `clinics.test.kiorly.com/platform/verifications` is the live pilot and never receives a synthetic applicant (Dr Ahmed rule). S04 is reviewed in the Demo stack queue `https://d1ah2uwlpk1js0.cloudfront.net/platform/verifications` (menu "Doctor verification") |
| Sign-in on Demo | `GET /api/v1/auth/kiorly/config` answers `enabled:false, passportAvailable:false, defaultSignIn:PASSWORD`: **email and password only**, Kiorly Passport sign-in is not configured there, so the founder's Passport identity cannot be linked or used (nothing was linked) |
| Platform admins on Demo | the only platform admin role the code creates in the base seed is role `PLATFORM_SUPER_ADMIN` (privileged MFA; account email omitted here). Whether that seed account exists on Demo is UNVERIFIED (no database access from here); the Demo seed runs with `PRISMA_SEED_ENSURE_DEMO_PASSWORDS=false`, so a created account has a random unknown password. **No known platform-admin credential exists on the Demo stack: the founder cannot click yet** |
| Needs | a decision to provision a Demo-only platform reviewer (a new seed action, a credential the founder sets himself, MFA enrolment); not built here (creating an admin identity needs explicit approval) |
| S16T fix | Clinic PR 702 (`ensure` resets the fixture subscription), unit-tested; takes effect on the Demo seed Lambda only after an image rebuild (a deploy, window) |

Non-claims: nothing here is VERIFIED; the S16T FAIL is a re-run of a PASS and is reported as such; the Demo stack is not the shared TEST host; LIVE has no separation evidence.

## 9. P5-IVG V1 to V12 table with evidence labels (W591, 26 Dec 2026; no TEST window used, W588 owns the TEST windows)

Status: **DOCS plus one additive tooling file and one CI wiring line (Clinic PR 708, merged on exact-head green).** No TEST or LIVE contact, no deploy, no flag. Labels: MEASURED (run with a recorded result), FIXTURE_TESTED (local or CI fixture), CODE-READ (read on a pinned head), UNVERIFIED. **No check is MET**: MET needs a measured result on the exact deployed commit, for TEST and again for LIVE, and every row below fails that test. Heads read by W591: Clinic `origin/main` at `00eae5cf`, Marketplace `c0007b1a` (draft PR 581 `316a0b33`), Provider `5ddaa42`, backend-components `c90df74d` (draft PR 177 `7fee21a7`).

| Check | State | Evidence | Exact remaining blocker |
|---|---|---|---|
| V1 concurrency | PASS (earlier head), not MET | MEASURED W561: 64 clients, 20,080 operations, 0 lost, 0 duplicated, 0 double-booked | re-run on the exact head after the P5 merge sequence and the Provider redeploy of W587 (the W561 image is older); then LIVE |
| V2 collisions, idempotency | PASS (earlier head), not MET | MEASURED W561: 2,000 collisions, one winner each, replays equal | same as V1 |
| V3 replay and parity | PARTIAL | MEASURED W561: parity 9,596 rows (0 missing, 0 differing, 918 owner-only). **New:** the recorded-trace tool `scripts/separation/p5-trace-replay.mjs` (1,000 deterministic journey traces, record then replay, reference model, 7 tests incl. 3 mutations) is FIXTURE_TESTED; it has NOT run on TEST | a TEST window that runs record on the source and replay on the owner API through the driver transport (a transport adapter plus a fixed-document change, so a window), then the end parity after P5a; owner API on its own database must be in place (Q3) |
| V4 fault injection | FAIL (1 of 9), 4 NOT_RUN | MEASURED W561: cases 1, 3, 4, 5 PASS; case 2 answered 500 not typed 503. Provider PR 177 (typed 503) was merged; whether the image W587 released contains it is UNVERIFIED | W588 re-run of case 2; cases 6 to 9 need a signed partner registration row, an outbox before and after view and a signed Marketplace owner read (new driver steps plus a document change, a window) |
| V5 restarts under load | UNVERIFIED under load | MEASURED (AH-C2 plan section 18), idle only: 3 graceful and 3 kill restarts of the Provider, none during load, none of the Marketplace | the driver has no `v5` check and no restart verb during load (allow-listed host verbs are four); needs a driver check plus a fixed-document change (new sha, new plan) and a window. Not changed here because editing the embedded driver or its `.tf` while W588 runs from the current plan would invalidate their hash precondition |
| V6 backup, restore, replay | PARTIAL | MEASURED: local drill (RTO 1.12 s, 50,000 synthetic rows, not a production number); TEST timed restore of `platform` 17.17 s (W565). CODE-READ: `vertical-booking-replay.mjs` (newer-wins, dry run by default, idempotent) exists on the Provider main with its tests | no TEST wrapper runs the replay after the restore: the gate backup must be taken immediately before P5a on this head, which needs the P5a document applied and the Provider on its own database (Q2, Q3), then replay plus parity after replay; `kiorly_provider` has no scheduled dump yet (W565, UNVERIFIED since) |
| V7 rollback drill | UNVERIFIED | runbook only (`VERTICAL_BOOKING_P5A_V7_ROLLBACK_DRILL_RUNBOOK_2026-12-26.md`); FIXTURE_TESTED `p5a-quarantine.test.mjs` (45 tests, scratch PostgreSQL only, skipped in CI) | W588 window (document apply, two apply and reverse cycles, provider-first revert) |
| V8 scheduled jobs, reports | PARTIAL, SIMULATED | MEASURED W561 (SIMULATED +7, +14, +31 days): no relation errors, confirmed booking stays CONFIRMED. Lazy expiry and Marketplace readers NOT exercised | (a) lazy expiry: a shifted clone clock makes the signed peer call answer 401 `STALE_TIMESTAMP`; the fix is to age the synthetic hold rows (`expiresAt` in the past, rows `p5ivg_*` only) and read with an unshifted clock, a driver change (window); (b) the Marketplace readers (care-hub, customer-success windows, month-end) need a privileged step-up session, human only; (c) 2 weekly and 1 month-end cycle each |
| V9 independent deploy, recovery | NOT STARTED | document `kiorly-test-provider-split-services-state` exists (read only, W565, FIXTURE_TESTED) | W588 four releases per `w565.md` |
| V10 hidden readers and writers | PARTIAL (static only) | MEASURED today with `vertical-booking-p5-inventory.mjs` on pinned refs: backend-components draft 177 `7fee21a7` platform lists clean (`marketplaceDelegates` false, `marketplaceAccessOps` false); on `origin/main` they are still true (the P5 contract step is unmerged). Marketplace draft 581 `316a0b33` `--zero marketplace` FAILS: 25 hits, all in 5 files: 1 registry (`retiredTables`), 3 absence-assertion specs (21 hits, they assert the name is absent) and `apps/web/e2e/reliability/stack.mjs` (3 hits). **Finding:** that file is a private manual browser stack, not in a workflow, that INSERTs and DELETEs `VerticalBooking` rows in the Marketplace database; it works only while the retired table exists and breaks at the P5b drop | (a) owner of PR 581 (W566) decides: move the `stack.mjs` seed to the Provider owner API or delete it, and how the zero gate treats absence-assertion tests (a named narrow exemption in the script, not an allowlist of files by default); (b) runtime: `pg_stat_user_tables` counters across a whole run and 0 log errors across V1 to V9 (the P5a document prints `counters`; needs the window) |
| V11 tenant isolation | PASS (earlier head), not MET | MEASURED W561: 3 tenants, 247 checks, 0 cross reads or writes | re-run on the exact head; the matrix over every route of readiness section 5 (W561 covered the booking routes only), then LIVE |
| V12 Business without the Marketplace | PARTIAL | MEASURED W561: Provider served 870 of 870 holds through a 45 s Marketplace outage, recovered in 14 s. Business web smoke NOT_RUN | the Business web smoke and S-journey with the Marketplace stopped after P5a need a privileged session (human) and the split target; W529/W510 journey driver adaptation |

Tooling added by W591 (FIXTURE_TESTED only): `scripts/separation/p5-trace-replay.mjs` and its test (7 tests, mutations: lost confirm, duplicated idempotent replay, unreadable history). CI gap closed: the other `scripts/separation/*.test.mjs` files (driver, parity, inventory, migration lint, quarantine, read scan) were not run by any CI job; the repo tooling step now runs the glob (34 pass, 51 skip on a machine without the scratch PostgreSQL, 0 fail).

Non-claims: nothing here is DEPLOYED or VERIFIED; no check is MET; TEST and LIVE each need their own run; the W561 passes are on an earlier head and a Provider image since replaced.

`[creative-tools]` n/a.

## 10. S15, S16, S17, S19, S20 without a founder decision (W590, 26 Dec 2026)

Status: **EVIDENCE RUN plus command pack, nothing deployed, applied, flagged or written on TEST.** Labels: MEASURED, FIXTURE_TESTED, CODE-READ, UNVERIFIED. No hosts, account ids, secrets or codes in this section. No TEST window was taken (W588 holds it; its claim row is still IN PROGRESS, MEASURED in `_docs/LLM_HANDOFF.md`).

### 10.1 Measured run on the exact main head
`Business-only journey` workflow dispatched on main: run `51929295062`, head `5d0c8718e491d429c53e1a099ca0c5dc569d9263`, conclusion success (static gate and harness tests, API build, 18-step local journey, TEST-window runner against a private stack). Private PostgreSQL, Marketplace absent (11 Marketplace variables absent, closed ports). It contains the S16T fixture fix (PR 702, `c60392ef`).

| Step | Verdict | Label | What this run proves | Exact remaining blocker |
|---|---|---|---|---|
| S15 | PASS (mock payment provider confirmed, one synthetic 300 EGP card payment recorded) | FIXTURE_TESTED on `5d0c8718`; MEASURED on TEST Demo 26 Dec (W568, build `701fbac5`) | step passes locally on the current head and on TEST Demo | not VERIFIED: TEST Demo runs `701fbac5`, not `5d0c8718` (MEASURED build-id); closure run C1 on the Business-only manifest with the Marketplace held |
| S16 | PASS locally (subscription ACTIVE, add-on, seat preview, wallet, top-up refused with flag off); TEST seeded org stays PARTIAL | FIXTURE_TESTED on `5d0c8718`; TEST Demo PARTIAL (MEASURED, W568) | local seed is priced; TEST seeded subscription is unpriced by design | the coordinator verdict stands (seeded-org PARTIAL, S16T complement) |
| S16T | PASS locally (priced XTS plan, upgrade, scheduled downgrade, isolation) | FIXTURE_TESTED on `5d0c8718` | PR 702 fixes the re-run FAIL seen on TEST (the `ensure` reset) | on TEST the fix needs the Demo seed Lambda image rebuilt from main: a deploy, so a coordinator window. UNVERIFIED on TEST until then; the Demo currently still carries the pre-fix image (build `701fbac5`, MEASURED) |
| S17 | PASS (templated-channel rule, SMS queued on the mock provider, outbox row SENT) | FIXTURE_TESTED on `5d0c8718`; MEASURED on TEST Demo 26 Dec (W568) | same as S15 | same as S15 |
| S19 | PASS (only the Clinic API process replaced, build B ready, sessions re-issued, data untouched) | FIXTURE_TESTED on `5d0c8718`; TEST narrower evidence unchanged (Provider Sites, section 1) | local upgrade proof on the current head | decision of the product for the window plus a Marketplace hold on TEST (window, not founder) |
| S20 | PASS (previous build serves again, data and additive ledger unchanged) | FIXTURE_TESTED on `5d0c8718`; TEST narrower evidence unchanged | local rollback proof | same as S19; Clinic re-release path for rollback on TEST (gap G-CR) is engineering |
| Epilogue | PASS: egress of builds A and B reaches only the database; the API stays up with Marketplace-shaped addresses configured and refused | FIXTURE_TESTED | no Marketplace dependency on the Clinic path | none |

Verdict for the five: **0 of 5 can be marked VERIFIED**. All five are FIXTURE_TESTED on the exact main head; S15 and S17 also have MEASURED TEST Demo passes (earlier head). What closes each one is a single TEST window run on the exact deployed head, which is not founder work: (1) deploy Clinic main to the Demo stack (also rebuilds the seed image for S16T), (2) one `test-window.sh run` with the Marketplace held. Both wait for the TEST window now held by W588.

### 10.2 Founder command pack for FOUNDER-MFA-SESSION-1 (copy and paste; the founder runs it, the agent never holds the MFA)
Order: S10, then S11, then S04. Nothing here contains a secret; the MFA code is typed only into the helper prompt.

**Pre-checks (the coordinator runs them before the session, read-only)**
| Check | Command | State now |
|---|---|---|
| No other TEST window open | `grep -n "TEST WINDOW HELD" _docs/LLM_HANDOFF.md` and `gh run list --status in_progress` on Clinic, workspace, provider-sites, marketplace, provider-services | W588 row is IN PROGRESS and has not released the window (MEASURED 26 Dec). Do not start until its row says DONE or the coordinator grants a slot |
| Helper exists | `ls <local operator helper script>` | present (MEASURED). The helper is local and private; it is NOT in a repo |
| Role exists | `aws iam get-role --role-name kx-test-tofu-apply` (founder admin session) | UNVERIFIED here (no AWS call made) |

**1. S10: `tofu plan` then `apply` of the `kiorly.sites` additions (TEST only)**
```bash
# own terminal; MFA code typed at the prompt only
ROLE=apply MFA_SERIAL=<your MFA device ARN> <local operator helper script>
source ~/.kx-sessions/apply.env
aws sts get-caller-identity --query Arn --output text    # must show assumed-role/kx-test-tofu-apply/kx-test-apply-...; abort otherwise
cd <workspace checkout>/infra/tofu/envs/test              # repo mshall/kiorly-workspace, branch main; use a fresh worktree of `mshall/kiorly-workspace` under `_worktrees/kiorly-workspace/` from fresh `origin/main` (never rely on a legacy-prefixed local folder)
git fetch origin && git status -sb                        # must equal origin/main (tfvars carries the kiorly.sites entry and root_volume_gb = 50)
tofu init -input=false
# an untargeted plan of this env is known to fail on the user_data size (W553, W555): use targets
tofu plan -input=false -out=/tmp/kx-sites.tfplan \
  -target='module.stack.module.cdn_api_edge_aws[0].aws_cloudfront_distribution.this["kiorly.sites"]' \
  -target='module.stack.module.dns_zone_aws[0].aws_route53_record.cdn'
tofu show -no-color /tmp/kx-sites.tfplan | grep -E "^Plan:|will be (created|destroyed|updated|replaced)|must be replaced"
```
Resource addresses are CODE-READ from `infra/tofu/modules/stack/main.tf` (`cdn_api_edge_aws`, `dns_zone_aws`) and `modules/cdn_api_edge/aws/main.tf` (distribution `this`, `for_each` over services) and `modules/dns_zone/aws/main.tf` (record `cdn`, keys `<service>/<A|AAAA>`); no plan was run by W590, so the exact set printed is UNVERIFIED. Expected from the W268 plan (MEASURED then, read-only): distribution, Route 53 A and AAAA, one 5xx alarm added, plus 2 in-place updates (CI role invalidation list, report-only CSP source list); 0 destroy. The alarm and the two updates come from a new `services` entry, so if the targeted plan omits them add the targets the plan names; do not widen to the whole env.
```bash
# STOP unless: destroy count is 0 AND "must be replaced" is absent AND every created/updated address mentions kiorly.sites, the CI role policy or the static-site CSP
tofu show -no-color /tmp/kx-sites.tfplan | grep -Ei "destroyed|must be replaced" && echo "STOP: destroy or replace in plan" || echo "no destroy, no replace"
tofu apply -input=false /tmp/kx-sites.tfplan
# re-plan with the same targets must say No changes
tofu plan -input=false -detailed-exitcode \
  -target='module.stack.module.cdn_api_edge_aws[0].aws_cloudfront_distribution.this["kiorly.sites"]' \
  -target='module.stack.module.dns_zone_aws[0].aws_route53_record.cdn' ; echo "exit=$?  (0 = No changes)"
rm -f /tmp/kx-sites.tfplan ~/.kx-sessions/apply.env
```
Expected afterwards: `sites-origin.test.kiorly.com` stops answering the DNS or edge 404 seen before (MEASURED 404 on 26 Dec). The Caddy route stays off (`KX_SITES_ROUTE` unset), so a served site is still not expected; the agent then runs `BO_STEPS=S10` and records the real verdict. Rollback: `tofu destroy` with the same targets (founder step; per `infra/tofu/docs/PROVIDER_SITES_ORIGIN.md`).

**2. S11: W104 approval and the DIRECT_SITE credential**
| Part | What exists (CODE-READ) | Exact step | State |
|---|---|---|---|
| Flag `clinic.direct_site_api_v1` | `SECURITY_SENSITIVE_ACCESS`, OFF_UNTIL_GATE, launch-locked (`_docs/flags/FLAG_INVENTORY.md`); service refuses with 403 `FEATURE_DISABLED` while off (`direct-site.service.ts`) | the control-plane admin flag write with step-up MFA in the Clinic platform admin (flags page of the target stack); the exact page path and the control-plane location for the W104 approval record are **UNVERIFIED** (not found in repo docs). The coordinator must name the stack and page before the session; the founder never flips it blind | UNVERIFIED |
| DIRECT_SITE credential | `DirectSiteClientService.create(name, {clinicIds, tenantIds})` returns `clientKey` and a one-time `secret` (hash stored). The file states there is deliberately **no HTTP provisioning route**; no seed or db-seed action calls it (grep of `apps`, `scripts`, `infra` MEASURED: only the module, guard, service and tests) | there is no existing operator step to issue it on TEST. A small additive db-seed action (TEST-only, synthetic tenant allowlist, secret delivered into a mode-600 file or the stack secret store, never printed) must be built first; engineering, no founder decision, needs a Clinic image rebuild (a window) | BLOCKED (gap, not built) |
| Depends on | S10 served host; W154 merged | see S10 | BLOCKED |

**3. S04: Doctor verification review**
| Item | Value |
|---|---|
| Stack | Demo stack, **not** `clinics.test.kiorly.com` (that host is the live pilot with Dr Ahmed's tenant, finding F1; the coordinator decision of 26 Dec was option (a): Demo only) |
| Link | `https://d1ah2uwlpk1js0.cloudfront.net/platform/verifications` (menu "Doctor verification") |
| Applicant | synthetic fixture applicant of the journey tenant (tenant stamp ending `fx`, account email omitted here), PENDING since W529 (MEASURED W568; not re-read by W590) |
| Checklist values to tick | `documents_readable`, `syndicate_card`, `specialty_match`, `national_id_present` |
| Sign-in blocker | Demo is password-only; no known platform-admin credential on Demo (UNVERIFIED that `superadmin@kiorly.com` exists there). Same-session needs a Demo-only reviewer, which is a decision to create an admin identity (section 8.5) |
| After approval | agent reruns `remote-journey.mjs` phase `S04`; expected provider `VERIFIED`, provider 403 on the queue |
| If the founder is already signed in on `clinics.test.kiorly.com` (platform super admin) | the queue there shows "Pending in queue 0" (coordinator report, 26 Dec). Seeding a synthetic applicant on that stack touches the live pilot and was NOT done by W590: it needs an explicit coordinator reversal of the Dr Ahmed rule plus a W588 slot. MFA: the page banner says the super admin has no authenticator enrolled yet, so a step-up approval needs the enrolment first (reported, not verified by W590) |

Non-claims: nothing in section 9 is VERIFIED; the run is a private fixture on the main head, not the deployed Demo build; no TEST write, no AWS call, no flag touched.
## 11. Evidence reconciliation (V22.1 item 1, Kimi, 26 Dec 2026)

Status: **DOCS plus closure evaluator candidate-input update only.** No gate entry (`gates[]` statuses, `expected`, `actual`, `evidence`, `blocker`, `requiredEvidenceKinds`, `reviewer`, `allowedEnvironments`), no `candidate.fingerprints`, no `evaluationPolicy` and no `founderApproval` field was edited in `launch-gates/launch-manifest.json` — verified by a Python structural equality assertion before commit. No launch guard, workflow, baseline or flag was touched; no deploy and no TEST contact. Evaluator verdict on current heads: **NO_GO** (never GO).

### 11.1 Closure evaluator candidate update and re-run (MEASURED)
Only these three candidate-input fields changed in `launch-gates/launch-manifest.json`:
- `candidate.id`: `observed-main-heads-2026-12-24` -> `observed-main-heads-2026-12-26` (and top-level `generatedAtUtc` refreshed to the write timestamp).
- `candidate.repos.<repo>.sha` for all 13 repos set to the exact live `refs/heads/main` commit measured by `git ls-remote https://github.com/mshall/<repo>.git refs/heads/main` in this session (matching `launch-gates/lib/remote-head.mjs` anonymous read-only method). All 13 old candidate SHAs were 2 days behind; measured mapping:

| Repository | Previous candidate SHA (24 Dec) | New measured remote `main` SHA | Changed |
|---|---|---|---|
| `kiorly-account` | `32e20e2897f8eebff51706fb6959c256b47894e3` | `608d41b24e71a4c6d0ba4b9c36cd118b84fa08ab` | `yes` (moved since 24 Dec) |
| `kiorly-business-mobile` | `9cb618e1ab955f1fe7ff9205c23b3345862258cc` | `af5a61c95bc86ada0a5f36bada6344167047a134` | `yes` (moved since 24 Dec) |
| `kiorly-clinic` | `1a080d1e1316d79ab8072ee2412596c65ad3dfae` | `8ecfd9b9a77f971f22f5706d9a710d96dce40cd3` | `yes` (moved since 24 Dec) |
| `kiorly-contracts` | `5eb94d420c5d39b91145b38597a6b07ffaeba2fb` | `bb67cd257f7c122fc1d6d970f49e585f8bfc885f` | `yes` (moved since 24 Dec) |
| `kiorly-dental` | `94c5db1a2f44699e2dc440549de59fde4bee38da` | `b54e3bb2b4e933b8cfdc4097b6e9139c0d1a764a` | `yes` (moved since 24 Dec) |
| `kiorly-lab` | `5f231dc77ebeec05a58fac034248e60278b8ccdc` | `baccd0c512b221f0dff54926eb46f16cabc7ccf6` | `yes` (moved since 24 Dec) |
| `kiorly-marketplace` | `620920426751640032a4e1c951d43401431d3463` | `c0007b1aba819e33d19606c638771ded4b1aaf89` | `yes` (moved since 24 Dec) |
| `kiorly-migration-hub` | `86df4d5b51b910a0d2342356f458a4d902054628` | `78a1e1304d55fdf90add4a3555f2640b2dc2c527` | `yes` (moved since 24 Dec) |
| `kiorly-pharmacy` | `bf0f04a53fb8c4a2737076b14ce7df0c01cb2890` | `766953b52a5c22476de42e9d3fc0863cb5d6156f` | `yes` (moved since 24 Dec) |
| `kiorly-provider-services` | `e77d7c11826fbbcffedc7aeff0493179a5fcdf50` | `5ddaa42d04e885be6e9181f005ddfb0a48121282` | `yes` (moved since 24 Dec) |
| `kiorly-provider-sites` | `56fe4174461db846be9e3059ca874d05a787d0de` | `3cb372dcf178629cd4037dcf5107b9370f5a14ab` | `yes` (moved since 24 Dec) |
| `kiorly-radiology` | `ab809711174c3d131a2d9fc2dcd884d82a4418e6` | `8a83d99d05b9bc0e6d9b92bbb7275764e54a8248` | `yes` (moved since 24 Dec) |
| `kiorly-workspace` | `75fdb7b9c798d040c67286dfc9d4ebacb9eba84c` | `c09661dbadea10a5a7e96bd3cdb94bfe9d9ce505` | `yes` (moved since 24 Dec) |

Evaluator commands run from this branch worktree (`node launch-gates/launch-eval.mjs --json ...`, realpath invocation; no file writes by evaluator):
| Run | Manifest | `--remote-heads` | Exit code | Verdict | `summary` | `candidateIssues` count |
|---|---|---|---|---|---|---|
| Before update (control) | old 24 Dec manifest from `git show origin/main:...` | current measured 13 heads JSON | `1` | `NO_GO` | `PASS 0, FAIL 1, BLOCKED 5, STALE 0, NOT_RUN 14, mandatory 20, declaredMismatches 0` | `13` (every candidate repo sha reported `behind remote head`) |
| After update | updated `launch-gates/launch-manifest.json` | none (plain run on committed manifest) | `1` | `NO_GO` | `PASS 0, FAIL 1, BLOCKED 5, STALE 0, NOT_RUN 14, mandatory 20, declaredMismatches 0` | `0` |
| After update with explicit heads | updated `launch-gates/launch-manifest.json` | current measured 13 heads JSON | `1` | `NO_GO` | `PASS 0, FAIL 1, BLOCKED 5, STALE 0, NOT_RUN 14, mandatory 20, declaredMismatches 0` | `0` |

Exact non-PASS breakdown from the after-update evaluator output (bound to candidate `observed-main-heads-2026-12-26`):
- The single `FAIL` (`declared=FAIL`, `effective=FAIL`, `declaredMismatches=0`) is **G19** — not G01.
- `G01` (and G02, G03, G04, G05, G08, G09, G10, G11, G12, G14, G15, G16, G17 = 14 gates) has `status: NOT_RUN` and `effective: NOT_RUN`.
- The 5 `BLOCKED` gates are **G06, G07, G13, G18, G20** (declared and effective `BLOCKED`).
- `STALE` is 0 because gate evidence SHA sets only apply to gates whose declared status is PASS (`evaluateGate` returns early at L123 when `g.status !== 'PASS'`), and **0 gates are declared PASS** in this manifest (`declared` histogram: `FAIL: 1, BLOCKED: 5, NOT_RUN: 14`). None of the old or new gate evidence was altered.

### 11.2 Artifact bindings for corrected claims (MEASURED `gh pr view` / `gh run view` in session)
| Item | Exact artifact binding | Measured value / command | Label |
|---|---|---|---|
| PR 675 merge state | Clinic PR #675 | `gh pr view 675 --repo mshall/kiorly-clinic` -> `state=MERGED`, mergeCommit `afeeb8f1f05b03493f7262ddcd6df1d9869f3a1a`, `mergedAt=2026-12-25T23:16:56Z` | MEASURED |
| PR 695 merge state | Clinic PR #695 | `gh pr view 695` -> `MERGED`, mergeCommit `d241cbbc653d05c67e864f00810bf13e2d601b18`, `mergedAt=2026-12-26T00:31:10Z` | MEASURED |
| PR 678 merge state | Clinic PR #678 | `gh pr view 678` -> `MERGED`, mergeCommit `701fbac5d8fea471cad9a499f71093f34dd84388` (current Demo build sha named in W568/section 10) | MEASURED |
| PR 669 merge state | Clinic PR #669 | `gh pr view 669` -> `MERGED`, mergeCommit `0857c42c0bb6d58c9af65a49a9b798ca4c9060bd` | MEASURED |
| PR 702 merge state | Clinic PR #702 | `gh pr view 702` -> `MERGED`, mergeCommit `c60392ef7d3cb6a3fb549274a919a5ac4663f473`, `mergedAt=2026-12-26T02:41:13Z`; TEST Demo image not rebuilt (UNVERIFIED on TEST until deploy) | MEASURED / UNVERIFIED on TEST |
| Local journey run (PR head) | `mshall/kiorly-clinic` Actions run `51788780793` | `gh run view` -> `status=completed, conclusion=success, event=pull_request, headSha=68431006f8b70d1d5604eb7fa949cfec4244923f, workflowName=Business-only journey` | MEASURED run metadata; journey result FIXTURE_TESTED |
| Local journey run (main dispatch) | `mshall/kiorly-clinic` Actions run `51929295062` | `gh run view` -> `status=completed, conclusion=success, event=workflow_dispatch, headSha=5d0c8718e491d429c53e1a099ca0c5dc569d9263`; `git merge-base --is-ancestor 5d0c8718... origin/main` exit `0` | MEASURED run metadata; journey result FIXTURE_TESTED |
| S19 25 Dec release run | `mshall/kiorly-provider-sites` run `51780890590` | `gh run view 51780890590 --repo mshall/kiorly-provider-sites` -> `completed, conclusion=failure`, workflow `Deploy to kx-test`, head `ad5d572a296a1036873af3a9bc1ee72dbf1590e6`, jobs `build=success`, `release / release=failure` (returns 404 in `mshall/kiorly-clinic`) | MEASURED run metadata |
| S20 25 Dec revert run | `mshall/kiorly-provider-sites` run `51784054288` | `gh run view 51784054288 --repo mshall/kiorly-provider-sites` -> `completed, conclusion=failure`, head `3cb372dcf178629cd4037dcf5107b9370f5a14ab`, jobs `build=success`, `release / release=failure` | MEASURED run metadata |

### 11.3 Remaining unresolved items after this reconciliation (no status upgraded)
- Founder MFA session items S04 review, S10 apply and S11 approval remain founder-only; S04 still needs a Demo-only platform reviewer provisioning decision/build first, and S11 needs the DIRECT_SITE credential db-seed issuer action + image rebuild first.
- S16 remains `PARTIAL` on TEST Demo by coordinator verdict; C1's window record must state explicitly whether coordinator accepts priced S16T as the S16 closure verdict or requires seeded-org S16 (never count both).
- S19/S20 remain narrower on TEST (Provider Sites on 25 Dec under `failure`-conclusion workflow runs; Clinic S20 `NOT EXERCISED` gap G-CR; neither re-run in W568). Smoke classification of static hosts `app`/`admin` during a hold (`scripts/kx-test-smoke.mjs` in workspace, section 3 row 6) is still open — K8 workspace code edit awaits narrow test-file claim clearance (`REQUEST` 10:20Z); classification fix proposal root cause is already documented in `_docs/separation/BUSINESS_ONLY_JOURNEY_TRIGGER_AUDIT_2026-12-27.md` cross-references and section 1 rows S19/S20 here.
- C6 is `NO_GO` (not eligible for founder review); LIVE C8 `NOT STARTED`; nothing here is marked VERIFIED.

`[creative-tools]` non-UI evidence docs task: six creative MCPs considered and skipped (not design work); 0 calls, 0 credits.
