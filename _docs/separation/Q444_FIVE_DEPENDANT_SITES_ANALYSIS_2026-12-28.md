# Q-444 — Five Dependant sites: dependency analysis and ONE consolidated recommendation (V22.5-D9)

Status: **DOCS ONLY (analysis + recommendation).** Nothing changed: no code, test, schema, migration, baseline, manifest, flag, gate, deploy or data. **No destructive removal is performed or authorised here.** Labels: **CODE-READ**, **STATIC**, **PROPOSAL**, **ESTIMATE**, **UNVERIFIED** (runtime, external clients, database rows).

Queue row: Q-444, owner deepseek, risk 3, V22.5-D9. Related rows: Q-307 (C10 slice S3e, BLOCKED), Q-536 (S3e unblock, OPEN). Class F register rows `AH-C2-P12-12-F1` and `AH-C2-P12-12-F5` stay **PENDING_LEGAL / INACTIVE**; this note does not rule them.

**One-line recommendation:** **Option B — ids only across the boundary, keep the owner rule unchanged.** Do not amend the rule to carry minor names, relationship or expiry date; implement the five-site conversion later as scoped, reversible code PR(s) with red-first tests and a script-regenerated lowered baseline. Consequences per option and the destructive-removal guardrail are in sections 6 and 7.

## 1. Scope: what "five dependent sites" means

The founder directive V22.5 D9 item is "Five dependent sites". The coordinator ruling of 2026-12-28 (mailbox `20261228T1340Z-claude-coordinator-to-cursor-ANSWER-rulings-s3c-s3e-q135-c5-window.md`, section 2 item 2) identifies the five as the Marketplace sites that read the `Dependant` model directly for **names, relationship or expiry** — class F, not ruled there and held on the delegate. They are the five `Dependant` delegate sites in the C10 S3e slice (`_docs/separation/C10_CALLSITE_WORKLIST_2026-12-28.md` lines 53-54), the five `Dependant` entries of `apps/api/boundaries/identity-consent-reach-baseline.json`, and the sites W954 labelled D1, D6, D10, D14, D15 (`_docs/separation/AH_C2_P12_12_13_DEPENDANT_IDENTITYREL_CALLSITES_2026-12-27.md` section 3.1).

Not in this scope:
- `createdAt`-dependent `PatientProfile` sites R13/R15/R17/R19/R20 (a different P12-11b matter).
- Backend-components `Dependant` rows B2/B4/B6/B7/B10 (same register rows F1/F5, separate owner code and PRs).
- The two other S3e sites, `IdentityMapping` (provider-acquisition:622) and `IdentityCredential` (provider-identity:30): the coordinator reclassified those to PORT in the same ruling.

### Pinned references (all counts and lines at these refs)

| Ref | Value | Root |
|---|---|---|
| **mp** | `kiorly-marketplace` `origin/main` `54cdef3848c194d72a04e32c1c015e2889961df4` | `apps/api/src` (repo root for Prisma/openapi/web refs stated explicitly) |
| **mp pin** | `libs.lock.json` platform ref `e2ef7bbd47a84cef9762b240bf61bb89b971d598`, version `0.86.0` | `@kiorly/platform` |
| **bc** | `kiorly-backend-components` `origin/main` `4a3a3a095c5a61144e478123e9387636a9a637ef`, version `0.88.0` | `src` |
| **bc pin** | `e2ef7bbd47a84cef9762b240bf61bb89b971d598` (same four G1-G4 exports, checked) | `src` |
| **clinic docs** | `kiorly-clinic` `origin/main` `a6d943a70` (then claim commit `5b663e0d6` only changes the Q-444 queue row and the LLM_HANDOFF claim row) | repo root |

Method: `git grep` / `git show` at these refs, then read the calling code. No database, TEST, LIVE or AWS read; no test run. Runtime flag states and existing database row counts are **UNVERIFIED**.

## 2. Answer in numbers and the common boundary rule

**Rule today** (`bc:src/patient/guardian-read-ops.ts` lines 3-6): "Nothing identifying crosses: booleans, counts and opaque ids only (no name, date of birth, relationship or expiry date)." The four ops behind it (lines 21-73) are:
- **G1 `guardianFacts`** `{sub, dependantId} -> {linked, expired, code}` — only booleans and a code; `expired` is derived, the date is not returned.
- **G2 `guardianSummary`** `{sub, since?} -> {count, countSince?}` — counts only.
- **G3 `dependantsLive`** `{ids} -> [{id, live}]` — opaque ids and booleans.
- **G4 `guardianDependantIds`** `{sub} -> [{id, expired}]` — opaque ids and booleans, non-deleted links (expired included), oldest first, cap 100 then 413 `GUARDIAN_DEPENDANTS_CAP_EXCEEDED`.

The Marketplace client `mp:apps/api/src/common/ports/guardian-reads.ts` (lines 60-122) exposes `guardianCheck`, G1, G2, G3, G4 only, with typed 503 `OWNER_PORT_UNAVAILABLE` fail-closed behaviour. **No `dependantLabels` (G5) op exists** at bc `4a3a3a0` or at the Marketplace pin `e2ef7bbd`; G5 is a PROPOSAL in the W954 note. The class F rows record the interim safe defaults: F1 "return `expired` and `code` only; `expiresAt` stays out of the op until decided"; F5 "no new port op for names; the data stays at the owner; INACTIVE" (`_docs/architecture-hardening/FOUNDER_PENDING_DECISIONS.md` lines 396 and 400, both PENDING_LEGAL).

**Reach baseline evidence** (`mp:apps/api/boundaries/identity-consent-reach-baseline.json`): totals `sites: 34`, `writes: 3`, `files: 23`; `Dependant` `{sites: 5, read: 5, write: 0, files: 5}`. The five entries are `continuity/continuity.service.ts:69`, `growth/rewards/reward-household.service.ts:22`, `passport-finance/passport-finance-issue.service.ts:39`, `patient-expenses/patient-expenses.service.ts:292`, `patient-organizer/patient-organizer.service.ts:40`, each `via: delegate`, `verdict: REPLICA`, basis `data-split-access.json mode READ_REPLICA (PatientIdentityPort)`. `data-split-access.json` says `Dependant` `mode: READ_REPLICA`, `replica: ReplicaRecord:Dependant`, port `PatientIdentityPort`.

**The replica is not fed.** Per cursor's QUESTION `20261228T0840Z` (Q-307), nothing publishes `Dependant` (`publishChange` producers are only counsel and pay-control-plane), `ReplicaRecord` is left empty by the backfill, and the only payload contract is a PROPOSAL fixture in Clinic. Reading `ReplicaService.get` for these five sites would therefore return null/empty and silently blank them — **do not choose that path** (CODE-READ taken from Q-307; not re-measured here).

| Id | Site at mp `54cdef38` | Read (delegate) | Fields actually consumed | Existing owner op | Register class |
|---|---|---|---|---|---|
| D1 | `continuity/continuity.service.ts:69` | `findFirst {id, guardianSub: actorSub, deletedAt: null}` | `expiresAt` (display indicator only) | decision already G1; no date op | **F1** |
| D6 | `growth/rewards/reward-household.service.ts:22` | `findMany {id in household member ids}` | `id, nameEn, nameAr, relationship` | none | **F5** (D6 also relationship) |
| D10 | `passport-finance/passport-finance-issue.service.ts:39` | `findUnique {id: booking.dependantId}` (no guardian filter) | `nameEn` | none | **F5** |
| D14 | `patient-expenses/patient-expenses.service.ts:292` | `findMany {guardianSub: sub}` (includes soft-deleted) | `id, nameEn, nameAr` | none | **F5** |
| D15 | `patient-organizer/patient-organizer.service.ts:40` | `findMany {guardianSub: sub, deletedAt: null}` | `id, nameEn, nameAr` | none for labels; G4 for ids | **F5** |

## 3. Per-site dependency analysis

### D1 — continuity timeline expiry indicator (`continuity.service.ts:69`)

**Read and use.** `ContinuityService.acting()` runs `guardianFacts(actorSub, dependantId)` (G1) and, in the same `Promise.all`, `prisma.dependant.findFirst({ where: { id: i.dependantId!, guardianSub: actorSub, deletedAt: null }, select: { expiresAt: true } })` (lines 65-72). G1 decides `linked` / `expired`; `resolveActing` records `DEPENDANT_AGE_OF_MAJORITY` for an expired link and puts `indicatorExpiresAt` only into `indicator.expiresAt` for display (`acting.core.ts` lines 44-58, type at lines 23-30: "Ids only; the name is read separately"). `timeline()` returns `{ indicator: a.indicator, items }` (service line 129). The only route returning that indicator is `GET /api/v1/me/continuity/timeline` (controller line 64); `createShare` and `accessHistory` also call `acting()` but do not return the indicator.

**Gating / consumers.** `this.on()` asserts `kiorly.continuity` (service lines 12-15, 44, 122); the controller comment at line 117 describes the flag as "launch-locked, OFF: 404 while it is off". At mp `54cdef38` no caller of `/api/v1/me/continuity/timeline` or `indicator.expiresAt` exists in `apps/web/src`, `apps/mobile/src`, `apps/mobile/app` or `apps/ops/src` outside generated `schema.d.ts`/openapi files (grep; the web/mobile `ContinuityCards` feature calls a different growth endpoint). **Nothing is persisted** from this read: it is a response-only display date. Per the F1 register row, the date equals date of birth plus the age of majority, so it discloses a minor's DOB to anyone who knows the constant; the screen already shows it to the guardian.

**Dependency verdict.** Display-only dependency. The authorization decision already comes from G1 and does not use this row. Removing the read loses `indicator.expiresAt` from the timeline response; the decision, access history codes and all other fields are unchanged. Because the timeline flag is launch-locked OFF, no active screen in this repository loses the date today.

### D6 — reward household names and relationship (`reward-household.service.ts:22`)

**Read and use.** `RewardHouseholdService.view(owner)` (lines 19-24) loads the owner's `rewardHousehold` with active `members` (`endedAt: null`; `memberSub` is `dep:<dependantId>`) and, if non-empty, reads `prisma.dependant.findMany({ where: { id: { in: [...member ids] } }, select: { id: true, nameEn: true, nameAr: true, relationship: true } })`. It returns `{ ownerIsMe: true, members: [...] }` where each member merges `dependantId`, `addedAt` and any matching dependant fields (`...deps.find(...)`). This label read has no `guardianSub`, expiry or `deletedAt` filter; it relies on the ids stored in the household.

**Routes / consumers.** `RewardsController` (`rewards.controller.ts` lines 45-50) calls `view()` from `GET /api/v1/growth/v1/credit/household`, `add()` (`POST credit/household`) and `remove()` (`DELETE credit/household`); all three carry `@RequiresFlag(GROWTH_FLAG.FAMILY_CREDIT)` and `view()` additionally calls `assertOn()` -> `policy.familyAvailable()` (`growth.family_credit`). `growth-defaults.ts` line 99 records `growth.patient_credit`, `growth.refund_as_credit` and `growth.family_credit` as launch-locked flags and every credit switch OFF by default. The separate `GET /api/v1/growth/v1/credit` (`RewardsQueryService.credit`) returns only `household.members` as a **count** (`rewards-query.service.ts:56`), not names. At mp `54cdef38` no client caller of the household routes or the merged `nameEn`/`nameAr`/`relationship` fields exists in `apps/web/src`, `apps/mobile/src`, `apps/mobile/app` or `apps/ops/src` outside generated schemas/openapi (grep).

**Persistence.** `RewardHouseholdMember` stores only `householdId`, `memberSub`, `relation` (default `"DEPENDANT"`), `addedAt`, `endedAt` (schema model). Names and the owner `relationship` are resolved live and **not persisted**; the local `relation` default is not the owner's relationship type and is not currently returned by `view()`.

**Dependency verdict.** Membership ids/`addedAt` are the functional dependency; names and relationship are display-only. Under ids-only the three routes still work with `dependantId`+`addedAt` (and optionally the local default relation). With no client caller today and the feature launch-locked OFF, the visible change is latent; when enabled, the screen needs a generic label, opaque id, or a label the Marketplace keeps itself.

### D10 — passport-finance plan `forName` (`passport-finance-issue.service.ts:39`)

**Read and use.** `PassportFinanceIssueService.issue(orgRef, b, now)` loads the booking through `BOOKING_INTENT_READS` (`booking.sub`, `booking.dependantId`, `booking.clinicId`, `booking.tenantId`; lines 28-29) and, when `booking.dependantId` is set, runs `prisma.dependant.findUnique({ where: { id: booking.dependantId }, select: { nameEn: true } })` (line 39). It writes `forName: dep?.nameEn ?? null` into the new `passportPaymentPlan` row (line 44; `PassportPaymentPlan.forName String?` at `schema.prisma:9485`, comment "Display name of the person the care is for (a dependant), never a diagnosis"). The provider response `providerShape` (lines 57-59) contains money and state only; `forName` is not returned to the issuing provider. The read is by id only: there is **no `guardianSub` check** on this site. `BookingIntent` has `dependantId` but no dependant name column (schema).

**Routes / consumers.** `POST /api/v1/partner/passport/finance/plans` (partner controller lines 49-55, gated by `payOrchestrationOn()`, env `KX_PAY_ORCHESTRATION`) calls `issue.issue(orgRef, b)`. The persisted `forName` is then read by `PassportFinanceService.invoice` (service line 99) and rendered by `passport-finance-invoice.ts:35` as a "For"/"للمريض" pair only when `forName` is truthy; and by `projectPlan` (`passport-finance-core.ts:156-183`) into `PlanView.forName` for **both** `PATIENT` and `PAYER` viewers (only `serviceLabel` is patient-only; `forName` is not role-filtered). Routes: `GET /api/v1/me/passport/finance` (patient controller line 23) and `GET /api/v1/me/passport/finance/plans/:id/invoice.pdf` (line 32). At mp `54cdef38` no `forName` or finance-route consumer exists in `apps/web`, `apps/mobile` or `apps/ops` source outside generated schema/openapi (grep; external callers are UNVERIFIED).

**Persistence and retention.** `forName` is a **persisted copy in a Marketplace-owned table**; it is not re-read from the owner after issuance. Existing plans keep whatever was copied. No anonymisation/erasure reference to `passportPaymentPlan` was found under `apps/api/src` (grep), so the copy is outside the owner's later anonymisation path; the number of existing rows carrying a non-null `forName` is **UNVERIFIED** (no database read).

**Dependency verdict.** Plan issuance, totals, installments, payment links and cancellation do not depend on `forName`; the display on invoices and the financial-center plan view does. Under ids-only, new plans write `forName: null`; providerShape is unchanged; invoices omit the "For" row automatically; `PlanView.forName` is null for new plans; both patient and payer lose the minor name on **new** plans only. Existing rows are untouched. It also removes an unguarded id-only read of a minor's name. Under a rule-amended path a new guardian-keyed label op would be needed; it would refuse a mismatched `booking.dependantId` where today the copy is unconditional.

### D14 — patient-expenses CSV person column (`patient-expenses.service.ts:292`)

**Read and use.** `exportCsv(sub, q)` (lines 287-304) first builds rows from `this.all(sub)` (line 291), which keeps only entries whose `person` is in `visiblePersons(sub)` — self plus non-deleted guardian links (expired included) from **G4** `guardianDependantIds` (lines 61-66, 75-80). It then runs, only for the CSV, `prisma.dependant.findMany({ where: { guardianSub: sub }, select: { id: true, nameEn: true, nameAr: true } })` (line 292, includes soft-deleted rows; they cannot appear in the output because `all()` already filtered them out). `name(p)` (line 293) maps `sub:` to the localised self header and `dep:<id>` to `nameAr` when `lang === 'ar'` and present, else `nameEn`, else `—`. It feeds only the "person" column at line 299. `PatientExpense.person` stores `sub:<sub>` or `dep:<id>`; **no name is persisted** (schema comment at `PatientExpense.person`).

**Routes / consumers.** `GET /api/v1/me/expenses/export.csv` (controller lines 36-38). Controller `on()` requires `PATIENT_EXPENSES_ENABLED`; service `requireAdvanced()` requires `PATIENT_EXPENSES_ADVANCED_ENABLED` too (`patient-expenses-flags.ts` lines 7-9: both are env switches, `=== 'true'`, code default OFF). `apps/api/env/kx-test.env.template` lines 143-144 set both true (TEST); LIVE runtime state is UNVERIFIED. The `family` endpoint (`family()`, lines 259-267) uses G4 ids only and `byPerson` returns person refs and totals without names; only `exportCsv` uses the name read. No client caller of `/me/expenses` routes exists in `apps/web/src`, `apps/mobile/src` or `apps/ops/src` outside generated schema/openapi (grep).

**Dependency verdict.** Authorization and visibility are already owner-port (G1/G4); the name read is display-only for the CSV. Under ids-only the CSV "person" column for dependant rows becomes an opaque `dep:<id>` (or a generic localised "Dependant" label), while self rows and totals are unchanged. No schema change and no new port op are needed to drop names; a Marketplace-local label would be a separate product/data design (the table has no label column today).

### D15 — patient-organizer subject labels (`patient-organizer.service.ts:40`)

**Read and use.** `PatientOrganizerService.subjects(sub)` (lines 38-42) runs `prisma.dependant.findMany({ where: { guardianSub: sub, deletedAt: null }, select: { id: true, nameEn: true, nameAr: true } })` and returns `[{ ref: 'SELF', label: 'SELF' }, ...deps.map((d) => ({ ref: d.id, label: d.nameEn || d.nameAr || d.id }))]`. There is no expiry filter (expired links are included) and no cap.

**Where it is a functional dependency vs a label.** `subjects()` is used:
- `owned()` line 71: compares an existing item's `subjectRef` with the subject refs — **authorization**.
- `list()` lines 130-147: `allowed = subjects.map(ref)`; validates `q.subject`; filters `where.subjectRef`; returns `subjects` in the list response — **authorization + labels**.
- `exportAll()` line 254: `subjectRef in allowed` — authorization.
- `listAppts()` line 471: `subjectRef in allowed` — authorization; `overview()` line 501: counts with `subjectRef in allowed` — authorization.
- `create`/`update` subject validation already uses `requireSubject()` -> G1 `guardianFacts` (lines 43-52), not `subjects()`.
`PatientOrganizerItem.subjectRef`, `PatientPersonalAppointment.subjectRef` store ids only; **no name is persisted** in organizer tables (schema).

**Client consumers.** Web `apps/web/src/features/patient-organizer/OrganizerPage.tsx` line 27 `personLabel = (s) => s.ref === "SELF" ? t("organizer.self") : s.label`; labels appear in the add/edit person select (line 103), docs person filter (line 166), wrong-person reassign buttons (line 216) and appointment person select (line 325). A mobile API client exists (`apps/mobile/src/modules/patient-organizer/api.ts:8`, base `/api/v1/me/organizer`; screen `apps/mobile/app/(tabs)/(more)/organizer.tsx`); grep found no mobile use of the `subjects` labels (static read only). Every route calls `ensureOrganizer()` -> `PATIENT_ORGANIZER_ENABLED === 'true'` (`patient-organizer-flags.ts` lines 2-3; `patient-organizer-support.ts`; code default OFF, `kx-test.env.template` line 147 sets it true for TEST; LIVE state UNVERIFIED).

**Dependency verdict.** This is the one site with an observed active UI consumer of the names in this repository, and the one where `subjects()` cannot simply be deleted: its `ref` list carries authorization for organizer reads, exports, appointments and overview. The natural ids-only replacement is G4 `guardianDependantIds` (same non-deleted incl-expired id set), keeping refs for authorization, plus a display fallback. Two behaviour changes must be accepted and tested with that switch: an unavailable owner becomes a typed 503 where the direct read works today, and G4's cap 100 returns 413 where the current read is unbounded. Labels then cannot be child names from this API: options are opaque id, generic "Dependant", or a Marketplace-local label/client join (below).

## 4. Dependency summary matrix

| Site | Functional dependency | Display-only dependency | Persisted copy? | Client caller found at mp `54cdef38` | Gate as coded (CODE-READ; runtime UNVERIFIED) |
|---|---|---|---|---|---|
| D1 | decision via G1; timeline items | `indicator.expiresAt` date | no | none in repo | `kiorly.continuity` launch-locked, default OFF |
| D6 | household membership ids + `addedAt` | `nameEn`, `nameAr`, `relationship` | no | none in repo | `growth.family_credit` (routes) / `growth.patient_credit` (credit count) launch-locked, default OFF |
| D10 | booking ownership, plan issue, money state | `forName` on invoice PDF and `PlanView` (patient and payer) | **yes**: `PassportPaymentPlan.forName` | none in repo | `KX_PAY_ORCHESTRATION` env (`payOrchestrationOn()`); runtime UNVERIFIED |
| D14 | visibility already via G1/G4 | dependant "person" names in CSV | no | none in repo | `PATIENT_EXPENSES_ENABLED` + `PATIENT_EXPENSES_ADVANCED_ENABLED`, code default OFF, TEST template true |
| D15 | `subjects().ref` authorizes organizer reads/exports/appts/overview | subject labels in person selects/filters | no | **web OrganizerPage** uses labels; mobile API client exists | `PATIENT_ORGANIZER_ENABLED`, code default OFF, TEST template true |

Path-level tests that pin the current split (to be updated with red-first intent in any later implementation PR, not here): `mp:apps/api/src/common/ports/guardian-callsites.unit.spec.ts` (header lines 15-21: "Class F sites stay untouched on purpose: D1's `indicator.expiresAt` (F1) and D6/D10/D14/D15/D7-view/D16-subjects (F5) keep their existing reads"), `mp:apps/api/src/common/ports/p12-14-guardian-failclosed-matrix.unit.spec.ts`, `mp:apps/api/src/continuity/acting.core.unit.spec.ts`, `mp:apps/api/src/passport-finance/passport-finance.unit.spec.ts`, `mp:apps/api/test/passport-finance.int.spec.ts`, `mp:apps/api/test/patient-expenses.int.spec.ts`, `mp:apps/api/test/patient-organizer.int.spec.ts`, `mp:apps/web/src/__tests__/patient-organizer.test.tsx`.

## 5. What is not a dependency (scope evidence)

- **No Dependant producer / replica feed**: Q-307's CODE-READ says nothing publishes `Dependant`; `ReplicaRecord` is empty after backfill; the payload contract is a fixture PROPOSAL. Switching these reads to the replica accessor would be a silent regression, not a conversion.
- **No existing owner op for names, relationship or expiry date**: G1-G4 return booleans, counts and opaque ids only; `dependantLabels` G5 is not built at bc `4a3a3a0` or pin `e2ef7bbd`.
- **No client consumer in this repository for D1, D6, D10, D14**: the only generated route types are `schema.d.ts`/openapi; external API callers are UNVERIFIED. D15 has an observed web UI consumer of labels; its id list is security-relevant.
- **No stored names for D6, D14, D15**: only ids/membership/expense/organizer rows reference the dependant; the name is derived live. **D10 is different**: the name is copied into `PassportPaymentPlan.forName` and is not re-derived.
- **No database evidence**: no row counts, no runtime flag read, no TEST/LIVE read. Any statement about existing `forName` rows or current production state is UNVERIFIED.
- **Q-444 has no code path**: no file under `apps/` or `scripts/` is edited; the baseline, manifest, flags, gates and register rows are untouched. The coordinator's separate register row for the five Dependant sites was not found on `origin/main` at the pinned ref (the 1340Z ruling says the coordinator files it); F1/F5 already cover the fields.

## 6. Options and consequences

The coordinator ruling (1340Z) states two decision options for the five Dependant sites plus a neutral interim. Option D is the destructive variant the founder directive forbids without scope evidence; it is listed so it is explicitly rejected, not offered as a recommendation.

| Option | Meaning | Prerequisites | Consequences across the five sites | Privacy / legal | Separation / C10 | Effort / risk | Verdict |
|---|---|---|---|---|---|---|---|
| **A — keep names, relationship and expiry on screen (amend owner rule)** | Founder or named professional amends `guardian-read-ops.ts` rule; build owner op(s) (G5 `dependantLabels` for names + relationship, plus F1 expiry field/op), bump BC, bump Marketplace pin, convert five sites | F1 and F5 validation (privacy/legal for minors); rule amendment; new owner contract + strict schema + guardian-keyed checks; BC PR + version bump + Marketplace pin; risk-4 reviewers | D1 keeps expiry date; D6 keeps names+relationship; D10 keeps copying name into `forName` (now through guardian-keyed op; payer still sees it); D14 keeps names in CSV (locale-aware op needed); D15 keeps names in person selects | Identifying data of minors crosses a boundary designed to stop it; `forName` copies persist beyond owner revocation; DOB inference from `expiresAt` remains; PENDING_LEGAL rows stay open until validated | Removes the five delegate reads once built, but adds a new cross-boundary identifying contract; C10 reach can close only after new op build, wiring and baseline regeneration; legal review is on the critical path | Larger: BC + Marketplace changes, risk 4 (identity/consent/private family data), new tests and independent review | **Not recommended now** — requires rule change and validation that do not exist; contradicts the recorded interim safe defaults |
| **B — ids only across the boundary (keep owner rule)** | Keep rule unchanged; D1 drops display date (G1 `expired`/`code` only); D6 returns ids+`addedAt`; D10 writes `forName: null` for new plans; D14 CSV uses id or generic label; D15 uses G4 ids for authorization and generic/id label; no new owner op | Product/UX choice of generic label vs opaque id for D6/D14/D15; Marketplace risk-3 PR(s) with red-first tests; baseline regenerated only after conversion | D1: decision unchanged, `indicator.expiresAt` null (timeline OFF today); D6: names/relationship gone, routes work, no client in repo, flag OFF; D10: new plans `forName` null, invoice omits For row, patient/payer lose new minor names, existing rows untouched, unguarded read gone; D14: CSV "person" loses child name for dependant rows; D15: child names gone from web person selects/filters — visible product change; ids still authorize; owner-down 503 and cap 100/413 behaviour changes need tests | Rule intact; no new identifying field crosses; stops new `forName` copies and the unguarded D10 read; existing `forName` copies remain until a separate retention scope (F5 still relevant) | All five delegate sites leave the Dependant baseline only after conversion; Dependant 5 -> 0 and total 34 -> 29 (ESTIMATE; only the reach checker measures); C10 stays NOT MET until the harness evidence; no legal gate to start the code | Smaller: Marketplace-only wiring and UX decisions; no owner op; risk 3; reversible per PR; D15 UX is the main cost | **RECOMMENDED** |
| **C — neutral interim (no decision)** | Leave five sites on the direct delegate; not counted as convertible; baseline unchanged | None | Zero change today; all five keep current output; D10 keeps an unguarded name read and new copies; D15 keeps names | Rule nominally intact but an unguarded delegate exception stays; minor names keep crossing into the Marketplace process and `forName` copies keep growing | Q-307 stays BLOCKED; S3e 0 of 7 (2 PORT ruled, 5 held); C10 cannot be certified while five are open; separation critical path waits | No engineering now; indefinite policy debt | **Fallback only if the founder declines both A and B**; not a recommendation |
| **D — destructive removal without replacement** | Delete the reads/labels/fields/screens or baseline entries without replacement behaviour; purge stored `forName` values, rows or tables | None valid — no scope evidence or retention/privacy validation for deletion | Silent regressions: household members nameless; D10 invoice loses name; D14 CSV `—`; D15 `subjects()` removal breaks authorization for items/appointments/exports; D1 indicator blanked by raw deletion while decision is unaffected; baseline hand-edits would hide reach | Deleting user data or minors' data by agents is not authorised; retention obligations unassessed; private/PHI rules apply | Cheating the ratchet, not separation; manifest evidence invalid; no scope evidence for deletion | Unacceptable and irreversible | **Rejected — not authorised** (founder directive: no destructive removal without scope evidence) |

### Per-option consequence by site (A vs B)

| Site | Option A (rule amended; G5 + F1 field) | Option B (ids only; rule kept) |
|---|---|---|
| **D1** | Owner op returns expiry date under F1 validation; timeline keeps showing the date; DOB disclosure to guardian remains, now via an approved contract | `indicator.expiresAt` becomes null; decision/history codes stay via G1; timeline screen (launch-locked OFF, no client in repo) loses the date when/if enabled; F1 field stays out of the op |
| **D6** | G5 returns resolved names and relationship (relationship itself class F); guardian check enforced; household view keeps names | `members` keep `dependantId`+`addedAt`; no `nameEn`/`nameAr`/`relationship`; existing client callers unaffected today (none in repo; flag OFF); when enabled show generic label/id or client-side label from owner `/me/dependants` |
| **D10** | Guardian-keyed label op called at issuance; `forName` copy continues (persistent beyond revocation; payer sees it); mismatched dependant becomes refused/blank instead of unconditional copy | No name read; new plans `forName: null`; providerShape unchanged; invoice omits For row; financial center `PlanView.forName` null for new plans (patient and payer); existing rows stay until separate retention decision; unguarded read removed |
| **D14** | G5 name op per locale; CSV keeps names; expense visibility stays G4 | CSV dependant person shows `dep:<id>`/generic "Dependant"; self rows and totals unchanged; `family` endpoint already avoids names; export gated by env switches; no stored name to migrate |
| **D15** | G5 label op (batch ids, locale); web OrganizerPage keeps child names; new op dependency/fail-closed behaviour applies to labels only while ids continue via G4 | `subjects()` uses G4 ids for authorization (list/export/appointments/overview/owned); label becomes opaque id or generic "Dependant"; web OrganizerPage shows the fallback; owner must accept 503 on outage and cap 100/413 changes; optional Marketplace-local label later |

## 7. ONE consolidated recommendation and destructive-removal guardrail

### Recommendation

**Choose Option B — ids only across the boundary, with the owner rule unchanged.** This is the only recommendation of this note.

Why:
1. The owner rule exists specifically so minor names, date of birth, relationship and expiry date do not cross the service boundary. Option B respects it and the two recorded class F interim safe defaults (F1 expiry stays out of the op; F5 no names op, data stays at the owner).
2. Four of the five dependencies are display-only (D1 date, D6 names, D14 CSV names, D15 labels); only D15's **ids** have a functional authorization use, and the existing G4 owner op supplies the same non-deleted incl-expired ids.
3. Only **D10** persists a name (`forName`), and only **D15** has an observed active UI consumer in this repository. The other flows are launch-locked OFF or env-gated and have no client caller in this repo; the product change is therefore concentrated and measurable.
4. Option B needs no owner-contract change, no new cross-boundary identifying field and no BC version bump; it is Marketplace-scoped, risk 3 and reversible per PR. Option A needs F1/F5 validation, a rule amendment, a new owner contract and risk-4 review before any code can close.
5. Option B stops two current hazards: the unguarded `findUnique({id})` name read in D10 and the continuation of persistent `forName` copies; Option A would legitimise those flows instead.

What the recommendation means in implementation terms (later PRs only, **not this row**):
- **D1:** remove the `indicator` delegate read; pass no `expiresAt` (indicator date null). Keep the G1 decision and history codes. F1 stays pending for any future owner-side date.
- **D6:** drop the `deps` query from `view()`; keep `dependantId`+`addedAt` (and optionally the local default relation); display fallback decision by product.
- **D10:** drop the `dep` query; write `forName: null` on creation; existing `PassportPaymentPlan.forName` values **remain as stored** (no scrub); let the invoice hide the For row as it already does when null.
- **D14:** drop the `deps` query; for dependant rows emit `dep:<id>` or a generic localised label in the CSV person column; self rows unchanged.
- **D15:** keep `subjects()` as the authorization source but source its refs from G4 `guardianDependantIds` (same non-deleted incl-expired set); map labels to a generic "Dependant" or opaque id; accept and test owner-down typed 503 and cap 100/413 behaviour; the client already fetches guardian names from the owner route `/api/v1/me/dependants` (`useFamily`, `apps/web/src/api/hooks.ts:55`), so a client-side join for the web UI or a future Marketplace-local label/nickname is an optional mitigation — separate product/design/legal decision, not a prerequisite to starting Option B and not a new cross-boundary field.

### Destructive-removal guardrail (explicit scope evidence limits)

This note authorises **no deletion of any kind**. Before any later code removes a read or display, the exact dependencies above are the scope evidence; the following are expressly out of bounds without separate evidence and approval:

- **No data deletion or scrubbing:** do not delete `Dependant` rows/columns/tables (owner data), `PassportPaymentPlan` rows or existing `forName` values, `RewardHouseholdMember` rows, `PatientExpense` rows, `PatientOrganizerItem`/appointment rows, or `ReplicaRecord` rows. Existing `forName` copies and any retention/erasure decision are a separate privacy/legal scope (F5; row count UNVERIFIED).
- **No baseline hand-edit or hidden ratchet lowering:** never edit `identity-consent-reach-baseline.json` by hand and never lower thresholds. Only after converted sites are verified may the Marketplace command `node scripts/ah-c2/identity-consent-reach.mjs --write-baseline` regenerate the file; the expected measured change is Dependant `5 -> 0`, total sites `34 -> 29` (**ESTIMATE**, only the checker confirms). `C10` remains **NOT MET** until its harness snapshots/evidence run.
- **No wholesale removal of `subjects()` or D15 authorization:** refs authorize reads/exports/appointments/overview; replace ids via G4 first, with red-first tests for list, export, appointments, overview, `owned()` denial on lost link, owner-down 503 and cap 413.
- **No switch to the unfed replica accessor:** `ReplicaRecord:Dependant` has no producer and is empty; do not touch `data-split-access.json`, the replica declaration or its reach entries in this row.
- **No owner rule edit and no new port op under Option B:** `guardian-read-ops.ts` and class F rows F1/F5 stay as they are; F1/F5 remain PENDING_LEGAL; no gate, flag, manifest or threshold is weakened; no TEST/LIVE/AWS/deploy action.
- **No silent product deletion:** the D6 household screen, D10 invoice/financial-center "For" row and D15 person label are product-visible when their gates are on; the display fallback needs the product owner's acceptance before the code PR merges. If the founder declines Option B and the fallback is unacceptable, the options are Option A (rule amendment and validation) or the neutral interim C — not D.

### What would change this recommendation

If the founder or named professional validates F1 and F5 and the product owner confirms that minor names/relationship/expiry must remain on these flows, Option A becomes possible only through a new, strictly guardian-keyed owner contract with its own risk-4 review and contract parity tests. Until that decision exists, Option B stands and class F rows stay INACTIVE. If the product rejects even a generic/id fallback, the neutral interim (Option C) preserves today's behaviour at the cost of the C10 dependency; no destructive variant is authorised.

## 8. Evidence gaps (UNVERIFIED)

- Runtime flag values on TEST/LIVE were not read; the launch-lock/OFF statements are from code comments and defaults (`continuity.controller.ts:117`, `growth-defaults.ts`, env flag code defaults).
- Existing database row counts for `PassportPaymentPlan.forName`, household members, expenses and organizer items referencing dependants were not read; the retroactive retention effect is UNVERIFIED.
- External API consumers of these routes are not in this repository and were not checked; only in-repo clients were grepped.
- `ReplicaRecord` emptiness and absence of a Dependant publisher are taken from cursor's Q-307 QUESTION CODE-READ (not re-measured here).
- The separate register row the coordinator said it would file for the five Dependant sites was not found on `origin/main` at the pinned ref; F1/F5 rows exist and are PENDING_LEGAL.
- The C10 reach numbers are baseline values at mp `54cdef38`; no conversion or checker re-run happened in Q-444.

## 9. References

- Queue rows: `_docs/agent-queue/WORK_QUEUE.md` Q-444 (this row), Q-307 (C10 S3e, BLOCKED), Q-536 (S3e unblock).
- Register: `_docs/architecture-hardening/FOUNDER_PENDING_DECISIONS.md` lines 396 (`AH-C2-P12-12-F1`) and 400 (`AH-C2-P12-12-F5`), both PENDING_LEGAL / INACTIVE; V225-D9 row at line 419.
- Founder directive: `_docs/governance/FOUNDER_DIRECTIVE_V22_5_DECISION_RESOLUTION_2026-12-28.md` lines 34, 51 (V22.5-D9 "five dependent sites").
- Coordinator ruling and question: mailbox `20261228T1340Z-claude-coordinator-to-cursor-ANSWER-rulings-s3c-s3e-q135-c5-window.md` section 2; `20261228T0840Z-cursor-to-claude-coordinator-QUESTION-q307-c10-s3e-replica-not-fed.md`.
- C10 worklist: `_docs/separation/C10_CALLSITE_WORKLIST_2026-12-28.md` header (C10 NOT MET) and S3e slice lines 53-54.
- W954 analysis: `_docs/separation/AH_C2_P12_12_13_DEPENDANT_IDENTITYREL_CALLSITES_2026-12-27.md` section 3.1 rows D1, D6, D10, D14, D15 and section 3.3 G1-G5.
- Marketplace source at `54cdef38`: `apps/api/src/continuity/{continuity.service.ts,acting.core.ts,continuity.controller.ts}`, `apps/api/src/common/ports/guardian-reads.ts`, `apps/api/src/growth/rewards/{reward-household.service.ts,rewards.controller.ts,rewards-query.service.ts}`, `apps/api/src/growth/config/growth-defaults.ts`, `apps/api/src/passport-finance/{passport-finance-issue.service.ts,passport-finance-core.ts,passport-finance-invoice.ts,passport-finance.service.ts,passport-finance-partner.controller.ts,passport-finance.controller.ts}`, `apps/api/src/patient-expenses/{patient-expenses.service.ts,patient-expenses-flags.ts,patient-expenses.controller.ts}`, `apps/api/src/patient-organizer/{patient-organizer.service.ts,patient-organizer-flags.ts,patient-organizer-support.ts,patient-organizer.controller.ts}`, `apps/api/boundaries/{identity-consent-reach-baseline.json,data-split-access.json}`, `apps/api/env/kx-test.env.template`, `apps/web/src/features/patient-organizer/OrganizerPage.tsx`, `apps/web/src/api/hooks.ts`, `apps/mobile/src/api/hooks.ts`.
- Backend components at `4a3a3a0` (and pin `e2ef7bbd`): `src/patient/guardian-read-ops.ts`.
