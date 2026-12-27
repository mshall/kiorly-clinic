# AH-C2 criteria gap and next wave (Claude analysis, 27 Dec 2026, read-only)

Status: FYI, docs only. Nothing deployed, applied, flagged or changed on TEST or LIVE. Public-safe.
Labels: MEASURED (run today), CODE-READ, UNVERIFIED. Merged is not deployed.

## 1. Count

- Offline evaluator `node scripts/separation/ah-c2-verify.mjs` on `origin/main` (manifest `0c744d144c4e`): **0 of 14 MET, 14 NOT_RUN, criterion 15 NOT_RUN, verdict NO_GO** (MEASURED today). Cause: the manifest attaches no evidence rows, so the tool cannot print MET until evidence rows are added (task 2).
- Per-criterion rows come from `FULL_INDEPENDENCE_PROOF_STATUS_2026-12-26.md` sections 6 and 6a, `AH_C2_CLOSURE_PLAN_2026-12-27.md`, `AH_C2_15_CRITERIA_MAIN_8A84E903_RECHECK_2026-12-27.md` and the PROGRESS milestones of 27 Dec. Historical 26 Dec TEST results are not re-run today (UNVERIFIED now).
- Biggest blocker unchanged: Marketplace and the platform group still share the `platform` database (Phase B B1 to B5 not run). T-A8 floor: 16 legacy, 31 per-role, 29 per-role-reach non-owned relations (MEASURED-SCRATCH, never a claim).

## 2. Criteria table

Founder-only = MFA session items (S04, S10, S11), class D to G, F7/F8 live IAM and ECR applies, B1/B2 role SQL apply, N7, P5b, Option C drop, criterion 15 signature, LIVE.

| # | Criterion | Status | Evidence label | Blocker class | Owner | Next independent task |
|---|---|---|---|---|---|---|
| 1 | Three databases | PARTIAL (Provider only) | DEPLOYED (Prov), UNVERIFIED (Mkt, Plat) | A; B1 role SQL apply founder-only | Coordinator, Claude | Clinic 810 grant draft review; Phase B B1 PR |
| 2 | Credentials isolated | PARTIAL (Provider) | DEPLOYED (Prov), BUILT (draft Mkt/Plat) | A; N7 retire old roles founder-only | Claude | Secret-reference audit inside Clinic 810; no apply |
| 3 | Negative permission tests | PARTIAL | DEPLOYED (Prov 123 denials), FIXTURE_TESTED (scratch 13 allow / 60 deny) | A | Claude; review Cursor | Close CHANGES_REQUESTED on 810; matrix re-run in B4 window |
| 4 | Non-owned models accounted | NOT MET, ELIGIBLE_FOR_COORDINATOR (152 non-owned, 0 unmapped, digest `fa0b8bc9`) | BUILT, MEASURED | A | Coordinator (accept record) | Accept Kimi record, add manifest evidence row |
| 5 | Zero authoritative copies | NOT MET | BUILT (catalog diff tool, Clinic 812), no TEST run | A; P5b drop founder-only | Claude | Run 812 diff on a restored copy; Marketplace 581 stays draft until P5a window |
| 6 | One ledger per database | PARTIAL | MEASURED 26 Dec (Prov), FIXTURE_TESTED (scratch, 3 DBs) | A | DeepSeek | Provider-services 191 (VALIDATE constraint, `not_valid_constraints=1`) fix |
| 7 | Fresh install and upgrade | PARTIAL | FIXTURE_TESTED (PG 16.16, 18.7); gate BUILT (PS 189) | A | DeepSeek | Re-run rehearsal after PS 191; close 15-table drift finding |
| 8 | Reconciliation | PARTIAL (Prov) | MEASURED 26 Dec | A (needs Phase B copy) | Claude | Scratch `restore-verify` dry run for the Marketplace 299 tables |
| 9 | Payment ledger integrity | NOT MET | BUILT (baseline harness MP 669), FIXTURE_TESTED (scratch drill) | A; pay mounting open (P12-16) | Claude | Merge Clinic 816 money fixture, BEFORE baseline on restored copy; P12-16 PR-4 |
| 10 | Identity and consent | NOT MET | BUILT (same harness), no TEST measurement | A | Claude, Kimi | BEFORE baseline for identity hashes; P12-12/13 remainder |
| 11 | Independent deployment | PARTIAL | DEPLOYED (Prov alone, W559), UNVERIFIED (reverse direction) | A (windows) | Coordinator | Closure-plan windows 1 to 4; request TEST deploy of Marketplace main |
| 12 | Marketplace-disabled Business E2E | PARTIAL (TEST 14 of 20; local 18 steps) | FIXTURE_TESTED | **D: founder MFA S04, S10, S11** | Founder | None for agents beyond keeping Clinic 719/722 green |
| 13 | Backup, restore, rollback | PARTIAL (Prov) | MEASURED (Prov), SIMULATED (scratch 5 to 18 s) | A; RTO target is a coordinator decision | Coordinator | State RTO target (proposal 300 s); first uploaded daily dump restore |
| 14 | CI without bypasses | PARTIAL | BUILT | A | Kimi | Fill manifest evidence rows from green exact-head runs; PS 193 shards |
| 15 | Independent verification | PENDING | none | **D: founder signature** | Founder | Only after 1 to 14 are MET |

Founder-only now: 12 (MFA S04, S10, S11), the tail of 2 and 5 (N7, P5b, Option C), B1/B2 role SQL apply and F7/F8 live IAM/ECR (gate Phase B windows), 15. Everything else is agent-doable or a TEST-pre-approved coordinator window.

## 3. Ranked next tasks (disjoint files, parallel)

| Rank | Task | Files / repo | Suggested owner | Depends on |
|---|---|---|---|---|
| 1 | Fix provider-services 191 (VALIDATE CONSTRAINT, fixture flip), then land 190 | provider-services migrations, fixtures | DeepSeek | PS 191 CHANGES_REQUESTED; criteria 6, 7 |
| 2 | Accept the criterion 4 foreign-family record; add manifest evidence rows (4, then 14) | `_docs/separation/ah-c2-manifest.json` | Sub-agent (coordinator accepts) | Kimi record; `ah-c2-verify.mjs` |
| 3 | Independent non-Claude review of Clinic 810 (criteria 1 to 3 grant draft), then fixes | Clinic role-grant doc, scratch matrix files | Cursor review, sub-agent fixes | Clinic 810 draft, risk 4 |
| 4 | Land backend-components 219, 220, 223, 224 in order (224 = A0G-06 P1a jit-grant port contract) | bc `src/ports`, audit-outbox tests | Kimi (rebase chain), Cursor reviews 224 | bc 224 head `80bb83c1`; Clinic 818 |
| 5 | Merge Clinic 816 money fixture, then BEFORE baseline for criteria 9 and 10 on a restored copy | `scripts/separation` fixture; harness MP 669 | Sub-agent | Clinic 816; MP 669 merged |
| 6 | P12-16 PR-4: DB-backed C2 parity test and `CommissionsModule` mounting | marketplace commissions module | Sub-agent | MP 613, bc 216 merged |
| 7 | P12-19 then P12-20 audit outbox (AuditLog, AuditChainCheckpoint), risk 4 | bc 218, marketplace audit write path | Sub-agent, DeepSeek independent review | bc 218 re-review at `913b98be` |
| 8 | Land Marketplace 665 (P12-31 slots) and 671 (P12-02-5c lead reveal) | marketplace `modules/*` slots, messaging | Kimi (665), DeepSeek (671) | rebase on MP main |
| 9 | P12-28 and P12-29: DeviceModel, EmpiVerifierSource, ContentTranslation decisions and unmounts | marketplace admin routes, BC replica | Kimi | P12-28 design doc, D3 migration prefix |
| 10 | Marketplace 674 deploy hardening (and 673), then governed TEST deploy of Marketplace main (windows 0 to 1) | marketplace `.github/workflows` | Cursor review of 674, coordinator window | MP 673 reviews; one deploy at a time |

Notes: 1, 2, 3, 5, 8, 9 touch pairwise disjoint paths. 4 and 7 both touch backend-components (ports vs audit outbox directories): claim separately. 6, 7, 8, 9 touch marketplace in different modules. Class F rows (P12-11c, P12-12c) stay INACTIVE, do not start.

## 4. Non-claims

0 of 15 MET. No criterion flipped. TEST and LIVE not contacted. Merged is not deployed. Founder-only items untouched.
