# V21 entry readiness: predecessor conditions P1-P5 (W266, dated 25 Dec 2026 task file)

Status: **evidence table plus one additive validator. Not a gate, not a verdict, not a claim.** V21 (Nursing and Physio separation) stays **WAITING_FOR_MARKETPLACE_SEPARATION**. No V21 product build, extraction, repo, schema, flag, deploy or registry edit was started or made. Aesthetics untouched. Public repo: counts and generic wording only; code-level detail is in the private findings folder (`w266-v21-entry-2026-12-25.md`).

Observation window: system clock 24 Dec 2026, 13:55Z to 14:30Z (file name follows the task convention). Baseline: `SEPARATION_CLOSURE_STATUS_2026-12-25.md` section 9 (W244, 13:18Z): **PASS 0, PARTIAL 3 (P1, P2, P4), FAIL 2 (P3, P5)**. Evidence labels: BUILT, FIXTURE_TESTED, MERGED, CI_VERIFIED, MEASURED (read by W266 today), CODE-READ, UNVERIFIED, DEPLOYED. "Agent-doable" means doable by an agent without the founder, the TEST lock or an apply step.

## 0. Verdict today

| Item | Value |
|---|---|
| Entry verdict | **NOT MET** (unchanged vs W244). P1 PARTIAL, P2 PARTIAL (one new finding below), P3 FAIL, P4 PARTIAL, P5 FAIL (cannot be recorded before P1-P4 close) |
| New this pass | (1) P2 is **weaker than the R1-R6 counts suggest**: the scanner is zone-based and does not see table access through injected handles; a read-only code search of provider main (MEASURED, head `137478c8`) still finds provider-owned modules reading Marketplace-owned tables through such handles (counts in section 2, P2). (2) A fail-closed P5 verdict-record validator now exists (section 4). (3) Two founder-only inputs were found without register rows and are now Pending rows (section 5) |
| TEST lock | Marketplace `Deploy to kx-test` was running on main at 14:05Z (release train in flight). **No window was requested or used by W266** |

## 1. Entry text, restated (technical conditions only)

All five must hold against the **same compatible release set**; no single PR, empty repo, empty baseline, shared-process test or local rehearsal counts. The exact private wording is only in the private queue item (digest in `_docs/service-separation/phase2-plan-2026-12-21.md` section 9); this table is a paraphrase.

| # | Condition (paraphrase) |
|---|---|
| P1 | Marketplace and Provider Services hold their owned code, build from clean checkouts, and have independent CI, artifacts, runtime identity, deploy and rollback |
| P2 | Raw R1-R6 are zero on both repos and shared dependencies, including temporary inflight entries; imports, DI, generated maps, raw SQL, table access and hidden fallbacks checked; historic findings and successors re-checked; no suppression |
| P3 | Real data ownership, role isolation, verified backfill and reconciliation, single writers, contract compatibility, real remote integrations; no 501 on a necessary flow, no silent in-process fallback, no direct cross-owner DB access; booking, availability, consent, payments, notifications routed |
| P4 | Both services deployed on AWS TEST by their own artifact digests and runtime ids (a web build id alone is insufficient); provider ops with Marketplace offline; safe Marketplace degradation on provider outage; recovery; independent deploy and rollback |
| P5 | Verdict record: verdict, approver under existing rules, immutable evidence links, scanner version, branch revisions, timestamp |

Not entry conditions (kept out on purpose, as in W197): V20 launch approval and G20, G14-G19, production credentials or DNS, payment-provider contracts, commercial onboarding of Nursing or Physio providers, Aesthetics.

## 2. Readiness table

| P | Verdict | Current evidence | Agent-doable now | Done by W266 | Waits on (owner, dependency) | Founder |
|---|---|---|---|---|---|---|
| P1 | **PARTIAL** | Provider main CI success at `2d6cb081` (CI_VERIFIED, W244); provider main CI re-running at `137478c8` (MEASURED 14:07Z, pending); Marketplace main CI running, previous run cancelled by a newer push (collector reads a cancelled run as low); no G02 record; `no-copies` ceiling still 4 (3 SQL files plus a lock file); Provider `Deploy to kx-test` failed once at the pinned-image step (cause UNVERIFIED, tied to the ECR retention item D-T) | Resolve or classify the 4 copies (provider #108 open); draft the clean-checkout build record | Nothing (not W266's lane: provider-separation lane and DeepSeek AH-C2 own it). Validator makes the missing G02 record machine-visible | Clean-checkout build with distinct digests plus a real independent deploy and rollback run: needs a TEST window (coordinator, W231 train first). ECR retention apply: D-T (existing row) | none new (D-T exists) |
| P2 | **PARTIAL** | Marketplace R1-R6 = 0 with empty baselines (MEASURED 13:18Z); provider R1-R5 = 0, **R6 = 1** (`flag-snapshot`, new in the platform pin); fix PR provider-services #121 OPEN (W250). **Finding (MEASURED today, provider main `137478c8`, code search, counts only):** provider-owned modules still read Marketplace-owned tables through injected handles: 3 production files read the shared-record table (lab report relay, clinic released documents, one lab service write path), plus the Marketplace-owned review reads in the Dental site path, via 3 handle names that appear in 27 production files in total (not all are table reads; the read-by-read classification is open work). The R1-R6 scanner classifies modules and imports, so it reports 0 for these. This is the successor of the historic Lab/records, Lab/SharedRecord and Dental/Review findings and matches open audit row D09 (P1, OPEN, AH-C2.c). **W288 update (MEASURED, provider main `8390d93`): the full set is 76 handle sites in 23 production files (50 table calls = 42 reads + 8 writes, 15 Marketplace-owned tables), not 27 files; a shrink-only R7 guard is merged in provider-services PR 129 (see section 8)** | Merge #121 (R6 1 to 0); run the scanner in a CI job (shadow); extend the check to handle-based table access, raw SQL and DI maps (additive, workspace scanner) | Read-only measurement and private detail note; validator requires counts, `inflightEntries = 0`, no-suppression statement and scanner version before P2 can read MET | #121 merge: W250 (exact-head green). Handle-based table reads: provider lane (D09/G-07 owners: DeepSeek, AH-C2.c) needs a provider-owned read model or signed port per read, then the handle goes. Scanner extension: workspace boundary lane (W211 convention) | none |
| P3 | **FAIL** | Shared physical database; AH-C2 acceptance map 0 of 15 MET; partner webhook auth (F-01 / D10) reads a Marketplace-owned table, owner decided (Provider), no fix PR; payments: owner binding and guard merged, reconciliation job merged flag-off, `PAY_E2E_PENDING` 2 (E02, E06), receipts and `/me/payments` (AH-C1.f), embedded-Pay callers (AH-C1.g), Marketplace-side recovery (AH-C1.e) open; secrets without Marketplace values: backend-components #120 CI green, not merged; direct bookings flags OFF, nothing deployed | F-01 fix PR (design exists); #120 review/merge (W250 reviews); AH-C1.f/.g/.e slices; the handle reads from P2 are the same work; WS2 and WS3 data-split designs reviewed | Nothing built (each is another lane's claimed path). Entry validator needs REAL_TEST evidence for P3 | Three-database create, roles, backfill, reconciliation, cutover and rollback rehearsal: needs coordinator design review of WS2/WS3, then a TEST window under the lock (DeepSeek AH-C2 executes). Payments: counsel gate for D2 | **D2** (Passport instalment collection model) had a memo but no register row: new Pending row **D-AC** |
| P4 | **PARTIAL** | G06 business-level PARTIAL on four builds, latest on the current build (Marketplace stopped, provider specialties and care-types 200); not exercised: provider site, `CLINIC_LINK` booking, widget, zero Marketplace requests in provider log, outbox queueing. Per-service digest equality UNVERIFIED; G07 last run pre-split; G13 cases A-H all UNVERIFIED; TEST host healthy (public GETs) | Prepare the P4 drill checklist keyed to the validator fields (digests, runtime ids, five drills) | Validator rejects a web build id as a digest, equal digests, a missing runtime id, any drill not PASS, and non-REAL_TEST evidence | **TEST window**: coordinator grants, one at a time, W231 release train owns TEST until it reports done. Needs P1 digests and G05 DEPLOYED_TEST. Provider outage drill (G07) and rollback cases (G13) in the same window | none |
| P5 | **FAIL** | Cannot exist before P1-P4. Approver under existing rules: the V21 queue item names the coordinator as accountable owner with the founder approving per existing rules; no verdict, scanner version or revision set recorded | Define the record shape and a fail-closed checker | **BUILT in Clinic PR 558** (open, not merged at writing): `launch-gates/tools/v21-entry-record.mjs` (new, additive) plus 25 tests; npm script `launch:v21-entry` | A real record needs P1-P4 MET first: coordinator assembles it; founder-side approval stays per existing rules (no new ask) | none |

## 3. What waits on other lanes (owner and dependency)

| Waiting item | Owner | Depends on | Unblocks |
|---|---|---|---|
| R6 1 to 0 on provider | W250 | #121 exact-head green | P2 count |
| Handle-based table reads of Marketplace-owned tables from provider modules | Provider lane, DeepSeek (AH-C2.c D09, G-07) | Provider-owned read models or signed ports; AH-C2 three-database split | P2, P3 |
| Scanner in a CI job and extended to handle access, raw SQL, DI | Workspace boundary lane (W211 convention) | none technical | P2 evidence quality |
| `no-copies` 4 to 0 or classified immutable history | DeepSeek AH-C2, provider #108 | AH-C2 transition | P1 (G02) |
| Three-database split, roles, backfill, rehearsal | DeepSeek AH-C2 | Coordinator design review of WS2 and WS3, then TEST window | P3 |
| F-01 partner webhook auth fix, #120 secrets | Provider lane, W250 review | none technical | P3 |
| Single payment authority sub-rows AH-C1.e/.f/.g | AH-C1 lane | D-AC (D2) for the collection model | P3 |
| G02 record, G05 contract run, G06/G07/G13 drills, digest per service | Release lane (W185/W195, W231), separation QA | TEST window from the coordinator | P1, P4 |
| ECR retention apply | Founder (D-T, existing) | privileged apply | P4 re-release reliability |

## 4. The P5 verdict-record validator (additive, FIXTURE_TESTED locally; Clinic PR 558 open)

`launch-gates/tools/v21-entry-record.mjs` (new file) reads a record somebody else assembles and prints `MET` or `NOT_MET` with reason codes; exit 0 only for `MET`. It writes nothing, sets no gate, never edits the queue state or claim, and never starts V21. It reuses the existing staleness library. It rejects: a missing condition or a condition not declared MET; simulated, local-rehearsal or fixture-only evidence (P4 accepts only REAL_TEST; others REAL_TEST or CI_VERIFIED; MEASURED and CODE-READ never lift a condition); short or malformed shas; stale or too old evidence and no current observation (fail closed); two different shas for the same repo across conditions (one compatible release set); any R1-R6 not exactly 0, missing counts, non-zero inflight entries, suppression not ruled out, no scanner version; a P4 without a sha256 digest per service (a web build id is not accepted), equal digests, missing runtime ids or any drill not `PASS` (Marketplace offline, provider outage, recovery, independent deploy, independent rollback); and a P5 block missing verdict, approver, scanner version, timestamp, evidence links or full branch revisions. Tests: 25 in `launch-gates/tests/v21-entry-record.test.mjs` (a good record is MET; each mutation is rejected with its code); full `launch-gates` suite 123 of 123 pass locally. Nothing here is a V20 launch gate.

## 5. Founder inputs (one Pending row each, existing rows checked)

| Input | Register row | Entry gate or later | Note |
|---|---|---|---|
| D2 Passport instalment collection model (STANDALONE, Kiorly, or hybrid by channel; counsel gate) | **D-AC** (new; no earlier row; memo `AH-C1_D2_OPTIONS_2026-12-25.md`) | P3 (single payment authority) | Blocks only the payment-authority sub-rows |
| Supersede the standing "Nursing is an edition, never a `kiorly-nurse` repo" (ADR-031) and "Physio stays a Clinic pack" (4 Dec) decisions for V21 | **D-AD** (new; inventory R1 and R2 recorded it as "decision needed", no row) | After entry only (first extraction step, repo creation) | Blocks no entry condition |

D-T (ECR retention apply) already exists. P5 approval needs no new ask (existing rules).

## 6. Nursing and Physio facts that shape V21 (from the 22 Dec read-only inventory, not re-measured today)

Nursing today is an edition of Clinic (one codebase, database, API and connector); Physio is a Clinic add-on pack. Counts (static, head `a38b1ede`): nurse API 60 source files / 172 routes / 22 nursing-domain models; physio API 8 source files / 43 routes / 14 domain models; 22 of 68 API files depend on Marketplace (13 import statements in 5 nurse files), 0 on Provider Services; 44 domain flags, 7 launch-locked (stay OFF through any extraction). Mixed files (`wc-*` shared rows, the vertical-v1 service serving both products) mean no directory-level cut exists; any V21 split is by module and function, with a Clinic bridge. Plan: map both together, lock ownership and contract tests, additive seams, rehearse Nursing, then Physio, then extract and qualify (V21 sequence). **None of this starts before P1-P5 are evidenced.**

## 7. Next runnable steps

1. W250 merges #121; re-run the provider scanner (R6 expected 0).
2. Coordinator: design review of WS2/WS3 (P3) and the next TEST window (after W231) for G02 digests, G05, G06, G07, G13 as one P4 set.
3. Provider lane: plan owner reads for the handle-based table reads (private detail), shadow the scanner extension in workspace.
4. When P1-P4 are claimed MET: assemble a record and run `npm run launch:v21-entry -- <record.json> --current <facts.json>`; only a `MET` plus the coordinator and founder-side approval under existing rules lets the queue item change state (not done by any tool).

## 8. W288 evidence update for P2 (handle-based table access); verdict NOT changed

The closure document owner decides the verdict. Facts only:

- MEASURED at provider-services main `8390d93` (guard output): **76 sites in 23 production files** = 42 reads + 8 writes (table calls), 4 escaped handles, 22 token injections; 15 Marketplace-owned tables. The earlier "27 files" figure did not reproduce (a sum of name matches). Per-site detail is private; the inventory by table family, owners, replacement contracts and the plan to zero are in `PROVIDER_HANDLE_READS_MIGRATION_PLAN_2026-12-25.md`.
- BUILT, FIXTURE_TESTED, MERGED (13 tests; PR 129 squash `9ba9e101` on exact-head green `98f33afe`; main push CI not yet read by W288): provider-services PR 129 adds the R7 shrink-only guard inside the existing `no-copies` job (no new required check). It stops growth only; it does not reduce the count. **Handle-based access is not zero, so the "table access" part of P2 is still not satisfied; P2 stays PARTIAL on this evidence.**
- What would let P2 read the handle line as met: baseline 0 sites (plan steps 1 to 7), R1-R6 still 0, and the scanner version recorded in the P5 record. The record validator (`v21-entry-record.mjs`) does not yet carry an R7 count field; adding one is an open item for the validator owner (additive).
- Owners: provider files DeepSeek (REQUEST sent, first three files named); W5 needs human clinical review; W6 is an ownership move needing a TEST window.

