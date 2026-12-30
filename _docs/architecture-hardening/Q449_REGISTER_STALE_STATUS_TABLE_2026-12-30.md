# Q-449 stale register status table (2026-12-30)

Author: claude-kiorly-master. Base: `origin/main` `2e88ba072`. Docs only; the register `_docs/architecture-hardening/FOUNDER_PENDING_DECISIONS.md` is NOT edited here (shared file). The coordinator applies this table (mailbox REQUEST filed with it).

Rule used: a row is stale when its in-row status text still shows PENDING (or an older state) although a later founder batch on the same register already answered it. Later sections keep history, so the fix is a status-cell update plus a pointer, never a deletion. Approval is not execution: no row below becomes Implemented or Verified. Evidence labels: STATIC = file read on `origin/main`.

## A. Founder batch 2 of 31 Dec (separation actions)

| # | Register row (line in current file) | Current status text | Proposed new status | Evidence file | Label |
|---|---|---|---|---|---|
| 1 | REG-S10-SECRET-COST, additions table (485) | PENDING APPROVAL; recommendation approve | APPROVED_WITH_CONDITIONS (Option A, one `kx/test/sites` secret, about USD 0.40 per month ESTIMATE); execution NOT_STARTED; founder-authenticated creation only; not authorisation for other paid infrastructure | register batch 2 table (line 495); `_docs/separation/S10_TEST_SITES_SECRET_RUNBOOK_2026-12-31.md` | STATIC |
| 2 | REG-G2-PERMISSION-SET, 31 Dec batch table (477) | PENDING APPROVAL; PREPARATION_DONE (card only) | APPROVED_WITH_CONDITIONS (Option B preferred; A only as conditional fallback if B impractical and G-3 to G-7 independently verified); execution PREPARATION_PENDING (procedure written, review pending); Q-732 stays BLOCKED | register line 496; `_docs/separation/G2_OPTION_B_PERMISSION_SET_PROCEDURE_2026-12-31.md`; `_docs/separation/Q789_PERMISSION_SET_DECISION_CARD_2026-12-31.md` | STATIC |
| 3 | REG-S11-G5-TRANSPORT, additions table (487) | PENDING APPROVAL; PREPARATION_DONE; options A to E open, recommendation A plus C1/C2 | APPROVED_WITH_CONDITIONS: Option A via reviewed PR; J2 (existing authorised verification runner) first, J1 (narrow private route) second; J3 NAT NOT approved (so option C3 is rejected); execution NOT_STARTED (implementation PR to be raised) | register line 497; `_docs/separation/G5_J2_RUNNER_PATH_DESIGN_2026-12-31.md`; `_docs/separation/Q796_G5_TRANSPORT_DECISION_CARD_2026-12-31.md` | STATIC |
| 4 | REG-FC-HOST-ROLE-BAG, additions table (484) | PENDING (inside the planned sitting, no separate ask) | APPROVED_WITH_CONDITIONS (controlled capability check in SSO-1, F-c step 1); execution PREPARATION_PENDING; if denied never broaden automatically, narrow create-only proposal prepared in advance | register line 498; `_docs/separation/FC_STEP1_CREATE_ONLY_PROPOSAL_PREP_2026-12-31.md` | STATIC |
| 5 | Row "Consolidation" in the 31 Dec 8-actions batch (about 475) | APPROVED; IN_PROGRESS, checklist "(in preparation)" | APPROVED; IN_PROGRESS, checklist now exists: drop "(in preparation)" | `_docs/separation/FOUNDER_CONSOLIDATED_EXECUTION_CHECKLIST_2026-12-31.md` | STATIC |
| 6 | REG-Q732-AGENT-ROLES-APPLY, original row (460) | PENDING_APPROVAL (class D, founder authentication) | superseded by the 31 Dec batch row (468): APPROVED (option C); EXECUTION_PENDING (founder-run); Q-732 stays BLOCKED | register line 468 | STATIC |
| 7 | REG-AHC2-DESIGNATED-TEST-ENV (507) | PENDING APPROVAL; PREPARATION_DONE | no status change (still a founder ask); add note: recommendation A now requires an independently established equivalence record because Demo is not TEST | `_docs/separation/Q784_DEMO_NOT_TEST_RULING_2026-12-31.md`; line 516 | STATIC |

Already correct, no change needed: REG-DEMO-NOT-TEST (APPROVED ruling, IN_EFFECT, S04-G4 closed); REG-USAGE-BUDGET-SPLIT (APPROVED_WITH_CONDITIONS, IN_EFFECT, 90 percent Marketplace separation and directly related engineering, at most 10 percent term#3f67712b; term#3f67712b stays local-only); REG-SITTINGS-AND-PRIORITY (APPROVED, IN_EFFECT). The Q-449 reconciliation section of 31 Dec (line 509) already records the new statuses for rows 1 to 4; the fix here is the original in-row cells, which still read PENDING and contradict it.

## B. Founder batch of 30 Dec (21 open AH-C2-P12 and IP rows)

Evidence for every row: the batch table in the register (lines 435 to 461), queue rows Q-715 to Q-720 in `_docs/agent-queue/WORK_QUEUE.md`. All stay IMPLEMENTATION_PENDING; none Implemented.

| # | Register row (original line) | Current status text | Proposed new status | Queue row |
|---|---|---|---|---|
| 8 | AH-C2-P12-19-AUDIT-DEAD (312) | PENDING_LEGAL (F) first; PENDING_FOUNDER only if the review recommends | APPROVED_WITH_CONDITIONS; IMPLEMENTATION_PENDING (options B plus C; legal validation only for any policy that permits real audit evidence loss) | Q-715 |
| 9 | AH-C2-P12-19-OUTBOX-PURGE (313) | PENDING_LEGAL (F) | APPROVED_WITH_CONDITIONS; PENDING_PROFESSIONAL_VALIDATION (retention periods); IMPLEMENTATION_PENDING | Q-715 |
| 10 | AH-C2-P12-19-MP-COPY-DELETE (314) | PENDING_FOUNDER (G) | APPROVED_WITH_CONDITIONS; IMPLEMENTATION_PENDING (after owner cutover; consolidated with MP-LOCAL-DROP) | Q-719 |
| 11 | AH-C2-P12-19-MP-LOCAL-DROP (352) | PENDING_FOUNDER (G) | same as row 10 (consolidated) | Q-719 |
| 12 | AH-C2-P12-19-DEMO-RESET (315) | PENDING_LEGAL (F) | APPROVED_ENGINEERING; IMPLEMENTATION_PENDING | Q-719 |
| 13 | AH-C2-P12-16-RDC-PLATFORM-DROP (325) | PENDING_FOUNDER (G) | APPROVED_WITH_CONDITIONS; IMPLEMENTATION_PENDING | Q-719 |
| 14 | AH-C2-P12-19-PURGE-ROW-MERGE (353) | PENDING_LEGAL (F) | APPROVED_ENGINEERING (keep both events); PENDING_PROFESSIONAL_VALIDATION (audit semantics); no work | none |
| 15 | IP-HISTORY-RESIDUE-1 (363) | PENDING_FOUNDER (G) for the optional purge request only | APPROVED_WITH_CONDITIONS; IMPLEMENTATION_PENDING (fix-forward, no history rewrite) | Q-720 |
| 16 | AH-C2-P12-11-F1 (382) | PENDING_LEGAL (F) | APPROVED_ENGINEERING; IMPLEMENTATION_PENDING | Q-716 |
| 17 | AH-C2-P12-11-F2 (383) | PENDING_LEGAL (F) | APPROVED_ENGINEERING; IMPLEMENTATION_PENDING | Q-716 |
| 18 | AH-C2-P12-11-F3 (384) | PENDING_LEGAL (F) | APPROVED_ENGINEERING; IMPLEMENTATION_PENDING; PENDING_PROFESSIONAL_VALIDATION (legal export completeness) | Q-716 |
| 19 | AH-C2-P12-11-N2 (385) | PENDING_LEGAL (F) | APPROVED_ENGINEERING; IMPLEMENTATION_PENDING | Q-717 |
| 20 | AH-C2-P12-11-N3 (386) | PENDING_LEGAL (F) | APPROVED_ENGINEERING; IMPLEMENTATION_PENDING | Q-717 |
| 21 | AH-C2-P12-11-ADDR (387) | PENDING_LEGAL (F) | APPROVED_ENGINEERING; IMPLEMENTATION_PENDING | Q-717 |
| 22 | AH-C2-P12-12-F1 (396) | PENDING_LEGAL (F) | APPROVED_ENGINEERING; IMPLEMENTATION_PENDING; PENDING_PROFESSIONAL_VALIDATION only if extra fields are proposed | Q-718 |
| 23 | AH-C2-P12-12-F2 (397) | PENDING_LEGAL (F) | APPROVED_ENGINEERING; IMPLEMENTATION_PENDING | Q-718 |
| 24 | AH-C2-P12-12-F3 (398) | PENDING_LEGAL (F) | APPROVED_ENGINEERING; IMPLEMENTATION_PENDING | Q-718 |
| 25 | AH-C2-P12-12-F4 (399) | PENDING_LEGAL (F) | APPROVED_ENGINEERING; IMPLEMENTATION_PENDING | Q-718 |
| 26 | AH-C2-P12-12-F5 (400) | PENDING_LEGAL (F) | APPROVED_ENGINEERING; IMPLEMENTATION_PENDING; PENDING_PROFESSIONAL_VALIDATION (privacy, legal) | Q-718 |
| 27 | AH-C2-P12-12-F6 (401) | PENDING_LEGAL (F) | APPROVED_ENGINEERING; IMPLEMENTATION_PENDING | Q-718 |
| 28 | AH-C2-P12-12-F7 (402) | PENDING_LEGAL (F) | APPROVED_ENGINEERING; IMPLEMENTATION_PENDING; PENDING_PROFESSIONAL_VALIDATION (grouped patient-identity privacy and legal) | Q-718 |
| 29 | Q-449 28 Dec reconciliation table, row "Founder-only, unchanged and still open" (line 429) | lists the 21 rows of 8 to 28 as "no founder decision found on origin/main; left as is" | add note: superseded by the 30 Dec batch (lines 433 to 461); the 21 rows moved to APPROVED_* with IMPLEMENTATION_PENDING | line 433 section |

Rows 8 to 28 are 21 rows (MP-COPY-DELETE and MP-LOCAL-DROP count separately, matching the 21 of the founder batch).

## C. Not stale, left alone

Class E or D asks that are still genuinely open (no founder answer found): REG-AHC2-DESIGNATED-TEST-ENV, SIG-3 (C15 not requested), D-D, KUXF-NFC-ENTITLEMENT-1, KUXF-WALLET-ACCOUNTS-1. S10-G6 identity (RULED by the coordinator) stays open as a ruling pending the same-login check (UNVERIFIED).

## D. Application

Apply by editing the status cell of each row and appending "(superseded by <section>)" to history rows, in one register commit, then re-run the register consistency checks the repo already uses (docs only). No queue row, class A to G, or founder-only row is closed by this table.
