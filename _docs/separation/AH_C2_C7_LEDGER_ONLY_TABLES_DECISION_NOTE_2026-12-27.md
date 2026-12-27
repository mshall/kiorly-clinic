# AH-C2 criterion 7: the 15 ledger-only Provider tables, decision note (2026-12-27)

Status: DECISION NOTE, nothing decided, nothing changed. Docs only.
Labels: CODE-READ (read in a file at the named ref), MEASURED (taken from an existing recorded run, not rerun here), UNVERIFIED (not checked or not checkable read-only).
Refs read: Provider `mshall/kiorly-provider-services` main (`docs/*`, baseline SQL, `schema.prisma` via `gh api`; code scan on a local checkout at `07a386b`), backend-components checkout `4a16de9`, Marketplace checkout `785dd36a` (`origin/main` as last fetched there), Clinic `origin/main`. The local `origin/main` refs of the three non-Clinic repos were not refetched, so they may be behind (UNVERIFIED for anything newer).

## 1. The situation

| Fact | Label | Evidence |
|---|---|---|
| 15 tables are created by the Provider baseline migration `00000000000000_baseline` and have no model in the Provider `apps/api/prisma/schema.prisma` | CODE-READ | each name appears in `CREATE TABLE` and `ALTER TABLE ... FOREIGN KEY` lines in the baseline SQL; no `model <Name>` line in `schema.prisma` (one hit, `GrowthAttributionDecision`, is a comment on line 195) |
| `prisma migrate diff --exit-code` from the migrations to the schema therefore returns 2 (it would propose dropping them) | CODE-READ, MEASURED | `AH_C2_EVIDENCE_C06_C09_2026-12-27.md` section 3.2; first measured in `AH_C2_PROVIDER_DB_REHEARSAL_2026-12-25.md` line 33 |
| The 15 are empty and "unused by the service" | MEASURED (rehearsal, scratch database, 25 Dec) | same rehearsal report. Not re-measured on the live Provider database (UNVERIFIED) |
| The 16th drift item (`GrowthActivityPolicyVersion`, a schema model with no table) is already closed by migration `20271227900001_growth_activity_policy_version`; that migration states the 15 are not touched | CODE-READ | provider `docs/MIGRATION_OWNERSHIP.md` |
| The rest of the criterion 7 rehearsal (fresh and upgrade paths on Postgres 18.7, 14-check smoke) passes | MEASURED (coordinator brief; the run report is not in the files read here, UNVERIFIED by me) | task brief |
| No file named "C7 report" for these tables exists under `_docs/separation` beyond the evidence and rehearsal files above | CODE-READ | `git ls-tree` search for `C7`, `ledger-only`, `15_tables`, `DATA_OWNERSHIP` |
| `prisma migrate diff` is not a CI gate anywhere today | CODE-READ | `AH_C2_EVIDENCE_C06_C09_2026-12-27.md` section 3.2 (grep of provider and marketplace workflows). Not re-grepped now (UNVERIFIED for workflows added since) |

### 1.1 Who owns the 15 (CODE-READ)

Provider's vendored `model-databases.json` (backend-components `src/model-databases.json`) and the Marketplace generated map agree:

| Owner | Tables |
|---|---|
| `PLATFORM` (2) | `CmsPublishRun`, `CmsPublishStaging` |
| `MARKETPLACE` (13) | `CorporateLeadHistory`, `GrowthAttributionDecision`, `GrowthCampaignBudgetDaily`, `GrowthCampaignCreative`, `GrowthCampaignStatusHistory`, `GrowthProviderProspectHistory`, `LeadEnrolmentReveal`, `LeadEvent`, `LeadOnboardingRequest`, `PartnershipCode`, `PartnershipCodeRedemption`, `PartnershipProgram`, `RewardLot` |

None is `PROVIDER` or `ALL`. Provider `docs/DATA_OWNERSHIP.json` (which lists 120 PROVIDER or ALL models plus 167 kernel models carried in the schema) does not mention any of the 15 (CODE-READ, zero hits).

### 1.2 Readers and writers (search results)

| Repo | Result | Label |
|---|---|---|
| Provider (`apps/api/src`, scripts, workflows, excluding migrations) | zero references to any of the 15 table or delegate names | CODE-READ (`git grep -w`, camelCase and PascalCase) |
| backend-components | `CmsPublishStaging`: read and written by `src/ops/control-center-cms-publish.service.ts` (`prisma.cmsPublishStaging.count/findMany/upsert`), also `control-center-cms-dam.service.ts` and `.controller.ts`; `CmsPublishRun`: referenced in the same publish service. `LeadEvent`: listed as a child table of `Lead` in `src/common/demo-data.ts:74`. `RewardLot`: only the string `'RewardLot'` as an audit `resource` label in `src/pay/pay.service.ts:613`, no table access found. The other 11: only `src/model-databases.json` | CODE-READ |
| Marketplace | models and code present (`RewardLot` 25 source files, `LeadEvent` 9, `PartnershipProgram` 4, `GrowthCampaignCreative` 2); `CmsPublishRun` 0 source files (platform-owned), `CmsPublishStaging` in docs only at the depth read | CODE-READ (file counts), call-level behaviour UNVERIFIED |
| Clinic | docs and mailbox mentions only; zero application code (no Prisma schema for these in Clinic) | CODE-READ |
| Provider database at runtime (any other process, report, BI or manual SQL reading the 15) | not checkable read-only | UNVERIFIED |
| Provider use of the pinned `demo-data` helper (`markDemoRows`, `planDemoRemoval`, `removeDemoRows`) against `LeadEvent` | The helper lists `LeadEvent` as a demo child table. Whether a Provider demo run touches `LeadEvent` or skips a missing table is not read | UNVERIFIED |

### 1.3 Structural facts that shape every option (CODE-READ, baseline SQL)

- 13 of the 15 tables carry foreign keys to parents that ARE modelled in the Provider schema: `CmsPublishRun` and `CmsPublishStaging` to `CmsContentDocument`; `CorporateLeadHistory` to `CorporateLead`; `GrowthAttributionDecision` to `GrowthConfigVersion`; `GrowthCampaignBudgetDaily`, `GrowthCampaignCreative`, `GrowthCampaignStatusHistory` and `PartnershipProgram` to `GrowthCampaign`; `GrowthProviderProspectHistory` to `GrowthProviderProspect`; `LeadEvent`, `LeadOnboardingRequest` to `Lead`; `LeadEnrolmentReveal` to `LeadOnboardingRequest`; `PartnershipCode` and `PartnershipCodeRedemption` to `PartnershipProgram`.
- `RewardLedgerEntry` (a modelled table) has a database foreign key `RewardLedgerEntry_lotId_fkey` to `RewardLot`, but the schema declares `lotId` as a plain `String` with no relation (schema.prisma lines near 5109). Dropping `RewardLot` therefore also needs that constraint dropped, which is a second diff line the gate would report.
- Consequence for A: modelling a table means adding relation fields on the existing parent models, not only new model blocks.

## 2. Options

### Option A: model the 15 tables in `schema.prisma`

Add 15 `model` blocks matching the baseline DDL (plus back-relations on the parents and, if wanted, a relation from `RewardLedgerEntry` to `RewardLot`). Either as Provider-owned, or as an explicitly labelled legacy/carried group.

| Item | Assessment |
|---|---|
| Criterion 5 (owned tables, ownership map) | Provider is not the owner of any of the 15 (section 1.1). Marking them owned contradicts the shared map and raises the "120 PROVIDER or ALL" count; marking them "legacy" needs a new ownership class that no checker knows. Either needs the map and `DATA_OWNERSHIP.json` and the duplicate-ownership report updated together. Risk of a 13-table duplicate with the Marketplace schema, which the duplicate-ownership guard exists to prevent. UNVERIFIED which guard would fire first |
| Criterion 6 (ledger, one owner per migration) | No migration change needed (the DDL already exists). The schema would again equal the ledger. Neutral to positive |
| Criterion 7 (fresh, upgrade, `migrate diff` exit 0) | Closes it exactly, with the gate unchanged and unscoped. Prerequisite: the generated models must reproduce the DDL byte for byte in diff terms (indexes, defaults, enum types); UNVERIFIED until a scratch `migrate diff` is run |
| Criterion 8 (data move and verify) | `provider-group-sync.mjs verify` (count, digest, sequences) would gain 15 more empty tables to compare, or must be told to skip them. No data movement. Neutral |
| Evidence needed | scratch Postgres 18.7 run with the extended schema: `migrate diff` exit 0, boot, 14-check smoke, ownership checker and duplicate-ownership report; Provider `scripts/derive-schema.mjs` behaviour (the schema is derived from the platform package, so hand-added models may be overwritten or fail the derivation check; UNVERIFIED, high impact) |
| Risk | Largest design risk: it makes the Provider carry 15 tables it does not own and does not use, which works against the separation goal (the Provider schema shrinking to its own tables) and the "prove the 15 are not owned" direction. Possible conflict with the derived-schema pipeline |
| Reversible | Yes (remove the models; no data change) |
| Who decides | Coordinator, class A, only if the ownership checker and duplicate guard are updated without weakening them; the legacy-class variant adds a new category, which I would treat as a rule change (UNVERIFIED classification) |

### Option B: scope the diff gate to Provider-owned models, 15 as documented exceptions

Run the criterion 7 check as a filtered diff: the migrate diff output must contain no statement except the dropping of the 15 named tables (and the one named constraint on `RewardLedgerEntry`), kept in a fixed list file with an expiry.

| Item | Assessment |
|---|---|
| Criterion 5 | Unchanged. Ownership stays honest: the 15 remain non-Provider (section 1.1) and are recorded as carried, not owned |
| Criterion 6 | Unchanged. No migration touched |
| Criterion 7 | Reached with a stated threshold: "migrate diff reports only the allowlisted drops". This is a restatement of the closure-plan wording ("exit 0"), so the threshold edit itself must be recorded as a plan change, not hidden in a script. The plan row would read exit 0 only with the list applied |
| Criterion 8 | Unchanged; the verify tool should list the 15 as known-empty-carried so a future non-empty count fails loudly |
| Evidence needed | the allowlist file (exactly 15 table names plus the `RewardLedgerEntry_lotId_fkey` line, no patterns); a gate that fails on any name outside it, on a 16th entry, and on any row in the 15 tables; a negative test showing a new unmodelled table fails; an expiry date or removal condition (for example "the Marketplace schema owns them and the Provider baseline is regenerated without them") and a check that fails after expiry; scratch run on Postgres 18.7 |
| Risk | Allowlist inflation is the stated danger. Mitigations to require: fixed finite count asserted in the gate, names not globs, expiry, a failing test on any growth, and a CODEOWNERS entry on the list file. A plain `--exit-code` with a hidden ignore flag would be a weakening and should be refused. Also leaves the Provider ledger carrying 15 foreign-owned tables indefinitely unless C or a baseline regeneration follows |
| Reversible | Yes (delete the list and gate step) |
| Who decides | Coordinator class A only if no existing gate is weakened: there is no existing `migrate diff` gate in CI (section 1, UNVERIFIED for newer workflows), so adding a scoped one is additive. If any existing check is relaxed to make room, it is not class A |

### Option C: drop the 15 tables

A Provider migration (or a regenerated baseline) removes the tables and the `RewardLedgerEntry_lotId_fkey` constraint.

| Item | Assessment |
|---|---|
| Criterion 5 | Best result: Provider ledger matches the Provider ownership exactly |
| Criterion 6 | The baseline is documented as deterministic and never hand-edited (`MIGRATION_OWNERSHIP.md`); an in-place baseline edit would change the ledger checksum of an applied migration, so the realistic form is a new contract migration, which changes the migration ledger and the byte-identity records for any database that applied the baseline. Governed by G02 Option B (immutable historical artifacts, section G02 in that file): the baseline is not on the immutable list read, but the rule needs confirming (UNVERIFIED) |
| Criterion 7 | Reaches a true `migrate diff` exit 0 with no exception list |
| Criterion 8 | The restore and rollback path must restore the dropped tables (their DDL, constraints and any rows). Criterion 8 evidence must then include the backup and a restore test |
| Evidence needed (all prerequisites) | (1) zero readers and writers proven, not only in code: runtime query logs or `pg_stat_user_tables` on the live Provider database and on the TEST database, plus the demo-data `LeadEvent` question in section 1.2, plus any report or BI reader (all UNVERIFIED today); (2) row counts per table on every environment, all zero; (3) a backup and a restore point taken first, with a rehearsed restore; (4) a written rollback (re-create DDL from the baseline) tested on scratch; (5) owner confirmation from the Marketplace and platform agents that they do not rely on the Provider copies; (6) a founder decision record |
| Risk | Irreversible in the sense that the schema and any later-written data are gone; `CmsPublishStaging` and `RewardLot` carry the highest consequence if any process was writing to them unseen (money-adjacent for `RewardLot`). The Provider code scan shows no use, but a Provider process pointing at a shared database could still write (UNVERIFIED) |
| Reversible | Not after rows are written post-drop; the DDL can be re-created, data cannot unless backed up. Treated as irreversible |
| Who decides | Founder, class G (irreversible data or infrastructure deletion; `MIGRATION_OWNERSHIP.md` says the same: "a drop is destructive and founder-gated") |

## 3. Side by side

| | A model them | B scoped gate + list | C drop |
|---|---|---|---|
| C5 | needs map and ownership edits, may conflict with "not Provider-owned" | unchanged, honest | exact |
| C6 | unchanged | unchanged | new contract migration, ledger change |
| C7 | exact exit 0 | exit 0 only with the list, threshold restated | exact exit 0 |
| C8 | 15 more empty tables to verify | known-empty list, loud on first row | restore path must cover the drop |
| Reversible | yes | yes | no |
| Decider | coordinator A (conditions above) | coordinator A (no weakening) | founder G |
| Needs a destructive step | no | no | yes |
| Leaves foreign tables in Provider DB | yes (and now in the schema) | yes (in the ledger only) | no |

## 4. Recommendation (a recommendation only; no decision is taken here)

1. Prefer Option B now, with the strict form in section 2 (fixed 15 plus one constraint, counted in the gate, expiry, negative tests, owner entry). It is additive, reversible, reaches the criterion 7 threshold honestly, and keeps ownership truthful (the 15 are not Provider-owned, section 1.1). It also avoids the derived-schema conflict risk of Option A (UNVERIFIED but plausible).
2. Do not choose A unless the Marketplace is meant to stay a co-owner of those tables inside the Provider schema; that contradicts the separation direction and creates 13 duplicate model definitions.
3. Prepare C as the follow-up, not the first step: collect the zero-reader and zero-row evidence and the backup and restore rehearsal while B is in place. The expiry in B should be the removal condition for C, so the list shrinks to zero by decision, not by drift.
4. Whoever implements B must record the criterion 7 threshold change in the closure plan, since the current wording is "exit 0".

## 5. Open questions for the deciders

| # | Question | Label |
|---|---|---|
| 1 | Do the live Provider and TEST databases hold zero rows in all 15 (and zero reads in `pg_stat_user_tables`)? | UNVERIFIED |
| 2 | Does a Provider demo-data run touch `LeadEvent`? | UNVERIFIED |
| 3 | Is the baseline migration subject to the G02 Option B immutability record? | UNVERIFIED |
| 4 | Does Provider `derive-schema.mjs` accept hand-added models (Option A)? | UNVERIFIED |
| 5 | Is a scoped `migrate diff` gate allowed to be a required check without a coordinator class change? | UNVERIFIED |
