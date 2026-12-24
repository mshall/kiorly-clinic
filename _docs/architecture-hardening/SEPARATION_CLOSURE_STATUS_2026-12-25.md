# Separation closure status, refreshed with current evidence (W244, V20.2 section 16 input)

Status: **evidence snapshot, not a closure and not a signature.** Docs only. Nothing was deployed, rerun, flipped or edited outside this file, the claim row, the knowledge note and one mailbox FYI. No gate, manifest, registry, tracker or evidence record was changed. Public repo: no account ids, hosts, IPs, secrets or private findings (private detail is cited by count only).

Evidence labels: BUILT, FIXTURE_TESTED, MERGED, CI_VERIFIED (exact-head green run), MEASURED (run or read by W244 today), CODE-READ, UNVERIFIED, DEPLOYED. **Nothing below is VERIFIED ON TEST for a gate.** "YES" means the question as worded is answered at the stated label; it never means launch-ready.

Observation window: system clock 24 Dec 2026, 13:18Z to 13:35Z (file name follows the task). Baseline for "changed since" is the W204 closure draft (`_docs/v20-2/CLOSURE_REPORT_DRAFT_2026-12-25.md`, facts observed 08:54Z the same day).

## 0. Headline

| Item | Value (MEASURED today) |
|---|---|
| Launch verdict | **NO_GO**. Evaluator over G01-G20: PASS 0, FAIL 1 (G01), BLOCKED 5 (G06, G07, G13, G18, G20), NOT_RUN 14, mandatory 20, declared mismatches 0 (same counts as the draft) |
| VERIFIED gates | **0 of 19** evaluated gates (G20 reserved) |
| Registry statuses of G01-G19 (fresh derive from fresh facts, not written) | FAILED 1 (G01), CI_VERIFIED 1 (G02), MERGED 5 (G03, G04, G11, G15, G19), IMPLEMENTED 7 (G05, G09, G10, G12, G14, G16, G17), FIXTURE_TESTED 1 (G08), BLOCKED 4 (G06, G07, G13, G18) |
| Tooling health | `launch-gates` tests 89 of 89 pass, 0 skipped; `ledger-check` PASS (19 rows, 0 stale, 0 missing evidence) |
| Separation | **Not proven complete.** One physical database; AH-C2 acceptance map 0 of 15 MET (10 NOT MET, 4 PARTIAL, 1 PENDING, from `AH-C2-WS10-EVIDENCE-MAP`, not re-derived) |
| Closure questions | 16 answered: **YES 2, PARTIAL 8, NO 6** (unchanged count vs the draft; wording of the questions is still the W204 reconstruction, see section 3) |
| TEST health (public GETs, no auth) | build id `795e5b6c` (Marketplace web and admin), API readiness `ready`, Clinic readiness `ok` with database `ok` |

### Changed since the 24 Dec handoff draft (08:54Z)

| Change | Evidence |
|---|---|
| G01 re-measured against the private ledger: sections reconciled **33 of 33** (was 30 of 33), contributors acknowledged **9 of 11** (was 3 of 11), unresolved ownership conflicts 0; **critical open still 728 in 32 sections, 34 gaps** | MEASURED: `check-traceability` with the private ledger directory; counts only |
| Provider R3 migration step merged: provider-services #113 `64653664` (was OPEN) | MERGED, `gh` today |
| Smoke "Marketplace expected down" mode merged: workspace #563 `684958ef`; S0 status-aware merged: Clinic #544 `65d3b29a`; boundary fitness F-10..F-12 merged: workspace #535 `1c071248` | MERGED, `gh` today |
| Provider R6 4 to 0 (provider-services #114 `a06e43b0`) **and then a new R6 = 1** at current provider main: shared module `flag-snapshot` (new in the platform pin) has no zone | MEASURED, section 8 |
| `PAY_E2E_PENDING` 9 to 5 to **2** (E02, E06 remain); marketplace #508 `ae0b1462` merged | CODE-READ of the manifest and matrix on marketplace main `fc796552`; CI on #508 was green per merge |
| TEST moved to build `795e5b6c`; provider image re-released after an expired-image failure (ECR retention not yet fixed: D-T pending the founder) | public build-id GET; mailbox status of the runner; D-T row |
| G06 business-level re-run on three more TEST builds, still PARTIAL (latest at 13:09Z on `795e5b6c`) | REAL_TEST evidence files in workspace main, not manifest-valid records |
| AH-C2 WS4: first scratch restore rehearsal: 601 tables restored from the 20 Dec dump, 36 tables differ in row count (expected, dump is 4 days old), S3 dump unreadable from the host (403) | MEASURED (DeepSeek, doc on main) |
| Anonymous `POST /api/v1/bookings` on TEST now answers **401** (was 404 in AH-A2 on 24 Dec) | MEASURED today by a bodiless unauthenticated request; check 2 of AH-A2 can be re-run |
| Main CI is green on every product repo's latest completed run; the four product "Deploy to kx-test" failures reported at 12:30Z have since succeeded or skipped | `gh run list`, MEASURED |
| Marketplace main CI on `fc796552` is still queued/running; the previous main run was cancelled by the newer push and is what holds G03/G04/G05 one rung low in the collector | MEASURED; see section 2 note |

## 1. Method (what was run, all read-only)

| Step | Command or source | Result |
|---|---|---|
| Fresh checkouts in a scratch dir | `git archive` of marketplace `origin/main` (`fc796552`), shallow fetch of provider-services (`2d6cb081`), workspace (`9e8394bc`), backend-components at the two pinned refs | scratch only, removed afterwards |
| Launch evaluator | `node launch-gates/launch-eval.mjs` on Clinic `origin/main` | NO_GO, counts above |
| Fact collector | `collect-facts.mjs --out <scratch>` twice (second with the private ledger directory available), then `derive` in memory | 13 repos, 58 probes, 37 ok, 21 failed, 0 unobserved (19 absent REAL_TEST evidence records, the G01 traceability failure, and the cancelled marketplace main run) |
| Boundary scanner R1-R6 | marketplace `lint-boundaries.mjs`, `data-split.mjs check`, `ownership-registry.mjs --check`; workspace `tools/fitness/boundary-r1-r6.mjs` on marketplace and provider-services, raw (no baseline, no allow-list); shared package sources copied from the pinned ref minus spec files | section 8 |
| Run history | `gh run list` on every product repo main | green, see section 0 |
| TEST health | three unauthenticated GETs (build id, two readiness endpoints) and one bodiless unauthenticated POST-route probe by GET | section 0 |
| Not done | no deploy, no workflow dispatch, no rerun, no flag change, no TEST write, no private-ledger edit | |

Honest limits: the scanner ran on a reconstruction of the vendored package (pinned source tree minus `*.spec.ts`, which is what the pack step ships), not on a full `npm ci`; the marketplace repo's own `lint-boundaries` and the workspace scanner agree (both 0). Facts and the manifest were not committed (`launch:derive --write` would edit tracked files owned by the W165 lane).

## 2. Gates G01-G20

Status = evaluator verdict today (fresh facts) / registry rung. "Next" is the exact next action; nothing here sets a gate. Owner = lane named in the manifest, plus the current agent where the tracker names one.

| Gate | Evaluator / registry | Current evidence | Owner | Exact next action |
|---|---|---|---|---|
| G01 requirements traced, critical work and conflicts cleared, contributors acknowledged | **FAIL** / FAILED | MEASURED: sources 3/3 verified; sections 33/33 reconciled; contributors 9/11 acknowledged (Cursor, Kimi, Codex still POSTED for v20 and v21); conflicts 0/0; **critical open 728 in 32 sections; 34 gaps** (32 section gaps + 2 contributor gaps) | coordinator; DeepSeek proposed for 227 rows | Coordinator decides the W212 counting rule and owners for 1,443 UNASSIGNED rows (proposal in W212 notes); founder S02 risk-owner appointments and ACK path for the three unreachable contributors; then owners work rows. Agents cannot clear this alone |
| G02 independent provider repo, clean build and CI, distinct deploy, rollback | NOT_RUN / CI_VERIFIED (provider main CI success at `2d6cb081`, run 51589438058) | CI_VERIFIED; no REAL_TEST record; `no-copies` still 4 (3 SQL plus the lock file) so G02 stays NOT PROVEN | provider-separation lane; DeepSeek (AH-C2) | Land AH-C2 ownership transition or classify the 4 as immutable history with tests (#108 open); then clean-checkout build with distinct digests and an independent deploy and rollback run recorded as `launch-gates/evidence/G02.json` |
| G03 R1-R6 all zero across the estate | NOT_RUN / MERGED | MEASURED: marketplace R1-R6 = 0/0/0/0/0/0; provider R1-R5 = 0, **R6 = 1** (`flag-snapshot`); strict ownership variant R4 = 4 (informational); hidden copies (`no-copies` 4) outstanding | boundary lane; W211 (zones), DeepSeek (no-copies) | Add `flag-snapshot` zone entries (provider zones file; marketplace classification before its next platform pin bump), put the scanner in a CI job, resolve the 4 copies, then REAL_TEST record |
| G04 single data-write owner, forbidden cross-role access denied, reconciliation, rollback | NOT_RUN / MERGED | Matrix 274 = 116 PROVIDER + 5 ALL + 112 PLATFORM + 41 MARKETPLACE; 150 transitional; roles one login per DB equals owner; no negative permission test run | data-split lane; DeepSeek, Claude reviewer | Coordinator design review of WS2 (ledger and baseline) and WS3 (roles) unblocks DeepSeek; then rehearsal on TEST under a lock |
| G05 real provider, identity, booking, payment-sandbox, messaging-sandbox contracts | NOT_RUN / IMPLEMENTED | Signed-port clients built; real remote use on TEST UNVERIFIED (W84 B8) | service-ports lane | Contract run against the deployed TEST pair; depends on the collector seeing a green marketplace main run |
| G06 Marketplace stopped, direct provider operation continues | **BLOCKED** (needs G02, G05 at DEPLOYED_TEST) / BLOCKED | REAL_TEST manual probe on build `795e5b6c`: Marketplace health 502 while stopped, provider specialties and care-types 200, restored; **PARTIAL**. Not exercised: provider website operation (site flag off), CLINIC_LINK booking, widget, onboarding, zero Marketplace requests in the provider log, attribution outbox queueing | separation QA; DeepSeek | Full G06 spec in one TEST window under the lock; produce a valid manifest record |
| G07 Provider stopped, Marketplace browsing stays up on stale-safe projections | **BLOCKED** / BLOCKED | Last REAL_TEST was pre-split build (PARTIAL) | separation QA | Run on the current build after G02 and G05 reach DEPLOYED_TEST |
| G08 Clinic stopped, independent Pharmacy Switch and one more product | NOT_RUN / FIXTURE_TESTED | Dry-run evidence only; single-writer gap doc present | switch lane | Real TEST run (hub readiness doc lists prerequisites) |
| G09 last-slot concurrency, exactly one reservation | NOT_RUN / IMPLEMENTED | Fixture matrix green (W172); only a pre-split PARTIAL on TEST; booking flags OFF; anonymous bookings route now reachable (401) | booking lane | Re-run AH-A2 check 2 and the G09 drill in a TEST window; enabling booking flags is the founder's gate |
| G10 payment outage and late callbacks | NOT_RUN / IMPLEMENTED | Two-service Pay lifecycle matrix: 19 GREEN of 21, 2 RED-EXPECTED; earlier TEST evidence was `mockOnly` | payments lane; W26 | Pay smoke with `KX_PAY_ORCHESTRATION` and the care-hub gate on TEST (flag decision is the founder's), close E02 and E06 |
| G11 delayed, duplicated, reordered events | NOT_RUN / MERGED | Earlier TEST drill BLOCKED on transport; AH-C2 WS5 outbox/inbox plan only | events lane; DeepSeek | Provide TEST transport (WS5), then drill |
| G12 Control Center and shared dependencies stopped | NOT_RUN / IMPLEMENTED | Dry-run only; flag consumer adoption in flight (Radiology #71, Dental #73 open, Lab/Pharmacy/Clinic claimed); Marketplace-free snapshot origin UNVERIFIED | platform lane; W196, W201, W218 | Merge adoption PRs on exact-head green, then drill |
| G13 independent deploy and rollback, both orders | **BLOCKED** (needs G02) / BLOCKED | Cases A-H all UNVERIFIED; blockers fixed in code (section 7) | release lane; W185/W195, W189 | Request the TEST window and run A-H with `rr-evidence` records |
| G14 enabled-by-default sweep | NOT_RUN / IMPLEMENTED | Policy approved; sweep tests exist; LAUNCH_LOCKED and MFA-gated stay OFF by design | flags lane | Run the sweep on the current estate; flag flips of locked flags are founder-only |
| G15 provider websites and six journeys on real TEST screens | NOT_RUN / MERGED | No provider-site host on TEST (W235); renderer a11y slices merged; ingress and DNS are a founder gate | provider-sites lane | Deploy design review, then journeys once a TEST host and route exist |
| G16 inherited requirements, zero unresolved | NOT_RUN / IMPLEMENTED | Same ledger as G01 (728 critical open) | coordinator | Follows G01 |
| G17 security, isolation, privacy, a11y, load, backup restore | NOT_RUN / IMPLEMENTED | WS4 scratch restore partial; AH-S1 audit PLANNED | security and QA | Full restore from the latest backup (needs a working host access path), load and a11y runs |
| G18 AWS TEST verified against exact artifacts; Egypt hosting qualification | **BLOCKED** / BLOCKED | Depends on G06-G17 at RUNTIME_VERIFIED | release lane | After the drills; hosting qualification is outside agent reach (no production or Huawei work) |
| G19 zero incremental GitHub spend, trustworthy merge checks | NOT_RUN / MERGED | Policy and audits merged; billing banner item D-E-BLOCKER is the founder's | release lane | Produce the spend audit evidence; no billing change by agents |
| G20 founder approval and launch-state signature | **BLOCKED** (reserved) | Reserved by design; never evaluated, set or copied by tools | **founder only** | None for agents. Prepared, not executed |

Collector note (proposal, not changed): the `mainCi` probe takes the newest run of the workflow even when it was cancelled by a newer push (`drain-superseded-ci` on marketplace main). At collection time that dropped G03, G04, G05 one rung (CI_VERIFIED to MERGED/IMPLEMENTED) although the previous completed run was green. Suggest the W165 lane treat "cancelled because superseded" as unobserved and use the newest completed run; the gate meaning is unchanged (a gate still needs a REAL_TEST record to PASS).

## 3. The 16 closure questions

**The founder's V20.2 text, and therefore the exact wording of the 16 questions, is still not in the repo, the mailbox or the private findings** (searched again; same result as W204). The wording below is the W204 reconstruction; the coordinator or founder must confirm it. Do not present Q1-Q16 as the original questions. "Chg" marks what moved since the draft.

| # | Question (reconstructed) | Answer | Current evidence | Gap | Chg |
|---|---|---|---|---|---|
| Q1 | Are Marketplace and Provider Services independent products (own code, build, CI, artifacts, identity, deploy, rollback; G02)? | **PARTIAL** | Provider main CI success `2d6cb081` (MEASURED); marketplace main CI on `fc796552` running; each repo deploys by its own workflow. Classification: marketplace 0 PROVIDER modules, 41 MARKETPLACE, 47 SHARED (MEASURED); provider 45 PROVIDER + 47 SHARED + 1 unzoned | No G02 record, no distinct-digest clean-build proof, no independent deploy and rollback run; `no-copies` 4; shared database. Provider `Deploy to kx-test` on `2d6cb081` failed at the "re-release only, pinned image must already exist" step (CODE-READ of the job step name; cause UNVERIFIED, consistent with the open ECR retention item D-T) | CI state, deploy failure |
| Q2 | Findings A (`kiorly` package ownership) and B (`partnerIntakeNonce` owner) resolved? | **YES** (code and registry level) | Merged PRs per W157/W158 (not re-opened); marketplace `data-split check` OK and `ownership-registry --check` OK (MEASURED: 591 models mapped, 0 cross-zone bridges, 102 module roots owned) | Provider's own database for the nonce table is a model, not applied on a separate DB (AH-C2) | evidence refreshed |
| Q3 | Is database independence verified (three DBs, roles, negative tests, restore, rollback, reconciliation)? | **NO** | AH-C2 map: 0 of 15 MET. WS4 scratch restore: 601 tables restored, exit 0, 36 tables differ (dump 4 days old), S3 dump 403 from host (MEASURED by DeepSeek). Provider migrate step #113 merged (guarded, dry-run default, shared ledger skipped) | Three target DBs not created; roles not split; no negative tests; no checksum compare, no cutover or rollback rehearsal; WS2 and WS3 await the coordinator design review | WS4 evidence, #113 merged |
| Q4 | Are duplicates and copies closed (`no-copies`, four migration duplicates)? | **PARTIAL** | Manifest-based `no-copies` merged earlier; ceiling 4 unchanged; #108 (manifest refresh) open | Four duplicates open pending the AH-C2 transition or an evidenced immutable-history classification; weekly refresh needs an owner repo setting | none |
| Q5 | Does Business run when Marketplace is absent (audit conditions A-L)? | **PARTIAL** | W160 audit CODE-READ; marketplace R1-R6 = 0 and provider R1-R5 = 0 (MEASURED) | F-01 (P0, partner webhook auth reads a Marketplace-owned table) has a design and an owner decision (Provider) but **no fix PR open**; backend-components #120 (profile-scoped secrets, F-04) still open; D15 open; nothing run with Marketplace absent on TEST | scanner evidence |
| Q6 | Is the provider-site console independently hosted and applicant routes served by provider services? | **PARTIAL** | Not re-measured (merged slices per the draft) | D15/D16 hosting UNVERIFIED; revocation drills not run; no provider-site host on TEST; P7 deletion unapproved | none |
| Q7 | Direct bookings with Marketplace absent, one inventory, no double booking? | **PARTIAL** | Merged slices per the draft (#509, #518, #526, #535 and component PRs); anonymous bookings route on TEST now answers 401 instead of 404 (MEASURED) | Flags OFF, nothing deployed for these features; G09 drill NOT_RUN; Marketplace channel keeps two slot-check gaps | route reachable |
| Q8 | Is payment authority single-owner and independent, pay smoke verified? | **NO** | Merged: owner payer binding and exclusive guard (backend-components #109, #111), owner port and `payReads.listBySubjectRef` (#110), claim-state derivation and reconciliation job, flag off (#113), provider real-Postgres binding test (#89), marketplace Passport finance through the owner (#508). `PAY_E2E_PENDING` = 2 (E02, E06); matrix 19 GREEN, 2 RED-EXPECTED | **Pay smoke UNVERIFIED** (gates off on TEST); receipts and `/me/payments` ownership (AH-C1.f), remaining embedded-Pay callers (AH-C1.g), marketplace-side recovery (AH-C1.e) not done; ADR-215 PROPOSED; D2 undecided (founder). TRACKER rows b-d still read NOT STARTED although the PRs above are merged (the TRACKER is the coordinator's file) | pending 9 to 2, sub-rows merged |
| Q9 | Business-only profile from an empty environment, 20-step journey, without Marketplace? | **PARTIAL** | Profile, static gate and journey 20 PASS locally and in CI (Clinic #525); S0 status-aware merged (#544); smoke expected-down merged (workspace #563); hold tooling merged (#562) | **Not run on TEST** (lock, acknowledgement, coordinator approval needed); S10 and S11 NOT_LOCAL; #120 open | S0 and smoke merged |
| Q10 | Drills G06-G13 passed on TEST? | **NO** | G06 business-level PARTIAL on four builds, latest `795e5b6c`; G07, G09 PARTIAL on pre-split builds; G10 mock-only; G11 BLOCKED; G08, G12, G13 dry-run | No valid REAL_TEST manifest record for any gate; G07-G13 not run on the separated build | G06 re-runs |
| Q11 | Flags and remote config without Marketplace or Control Center (AH-C4)? | **PARTIAL** | Shared slim pack merged; adoption PRs open (Radiology #71, Dental #73) or claimed (Lab, Pharmacy, Clinic); Lab #38 merged | Marketplace-free snapshot origin on TEST UNVERIFIED; four consumer copies remain until adoption merges; AH-C4 G1 needs the platform DB | adoption in flight |
| Q12 | Survives long outages and tenant mix-ups (outbox, isolation sweep)? | **PARTIAL** | Fixture-level, per the draft; Clinic payments tenant check fixed (#536) | Nothing deployed; AH-F1 not run | none |
| Q13 | Is launch-gate evaluation truthful and automatic? | **YES** (tooling) | 89 of 89 launch tests; `ledger-check` PASS; fresh collect and derive reproduce the evaluator verdict with 0 declared mismatches (MEASURED) | The instrument reports 0 of 19 verified; guard is procedural, not server-enforced; collector cancelled-run behaviour (section 2); facts are not committed | re-run today |
| Q14 | Release/rollback cases A-H verified on TEST with the seven points? | **NO** | All eight UNVERIFIED; section 7 | No TEST window; B6 open | blockers merged |
| Q15 | V21 entry P1-P5 met? | **NO** | Section 9: PASS 0, PARTIAL 3, FAIL 2 | P3 and P5 fail | P2 evidence refreshed |
| Q16 | Ready for the founder to consider launch? | **NO** | Evaluator NO_GO; G01 FAIL | 0 of 19 verified; G20 and signature are the founder's | none |

## 4. Business without Marketplace: independent E2E status

| Layer | State | Label |
|---|---|---|
| Profile (9 services, forbidden hosts, env keys, databases), static gate with negative fixture and mutations | merged (Clinic #525) | FIXTURE_TESTED |
| 20-step journey, real Clinic API, empty private DB, Marketplace refused everywhere | 20 PASS locally and in CI; S10 (site publish) and S11 (direct booking) NOT_LOCAL | FIXTURE_TESTED |
| TEST runner `aws-test-journey.sh` | dry-run by default; needs lock, acknowledgement, coordinator approval, Marketplace hold; S0 handles an edge 5xx only with the hold recorded | BUILT, never run on TEST |
| Marketplace hold on TEST (`--hold`) and smoke expected-down mode | merged; never run on TEST | FIXTURE_TESTED |
| Independence harness (IND-01..20, RV-01..05) | skeleton draft PR provider-services #76 (draft, open) | FIXTURE_TESTED skeleton |
| Secrets without Marketplace values (F-04) | backend-components #120 open (review requested from DeepSeek) | CI green, not merged |
| Partner webhook authentication (F-01 / D10) | owner decided (Provider); design only, **no PR** | CODE-READ |
| Business web UI and site renderer location (G1) | not in a Business repo; renderer split decision pending (W248 claim for a single authoritative renderer) | UNVERIFIED |
| Business mobile optional provider origin | merged (business-mobile #30); not deployed | FIXTURE_TESTED |
| Drill G06 (Marketplace down) | PARTIAL on TEST, see section 2 | REAL_TEST partial |

**Missing for a closure claim:** a TEST window run of the journey with the Marketplace held (S0-S20), including S10 and S11; F-01 fix merged and proven; #120 merged and adopted; the Business web and renderer owner; the three-database split so "no Marketplace database" is physical (AH-C2 criterion 12 is PARTIAL).

## 5. AH-C2 provider database independence

| Item | State |
|---|---|
| Founder approval | Three logical databases on the existing instance, TEST only, approved 23 Dec |
| Physical state | One shared database (MEASURED earlier on TEST; not re-measured today). TEST database count 7 per WS3 evidence; target three DBs not created |
| Acceptance criteria | 0 MET / 4 PARTIAL (4, 11, 12, 14) / 10 NOT MET / 1 PENDING (independent verification), per the WS10 map; WS4 now adds partial evidence for 8 and 13 but both stay NOT MET |
| Ownership closure | 274 models = 116 PROVIDER + 5 ALL + 112 PLATFORM + 41 MARKETPLACE; non-owned 153 = 3 explicit contract representations + 150 transitional |
| Workstreams | WS1 done; WS2 and WS3 (v2) **awaiting the coordinator's design review**; WS4 first scratch rehearsal done (partial, S3 access finding); WS5-WS9 plans; WS10 map |
| Related | provider-services #113 (guarded additive migrate step) merged; `no-copies` 4; F-01 / D10 partner registry owner decided, not implemented |
| Next action | Coordinator reviews WS2 and WS3; DeepSeek fixes the host's access path to the latest backup and repeats WS4 with checksums; then create the three DBs on TEST under a lock |

## 6. Payments sub-rows and failure drills

| Item | State | Label |
|---|---|---|
| `PAY_E2E_PENDING` | **2** (E02 associate payer, E06 Passport visibility); was 9 at W108, 5 at `342c2f3c`; ceiling 2; matrix 19 GREEN and 2 RED-EXPECTED | CODE-READ on marketplace main |
| AH-C1.a design | done (W107) | CODE-READ |
| AH-C1.b owner single authority (payer binding, one link per key, exclusive) | merged (backend-components #109, #111) | CI_VERIFIED per merge |
| AH-C1.c owner port and reads | merged (#110; provider #89 real-Postgres test) | CI_VERIFIED per merge |
| AH-C1.d Passport finance through the owner | merged (marketplace #508) | CI_VERIFIED per merge |
| AH-C1.e claim state machine, reconciliation | owner side merged, flag off (#113); marketplace side not started | MERGED partial |
| AH-C1.f receipts and `/me/payments` by the owner | not started | NOT STARTED |
| AH-C1.g remaining embedded-Pay callers | not started | NOT STARTED |
| AH-C1.h ADR-215 and D2 | ADR PROPOSED; D2 options memo done; D2 is the founder's | PENDING |
| Pay smoke on TEST | UNVERIFIED (gates off) | UNVERIFIED |

Sub-row states come from merged PR titles and the manifests; the TRACKER still shows b to g as NOT STARTED and needs the coordinator's update. Depth of each merged PR was not re-read.

| Drill | Last evidence | Status |
|---|---|---|
| G06 | four business-level runs on current builds, latest `795e5b6c`; manual SSM stop and restore | PARTIAL |
| G07 | pre-split build only | PARTIAL, stale |
| G08 | dry-run | not run |
| G09 | pre-split build only | PARTIAL, stale |
| G10 | pre-split, `mockOnly` | does not count |
| G11 | pre-split, BLOCKED on transport | BLOCKED |
| G12, G13 | dry-run | not run |
| AH-F1 experiments A-L | runbook only | none run |

## 7. Release and rollback matrix A-H

All eight cases are **UNVERIFIED**; G13 is BLOCKED. A merged fix is not a verified case.

| Case | Meaning | Status | Blockers |
|---|---|---|---|
| A | Upgrade Marketplace, Provider unchanged | UNVERIFIED | none |
| B | Upgrade Provider, Marketplace unchanged | UNVERIFIED | B7 fixed (workspace #561) |
| C | Roll back Marketplace only | UNVERIFIED | none |
| D | Roll back Provider only | UNVERIFIED | R-G1 fixed (provider #110), B7 |
| E | Shared package upgrade in one consumer | UNVERIFIED | none |
| F | Upgrade a Business product with Marketplace down | UNVERIFIED | S0-STOP merged (#562), SMOKE-S0 merged (#563), S0-JOURNEY merged (Clinic #544); never run on TEST |
| G | Backward-compatible DB change, older versions work | UNVERIFIED | **B6 OPEN** (shared ledger); R3 migrate step merged (provider #113) but unverified on the host |
| H | Recover from a failed deployment without data loss | UNVERIFIED | B7, R-G1 fixed; B6 open |

Documentation lag: `scripts/release-rollback/case-matrix.json` still records SMOKE-S0 and S0-JOURNEY as OPEN and R3 as DECIDED_NOT_IMPLEMENTED, and the matrix doc says the same. Owner (W189/W195) should update the blocker states in a PR citing `684958ef`, `65d3b29a` and `64653664`. The host script that restarts the whole compose project may restart a held Marketplace (UNVERIFIED).

## 8. Boundary scanner (R1-R6), raw, today

| Repo and head | R1 | R2 | R3 | R4 | R5 | R6 | Denominators |
|---|---|---|---|---|---|---|---|
| marketplace `fc796552` (workspace scanner, original semantics) | 0 | 0 | 0 | 0 | 0 | 0 | 1,640 files, 88 modules (41 MARKETPLACE, 47 SHARED, 0 UNCLASSIFIED), 2,469 import edges, 1,275 model accesses, 591 models, 812 shared-package files |
| marketplace own `lint-boundaries` | baseline empty, inflight empty: 0 known, 0 new, 0 failing | | | | | | |
| provider-services `2d6cb081`, original semantics | 0 | 0 | 0 | 0 | 0 | **1** (`flag-snapshot` has no zone) | 1,270 files, 93 modules (45 PROVIDER, 47 SHARED, 1 UNCLASSIFIED), 1,994 import edges, 679 model accesses, 274 models, 831 shared-package files |
| provider-services, strict ownership variant | 0 | 0 | 0 | 4 (informational) | 0 | 1 | same |

The new R6 comes from the shared package's new module, present at the provider's pin and not at the marketplace's older pin; the marketplace will show the same R6 on its next pin bump unless its classification file gets an entry first. Not a real R1/R2 finding.

## 9. V21 entry P1-P5

Verdict **NOT MET**; V21 stays WAITING_FOR_MARKETPLACE_SEPARATION. No extraction, repo, manifest or registry row was started.

| # | Verdict | What changed since the W167/W197 evaluation |
|---|---|---|
| P1 independent repos, clean builds, CI, deploy, rollback | PARTIAL | provider main CI green again; marketplace main CI pending; G02 record absent |
| P2 raw R1-R6 = 0 on both repos | PARTIAL | **Raw re-run done**: marketplace all 0 with empty baselines; provider R6 = 1 (new `flag-snapshot`); one small additive fix away |
| P3 data ownership, single writers, routed paths | **FAIL** | shared database; AH-C1.f/.g and marketplace-side recovery open; D10/F-01 open; AH-C3 mostly not started |
| P4 both deployed on TEST, drills, independent deploy and rollback | PARTIAL | G06 PARTIAL on the current build; digest equality per service UNVERIFIED; G07, G13 not run |
| P5 verdict record | **FAIL** | cannot be recorded before P1-P4 close |

## 10. Top blockers, owners, and who can unblock now

| # | Blocker | Owner | Agents can do now | Founder-only |
|---|---|---|---|---|
| 1 | G01: 728 critical open, owner gaps, counting rule, 3 unreachable contributors | coordinator | Coordinator decides the rule and owners (W212 proposal); DeepSeek takes proposed rows | Contributor ACK path, S02 risk-owner appointments |
| 2 | AH-C2 three databases (G02, G04, G13, Q3, V21 P1 and P3) | DeepSeek; coordinator reviews | Design review of WS2 and WS3; fix host backup access; repeat WS4 with checksums; DB creation on TEST under a lock | Any production data move; the three review gates as defined |
| 3 | No REAL_TEST records anywhere (G06-G13, A-H, Business journey, pay smoke) | coordinator holds the TEST lock | Prepare one window plan in the order: G06 full, journey with hold, A-H, G07-G13, pay smoke; scripts and runbooks exist | W204 lists authorising TEST windows as a founder item; flags that gate Pay and booking are founder decisions |
| 4 | TEST release stability: ECR retention for the provider image not applied (provider re-release failure today) | whoever holds the infra path | Nothing beyond the prepared plan (workspace #566 open) | **D-T** privileged apply |
| 5 | Payments: pay smoke, AH-C1.e-.h, E02, E06 | W26, DeepSeek | Build and merge f and g PRs; update the tracker rows (coordinator) | **D2** instalment model, ADR-215 acceptance |
| 6 | F-01 / D10 partner registry on a Marketplace table (P0) | provider lane with DeepSeek (schema) | Implement the decided owner move behind the owner gate; merge #120 after review | none |
| 7 | Provider R6 = 1 (`flag-snapshot`), scanner not in CI | W211 / boundary lane | Small additive zone PRs (provider zones, marketplace classification); scanner CI job | none |
| 8 | Release blockers: B6 open; case-matrix states stale | W189 / W195 | Update `case-matrix.json` blockers citing merged SHAs; B6 follows AH-C2 | none |
| 9 | Collector counts cancelled superseded runs as non-green | W165 lane | Propose the change with a negative test; then recollect and derive (`--write`) on a green marketplace head | none |
| 10 | Server-side launch guard (rulesets, environment reviewers, trust limits) | founder | none | Founder admin settings |
| 11 | G20, launch-state signature, MFA-gated and LAUNCH_LOCKED flags | founder | none | Founder only; prepared, not executed |

## 11. What was not done

No deploy, rerun, flag change or TEST write; no Huawei, production, real data or payment contact; marketplace main CI on `fc796552` had not finished when the last check ran; G06 and other drill evidence read from workspace main was not re-validated against the manifest schema (it is not a valid record today); private ledger details were not copied (counts only); every PR state above was read with `gh` at the time of writing and can move.
