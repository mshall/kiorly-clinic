# AH-C2 PV1: what holds the 30 models in the delegate-name lists, and why no additive change closes it (W729, 27 Dec 2026)

**Status: DESIGN NOTE (PROPOSAL). No code was written or pushed in any product repository.** Labels: CODE-READ, MEASURED-SCRATCH (closure recomputed read-only in a scratch directory), PROPOSAL, UNVERIFIED. Nothing here marks AH-C2 criterion 4 MET. No secret, PHI, private path or host id.

Inputs: Clinic `AH-C2-WS1-EXPIRY-PROPOSAL-2026-12-27.md` (PV1 rows) and `AH_C2_PHASE_B_PORT_PLAN_2026-12-27.md`; backend-components `main` at 0.35.0 (`2b3fb3a`) and the provider pin `3d03d38f` (0.32.1); provider-services `main` at `2d21d97` (`scripts/derive-schema.mjs`, `apps/api/src`, `apps/api/test`). The two list files are byte-identical between the pin and `main` (empty diff).

## 1. Verdict

| # | Finding | Evidence |
|---|---|---|
| 1 | A role-specific build cannot omit the 30 models by splitting the two list files alone. The derive rule reads **text of whole files** in the closure, and both files are imported by the shared platform files the provider already compiles (24 closure platform files import `prisma/zone-reads` and 20 import `common/ports/owner-reads.port`; 15 and 27 provider files import the same two modules) | CODE-READ, closure recomputed: 1326 files, 581 platform files (matches W725) |
| 2 | 10 of the 30 models are **not list-only**: shared platform code in the provider closure has a typed call site (`ZoneReads.of('<Model>')` or a `MarketplaceOwnedAccess` accessor). Removing them from the catalogue fails the provider typecheck, because the platform file does not compile without the key. The derive regex does not see `.of('X')`, which is why W725 classed them as list-only | table section 3, column Class |
| 3 | The 20 other models have no typed use in the closure; only the lists name them | table section 3 |
| 4 | The provider runtime needs no list: it binds `MARKETPLACE_OWNED_READS` and `MARKETPLACE_OWNED_ACCESS` to refusing proxies (`marketplace-bridge.module.ts`), so only the **types** and the derive text scan matter | CODE-READ |
| 5 | No additive change with zero consumer impact removes any model from the provider closure, so nothing was implemented. The smallest change is a two-step expand then contract with a consumer edit (section 4), the pattern already used by PR 177 and by F-01 / D10 | section 4 |

## 2. Which provider derive rules keep a model through these two files

| Rule (provider `usedModels`) | Fires on | Applies to |
|---|---|---|
| R4: `ZoneReader<'<delegate>'>` anywhere in the closure | `src/prisma/zone-reads.ts` lines 38-66 (interface `ZoneReadCatalogue`) | the 23 PV1 models that sit in the catalogue |
| R5: any word equal to a delegate name in a file **named** `zone-reads.ts` or `owner-reads.port.ts` | the same catalogue (lowercase delegate inside `ZoneReader<'x'>`) and the tuples `MARKETPLACE_OWNED_DELEGATES` (lines 46-48) and `MARKETPLACE_OWNED_ACCESS_OPS` keys (lines 99-110) | the 7 PV1 models only in the port file (the other 23 are held by the catalogue) |
| Capitalised catalogue keys (`GrowthCampaign:`) | not matched (R5 compares lowercase-first delegate names) | so only the `ZoneReader<'x'>` value holds a catalogue model |

A third list, `common/ports/owner-port-catalogue.ts`, names 28 of the 30 models as map keys. It is in the closure but is **not** a derive hold today; it would be the next hold the moment the two files are fixed, and the C4 verifier's "closure lists 0 files" wording covers it.

## 3. Entries per PV1 model

Columns: `ZR` = line in `src/prisma/zone-reads.ts` (catalogue); `OR` = line in `src/common/ports/owner-reads.port.ts` (`DEL` = tuple `MARKETPLACE_OWNED_DELEGATES`, `OPS` = `MARKETPLACE_OWNED_ACCESS_OPS`); `Other closure` = non-list platform files that name it; **Class A** = held only by lists, **Class B** = typed platform call site in the closure. Provider production call sites are 0 for all 30 (W725 P column); provider tests `S` per W725.

| Model | ZR | OR | Other closure (typed use) | Class |
|---|---|---|---|---|
| AnalyticsEvent | | 48 DEL, 99 OPS | none | A |
| CorporateLead | 43 | | none | A |
| CustomerSuccessAccount | 49 | 108 OPS | none | A |
| FollowUpReminder | 64 | | `family-hub/family-hub.service.ts` `.of('FollowUpReminder')` | B |
| GrowthActivityPolicyVersion | 47 | | none | A |
| GrowthCampaign | 38 | | none | A |
| GrowthCampaignApproval | 39 | | none | A |
| GrowthConfigVersion | 46 | 48 DEL, 104 OPS | `commissions/commission-policy.service.ts`, `pay/orchestration/pay-control-plane.service.ts`, `market/market-profile.service.ts` `.of('GrowthConfigVersion')` | B |
| GrowthJobRun | | 110 OPS | none | A |
| GrowthProviderProspect | 40 | | none | A |
| GrowthRevenueFact | 41 | | none | A |
| GrowthSlug | | 48 DEL | none | A |
| GrowthVisitorConsent | 42 | | none | A |
| Lead | 58 | | none (the word `Lead` elsewhere is not a model use) | A |
| MarketOnboardingPlan | 48 | | `market/market.service.ts` `.of('MarketOnboardingPlan')` | B |
| OpsStaffContact | 59 | | `control-plane/actor-directory.service.ts` `.of('OpsStaffContact')` | B |
| PartnerFunnelMark | 61 | | none | A |
| PartnerIntakeNonce | | 46 DEL, 100 OPS | `commissions/commission-partner-statement.service.ts`, `passport/passport-partner-auth.service.ts` `marketplaceAccess.partnerIntakeNonce()` | B |
| PartnerLead | 60 | | none | A |
| PatientInsuranceMembership | 66 | | `family-hub/family-hub.service.ts` `.of('PatientInsuranceMembership')` | B |
| RaAgreement | 53 | | none | A |
| RecordAccessEvent | | 107 OPS | `family-hub/family-hub.service.ts` `marketplaceAccess.recordAccessEvent()` | B |
| RefundDestinationChoice | 51 | | `pay/pay.service.ts` `.of('RefundDestinationChoice')` | B |
| Review | | 47 DEL | none | A |
| RewardLedgerEntry | 50 | | `pay/pay.service.ts` `.of('RewardLedgerEntry')` | B |
| SeoQualityReport | 45 | | none | A |
| SeoSettingVersion | 52 | | `content-i18n/content-i18n.service.ts` `.of('SeoSettingVersion')` | B |
| SponsoredPromotionProjection | 44 | | none | A |
| TravelSupplierContract | 54 | | none | A |
| WorkflowOpsTask | | 109 OPS | none | A |

Totals: Class A 20, Class B 10, total 30; 23 models are in the catalogue and 7 only in the port file. `zone-reads.test-support.ts` (also in the closure) lists only 11 owned models, so it holds none of the 30.

Provider code paths that touch the two files (so the change must not break them): 15 files import `ZoneReads` (the zone-reads adapters of pharmacy, lab, imaging, booking, catalog, registry, success, partner-onboarding register only their **own** models); provider files import `MARKETPLACE_OWNED_READS` or `MARKETPLACE_OWNED_ACCESS` (27 files import the port module in total) and use only `raDispute`, `recordShareConsent`, `sharedRecord`, `surgicalActorScope`, `surgicalCase`, `surgicalProcedure`, `surgicalQuotation`, `travelAgency`, `travelAgencyMember`, `travelAgreement`, `verticalBooking` (PV2 and the owned set); `apps/api/test/fake-marketplace.ts` imports `MARKETPLACE_OWNED_DELEGATES`.

## 4. Smallest change that works (PROPOSAL, not built)

No existing mechanism does this: `PROVIDER_OWNED_DELEGATES` and `MARKETPLACE_OWNED_DELEGATES` are already per-owner, but both live in one file the provider must import; `groups.json`, `own.json`, `patches.json` and the slim pack are per-directory or extract-time tools, not per-role closures; PR 177 only moves one delegate between the two lists (contract step with a transition release).

The two files are imported **as text** by shared platform files, so the model names must leave the files the provider compiles. That needs a consumer edit, so it is a contract step, not additive:

1. **Expand (additive, MINOR, backend-components).** New name-free modules: `common/ports/owner-reads.core.ts` (tokens, `READ_OPS`, `readOnlyView`, `readViews`, `buildAccess`, generic types; `owner-reads.port.ts` re-exports them, identity tests per symbol) and a catalogue split by interface merging: `prisma/zone-reads.ts` keeps the class and the owned/PV2 entries, the 23 catalogue entries move to a new `prisma/zone-reads.marketplace.ts` (`declare module './zone-reads' { interface ZoneReadCatalogue { ... } }`), still re-exported by default so nothing changes. Tests (mutants): list ignored, default catalogue changed, a PV1 model still emitted by the role file.
2. **Contract (needs consumers, MAJOR or a transition release as in PR 177).** `zone-reads.ts` and `owner-reads.port.ts` stop naming the 20 Class A models. The Marketplace imports the augmentation once in its growth module. The provider repins and re-runs `derive-schema`; its tests drop the references.
3. **Class B (10 models), separate decision.** The typed platform call sites need one of: the owner-read-marketplace port op (Phase B PV2), a loosely typed `ZoneReads.of` fallback for omitted models (a type change for current consumers), or removal of the call from the provider closure (pay, family-hub, content-i18n, commissions, market, passport files are shared source). Until then those 10 stay in the provider schema.
4. **Third list.** `owner-port-catalogue.ts` needs the same split for the C4 closure wording.

Effect on the wave: PV1 as written (30 models) cannot be closed by one backend-components task; Class A (20) is closable with steps 1 and 2 plus a provider repin; Class B (10) belongs with PV2 (owner port) and should be re-labelled.

## 5. Why nothing was implemented

The task asked for an additive, small, testable change with no behaviour change for any current consumer that lets a role build omit the models. Step 1 alone is additive but removes nothing from the provider closure and so cannot satisfy the "a PV1 model is still emitted" mutant; step 2 changes what current consumers import. Coordinating step 2 touches the Marketplace and the provider pin, and PRs 183 to 186 (0.36.x and 0.37.0) are in flight in backend-components (PR 177, draft, edits `owner-reads.port.ts` too), so a re-bump and a rebase on PR 177 would be needed. Per the brief, a design note replaces the PR.

## 6. Non-claims

- PROPOSAL only; criterion 4 stays NOT_MET; no row in any V2 or V3 table changed.
- The closure was recomputed from the pinned ref in a scratch directory, not from an installed vendor copy (the same limit W725 states). The class split is a CODE-READ grep of `.of('<Model>')` and accessor calls over the 581 closure platform files; a call written through another helper would be missed (UNVERIFIED).
- No test, deploy, flag, gate or default was touched. No worktree edit was committed in backend-components or provider-services.
