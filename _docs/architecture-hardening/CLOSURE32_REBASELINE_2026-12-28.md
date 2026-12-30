# KIORLY_CLOSURE_32 re-baseline — 28 Dec 2026 (Q-215)

**Status:** docs only, class A, risk 1. No code, schema, migration, workflow, flag or gate was changed; nothing was deployed, enabled, verified at runtime or marked accepted. Labels are evidence labels only: `MERGED`, `BUILT`, `FIXTURE_TESTED`, `DEPLOYED_TEST`, `VERIFIED_TEST`, `BLOCKED`, `UNVERIFIED` (plus the manifest's recorded states `NOT_STARTED` … `ACCEPTED`). `MEASURED` means the value was re-derived by the command shown; `CODE-READ` means read at the SHA cited.

**Sources read (2026-12-28, ~07:00–07:15Z):**

- Canonical manifest: `mshall/kiorly-workspace` `origin/main` `be828f423f7bad76ce7114c7e1661809f308956d`, `_docs/closure-32/CLOSURE32_MANIFEST.json` — revision 1, created 2026-12-17, 3,597,254 bytes, sha256 `d830b1c315c86e1015763a32d755e829cea58639b3d6a07904299d46673daf5f`, last changed in `1717fc9bec2e303d74cae63dd7e8ef44d5f31b3e` (2026-12-20 07:46:09 +0400, wave 58). The manifest file is unchanged since then; its prompt sha256 matches `fe0a494df3fd4d5e2f915d43f6728325d8aca1c8e198764341dd72c31e95f0b6`.
- Companion docs at the same workspace ref: `README.md`, `CLOSURE32_QUEUE_ENTRY.md`, `CLOSURE32_STATE_SNAPSHOT_2026-12-17.md`, `CLOSURE32_STATUS.md`, `KIORLY_CLOSURE_32_INTAKE.json`, `acceptance/CLOSURE32_ACCEPTANCE_SCORECARD_2026-12-17.md`, `decisions/CLOSURE32_OPEN_DECISIONS_2026-12-17.md`.
- Clinic `origin/main` `fa3012f7a` (owner map and G01 receipts cited below), plus merged Clinic/Marketplace commits named in §3.2.
- Private G01 requirements ledger, snapshot file mtime `2026-12-25T01:03:22Z` (`builtAtUtc` 2026-12-24T09:00:20Z, `builtBy` W188, `gate` G01, updates through W377). Aggregate counts and public-safe labels only are quoted here; the per-row ledger and its diff stay private (a local private folder (path kept private)). Public receipts: `_docs/architecture-hardening/G01_LEDGER_APPLICATION_W355_A-products_2026-12-25.md`, `…_B-boundary-pay-small_…`, `…_C-governance-experience_…`, `…_W377_D-clinic-pharmacy-hub-identity_…`, `G01_UNOWNED_ROWS_PROPOSAL_2026-12-25.md`.

## 1. Current counts from the manifest (command shown)

Run from a `kiorly-workspace` clone with a fresh `origin/main`; exact command used:

```bash
git -C <kiorly-workspace> show origin/main:_docs/closure-32/CLOSURE32_MANIFEST.json > /tmp/closure32_manifest.json
sha256sum /tmp/closure32_manifest.json
jq -r '
  [.rows[], .crossCutting.rows[]] as $all
  | "all=\($all|length) MERGED=\($all|map(select(.result=="MERGED"))|length) NOT_STARTED=\($all|map(select(.result=="NOT_STARTED"))|length)",
    "section_rows=\(.rows|length) MERGED=\(.rows|map(select(.result=="MERGED"))|length) NOT_STARTED=\(.rows|map(select(.result=="NOT_STARTED"))|length)",
    "s00_rows=\(.crossCutting.rows|length) MERGED=\(.crossCutting.rows|map(select(.result=="MERGED"))|length) NOT_STARTED=\(.crossCutting.rows|map(select(.result=="NOT_STARTED"))|length)",
    "owners=\($all|group_by(.owner)|map("\(.[0].owner)=\(length)")|join(" "))",
    "deployedBuild_nonempty=\($all|map(select(.deployedBuild!=""))|length)",
    "section_statuses=\(.sections|group_by(.status)|map("\(.[0].status)=\(length)")|join(" "))"
' /tmp/closure32_manifest.json
```

Output (MEASURED 2026-12-28):

```text
d830b1c315c86e1015763a32d755e829cea58639b3d6a07904299d46673daf5f  /tmp/closure32_manifest.json
all=2101 MERGED=414 NOT_STARTED=1687
section_rows=1716 MERGED=414 NOT_STARTED=1302
s00_rows=385 MERGED=0 NOT_STARTED=385
owners=lead=2101
deployedBuild_nonempty=0
section_statuses=NOT_STARTED=6 RUNNING=26
```

**Reading the counts.**

- Total **2,101** rows = **1,716** numbered section rows (S01–S32, frozen denominator) + **385** cross-cutting S00 execution-contract rows.
- Recorded states: **MERGED 414 · NOT_STARTED 1,687**. There are **zero** rows in any stronger state (`PLANNED`, `RUNNING`, `BUILT`, `FIXTURE_TESTED`, `DEPLOYED_TEST`, `VERIFIED_TEST`, `HUMAN_REVIEW_PENDING`, `PILOT_PENDING`, `ACCEPTED`, `BLOCKED`, `DEFERRED_BY_SCOPE` are all 0).
- `deployedBuild` is empty on **2,101 / 2,101** rows. The manifest records no deployed, hosted, verified or accepted row. `MERGED` here means recorded merged implementation/documentation evidence only, not `DEPLOYED_TEST`, `VERIFIED_TEST` or `ACCEPTED`.
- `owner` is the literal **`lead`** on **2,101 / 2,101** rows. It is a placeholder, not a named accountable owner (see §2).
- Section statuses: **26 RUNNING / 6 NOT_STARTED** (S02, S04, S17, S27, S30, S32 are the six `NOT_STARTED` sections; S00 is not a numbered section).

**Per-section manifest counts** (same JSON; `MEASURED`):

| Section | Title | Rows | MERGED | NOT_STARTED | Section status |
|---|---|---:|---:|---:|---|
| S01 | EXECUTIVE REALITY CHECK | 39 | 33 | 6 | RUNNING |
| S02 | EXISTENTIAL RISK REGISTER | 27 | 0 | 27 | NOT_STARTED |
| S03 | PRODUCT IDENTITY AND VALUE | 23 | 3 | 20 | RUNNING |
| S04 | UX THAT SURVIVES A BUSY SHIFT | 77 | 0 | 77 | NOT_STARTED |
| S05 | CLINIC OPERATIONS AND PRACTITIONER COMPENSATION | 59 | 8 | 51 | RUNNING |
| S06 | PHARMACY AND HARDWARE | 75 | 24 | 51 | RUNNING |
| S07 | DENTAL AS A SPECIALTY | 41 | 16 | 25 | RUNNING |
| S08 | LABORATORY TRACEABILITY | 49 | 21 | 28 | RUNNING |
| S09 | RADIOLOGY AND COST | 44 | 23 | 21 | RUNNING |
| S10 | NURSING AND HOME CARE | 39 | 18 | 21 | RUNNING |
| S11 | MARKETPLACE LIQUIDITY, TRUST AND REPEAT USE | 52 | 18 | 34 | RUNNING |
| S12 | BUSINESS AND MARKETPLACE CONFLICT OF INTEREST | 30 | 10 | 20 | RUNNING |
| S13 | MIGRATION HUB AS A STANDALONE SHARED SERVICE | 102 | 11 | 91 | RUNNING |
| S14 | KIORLY PAY, SUBSCRIPTIONS AND TOP-UP | 88 | 19 | 69 | RUNNING |
| S15 | FINANCE THAT OWNERS CAN USE | 79 | 14 | 65 | RUNNING |
| S16 | PASSPORT, IDENTITY AND CONSENT | 43 | 21 | 22 | RUNNING |
| S17 | DIGITAL TWIN WITH MEASURABLE UTILITY | 36 | 0 | 36 | NOT_STARTED |
| S18 | CONTROL CENTER AS OPERATIONS WORKSPACE | 79 | 3 | 76 | RUNNING |
| S19 | FEATURE FLAGS AND SAFETY | 48 | 17 | 31 | RUNNING |
| S20 | ARCHITECTURE AND UNIT COST | 70 | 31 | 39 | RUNNING |
| S21 | REGIONAL PORTABILITY | 34 | 3 | 31 | RUNNING |
| S22 | SECURITY, PRIVACY AND RECOVERY | 55 | 23 | 32 | RUNNING |
| S23 | PRICING, PACKAGES AND UNIT ECONOMICS | 74 | 17 | 57 | RUNNING |
| S24 | ACQUISITION THROUGH RETAINED USAGE | 64 | 16 | 48 | RUNNING |
| S25 | SCALABLE SUPPORT | 44 | 12 | 32 | RUNNING |
| S26 | ENGINEERING GOVERNANCE FOR MULTIPLE AGENTS | 56 | 16 | 40 | RUNNING |
| S27 | ENTERPRISE QUALIFICATION | 72 | 0 | 72 | NOT_STARTED |
| S28 | DEFENSIBLE CONNECTED CARE | 45 | 10 | 35 | RUNNING |
| S29 | STOP AND DEFER RULES | 28 | 21 | 7 | RUNNING |
| S30 | 90-DAY VALIDATION PROGRAM | 62 | 0 | 62 | NOT_STARTED |
| S31 | ENTERPRISE ACCEPTANCE SCORECARD | 48 | 6 | 42 | RUNNING |
| S32 | FOUNDER DECISIONS AND DELIVERY CLOSURE | 34 | 0 | 34 | NOT_STARTED |
| **S01–S32** | **all numbered sections** | **1716** | **414** | **1302** | 26 RUNNING / 6 NOT_STARTED |
| S00 | Execution contract A–F + Mandatory final release procedure (cross-cutting) | 385 | 0 | 385 | not a numbered section |
| **All rows** | | **2101** | **414** | **1687** | |

**Evidence integrity of the 414 MERGED rows (MEASURED on the same manifest):**

- `evidenceUri` is non-empty on 414 / 414; `testIds` non-empty on 304 / 414, empty on 110 / 414 (documentation/planning rows).
- 393 / 414 carry both `pr` and `sha`; **21 / 414 carry neither** — all 21 are S29 decision-register rows (`S29-R001`–`R014`, `R019`–`R024`, `R025`; evidenceUri `_docs/closure-32/decisions/SPECULATIVE_EXPANSION_DECISION_REGISTER.md`). That file exists at workspace `origin/main` `be828f42`; its authoring commit `a52bcf2be805886dc6ccacfafea311f9c3079d15` (2026-12-18 01:26:04 +0100) is an ancestor of workspace `origin/main`. Corrected anchor note: these 21 are **MERGED on merged documentation evidence only**; `pr`/`sha` in the manifest are blank and no PR number was recorded. No stronger label.
- All 39 distinct `_docs/…` evidenceUri paths referenced by MERGED rows exist at workspace `origin/main` `be828f42`; all 9 distinct workspace-root evidence paths (`.github/workflows/architecture.yml`, `platform/…`) exist there too. The remaining single path `kiorly-commerce-kernel/test/kernel.test.ts` is in a sibling repo and is **UNVERIFIED** here.
- This pass did **not** re-run or GitHub-verify the 393 recorded PR/SHA anchors row by row; they are reported as recorded by the manifest and are at the `MERGED` ceiling only. No row is closed by opinion.

## 2. Kiorly-scope rows: definition, owner, gate, ranking

No canonical "top 50 Kiorly-scope rows" template exists on Clinic main (confirmed by lead). The rules below are therefore stated explicitly and are deterministic; anyone can re-run them from the manifest plus the two Clinic/private references named.

### 2.1 Kiorly-scope predicate

The Clinic repo carries an interim accepted G01 lane-owner map: `launch-gates/traceability/g01-lane-owner-map.proposed.json` (status `PROPOSED`, "not read by check-traceability, launch-eval or any gate"; accepted as the interim owner map per `_docs/architecture-hardening/G01_UNOWNED_ROWS_PROPOSAL_2026-12-25.md`). Its section-level `scope` tag `ACTIVE_PRODUCT` is defined as rows for "Kiorly provider products in the active track (Clinic+Nurse, Pharmacy, Lab, Dental, Radiology, staff app, shared libs)". **Kiorly-scope for this re-baseline = the manifest rows whose `section` is tagged `ACTIVE_PRODUCT` in that map: S04, S05, S06, S07, S08, S09, S10, S15.** S00/S01/S12/S13/S14/S16/S18–S22/S25–S27/S31 are `SEPARATION_CLOSURE`; S02/S03/S23/S29/S32 `FOUNDER_DECISION`; S11/S17/S24/S28/S30 `DEFER_CANDIDATE` (not Kiorly active-track scope here).

| Section | Title | Rows | MERGED (manifest) | NOT_STARTED (manifest) |
|---|---|---:|---:|---:|
| S04 | UX THAT SURVIVES A BUSY SHIFT | 77 | 0 | 77 |
| S05 | CLINIC OPERATIONS AND PRACTITIONER COMPENSATION | 59 | 8 | 51 |
| S06 | PHARMACY AND HARDWARE | 75 | 24 | 51 |
| S07 | DENTAL AS A SPECIALTY | 41 | 16 | 25 |
| S08 | LABORATORY TRACEABILITY | 49 | 21 | 28 |
| S09 | RADIOLOGY AND COST | 44 | 23 | 21 |
| S10 | NURSING AND HOME CARE | 39 | 18 | 21 |
| S15 | FINANCE THAT OWNERS CAN USE | 79 | 14 | 65 |
| **Kiorly-scope total** | | **463** | **124** | **339** |

After the row-level corrections in §3.2 (five S05 rows gain merged evidence), Kiorly-scope is **129 MERGED / 334 NOT_STARTED** on the manifest record.

### 2.2 Owner rule

For each ranked row the **Owner** column reports two public-safe facts, never an invented name:

1. **Named owner in the G01 requirements ledger** (definition: "Named owner only where the evidence names one … Everything else UNASSIGNED. No name is inferred"). At the 25 Dec snapshot the Kiorly-scope owner split is DeepSeek 14, UNASSIGNED 449; in the top 50 it is **UNASSIGNED 50 / 50**.
2. **Accountable → responsible lane** from the interim owner map. In the top 50 the accountable role is `coordinator` and the responsible lane is `UNAPPOINTED` on 50 / 50 rows (the Kiorly lanes product-clinic / product-pharmacy / product-lab / pay-finance / experience are all T2: accountable coordinator, responsible UNAPPOINTED).

The manifest's own `owner: "lead"` on every row is therefore **not** an assignable owner. Finding: **none of the top 50 has a named responsible owner**. Naming a responsible agent per lane is a coordinator appointment (or the table's next action), not something this document can invent.

### 2.3 Gate rule ("closure gate")

Gate = the **minimum evidence gate needed to move the row to `MERGED`**, derived deterministically from the row's `kind`:

| Row kind | Gate label | Meaning |
|---|---|---|
| `prohibition` | `GUARD+NEG-TEST → MERGED` | an enforcing guard plus a negative test; merged code + recorded test evidence |
| `requirement` | `CODE+TEST → MERGED` | merged implementation + recorded tests at synthetic data |
| `contract` | `CONTRACT+TEST → MERGED` | versioned contract + recorded tests |
| `procedure` | `PROCEDURE EVIDENCE → MERGED` | recorded procedure/expected-vs-actual evidence |
| `metric` | `MEASURED VALUE → VERIFIED_TEST` | measured value with method (real observation window); never closed by docs/code merge |
| `scenario` | `EXECUTED SCENARIO → FIXTURE_TESTED` | executed seeded scenario with an independent expected result |

The top 50 contains only `prohibition` (10 rows, gate `GUARD+NEG-TEST → MERGED`) and `requirement` (40 rows, gate `CODE+TEST → MERGED`). `MERGED` is the ceiling these gates can reach; none of them is `DEPLOYED_TEST`, `VERIFIED_TEST` or `ACCEPTED` by this document. Separately, all 50 rows are **G01-critical open** (the G01 ledger's `critical` flag): critical = a NOT_STARTED prohibition row, or a row whose recorded risk text names safety/privacy/security/financial/recovery (deterministic rule, W188 proposal; it is a floor, not a defect count).

### 2.4 Candidate pool and rank keys

**Candidate pool:** manifest `result == NOT_STARTED`, `section` in the eight Kiorly-scope sections, **and** the G01 ledger snapshot still records the row as NOT_STARTED / not BUILT (label `NOT_IMPLEMENTED` or `UNVERIFIED`), excluding the five S05 rows corrected in §3.2. Count: **205 rows** = 175 `NOT_IMPLEMENTED` + 30 `UNVERIFIED`; **138 are G01-critical**; G01 named owner is `UNASSIGNED` on all 205 (the 14 DeepSeek-named rows in Kiorly scope are not in this open pool). (A further 129 Kiorly-scope rows are manifest `NOT_STARTED` but the 25 Dec ledger records them MERGED/BUILT under the reviewed W355/W377 applications; they are not ranked as next work and their per-row diff stays private — see §3.)

**Rank order (first key wins; ties are broken by the next key, final tie-break row id ascending):**

1. G01 `critical` flag — critical rows first (all top 50 are critical).
2. `kind` precedence — `prohibition` → `requirement` → `contract` → `procedure` → `metric` → `scenario`.
3. Section order as listed in the scope map — S04 → S05 → S06 → S07 → S08 → S09 → S10 → S15.
4. Row id ascending (`Sxx-Rnnn`).

Composition of the top 50: S05 33, S04 8, S06 6, S08 2, S15 1; kinds: 40 requirement, 10 prohibition; all 50 G01-critical; all 50 G01 named owner `UNASSIGNED`.

### 2.5 Top 50 Kiorly-scope open rows

Owner cell format: `<accountable> → <responsible>; G01 named: <named owner or UNASSIGNED>` (lane in the Lane column). Gate as defined in §2.3.

| # | Row | Title | Lane | Gate (minimum closure evidence) | Owner |
|---:|---|---|---|---|---|
| 1 | S04-R027 | No template collage | experience | GUARD+NEG-TEST → MERGED | coordinator → UNAPPOINTED; G01 named: UNASSIGNED |
| 2 | S04-R050 | Presets never change privileges | experience | GUARD+NEG-TEST → MERGED | coordinator → UNAPPOINTED; G01 named: UNASSIGNED |
| 3 | S04-R051 | Presets never hide required warnings | experience | GUARD+NEG-TEST → MERGED | coordinator → UNAPPOINTED; G01 named: UNASSIGNED |
| 4 | S04-R073 | No skipping identity checks for speed | experience | GUARD+NEG-TEST → MERGED | coordinator → UNAPPOINTED; G01 named: UNASSIGNED |
| 5 | S04-R077 | Human timings cannot be inferred from Playwright speed | experience | GUARD+NEG-TEST → MERGED | coordinator → UNAPPOINTED; G01 named: UNASSIGNED |
| 6 | S06-R013 | Offline actions only under explicit safe policies | product-pharmacy | GUARD+NEG-TEST → MERGED | coordinator → UNAPPOINTED; G01 named: UNASSIGNED |
| 7 | S06-R059 | Least-privilege paired local bridge only where required | product-pharmacy | GUARD+NEG-TEST → MERGED | coordinator → UNAPPOINTED; G01 named: UNASSIGNED |
| 8 | S08-R027 | Use approved clinical policies and interfaces only | product-lab | GUARD+NEG-TEST → MERGED | coordinator → UNAPPOINTED; G01 named: UNASSIGNED |
| 9 | S08-R028 | Do not invent clinical thresholds | product-lab | GUARD+NEG-TEST → MERGED | coordinator → UNAPPOINTED; G01 named: UNASSIGNED |
| 10 | S15-R056 | Do not edit posted history | pay-finance | GUARD+NEG-TEST → MERGED | coordinator → UNAPPOINTED; G01 named: UNASSIGNED |
| 11 | S04-R015 | Preserve safety, legal and financial review | experience | CODE+TEST → MERGED | coordinator → UNAPPOINTED; G01 named: UNASSIGNED |
| 12 | S04-R026 | Unify error recovery | experience | CODE+TEST → MERGED | coordinator → UNAPPOINTED; G01 named: UNASSIGNED |
| 13 | S04-R054 | Provide recent permitted items | experience | CODE+TEST → MERGED | coordinator → UNAPPOINTED; G01 named: UNASSIGNED |
| 14 | S05-R001 | Linked state: appointment | product-clinic | CODE+TEST → MERGED | coordinator → UNAPPOINTED; G01 named: UNASSIGNED |
| 15 | S05-R002 | Linked state: walk-in | product-clinic | CODE+TEST → MERGED | coordinator → UNAPPOINTED; G01 named: UNASSIGNED |
| 16 | S05-R004 | Linked state: waiting | product-clinic | CODE+TEST → MERGED | coordinator → UNAPPOINTED; G01 named: UNASSIGNED |
| 17 | S05-R005 | Linked state: room assignment | product-clinic | CODE+TEST → MERGED | coordinator → UNAPPOINTED; G01 named: UNASSIGNED |
| 18 | S05-R006 | Linked state: encounter | product-clinic | CODE+TEST → MERGED | coordinator → UNAPPOINTED; G01 named: UNASSIGNED |
| 19 | S05-R007 | Linked state: services | product-clinic | CODE+TEST → MERGED | coordinator → UNAPPOINTED; G01 named: UNASSIGNED |
| 20 | S05-R008 | Linked state: invoice | product-clinic | CODE+TEST → MERGED | coordinator → UNAPPOINTED; G01 named: UNASSIGNED |
| 21 | S05-R010 | Linked state: follow-up | product-clinic | CODE+TEST → MERGED | coordinator → UNAPPOINTED; G01 named: UNASSIGNED |
| 22 | S05-R012 | Capacity protection during clinician delay | product-clinic | CODE+TEST → MERGED | coordinator → UNAPPOINTED; G01 named: UNASSIGNED |
| 23 | S05-R013 | Waitlist refill on delay or cancellation | product-clinic | CODE+TEST → MERGED | coordinator → UNAPPOINTED; G01 named: UNASSIGNED |
| 24 | S05-R014 | Consented notification preview for delay notices | product-clinic | CODE+TEST → MERGED | coordinator → UNAPPOINTED; G01 named: UNASSIGNED |
| 25 | S05-R028 | Persist override reason | product-clinic | CODE+TEST → MERGED | coordinator → UNAPPOINTED; G01 named: UNASSIGNED |
| 26 | S05-R029 | Persist override responsible actor | product-clinic | CODE+TEST → MERGED | coordinator → UNAPPOINTED; G01 named: UNASSIGNED |
| 27 | S05-R030 | Shift handover | product-clinic | CODE+TEST → MERGED | coordinator → UNAPPOINTED; G01 named: UNASSIGNED |
| 28 | S05-R031 | Schedule recovery | product-clinic | CODE+TEST → MERGED | coordinator → UNAPPOINTED; G01 named: UNASSIGNED |
| 29 | S05-R032 | Exception inbox | product-clinic | CODE+TEST → MERGED | coordinator → UNAPPOINTED; G01 named: UNASSIGNED |
| 30 | S05-R033 | Resource calendar with overlap checks | product-clinic | CODE+TEST → MERGED | coordinator → UNAPPOINTED; G01 named: UNASSIGNED |
| 31 | S05-R035 | Compensation rule: salary | product-clinic | CODE+TEST → MERGED | coordinator → UNAPPOINTED; G01 named: UNASSIGNED |
| 32 | S05-R036 | Compensation rule: fixed amount | product-clinic | CODE+TEST → MERGED | coordinator → UNAPPOINTED; G01 named: UNASSIGNED |
| 33 | S05-R038 | Compensation rule: mixes | product-clinic | CODE+TEST → MERGED | coordinator → UNAPPOINTED; G01 named: UNASSIGNED |
| 34 | S05-R039 | Compensation rule: tiers | product-clinic | CODE+TEST → MERGED | coordinator → UNAPPOINTED; G01 named: UNASSIGNED |
| 35 | S05-R040 | Compensation rule: branch/service exceptions | product-clinic | CODE+TEST → MERGED | coordinator → UNAPPOINTED; G01 named: UNASSIGNED |
| 36 | S05-R042 | Compensation rule: refunds | product-clinic | CODE+TEST → MERGED | coordinator → UNAPPOINTED; G01 named: UNASSIGNED |
| 37 | S05-R043 | Compensation rule: disputed lines | product-clinic | CODE+TEST → MERGED | coordinator → UNAPPOINTED; G01 named: UNASSIGNED |
| 38 | S05-R046 | Owner view: expected vs collected totals | product-clinic | CODE+TEST → MERGED | coordinator → UNAPPOINTED; G01 named: UNASSIGNED |
| 39 | S05-R047 | Owner view: differences | product-clinic | CODE+TEST → MERGED | coordinator → UNAPPOINTED; G01 named: UNASSIGNED |
| 40 | S05-R048 | Owner view: discounts | product-clinic | CODE+TEST → MERGED | coordinator → UNAPPOINTED; G01 named: UNASSIGNED |
| 41 | S05-R049 | Owner view: voids | product-clinic | CODE+TEST → MERGED | coordinator → UNAPPOINTED; G01 named: UNASSIGNED |
| 42 | S05-R050 | Owner view: price edits | product-clinic | CODE+TEST → MERGED | coordinator → UNAPPOINTED; G01 named: UNASSIGNED |
| 43 | S05-R051 | Owner view: overdue balances | product-clinic | CODE+TEST → MERGED | coordinator → UNAPPOINTED; G01 named: UNASSIGNED |
| 44 | S05-R052 | Owner view: utilization | product-clinic | CODE+TEST → MERGED | coordinator → UNAPPOINTED; G01 named: UNASSIGNED |
| 45 | S05-R053 | Owner view: profitability drill-downs | product-clinic | CODE+TEST → MERGED | coordinator → UNAPPOINTED; G01 named: UNASSIGNED |
| 46 | S05-R056 | Reconcile practitioner statement, invoice and ledger | product-clinic | CODE+TEST → MERGED | coordinator → UNAPPOINTED; G01 named: UNASSIGNED |
| 47 | S06-R007 | POS: duplicate scan recovery | product-pharmacy | CODE+TEST → MERGED | coordinator → UNAPPOINTED; G01 named: UNASSIGNED |
| 48 | S06-R015 | Show unsynced items | product-pharmacy | CODE+TEST → MERGED | coordinator → UNAPPOINTED; G01 named: UNASSIGNED |
| 49 | S06-R023 | Inventory: rebates | product-pharmacy | CODE+TEST → MERGED | coordinator → UNAPPOINTED; G01 named: UNASSIGNED |
| 50 | S06-R025 | Inventory: consignment ownership | product-pharmacy | CODE+TEST → MERGED | coordinator → UNAPPOINTED; G01 named: UNASSIGNED |

## 3. Re-baseline against the G01 requirements ledger (25 Dec snapshot) and stale statuses

The canonical manifest is the frozen 20 Dec record; the reviewed G01 ledger is a later, private snapshot (file mtime `2026-12-25T01:03:22Z`; updates through W377 on 25 Dec). Aggregate reconciliation (`MEASURED` from the ledger rows; private ledger not committed):

| Measure | Manifest (20 Dec, current file) | G01 ledger rows (25 Dec snapshot) | Difference |
|---|---:|---:|---:|
| Rows | 2,101 | 2,101 | 0 (same frozen denominator) |
| recordedState MERGED | 414 | 678 | +264 |
| recordedState NOT_STARTED | 1,687 | 1,423 | −264 |
| label BUILT | n/a | 680 | — |
| label UNVERIFIED | n/a | 145 | — |
| label NOT_IMPLEMENTED | n/a | 1,276 | — |
| critical open (critical & not BUILT) | n/a | 466 | — |
| Kiorly-scope (463 rows) BUILT/MERGED | 124 | 258 | +134 |
| Kiorly-scope not BUILT/NOT_STARTED | 339 | 205 | −134 |

- The ledger's own `totals` block is **stale relative to its own rows**: it says BUILT 675, UNVERIFIED 150, criticalOpen 469; summing the 2,101 rows gives BUILT 680, UNVERIFIED 145, NOT_IMPLEMENTED 1,276 and critical-not-BUILT 466. Corrected rule: use the row sums (`MEASURED`); the ledger totals block is not quoted further.
- **Finding:** the public manifest lags the reviewed ledger by **264 MERGED rows** (Kiorly-scope +134). 129 Kiorly-scope rows are recorded `NOT_STARTED` in the manifest but MERGED/BUILT in the ledger under the reviewed W355/W377 applications (public receipts named in the header; per-row before/after stays private). Those 129 are **not** marked closed by this document; they carry the ledger label BUILT/MERGED with reviewed commit anchors only. Updating the workspace manifest is a `kiorly-workspace` change owned by its maintainer and is not performed by this Clinic-only PR.
- **No row's recorded state was changed in the manifest by this PR.** "Corrected" below means the re-baselined record in this document; the workspace manifest remains at 414 MERGED / 1,687 NOT_STARTED until its owner applies the corrections.

### 3.1 Stale document statuses in the workspace CLOSURE_32 set — corrected here, evidence-labelled

Workspace source docs were **not edited** by this Clinic-only PR; corrections are recorded here. All labels `CODE-READ` at workspace `origin/main` `be828f42` / manifest sha `d830b1c3…` unless stated `MEASURED`.

| Source (workspace `_docs/closure-32/…`) | Stale statement recorded | Corrected statement at 28 Dec 2026 | Evidence | Label |
|---|---|---|---|---|
| `README.md` L6 | "Manifest … 32 sections S00–S32 scaffold; atomic rows Sxx-Rnnn to be authored." | Rows are authored and frozen: 1,716 section rows + 385 S00 = 2,101; denominator frozen; 414 section rows recorded MERGED. | manifest `denominator` + count command §1 | MEASURED |
| `CLOSURE32_QUEUE_ENTRY.md` L6, L37, L42; `KIORLY_CLOSURE_32_INTAKE.json` (`status` QUEUED_AFTER_POST_V19, `phase` INTAKE_AND_MANIFEST_AUTHORING) | Status `QUEUED_AFTER_POST_V19`; "manifest scaffold started"; next action "Author atomic rows S00–S32". | Historical intake state only. Manifest is fully authored and frozen; last change `1717fc9b` 2026-12-20 07:46 +0400 (wave 58). No manifest movement 21–28 Dec. | manifest + `git log` workspace main | CODE-READ; MEASURED |
| `CLOSURE32_STATE_SNAPSHOT_2026-12-17.md` L7, L38 | Workspace main `ae7d0b8b`; "manifest scaffold only — no row-level acceptance yet". | 17 Dec historical snapshot. Workspace main at this read `be828f42`; manifest frozen with 2,101 rows and 414 MERGED recorded. Still true in substance: 0 rows are DEPLOYED_TEST / VERIFIED_TEST / ACCEPTED. | manifest counts; workspace main SHA | CODE-READ; MEASURED |
| `decisions/CLOSURE32_OPEN_DECISIONS_2026-12-17.md` L6 | "(Current manifest state, 18 Dec 2026: 351 MERGED / 1,750 NOT_STARTED …)" | **414 MERGED / 1,687 NOT_STARTED** (2,101 rows; 1,302 numbered-section NOT_STARTED + 385 S00 NOT_STARTED). | count command §1 | MEASURED |
| `acceptance/CLOSURE32_ACCEPTANCE_SCORECARD_2026-12-17.md` L5, L7, L18, L58, L60 | `Generated at 2026-12-17T07:47:32.686Z`; date in filename 17 Dec. | `generatedAt`/filename are 17 Dec stamps, but its manifest input sha `d830b1c3…` equals the current manifest sha256 and its counts 414 MERGED / 1,687 NOT_STARTED and per-section counts equal §1. Content is current for manifest counts; no count correction needed. It claims no acceptance/verification itself. | sha256 compare + §1 counts | MEASURED |
| `CLOSURE32_STATUS.md` L1–L10 | "status view (20 Dec 2026, wave 58)"; "Results: MERGED 414 / NOT_STARTED 1687"; 26 RUNNING / 6 NOT_STARTED sections. | **Not stale in counts**: re-derived 28 Dec output matches exactly. Its date is the last manifest update date (20 Dec), not a 28 Dec refresh; no later manifest rows exist. | count command §1 | MEASURED |
| private G01 ledger `totals` block | `labels`: BUILT 675, UNVERIFIED 150, NOT_IMPLEMENTED 1276; `criticalOpen` 469. | Row sums: BUILT **680**, UNVERIFIED **145**, NOT_IMPLEMENTED **1276**; critical & not BUILT **466**. Use row sums. | ledger rows summed; snapshot mtime 25 Dec 01:03:22Z | MEASURED |

### 3.2 Row-level stale statuses corrected from post-freeze merged evidence (verified anchors)

The manifest froze on 20 Dec 07:46 +0400. Each row below was re-checked against Clinic/Marketplace `origin/main` and `gh pr view` (2026-12-28). Only the first six get a corrected recorded state **MERGED**; the last three stay **NOT_STARTED** and no closure is claimed. None of these is stronger than `MERGED` / `BUILT`.

| Row | Manifest result | Corrected status | Evidence anchor (PR, merge time, merge/squash commit, files/tests) | Labels | Closed? |
|---|---|---|---|---|---|
| S05-R003 | NOT_STARTED | **MERGED** | Clinic PR #574, merged 2026-12-24T17:18:12Z, `7981a168b9a493f5e03dcfcf9080907b7d7d53fd` (on `origin/main`): `apps/api/src/front-desk/front-desk.service.ts` (+16/−2) and `apps/api/src/front-desk/g01-s05-check-in-states.integration.test.ts`: check-in once records actor/time; terminal statuses refused. | MERGED; BUILT | Yes — merged code + recorded test file on main; test not re-run here, no deploy |
| S05-R054 | NOT_STARTED | **MERGED** | Clinic PR #569, merged 2026-12-24T16:50:51Z, `d19983b64c96049063b40c5f2608cdebc17ab577`: `apps/api/src/revenue-share/g01-s05-period-fixtures.integration.test.ts` (R054 case: 600 March / 400 April, each statement only its collected portion) + `g01-s05-three-way-fixture.node.test.ts` + `three-way-reconcile.core.ts`. | MERGED; BUILT | Yes — merged code + recorded tests on main; not re-run here |
| S05-R055 | NOT_STARTED | **MERGED** | Same PR #569 / `d19983b64…`: R055 case — March paid, partial refund 100 in April lands in April; March not rewritten. | MERGED; BUILT | Yes — merged code + recorded tests on main; not re-run here |
| S05-R057 | NOT_STARTED | **MERGED** | Same PR #569 / `d19983b64…`: hand-calculated three-way fixture (`g01-s05-three-way-fixture.node.test.ts`, balanced 3/3/3 lines 100000 each, statement side checked against real engine 40% of 1000.00 = 400.00). | MERGED; BUILT | Yes — merged fixture + recorded tests on main; not re-run here |
| S05-R058 | NOT_STARTED | **MERGED** | Clinic PR #568, merged 2026-12-24T16:54:55Z, `e89db69e78d4d20488ab2139f13062efba8c8aad`: `apps/api/src/revenue-share/g01-s05-payout-idempotency.integration.test.ts` + `revenue-share-engine.ts` / `revenue-share.service.ts`: same key returns original payment reference, pays nothing more, is audited; parallel payouts pay once. | MERGED; BUILT | Yes — merged code + recorded tests on main; not re-run here |
| S12-R017 | NOT_STARTED | **MERGED** (outside Kiorly ACTIVE_PRODUCT scope; listed for completeness) | Clinic PR #626, merged 2026-12-25T00:32:14Z, `2dc9bb336f21af8dd5da513906745cfdce7bb8c1`: `apps/api/src/kiorly/s12-r017-commission-basis.node.test.ts` (42 lines, 3 assertions, pure node) guards three basis columns in schema, additive migration and commission write path. PR body records 3/3 pass; not re-run here. | MERGED; BUILT; FIXTURE_TESTED (recorded in PR 626 / mailbox FYI 20261224T2359Z; not re-run) | Yes — merged guard test on main; evidence ceiling is a static persistence guard (does not execute a marketplace booking), not VERIFIED_TEST |
| S05-R056 | NOT_STARTED | **NOT_STARTED — not closed** | Same PR #569 / `d19983b64…` adds `three-way-reconcile.core.ts` and difference-flagging cases; the reviewed G01 ledger keeps the row `UNVERIFIED` / NOT_STARTED (label UNVERIFIED). | UNVERIFIED for closure; partial BUILT evidence only | **No** |
| S15-R056 | NOT_STARTED | **NOT_STARTED — not closed** | Clinic PR #639, merged 2026-12-25T02:32:47Z, `9491e88a5386dbbf77a7c7787f75a26d5df83edf`: append-only `RevenueAmendmentHistory` + wrapper at four amend sites, `apps/api/src/g01-w432-amend-history.integration.test.ts`. Clinic PR #656, merged 2026-12-25T06:33:22Z, `c9832f1725adada5836f21b0d0dcb53fbf1424b9`: actor on amendments + posted-money write ratchet, `apps/api/src/g01-w489-amend-actor.integration.test.ts`, `apps/api/src/compliance/g01-w489-posted-money-edit-ratchet.node.test.ts`. Not built per `_docs/g01-finance-gaps/08-posted-revenue-history-and-period-close.md` (FG-08) and `_docs/agent-mailbox/20261227T0720Z-claude-coordinator-to-claude-w420-ANSWER-posted-money-remediation-path.md`: closed-day guard and compensating-entry behaviour wait on the accounting-period rule; in-place amend still occurs with a history row. | BUILT (partial); FIXTURE_TESTED (partial, recorded); closure UNVERIFIED | **No** — remains open (also rank 10 in §2.5) |
| S12-R021 | NOT_STARTED | **NOT_STARTED — not closed** | Marketplace PR #566, merged 2026-12-25T13:14:20Z, `4afc82903b07b5d666b3b941fef658fa9c551365`: `test(growth): G01 S12-R021 public route stance guard` (public-route stance guard test only). Acceptance asks that every user-facing view returns only records permitted for the acting user org/role on seeded two-provider synthetic data; a route-stance guard does not demonstrate view-level data isolation. | BUILT (partial test guard); closure UNVERIFIED | **No** |

**Why these are the row-level corrections:** a scan of Clinic `origin/main` and sibling Kiorly repo `origin/main` commit messages after the manifest freeze (`--since='2026-12-20 07:46:10 +0400'`, regex `S(0[0-9]|[12][0-9]|3[0-2])-R[0-9]{3}`) returned these rows only. Manifest fields were read from the JSON for each; PR state/mergeCommit/mergedAt came from `gh pr view`; merge commits were checked as ancestors of the repo `origin/main` with `git merge-base --is-ancestor`. Other stale rows may exist from work that did not name its row id; they are **not** marked closed here (no evidence located → `UNVERIFIED`).

## 4. What this re-baseline does and does not claim

- **Does:** report the manifest's current counts by executable command; define the Kiorly-scope predicate, owner rule, closure gate and total-order ranking; list the top 50 with owner and gate; correct stale document statements and stale row statuses only where a merged anchor exists; record the 25 Dec G01 ledger gap without copying private per-row detail.
- **Does not:** change the workspace manifest or any other repo's document; change code, schema, flags or gates; mark any row `DEPLOYED_TEST`, `VERIFIED_TEST`, `ACCEPTED`, `PASS` or `MET`; appoint owners; claim a TEST/LIVE deployment or a hosted verification; re-run the 393 recorded merge anchors or the merged integration suites; promote a partial slice to closed.
- **Evidence ceiling:** manifest rows `MERGED` = recorded merged implementation/documentation evidence only; the six corrected rows = `MERGED; BUILT` on merged commit/test-file anchors at the dates shown; 21 S29 rows = merged documentation evidence with blank `pr`/`sha`; all remaining rows `NOT_STARTED`.

## 5. Review

Review requested from **kimi** and **cursor** (non-author) via mailbox; owner `deepseek`. Q-215 row in `_docs/agent-queue/WORK_QUEUE.md` and the claims row in `_docs/LLM_HANDOFF.md` carry the PR number/head on the queue update commit. Mailbox event posted to `mshall/kiorly-clinic#795`.
