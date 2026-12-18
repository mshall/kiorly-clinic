# V2 status board (generated 2026-12-18T07:26:18.308Z)

Overall V2: **10.1%** (21/208 rows at MERGED or higher). rows-weighted over the whole V2 manifest; only MERGED, DEPLOYED_TEST or VERIFIED_TEST count.

Manifest status counts: FIXTURE_TESTED 115, BUILT 8, PLANNED 44, MERGED 21, UNVERIFIED 4, REVIEW_PENDING 3, DEFERRED 9, BLOCKED 4.

A status older than 3 hours is flagged STALE. "derived" means the agent has no STATUS_BLOCK, so the percent is its MERGED-or-higher rows over the rows the V2 skeleton assigns to it.

| Agent | Percent | Done/total rows | Last update | Stale | Block |
|---|---|---|---|---|---|
| g1 | 0% (derived) | 0/35 | Updated: 2026-12-17T20:56Z (unparseable, treated as stale) | STALE | STATUS_BLOCK v1 |
| g2 | 0% (derived) | 0/27 | Updated: 2026-12-18T00:00:00Z (unparseable, treated as stale) | STALE | STATUS_BLOCK v1 |
| g3 | 0% (derived) | 0/16 | Updated: 2026-12-17T21:30:00Z (unparseable, treated as stale) | STALE | STATUS_BLOCK v1 |
| g4 | 0% (derived) | 0/40 | Updated: 2026-12-18 (11.4 h ago) | STALE | STATUS_BLOCK v1 |
| g5 | 0% (derived) | 0/14 | Updated: 2026-12-18T02:00Z (unparseable, treated as stale) | STALE | STATUS_BLOCK v1 |
| g6 | 0% (derived) | 0/40 | Updated: 2026-12-17T20:59Z (unparseable, treated as stale) | STALE | STATUS_BLOCK v1 |
| g7 | 0% (derived) | 0/12 | Updated: 2026-12-18 (11.4 h ago) | STALE | STATUS_BLOCK v1 |
| g8 | 88% | 21/24 | 2026-12-17T20:55Z (10.5 h ago) | STALE | STATUS_BLOCK v1 |
| cc-flag-ux | n/a | n/a | no timestamp | STALE | STATUS_BLOCK v1 |

## g1

**DONE**
- (merged/deployed/verified): - none yet

**IN PROGRESS**
- - marketplace PR #342 (SDK s01, certification s26, Hub s21) awaiting green CI on branch passport/v2-g1
- then merge and Deploy to kx-test and verify build id

**PENDING**
- - Pharmacy and Lab real adoption (vendor tarball, LocalProductPort)
- Hub MessageSink over MessagingHub mock
- signed ingress
- hosted verification

**BLOCKED**
- - P21-V2-R005 shared-phone index (g2/identity)
- P26-V2-R009 live per-product certification (product agents)


## g2

**DONE**
- (merged/deployed/verified): - PR 319 MERGED (05143e17, skip token, real CI green on a1976ce5): 02 Patient 360 service/routes/export/print/page, 03 registration context + timings + field rules + modeled table, 04 guest claim + release adapters, 05 relationships + MPI reconcile, 06 change center + inbox. Flag clinic.passport_v2_g2 OFF.

**IN PROGRESS**
- - none

**PENDING**
- - deploy (api scope) after the privileged-MFA fix, then smoke - 06 cross-product transport once g1 contracts land - 02 contextual action handlers - measured P50/P90 from real use - founder MFA gate for the flag

**BLOCKED**
- - 06 transport: owner g1 - deploy: Clinic deploy hold (privileged-MFA, owner DeepSeek)


## g3

**DONE**
- (merged/deployed/verified): - PR 320 squash-merged as 142fa2af: P07-R001..R007, P08-R001..R004, P14-R001..R002, P15-R001..R005 MERGED (flag OFF, not yet deployed)

**IN PROGRESS**
- - Deploy to AWS scope=api run 50159325665 queued (https://github.com/mshall/kiorly-clinic/actions/runs/50159325665)
- after it succeeds verify smoke and mark DEPLOYED_TEST

**PENDING**
- - confirm deploy: gh run view 50159325665 --repo mshall/kiorly-clinic
- then append the deploy result to PROGRESS_g3.md

**BLOCKED**
- - Arabic PDF font (design/founder)
- P08-R005 resolvers for report/prescription/referral/feedback/upload (owning modules)
- insurance cards (marketplace finance)
- Pay refund wiring (pay/billing)
- P14-R003 and P15-R006 DEFERRED


## g4

**DONE**
- - marketplace PR #344 merged to main with a merge commit db775331 after all CI checks passed (origin/main merged in, generated files regenerated)

**IN PROGRESS**
- - post-merge ci on db775331 running
- Deploy to kx-test not yet started by me (one deploy at a time)

**PENDING**
- - Deploy to kx-test, verify admin build-id.json equals merged SHA and api health ready 200

**BLOCKED**
- - hosted persona journey needs KX_PERSONA_CLIENT_AUDIENCES on TEST (infra/ops)
- closure effect needs KX_MIN_RETENTION_YEARS_EG (legal/founder)
- UI, localized guides and client partitioning DEFERRED


## g5

**DONE**
- (merged/deployed/verified): - MERGED: marketplace PR 343 (b29484a8, 18 Dec 00:24Z)
- post-merge main (incl. g7 #345) re-verified locally: 433 unit suites green, 34 g5/inventory integration tests green

**IN PROGRESS**
- - none. DEPLOYED_TEST at 49705e3e (health 200)
- P18-V2-R007 hosted shadow run BLOCKED on admin MFA session

**PENDING**
- - merge PR 343 and verify build id (g5)
- - web/mobile UI for referrals and journey (DEFERRED, web owner)
- - flags needing founder gate: none new

**BLOCKED**
- - P16-V2-R010 pharmacy inventory (kiorly-pharmacy adapter)
- - P16-V2-R007 per-visit travel store (g7/nursing)


## g6

**DONE**
- (merged/deployed/verified): - none yet

**IN PROGRESS**
- - 40 rows BUILT and FIXTURE_TESTED (51 unit + 19 integration, private Postgres)
- marketplace PR #341 (branch passport/v2-g6-geo-search) waiting for CI

**PENDING**
- - squash merge on green, Deploy to kx-test, verify build-id and ready, hosted journey (`gh pr checks 341 --repo mshall/kiorly-marketplace`)
- - DEFERRED hooks: booking confirmation calls pinBooking (owner marketplace booking), Lab/Nurse adapters, pin purge scheduler, web/mobile search box wiring, independent labeled query set, qualified review of ar colloquial/fr/es/sponsor wording

**BLOCKED**
- - none


## g7

**DONE**
- marketplace PR 345 MERGED (merge commit 49705e3e). Not yet DEPLOYED_TEST.

**IN PROGRESS**
- nothing by g7

**PENDING**
- Deploy to kx-test after main CI (coordinator handles), then build id and hosted checks

**BLOCKED**
- admin web UI for console and toolkit, device clients for queue/drafts, branded signup web page (not built
- owners: Control Center web, mobile, patient web)
- per-tenant messaging cost attribution


## g8

**DONE**
- datasets 10k-10m with preflight abort
- suite A-G and six-entry matrix (local engine, MERGED #318)
- V2 manifest, crosswalk, index, deploy table
- runbook, verification, P2 specs
- status board

**IN PROGRESS**
- re-aggregation as g1..g7 merge

**PENDING**
- Arabic handover review
- hosted restore drill
- hosted per-product runs (owners)

**BLOCKED**
- queue lag, index freshness, DB contention, cost need a hosted load harness (not authorised yet)


## cc-flag-ux

**DONE**
- none reported

**IN PROGRESS**
- none reported

**PENDING**
- none reported

**BLOCKED**
- none reported


## Aggregation warnings
- PROGRESS_g2.md:63 P04-V2-R009 unparseable status in 3 cells
- PROGRESS_g2.md:64 P05-V2-R005 unparseable status in 3 cells
- PROGRESS_g2.md:65 P05-V2-R006 unparseable status in 3 cells
- PROGRESS_g2.md:66 P02-V2-R006 unparseable status in 3 cells
- PROGRESS_g2.md:67 P02-V2-R007 unparseable status in 3 cells
- PROGRESS_g2.md:68 P03-V2-R005 unparseable status in 3 cells
- PROGRESS_g2.md:69 P03-V2-R006 unparseable status in 3 cells
- PROGRESS_g2.md:70 P06-V2-R005 unparseable status in 3 cells
- PROGRESS_g3.md:19 P07-V2-R001 unparseable status in 5 cells
- PROGRESS_g3.md:20 P07-V2-R002 unparseable status in 5 cells
- PROGRESS_g3.md:21 P07-V2-R003 unparseable status in 5 cells
- PROGRESS_g3.md:22 P07-V2-R004 unparseable status in 5 cells
- PROGRESS_g3.md:23 P07-V2-R005 unparseable status in 5 cells
- PROGRESS_g3.md:24 P07-V2-R006 unparseable status in 5 cells
- PROGRESS_g3.md:25 P07-V2-R007 unparseable status in 5 cells
- PROGRESS_g3.md:26 P08-V2-R001 unparseable status in 5 cells
- PROGRESS_g3.md:27 P08-V2-R002 unparseable status in 5 cells
- PROGRESS_g3.md:28 P08-V2-R003 unparseable status in 5 cells
- PROGRESS_g3.md:29 P08-V2-R004 unparseable status in 5 cells
- PROGRESS_g3.md:30 P08-V2-R005 unparseable status in 5 cells
- PROGRESS_g3.md:31 P14-V2-R001 unparseable status in 5 cells
- PROGRESS_g3.md:32 P14-V2-R002 unparseable status in 5 cells
- PROGRESS_g3.md:33 P14-V2-R003 unparseable status in 5 cells
- PROGRESS_g3.md:34 P15-V2-R001 unparseable status in 5 cells
- PROGRESS_g3.md:35 P15-V2-R002 unparseable status in 5 cells
- PROGRESS_g3.md:36 P15-V2-R003 unparseable status in 5 cells
- PROGRESS_g3.md:37 P15-V2-R004 unparseable status in 5 cells
- PROGRESS_g3.md:38 P15-V2-R005 unparseable status in 5 cells
- PROGRESS_g3.md:39 P15-V2-R006 unparseable status in 5 cells
- PROGRESS_g5.md:26 P13-V2-R001 unparseable status in 9 cells
- PROGRESS_g5.md:27 P13-V2-R002 unparseable status in 9 cells
- PROGRESS_g5.md:28 P13-V2-R003 unparseable status in 9 cells
- PROGRESS_g5.md:29 P13-V2-R004 unparseable status in 9 cells
- PROGRESS_g5.md:30 P13-V2-R005 unparseable status in 9 cells
- PROGRESS_g5.md:31 P13-V2-R006 unparseable status in 9 cells
- PROGRESS_g5.md:32 P13-V2-R007 unparseable status in 9 cells
- PROGRESS_g5.md:33 P13-V2-R008 unparseable status in 9 cells
- PROGRESS_g5.md:34 P13-V2-R009 unparseable status in 9 cells
- PROGRESS_g5.md:35 P13-V2-R010 unparseable status in 9 cells
- PROGRESS_g5.md:36 P13-V2-R011 unparseable status in 9 cells
- PROGRESS_g5.md:37 P13-V2-R012 unparseable status in 9 cells
- PROGRESS_g5.md:38 P16-V2-R001 unparseable status in 9 cells
- PROGRESS_g5.md:39 P16-V2-R002 unparseable status in 9 cells
- PROGRESS_g5.md:40 P16-V2-R003 unparseable status in 9 cells
- PROGRESS_g5.md:41 P16-V2-R004 unparseable status in 9 cells
- PROGRESS_g5.md:42 P16-V2-R005 unparseable status in 9 cells
- PROGRESS_g5.md:43 P16-V2-R006 unparseable status in 9 cells
- PROGRESS_g5.md:44 P16-V2-R007 unparseable status in 9 cells
- PROGRESS_g5.md:45 P16-V2-R008 unparseable status in 9 cells
- PROGRESS_g5.md:46 P16-V2-R009 unparseable status in 9 cells
- PROGRESS_g5.md:47 P16-V2-R010 unparseable status in 9 cells
- PROGRESS_g5.md:48 P17-V2-R001 unparseable status in 9 cells
- PROGRESS_g5.md:49 P17-V2-R002 unparseable status in 9 cells
- PROGRESS_g5.md:50 P17-V2-R003 unparseable status in 9 cells
- PROGRESS_g5.md:51 P17-V2-R004 unparseable status in 9 cells
- PROGRESS_g5.md:52 P17-V2-R005 unparseable status in 9 cells
- PROGRESS_g5.md:53 P17-V2-R006 unparseable status in 9 cells
- PROGRESS_g5.md:54 P18-V2-R001 unparseable status in 9 cells
- PROGRESS_g5.md:55 P18-V2-R002 unparseable status in 9 cells
- PROGRESS_g5.md:56 P18-V2-R003 unparseable status in 9 cells
- PROGRESS_g5.md:57 P18-V2-R004 unparseable status in 9 cells
- PROGRESS_g5.md:58 P18-V2-R005 unparseable status in 9 cells
- PROGRESS_g5.md:59 P18-V2-R006 unparseable status in 9 cells
- PROGRESS_g5.md:60 P18-V2-R007 unparseable status in 9 cells
- PROGRESS_g7.md:24 P22-V2-R001 unparseable status in 9 cells
- PROGRESS_g7.md:25 P22-V2-R002 unparseable status in 9 cells
- PROGRESS_g7.md:26 P22-V2-R003 unparseable status in 9 cells
- PROGRESS_g7.md:27 P22-V2-R004 unparseable status in 9 cells
- PROGRESS_g7.md:28 P22-V2-R005 unparseable status in 9 cells
- PROGRESS_g7.md:29 P22-V2-R006 unparseable status in 9 cells
- PROGRESS_g7.md:30 P22-V2-R007 unparseable status in 9 cells
- PROGRESS_g7.md:31 P22-V2-R008 unparseable status in 9 cells
- PROGRESS_g7.md:32 P22-V2-R009 unparseable status in 9 cells
- PROGRESS_g7.md:34 P23-V2-R001 unparseable status in 9 cells
- PROGRESS_g7.md:35 P23-V2-R002 unparseable status in 9 cells
- PROGRESS_g7.md:36 P23-V2-R003 unparseable status in 9 cells
- PROGRESS_g7.md:37 P23-V2-R004 unparseable status in 9 cells
- PROGRESS_g7.md:38 P23-V2-R005 unparseable status in 9 cells
- PROGRESS_g7.md:39 P23-V2-R006 unparseable status in 9 cells
- PROGRESS_g7.md:40 P23-V2-R007 unparseable status in 9 cells
- PROGRESS_g7.md:41 P23-V2-R008 unparseable status in 9 cells
- PROGRESS_g7.md:42 P23-V2-R009 unparseable status in 9 cells
- PROGRESS_g7.md:43 P23-V2-R010 unparseable status in 9 cells
- PROGRESS_g7.md:45 P24-V2-R001 unparseable status in 9 cells
- PROGRESS_g7.md:46 P24-V2-R002 unparseable status in 9 cells
- PROGRESS_g7.md:47 P24-V2-R003 unparseable status in 9 cells
- PROGRESS_g7.md:48 P24-V2-R004 unparseable status in 9 cells
- PROGRESS_g7.md:49 P24-V2-R005 unparseable status in 9 cells
- PROGRESS_g7.md:50 P24-V2-R006 unparseable status in 9 cells
- PROGRESS_g7.md:51 P24-V2-R007 unparseable status in 9 cells
- PROGRESS_g7.md:52 P24-V2-R008 unparseable status in 9 cells
- PROGRESS_g7.md:53 P24-V2-R009 unparseable status in 9 cells
- PROGRESS_g7.md:55 P25-V2-R001 unparseable status in 9 cells
- PROGRESS_g7.md:56 P25-V2-R002 unparseable status in 9 cells
- PROGRESS_g7.md:57 P25-V2-R003 unparseable status in 9 cells
- PROGRESS_g7.md:58 P25-V2-R004 unparseable status in 9 cells
- PROGRESS_g7.md:59 P25-V2-R005 unparseable status in 9 cells
- PROGRESS_g7.md:60 P25-V2-R006 unparseable status in 9 cells
- PROGRESS_g7.md:61 P25-V2-R007 unparseable status in 9 cells
- PROGRESS_g7.md:62 P25-V2-R008 unparseable status in 9 cells
