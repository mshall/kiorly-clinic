# AH-C2 closure plan: exact evidence for the 15 criteria (W619, 27 Dec 2026)

Status: **PLANNING DOCUMENT, read-only.** No AWS call, no TEST or LIVE contact, no secret, no IAM role created, nothing deployed or flagged. Public-safe: no hosts, ids of accounts, values. Labels: DEPLOYED, FIXTURE_TESTED, BUILT, UNVERIFIED (as asked), plus MEASURED for a recorded TEST result and CODE-READ for a source read. Nothing here is VERIFIED; approval is not completion; TEST and LIVE are separate and LIVE has no evidence.
Sources read: `FULL_INDEPENDENCE_PROOF_STATUS_2026-12-26.md` (sections 6, 9), `AH_C2_PROVIDER_SAME_VERSION_DIFFERENT_ANALYSIS_2026-12-27.md` (section 8), `AH_C2_TEST_DATABASE_SPLIT_PLAN_2026-12-25.md` (sections 8, 15 to 19b), `AH_C2_PHASE_B_MARKETPLACE_OWN_DB_DESIGN_2026-12-26.md`, `agent-knowledge/w587.md`, `w588.md`, `w602.md`, `w603.md`, the V22.1 assignment of 26 Dec 1930Z. PR states read with `gh` on 27 Dec.

## 0. Verdict

| Measure | Value |
|---|---|
| Criteria with full evidence (MET on TEST with a check output for all three databases) | **0 of 15** |
| Criteria with partial evidence (Provider database only, or fixture only) | 13 of 15 (1 to 9, 11 to 14; 4 and 9 are BUILT or FIXTURE_TESTED only) |
| Criteria with no TEST evidence at all | 2 of 15 (10 identity and consent; 15 independent verification, PENDING) |
| Criteria that cannot be closed without the founder | 15 (signature), and the tail of 5 and 2 (retire old roles, drop old copies: N7 and P5b are founder-gated); 12 needs S04, S10, S11 for a complete Business run |
| Biggest single blocker | Marketplace and `kiorly_platform` are still on the shared `platform` database: Phase B has a design note (DRAFT) and **no PR and no TEST window yet**; criteria 1, 2, 3, 5, 6, 8, 9, 10, 13 each need it |

## 1. State of the PRs and heads (read 27 Dec, `gh`)

| PR | State | Head | Gates which criterion |
|---|---|---|---|
| Clinic 719 (seed payload contract), 722 (S04 Demo seed and journey), 723 (staging reset guard), 726 (safe-merge wrapper), 720 (launch-gate maintenance scope, risk 4) | OPEN, ready, reviews in the mailbox (720 approved twice at `52d76d84`) | `641916a5`, `4219967e`, `ccaefded`, `a9d97ce5`, `52d76d84` | 14 (guards), 12 (722: S04 rows); none touches a database |
| Clinic 728 (P5 run counts ask the catalog first, W602) | OPEN | `c8e8bb4d` | V7 and P5a re-run: removes the false hidden-reader lines; the embedded SSM document changes only at the next agent-roles apply |
| Marketplace 593 (e2e stack stops writing `VerticalBooking`) | OPEN | `09b0c006` | V10, 5 |
| Marketplace 581 (`VerticalBooking` leaves the schema, P5a quarantine reviewed) | OPEN, **draft** | `316a0b33` | V10, 5, V9 delegate-removed boot |
| backend-components 177 (P5 contract step, 0.34.0) | OPEN, **draft** | `7fee21a7` | V10, V9 delegate-removed boot, 5 |
| provider-services 177, 180, 181, 182, 183, 184 | **MERGED** (183 = `19f998f7`, typed 503 for SQLSTATE 55000; 184 = `2246e640`, contract step, no mirror) | main `19f998f7` | V4 case 2; **TEST still runs `5ddaa42d`** (last `Deploy to kx-test` success `51937978469`), so 183 and 184 are BUILT, not DEPLOYED |
| Reconciliation rule for the 6 class-A rows (unit rule in `scripts/provider-group-sync.mjs`) | **no PR found** (DeepSeek lane of the 26 Dec assignment) | none | V7 database rollback, 11, 13 |

Merge order (all by the author after exact-head review, squash with `[skip ci]` per the coordinator rules): (1) Clinic 726 first so later merges use the guard, then 719, 723, 722, 720 in any order (independent files); (2) Clinic 728, then the agent-roles apply in a window (it changes the embedded document); (3) the reconciliation PR in provider-services; (4) Marketplace 593, then backend-components 177 (ready, publish 0.34.0), then Marketplace 581 only after the P5a re-run of window 5 passes (W602 order: Provider, then backend-components plus Marketplace).

## 2. Criteria table

Pass thresholds are the numeric rule that closes the row on each of the three databases; "Prov" = `kiorly_provider`, "Mkt" = `kiorly_marketplace`, "Plat" = `kiorly_platform`. Artifact ids are run ids, SSM id prefixes, PR heads or document sections.

| # | Criterion | Label now and artifact | Still missing | Command or workflow (existing roles and runbooks only) | Pass threshold | PRs first | Window |
|---|---|---|---|---|---|---|---|
| 1 | Three databases | Prov DEPLOYED (W558 `switch-verify`, section 17 of the split plan); Mkt, Plat UNVERIFIED (still `platform`) | Phase B: create `kiorly_marketplace`, copy 299 owned tables, switch Marketplace; then `kiorly_platform` for the kernel | Phase B design steps 0 to 5 through the T-11 documents and the W553 N6 pattern; `switch-verify` per service | each service's `switch-verify` prints its own role and its own database; 3 of 3 distinct; catalog of the other two inaccessible (criterion 3) | Phase B PR (not opened) | B1 to B4 |
| 2 | Credentials isolated | Prov FIXTURE_TESTED + DEPLOYED (W553 section 15: owner, migrator, runtime, jobs; W558 boots on runtime) | same four roles and secret containers for Mkt and Plat; audit that no service holds another's secret; old login roles retired | W553 N2 (OpenTofu import) and N6 (role SQL) pattern on the two new databases; audit by reading each service's env keys through the read-only T-11 view | 4 roles per database (12 total); 0 services holding a foreign secret; old login roles retired = **founder N7** | Phase B PR | B1; retire step founder |
| 3 | Negative permission tests | Prov DEPLOYED/MEASURED: `rolecheck view=all` 26 grants, 123 denials, 0 failures; offline IAM 16 allow, 47 deny; 10 of 10 mutations killed (FIXTURE_TESTED) | matrix rows for Mkt and Plat with each identity | `rolecheck view=all` after each new database | 0 failures; every cross-database `CONNECT` and `SELECT` by a foreign role denied (count of denials at least equals the Prov matrix per database, 123) | none | B4 |
| 4 | Non-owned models accounted | BUILT (153 transitional, 3 contract; W267 derive) | independent verifier that does not reuse the derive script; owner and expiry on each transitional model | local script plus CI wiring, no window | verifier output equals manifest: 0 unowned, 0 without expiry, count 153 reproduced | none (agent-doable now) | none |
| 5 | Zero authoritative copies | Prov PARTIAL (`no-copies` ceiling 4, G02 Option B; copies of Provider tables remain in `platform`; P5a quarantine MEASURED twice, W588 section 3) | catalog diff vs ownership manifest per database; `VerticalBooking` quarantine kept; final drop (P5b) | Phase B catalog diff after copy; P5a window 5 | non-owned tables per database = 0 or each documented; quarantined table rows 9,663 equal hash `2c91ba79` before and after | SUPERSEDED (31 Dec 2026): 581 and 177 are no longer prerequisites of this criterion; they are not freeze blockers (C05_581_177_FREEZE_FACTS_2026-12-31.md, H0_OPEN_QUESTIONS_RESOLUTION_2026-12-31.md Q1) and are deferred in C04_DEFERRAL_REGISTER.json until after the P5a window. Read the list below as historical. 593, 177, 581 | B3, window 5; drop = **founder** (P5b) |
| 6 | One ledger per database | Prov MEASURED: 8 finished rows; `platform` 233 rows md5 equal, 606 tables; open finding `not_valid_constraints=1` | Mkt and Plat ledgers after split; close the finding | `prisma migrate status` equivalent through the T-11 `verify` view per database | 1 migration directory per database; 0 unfinished rows; checksums equal files; `not_valid_constraints` = 0 | Phase B PR | B3, B4 |
| 7 | Fresh install and upgrade | Prov FIXTURE_TESTED (PostgreSQL 16.16 and 18.7); restore half on scratch | scratch run per database: fresh ledger, restored dump plus new ledgers, `migrate diff` exit 0, boot; finding 2 (15-table drift) closed | `kx-restore-*` scratch sessions of the existing T-02 role | `migrate diff` exit 0 on 3 of 3; services boot; drift tables = 0 | Phase B PR | scratch, no TEST window |
| 8 | Reconciliation | Prov MEASURED: `restore-verify.mjs` final delta VERIFIED, `bad=[]`, 123 tables, twice (W558, W559) | same for Mkt (299 tables) and Plat | `restore-verify` after copy | `bad=[]`; counts and md5 per table equal; sequences equal; orphans = 0 | Phase B PR | B3 |
| 9 | Payment ledger integrity | FIXTURE_TESTED only (14 money tables read-only for the Provider roles, MEASURED) | before-baseline (sums by currency, tenant, status; double entry; idempotency keys), after-baseline; DeepSeek harness item 3 | harness on the restored copy now; after-run in B4 | before equals after on every sum, 0 duplicate idempotency keys, double entry difference = 0 | harness PR (not opened) | B4 |
| 10 | Identity and consent | **no evidence** | ordered hash of subject, pseudonymous id and consent rows per tenant before and after | same harness; read from the restored copy | hashes equal per tenant; 0 rows lost or duplicated | harness PR | B4 |
| 11 | Independent deployment | Prov to Marketplace direction DEPLOYED: V9 four releases, W588 runs `51929401248`, `51929727458`, `51930418885`, `51932036961`: other service 951/951, 2,744/2,744, 1,910/1,910 samples 200; restarts W559 | restarts under load (V5 has no driver check); revoke test; DB rollback R1 to R7 (V7 9b) | window 3 and window 6 | other service 100% of probe samples 200; Provider outage at most 10 s (W588: 7.3 to 7.4 s); no unplanned container change | reconciliation PR, 728 | windows 3, 6 |
| 12 | Marketplace-disabled Business E2E | FIXTURE_TESTED: local run `51929295062` on main `5d0c8718` (18 steps); TEST Demo 14 of 20 steps PASS, S04 PARTIAL, S10 and S11 BLOCKED-HUMAN | one complete `test-window.sh run` with the Marketplace held and its database revoked | `Business-only journey` workflow plus Business-only manifest, after Phase B | 20 of 20 steps PASS; Marketplace held; 0 requests to it; the 3 founder items done first | 722, 719, 723, 720 | after B4; needs the MFA session |
| 13 | Backup, restore, rollback | Prov MEASURED: host restore 17.17 s (606 tables, 144,360 rows equal), R1 to R7 RPO 0 at 209.9 s, re-apply 178.7 s (W559); V9 restore half not run | first uploaded daily dump of `kiorly_provider` restored alone; rollback rehearsal for the other two; stated RTO | window 4 for Prov; B5 for Mkt and Plat | restored row counts and md5 equal for 3 of 3; RTO at most 300 s (**proposal**, the coordinator states the target; W558/W559 are the reference) | reconciliation PR | windows 4, 5, B5 |
| 14 | CI without bypasses | BUILT: guards green on PR heads; `no-copies` 4 under Option B | every WS6 guard green on the exact head, all repos, negative controls red | CI only; `gh run list` on each merge head; 726 wrapper | 100% of required checks success at the exact head; each negative control red (count equals the control count); 4 immutable artifacts the only exception | SUPERSEDED (31 Dec 2026): 581 and 177 are no longer prerequisites of this criterion; they are not freeze blockers (C05_581_177_FREEZE_FACTS_2026-12-31.md, H0_OPEN_QUESTIONS_RESOLUTION_2026-12-31.md Q1) and are deferred in C04_DEFERRAL_REGISTER.json until after the P5a window. Read the list below as historical. 726, 719, 723, 720, 581, 593, 177 | none |
| 15 | Independent verification | PENDING | signed report after 1 to 14 | evaluator `verify:closure` against current heads, then the report | 14 of 14 MET; report signed | all | **founder signature** |

## 3. Ordered window schedule (TEST only; one deploy or apply at a time; each window needs the host deploy lock free and at least 12 GiB free on the root volume, 26.09 GiB at W587)

| Window | What | Prerequisite | Exact steps (existing documents) | Pass threshold | Criteria fed |
|---|---|---|---|---|---|
| 0 | Merge, then apply | PRs of section 1 step 1 and 2 | merge 726, 719, 723, 722, 720, 728; one agent-roles apply (saved plan 0 destroy, standing principal, as W561, W565, W587, W588; no role created, nothing to delete) | plan shows 0 destroy; offline evaluation 0 errors; no window in flight | 12, 14, V7 |
| 1 | **V4 case 2 re-run** (provider-services 183 `19f998f7`) | window 0 | `Deploy to kx-test` provider-services `ref=main release=true` (carries 183 and 184; Marketplace stays `c0007b1a`); `parity part=routes` (W587 baseline 92 paths, 0 deviations); then `checks=v4 mode=apply scale=smoke` | case 2: 16 of 16 answers typed retryable 503, 0 `500`, 0 empty success, recovery at most 10 s (W588: 0.1 s); cases 1, 3, 4, 5 stay PASS; route parity 0 deviations | 11, V4 |
| 2 | **V4 cases 6 to 9** | new driver steps (synthetic partner row, outbox before and after, signed owner read) and the document change, by a PR not yet opened | agent-roles apply of the new document, then `checks=v4` | 9 of 9 cases PASS, 0 NOT_RUN | V4 |
| 3 | **V9 restore half and delegate-removed boot** | backend-components 177 published 0.34.0 and Marketplace 593 then 581 merged and built (so after the P5a evidence of window 5 passes, see note) | gate backup taken immediately before; restore into the Marketplace test target; Marketplace-alone release of the removed-delegate build; probe of the Provider at 0.5 s | restored counts and md5 equal 100%; Marketplace boots with the delegate removed, ready 200; Provider probe 100% 200 | 11, 13, V9 |
| 4 | **V7 database rollback 9b** | the reconciliation PR merged and deployed (window 1 style release); 728 applied | `switch-freeze apply`; `replay dry since=2026-12-25T21:46:29Z` then `verify-equal`; armed R3 to R7; release; `switch-verify` | `replay dry` exit 0 with 0 `SAME_VERSION_DIFFERENT` (the 6 class-A rows resolve as `TOUCH`, W603 section 8); 0 lost, 0 duplicated rows; RPO 0; Provider stop at most 300 s per freeze (W603: about 3.5 min each; W588: 296 s); `db_log_relation_missing` 0 with 728 | 11, 13, V7 |
| 5 | **P5a** | windows 1 and 4 green on the exact head | gate backup first; `kiorly-test-provider-split-p5a` plan, apply (quarantine rename), verify, V1 smoke through the Provider clone, reverse and second cycle | plan `READY failed=0`; rows 9,663, hash `2c91ba79`, catalog `45ab5d9f` equal before and after; rename at most 1 s (W588: 0.27 s); V1 forward check 0 lost, 0 duplicated, 0 double booked; relation lines 0 (the 3 W588 lines are explained by 728) | 5, V10, V7 |
| B1 to B5 | Phase B for Marketplace then Plat | Phase B PR and review; Provider evidence gate (windows 1, 4, 5) | B1 create database, 4 roles, secret container (W553 pattern); B2 copy and `restore-verify`; B3 switch (Marketplace only restarts), `switch-verify`; B4 `rolecheck view=all`, baselines of 9 and 10, ledger status; B5 rollback and restore rehearsal | thresholds of criteria 1 to 3, 5, 6, 8 to 10, 13 | 1 to 3, 5, 6, 8, 9, 10, 13 |
| 6 | Business E2E and independent deployment, then evaluator | B4 done; founder MFA session done | `Business-only journey` TEST run with Marketplace held and database revoked; Marketplace-alone redeploy and restore; `verify:closure` | 20 of 20; Provider 100% 200 during the Marketplace release | 11, 12, 14 |

Note on order: the requested order (V4 case 2, V4 6 to 9, V9 restore, V7, P5a) is kept, with one dependency flagged: V9 "delegate removed" needs Marketplace 581 and backend-components 177 deployed, and 581 should merge only after P5a is proven; so the restore half of V9 can run in window 3 and the delegate-removed boot is the last item of window 5 or a short window 5b. P5a and V7 both run the embedded `providersplit-p5-run.sh`, so never merge a change to it while a window is open (W602).

## 4. What cannot be proven without the founder's single MFA session (FOUNDER-MFA-SESSION-1)

| Item | Why | Criterion |
|---|---|---|
| S04 provider review decision (privileged MFA) | a platform reviewer sign-in; PR 722 gives the Demo-only synthetic reviewer, which does not replace the founder click on the shared host | 12 |
| S10 `tofu apply` of the `kiorly.sites` additions | provider-site host does not exist (404 on both hosts, read-only probe) | 12 |
| S11 launch-locked flag approval | `clinic.direct_site_api_v1` stays locked; no agent touches it | 12 |
| V8(b) and V12 Marketplace readers (care-hub, customer-success, month-end) and the Business web smoke with the Marketplace stopped | need a privileged step-up session | V8, V12, 12 |
| Retire old login roles (N7), drop old Marketplace copies, P5b `VerticalBooking` drop, `split_*` retirement | irreversible, founder-gated; criteria 2 and 5 reach MET only after these | 2, 5 |
| Signature of the independent verification report | founder-owned path | 15 |

Everything else in section 3 uses existing TEST-pre-approved roles (T-11 documents, standing agent-roles principal, T-02 restore sessions) and needs no founder action; if a Phase B step turns out to need a new IAM role the plan stops and asks the coordinator (it is not created here). UNVERIFIED: whether the standing T-11 `create-db` path accepts the name `kiorly_marketplace` (CODE-READ: the split plan N1 allowlist names all three, but only `kiorly_provider` was exercised).

## 5. Non-claims

0 of 15 MET; no criterion, check or step is VERIFIED; the W588 and W561 numbers are TEST synthetic-data runs on earlier heads (Provider `5ddaa42d`), not the exact heads above; LIVE untouched and unproven; the proposed RTO of 300 s is a proposal, not an approved target.

`[creative-tools]` n/a.

## 6. Corrections 27 Dec (additive; nothing above is rewritten)

Stale facts in sections 1 to 4, found by the evidence packs `AH_C2_EVIDENCE_C01_C05_2026-12-27.md` and `AH_C2_EVIDENCE_C10_C15_2026-12-27.md`, plus the merge facts reported by the coordinator for this landing. Evidence labels: the first two rows are CODE-READ in the evidence packs; the rest are coordinator-reported and not re-measured by this commit.

| Item | Plan says | Now |
|---|---|---|
| Marketplace PR 593 | OPEN `09b0c006` | MERGED (merge commit `7c46463d`, 26 Dec) |
| backend-components PR 177 | draft `7fee21a7` | draft, refreshed head `d15a9305` |
| Marketplace PR 581 | draft `316a0b33` | draft, refreshed head `652a2c44` (coordinator-reported) |
| provider-services PR 185 | not listed | MERGED as `2d21d973` (coordinator-reported) |
| Clinic PR 720 | OPEN, ready | MERGED as `9c45bbde` (coordinator-reported) |
| Clinic PR 722 | OPEN, ready | MERGED as `8c64487c` (coordinator-reported) |
| Clinic PR 733 | not listed | closed as superseded (its code commits were already on main as rebased copies; coordinator-reported) |

Consequence: the merge-order steps naming 593, 720 and 722 are done; the P5a re-run and Marketplace 581 stay the open items. No criterion status changes: 0 of 15 MET stands.

---
## 7. T-A8 result 27 Dec (additive)

Evidence: `AH_C2_T_A8_BOOT_OWNED_ONLY_REPORT_2026-12-27.md` and `.json` (MEASURED-SCRATCH, local scratch database, nothing against TEST, LIVE or AWS).

- The Marketplace service booted on a database holding only its owned tables and reached 8 non-owned relations: `Communication`, `MessageLog`, `ControlState`, `FlagDefinition`, `FlagGateEvidence`, `FlagValue`, `OrganisationAttribute`, `PolicySetting`.
- 3 of 19 probe routes returned 500.
- Static reach: 164 non-owned models named across 66 modules.
- Threshold is 0 relations reached, so T-A8 is NOT MET; no criterion changes status (0 of 15 MET stands).
- The harness lives in marketplace PR 596.
