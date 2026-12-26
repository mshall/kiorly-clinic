# AH-C2 orphan check and wave manifest reconciliation (W770, 27 Dec 2026)

Labels: STATIC (source, schema or manifest read; a lower bound: dynamic delegates and raw SQL naming a table in a variable are not seen), MEASURED-SCRATCH (taken from W730's mailbox note, not repeated here), PROPOSAL. Nothing here marks an AH-C2 criterion MET. No code, plan, manifest or registry was edited. No flag, gate or default was touched. No deploy, no TEST, no LIVE.

Inputs read (read-only): Clinic `origin/main` `d32c0979f` (plan `AH_C2_PHASE_B_PORT_PLAN_2026-12-27.md`, `AH_C2_T_A8_BOOT_OWNED_ONLY_REPORT_2026-12-27.json`, W730 mailbox note `20261226T1452Z-claude-w730-...-21-relations-vs-phase-b.md`); Marketplace `origin/main` `0b860deb` (`apps/api/boundaries/{ownership-registry,phase-b-waves,table-database-map,data-split-access,table-ownership}.json`, `apps/api/prisma/schema.prisma`, `scripts/ah-c2/phase-b-wave-check.mjs`); provider-services `origin/main` `2d21d97` (`apps/api/prisma/schema.prisma`, `boundaries/provider-zones.json`, `boundaries/generated/module-zones.json`, `apps/api/src/**` delegate calls, spec and test files excluded).

## 1. Result in one table

| # | Finding | Count | Label |
|---|---|---|---|
| A1 | Marketplace schema models with no row in `table-database-map.json` | **0 of 591** | STATIC |
| A2 | Marketplace schema models that no registry entry names in `data.models` | 126 of 591: 116 are PROVIDER-owned (expected, their code lives in provider-services) and **10 are real gaps** (section 2.1) | STATIC |
| A3 | Provider schema models with no owner row in the Marketplace map | **3 of 278** (`ProviderAvailabilityPolicy`, `ProviderAvailabilityPolicySet`, `ProviderAvailabilityAudit`; they live in `prisma/provider-only/availability-policy.prisma`) | STATIC |
| A4 | Provider code that reads a model owned by another service directly (delegate call) | **28 models**: 15 PLATFORM, 11 MARKETPLACE, 2 replicated kernel (section 3). 0 of the 28 appear in `data-split-access.json` as a Provider edge (the scan covers Marketplace `src` only) | STATIC |
| A5 | Of those 28: no Phase B wave and no declared access mode | **14**: the 11 MARKETPLACE models and `DemoMarker` (real gaps) plus the 2 replicated kernel tables (by design) | STATIC |
| A6 | Marketplace code that reads a PROVIDER-owned model | 1 (`SafetyAlert`, module `ops`, declared `READ_REPLICA`; already a W6 row) | STATIC |
| A7 | Pay money tables named by W643 (20) vs W4 of the plan (19 Pay models) | **`RefundDestinationChoice` is in the 20 but in no wave, no registry entry, not in the static reach** | STATIC |
| A8 | The 11 unmanaged EMPI tables (`table-database-map.json` `unmanagedTables`) | No Prisma model, so no registry, wave or reach row exists; their readers are UNVERIFIED | STATIC |
| B1 | Manifest `phase-b-waves.json` vs W730 mapping for the 21 relations | **0 wave mismatches** (all 21 rows agree with the manifest wave) | STATIC |
| B2 | Plan wording that does not match the 21 measured relations | 5 edits E1 to E5 (section 5) | STATIC |

## 2. Task A: orphan check

### 2.1 Models with no owner entry (no registry row, or no map row)

Owner source order used: `generated/model-databases.json` and `table-database-map.json` (database per model), `ownership-registry.json` `data.models` (module that touches the model), `table-ownership.json` (declared zone), `phase-b-waves.json` (wave for the 164 reached models).

| Model | Database per map | Why it is an orphan | Reached by code (STATIC) | Proposed owner and action (class A) |
|---|---|---|---|---|
| `ControlCenterAccessReviewItem` | PLATFORM | no registry module names it; not in the 164 | no | owner: control center (W6 family; the plan says `ControlCenter*` is 24, the schema has 26); add to the registry on the next regeneration, no wave needed while unreached |
| `ControlCenterCostAllocationPolicy` | PLATFORM | same | no | same |
| `DemoMarker` | PLATFORM | no registry module, no wave | **provider-services** `provider-site-discovery` (1 read) | owner: platform demo kernel; needs a Provider read decision (section 3, row 5) |
| `LaunchGate` | PLATFORM | no registry module, no wave | no | owner: platform control plane (W0 family, but unreached by Marketplace code); register it |
| `RateLimitBucket` | PLATFORM | no registry module, no wave; present in the provider schema | no delegate call in either service | owner: platform kernel; register it |
| `ReferenceItem` | PLATFORM | no registry module, no wave | no | owner: reference catalogue (W2 family); register it |
| `RefundDestinationChoice` | PLATFORM | no registry module, no wave; **is** one of the 20 `payLedger` money tables (W643 T-B1 counts 20) | no | owner: Pay owner; add to the W4 money set so T-B1 and the manifest agree (section 5, E6) |
| `LifecycleSegmentSnapshot` | MARKETPLACE | no registry module | no | owner: Marketplace growth; register it |
| `RewardIssuanceBudget` | MARKETPLACE | no registry module | no | owner: Marketplace growth; register it |
| `VerticalBooking` | MARKETPLACE | no registry module | **provider-services** `onboarding-kpis` (1 read) | owner Marketplace by declaration; Provider read needs a port (section 3) |
| `ProviderAvailabilityPolicy`, `ProviderAvailabilityPolicySet`, `ProviderAvailabilityAudit` | none (not in the Marketplace schema) | owner by provenance is provider-services (`provider-only` Prisma fragment, module `provider-availability`), but no map or registry row covers a provider-only model | provider-services `provider-availability` (10 calls, 3 writes) | add the three to the provider-side ownership map as PROVIDER; they are not a Marketplace concern |

Counts: 10 PLATFORM/MARKETPLACE models without a registry row (7 PLATFORM, 3 MARKETPLACE) plus 3 provider-only models without any map row. The 116 PROVIDER-owned models that the Marketplace registry does not name are not orphans: they have a database row and a PROVIDER owner, and the Marketplace code does not touch them.

Other checks that came out clean (STATIC): registry models not in the schema 0; manifest models not in the static reach 0; reached models not in the manifest 0; manifest models that are not PLATFORM or PROVIDER 0; provider source directories: 50 of 51 classified (`service-ports` has no row and no Prisma call).

Non-owned models the Marketplace never names (no wave needed, listed so nobody reads the 164 as "all of them"): 123 of 287 PLATFORM and PROVIDER models: 116 PROVIDER and the 7 PLATFORM models of the table above. The T-A8 report counts 298 non-owned tables: 287 models plus the 11 unmanaged EMPI tables (A8).

### 2.2 Clinic

The Clinic schema has 419 models; 9 share a name with a Marketplace-map model (`ReferralCode`, `AuditLog`, `OutboxEvent`, `RateLimitBucket`, `VerticalPlanAcceptance`, `PatientInsuranceMembership`, `DashboardLayout`, `WorkflowExecution`, `WorkflowAuditEvent`). Clinic has its own database, so these are separate tables with the same name; no cross-service read was found by name (code-level check not done, UNVERIFIED). Nothing for the Marketplace plan.

## 3. Task A: models owned by X that another service still reads directly

Pattern searched in provider-services: `<var>.<delegate>.(findMany|findFirst|findUnique|create|update|upsert|delete|count|aggregate|groupBy)(`. Map-less delegate names (in-memory `Map` objects such as `slots`, `store`) were discarded. A direct delegate call is a read of a table that the provider database will not hold after the split; whether a remote reader hides behind the variable is UNVERIFIED.

| # | Model | Owner (map) | Provider modules | Provider calls (read / write) | Phase B wave (Marketplace manifest) | Declared access mode | Verdict |
|---|---|---|---|---|---|---|---|
| 1 | `AuditLog` | PLATFORM | 18 modules | 7 / 52 | W5 | `EVENT_APPEND` (Marketplace edge only) | wave fits; Provider edge undeclared |
| 2 | `PatientProfile` | PLATFORM | booking, imaging, lab, provider-site-clinic, -lab, -nursing, verticals | 6 / 6 | W3 | `OWNER_API` (Marketplace edge) | Provider edge undeclared |
| 3 | `PaymentIntent` | PLATFORM | booking, provider-site-nursing | 4 / 0 | W4 | `OWNER_API` | Provider edge undeclared |
| 4 | `Message`, `CommsTemplate`, `WhatsappTemplate` | PLATFORM | booking, provider-success, partner-onboarding | 1 / 0 each | W1 | `Message` only | Provider edge undeclared |
| 5 | `DemoMarker` | PLATFORM | provider-site-discovery | 1 / 0 | **none** | none | **orphan edge** |
| 6 | `WebhookReceipt` | PLATFORM | booking, waitlist | 2 / 0 | W6 | `READ_REPLICA` | Provider edge undeclared |
| 7 | `FlagDefinition` | PLATFORM | partner-onboarding | 3 / 0 | W0 | none | Provider reads the flag table directly although provider-services already consumes the signed snapshot (W218); 3 call sites to move |
| 8 | `Refund` | PLATFORM | pharmacy | 1 / 0 | W4 | none | Provider edge undeclared |
| 9 | `IdentityRelationship`, `IdentityCredential`, `IdentityMapping`, `CareFamilyGrant`, `Dependant` | PLATFORM | professional, verticals, provider-site-* (6) | 28 / 3 | W3 | mixed | Provider edge undeclared; `IdentityMapping` has 14 reads in 6 modules |
| 10 | `SharedRecord`, `RecordShareConsent`, `VerticalBooking`, `SurgicalActorScope`, `SurgicalProcedure`, `SurgicalCase`, `SurgicalQuotation`, `TravelAgency`, `TravelAgencyMember`, `TravelAgreement`, `RaDispute` | MARKETPLACE | professional (8 models), lab (2), onboarding-kpis (1) | 20 / 0 | **none** | **none** | **orphan edges**: Marketplace-owned tables read directly by Provider code, no port, no wave, no declared mode |
| 11 | `KvState`, `OutboxEvent` | replicated kernel (one copy per database) | booking, catalog, provider-site-worklist, provider-sites | 5 / 11 | none | none | by design (every database has its own copy); not an edge |

Totals: PLATFORM 15 models, MARKETPLACE 11, replicated 2 = 28. 14 of the 15 PLATFORM models have a Marketplace wave, so a Phase B port built for the Marketplace is reusable by the Provider; `DemoMarker` does not. The 11 MARKETPLACE-owned models have no mechanism at all.

Marketplace to other owners (STATIC, from the T-A8 report and `data-split-access.json`): 163 PLATFORM models (all in a wave; 16 have a declared mode in `data-split-access.json`, the other 147 are covered only by the wave) and 1 PROVIDER model (`SafetyAlert`, W6, `READ_REPLICA`). Platform to Provider: the same `SafetyAlert` edge, 1.

## 4. Task B: waves W0 to W6 against W730's 21 relations

Manifest (`phase-b-waves.json`, Marketplace `73dc34d9`): W0 10, W1 19, W2 20, W3 38, W4 31, W5 2, W6 44 = 164; shapes by wave: W0 S2, W1 S1, W2 S3, W3 S1, W4 S1, W5 S6, W6 S5 (43) plus S1 (1, `SafetyAlert`). Every model row inherits the shape of its wave; rows are not refined per model.

| W730 verdict | Relations | Count | Plan or manifest consequence |
|---|---|---|---|
| A, covered by W0 flag wiring | `ControlState`, `FlagDefinition`, `FlagValue`, `FlagGateEvidence`, `OrganisationAttribute`, `ProductRegistration` | 6 | wave W0 matches; the plan's W0 threshold names only 5 (`ProductRegistration` is the sixth) |
| B, later wave, plan shape fits | `MessageLog` (W1); `PolicySetting`, `ReferenceCatalogue`, `HelpArticleControl`, `StatusEvent`, `StatusProbe`, `SupportPolicy` (W2); `PatientProfile`, `Dependant`, `IdentityRelationship` (W3); `PaymentIntent` (W4); `AuditLog` (W5) | 12 | wave matches the manifest for all 12; no task or PR exists yet (W730 section 5 estimate: 29 tasks) |
| C, plan wording does not fit | `Message`, `NotificationPreference` (W1) | 2 | W1 is worded as "sends" (send, suppression check, preference read); both are patient request-time reads and writes (in-app inbox, notice counts, preference centre; 6 modules each) |
| D, no planned shape fits | `ControlCenterJitGrant` (W6) | 1 | W6 default is "S5, module not mounted"; the row is read in `auth/jwt-auth.guard.ts` for every internal principal, and `auth` and `ops` stay mounted |

Sum 6 + 12 + 2 + 1 = 21. Wave split of the 21: W0 6, W1 3, W2 6, W3 3, W4 1, W5 1, W6 1.

Further differences found by this check (not in W730):

| # | Difference | Source |
|---|---|---|
| D1 | Plan section 1 row 3 says "the other 114 models are the long tail"; 164 minus W0, W1 and W2 (10 + 19 + 20) is **115**, which is also the manifest's `remainingAfter.W2` | plan vs manifest, arithmetic |
| D2 | W2 per-model shape: the manifest gives all 20 models S3; the plan text says S3 for policy and reference reads and S5 for cms, import, status and dashboard, and W730 rows 12 to 15 say S5 for help and status | manifest vs plan |
| D3 | W0 per-model shape: all 10 are S2; the plan says S5 for every write and for approvals (`ApprovalRecord`, `ApprovalAudit`, `FlagChangeRequest`, `FlagAudit`) | manifest vs plan |
| D4 | W3 per-model shape: all 38 are S1; the plan says S5 for identity admin and workforce (`InternalStaffMember`, `InternalAccessReview`, `WorkforceIdentity`) | manifest vs plan |
| D5 | W6 owner text lists "ai-gateway, ops, webhooks, reliability, provider" for all 44 rows, including the 24 `ControlCenter*` rows whose owner is the control center | manifest |
| D6 | W4 says 19 Pay models; W643 T-B1 counts 20 money tables; the 20th (`RefundDestinationChoice`) is in no wave | plan vs W643, section 2.1 |
| D7 | W1 threshold lists `Communication` as a measured missing relation; W730's three runs did not see it (cause UNVERIFIED) and saw `Message` and `NotificationPreference` instead | plan vs W730 |

The checker validates only that `shape` is S1 to S6, `class` is A to G and `status` is non-empty on a model row (`scripts/ah-c2/phase-b-wave-check.mjs` lines 47 to 49), so per-model shape changes do not move any count (10, 19, 20, 38, 31, 2, 44 and 154, 135, 115, 77, 46, 44, 0 stay). Whether it tolerates an extra top-level key is UNVERIFIED; the proposal below avoids one.

## 5. Proposed edits (PROPOSAL; owners apply them, W770 edits neither file)

### 5.1 Plan `AH_C2_PHASE_B_PORT_PLAN_2026-12-27.md` (owner: the plan's author)

```diff
 E1  section 1, row 3
-| 3 | The 164-model static reach | 7 waves (W0 to W6). After W0 + W1 + W2 the 8 measured relations are gone; the other 114 models are the long tail and need the T-A8 probe set strengthened first (9 of 19 probes answered 401/403/400 and prove nothing) |
+| 3 | The 164-model static reach | 7 waves (W0 to W6). After W0 + W1 + W2 the 8 relations measured by W655 are gone (W730's later run with 66 probes measured 21 relations: W0 6, W1 3, W2 6, W3 3, W4 1, W5 1, W6 1, so 6 remain after W2); the other 115 models are the long tail and need the T-A8 probe set strengthened first (9 of 19 probes answered 401/403/400 and prove nothing) |

 E2  section 3.1, W0 row, threshold and "Measured today"
-| W0 | relations `ControlState`, `FlagDefinition`, `FlagValue`, `FlagGateEvidence`, `OrganisationAttribute` missing: **0 of 5**; probes ...
+| W0 | relations `ControlState`, `FlagDefinition`, `FlagValue`, `FlagGateEvidence`, `OrganisationAttribute`, `ProductRegistration` missing: **0 of 6**; probes ...
-| 5 of 5 missing; 3 of 3 return 500 |
+| 6 of 6 missing in W730's 3 runs (MEASURED-SCRATCH, pre-wiring); 3 of 3 return 500 (W655) |

 E3  section 3 table, W1 row, Shape column, and section 3.2 W1 bullet
-| S1 (`notify` plus one new `comms-owner` port for send, suppression check, preference read), S5 for admin |
+| S1: `notify` for sends; `comms-owner` port for send, suppression check and the patient request-time ops `listInApp`, `countRecent`, `getPreferences`, `setPreference` (`Message` and `NotificationPreference` are in-app inbox and preference-centre state read by 6 modules each, not sends; preference reads fail closed; idempotency reuses `Message.dedupeKey`); S5 for admin |
 section 3.1, W1 row
-| W1 | `Communication`, `MessageLog` and the other 17 W1 relations missing: 0 of 19; at least 6 added comms probes (... preference read, push token, status) ...
+| W1 | `MessageLog`, `Message`, `NotificationPreference` (measured by W730) and the other 16 W1 relations missing: 0 of 19; at least 9 added comms probes (the 6 listed plus `/me/notifications`, `/me/notification-preferences`, `/me/devices`) ...
-| 2 of 19 reached and missing |
+| 3 of 19 measured missing (W730); `Communication` was not seen in W730's runs (UNVERIFIED) |

 E4  section 3 table W6 row, Shape column; section 3.1 W6 row; new finding N7
-| S5 by default (the module is not mounted on the Marketplace process); S1 only where T3 shows a Marketplace-internal caller; `SafetyAlert` through the existing Provider owner read |
+| S5 by default (the module is not mounted on the Marketplace process); S1 only where T3 shows a Marketplace-internal caller; `SafetyAlert` through the existing Provider owner read; **`ControlCenterJitGrant` is S1** (read-only `jit-grant-owner` port, fail closed, TTL at most 30 s) because `auth/jwt-auth.guard.ts` reads it for every internal principal and `auth` and `ops` stay mounted |
+| N7 | `ControlCenterJitGrant` is read by the authentication guard, not by an unmountable admin module. "Do not mount" cannot apply. Risk 4 (privileged access control), class A if it only keeps or restricts semantics, any widening of who is elevated is D | CODE-READ (W730 section 3 finding 5) | task G1 (W730 section 4), start early, two distinct reviewers |
 section 3.1, W6 row
-| W6 | Marketplace-mounted modules that reach a non-owned model: **0**; ...
+| W6 | Marketplace-mounted modules that reach a non-owned model **through a Prisma delegate**: **0**; the guard reaches `ControlCenterJitGrant` only through the port; a revoked grant is not honoured after the TTL; a failed or stale lookup grants nothing; ...

 E5  section 3.2, W2 bullet
-- **W2 (S3).** `PolicyService.set` publishes ... Reference catalogue reads use the same replica; cms, import and status are S5.
+- **W2 (S3 for policy and reference reads, S5 for the rest).** `PolicyService.set` publishes ... Reference catalogue reads use the same replica; `HelpArticleControl`, `StatusEvent`, `StatusProbe`, `SupportPolicy`, cms, import and dashboard are S5 (root exclusion by backend-components PR 186 plus an edge path rule for the public routes `/status/*` and `/support/policy`).

 E6  section 3 table, W4 row, Content column
-| the 19 Pay, ledger and PSP models (W643 decision B, route R2, already decided) and 12 `Commission*` / `MarketplaceCommission*` models | 31 |
+| the 19 reached Pay, ledger and PSP models (W643 decision B, route R2, already decided; W643 counts 20 money tables, the 20th, `RefundDestinationChoice`, is not named by Marketplace code and stays outside the 164 but inside T-B1) and 12 `Commission*` / `MarketplaceCommission*` models | 31 |

 E7  new section 3.3 "Provider-services reach" (after 3.2)
+Waves W0 to W6 cover the Marketplace process only. provider-services reads 28 models owned elsewhere through direct delegate calls (W770, STATIC): 15 PLATFORM (14 have a Marketplace wave, `DemoMarker` has none), 11 MARKETPLACE-owned (`SharedRecord`, `RecordShareConsent`, `VerticalBooking`, `SurgicalActorScope`, `SurgicalProcedure`, `SurgicalCase`, `SurgicalQuotation`, `TravelAgency`, `TravelAgencyMember`, `TravelAgreement`, `RaDispute`; no port, no wave, no declared mode) and 2 replicated kernel tables (by design). Reuse the Marketplace ports for the 14; the 11 MARKETPLACE models need an owner read port (class A) before the provider database split.
```

### 5.2 Manifest `apps/api/boundaries/phase-b-waves.json` (owner: the T2 author, Marketplace repo)

| # | Edit | Effect on counts |
|---|---|---|
| M1 | `ControlCenterJitGrant`: `"shape": "S1"` (was S5); keep wave W6 | W6 shapes 42 S5 + 2 S1; wave counts unchanged |
| M2 | `ApprovalRecord`, `ApprovalAudit`, `FlagChangeRequest`, `FlagAudit`: `"shape": "S5"` (writes and approvals stay owner-side) | none |
| M3 | W2: `HelpArticleControl`, `StatusEvent`, `StatusProbe`, `SupportPolicy`, `CmsContentDocument`, `CmsContentVersion`, `CmsDamAsset`, `CmsDamAssetVersion`, `CmsPublishRun`, `CmsPublishStaging`, `ReferenceImport`, `ReferenceImportIssue`, `ReferenceImportRow`, `DashboardLayout`: `"shape": "S5"`; keep S3 for `PolicySetting` and `ReferenceCatalogue`; `ReliabilityConfig`, `IntegrationProfile`, `MasterOrganizationName`, `ContentTranslation` stay S3 until T3 decides | none |
| M4 | W3: `InternalStaffMember`, `InternalAccessReview`, `WorkforceIdentity`: `"shape": "S5"` (workforce) | none |
| M5 | W1 wave `shapeNote` and the rows `Message`, `NotificationPreference`: add the request-time ops of E3 to the W1 `shapeNote` | none |
| M6 | W6 wave `owner`: split the text so `ControlCenter*` rows read "control center (ops kernel)" | none |
| M7 | Record the two unreached `ControlCenter*` models, `LaunchGate`, `RateLimitBucket`, `ReferenceItem`, `RefundDestinationChoice`, `DemoMarker` in this document only; adding them as model rows would raise the checker's "stale row" warning (it warns on a classified model the static reach no longer names) | none |

### 5.3 Registry and map follow-ups (owner: Marketplace ownership-registry task; regenerate, never hand-edit)

1. Classify the 10 models of section 2.1 in `classification.json` so the next `ownership-registry.mjs` run names an owner module for each.
2. Add the three provider-only availability models to the provider-side map (owner PROVIDER).
3. Extend `data-split-access.json` (or add a provider counterpart) to scan provider-services `src`, so the 28 Provider edges of section 3 are declared with a mode instead of being found only by this search.

## 6. Not done and limits

- Search is STATIC and a lower bound; a Prisma call through a wrapper, a `$queryRaw` (10 files in provider-services), or a delegate held in a variable with another name is not seen. The 11 EMPI unmanaged tables have no model row at all.
- Section 3 counts the delegate calls of provider-services `main`; it does not show which are on a request path, nor whether a remote reader replaces the delegate at run time.
- W730's 21 relations are MEASURED-SCRATCH on Marketplace PR 601 head `67e6cbd9`; they were not re-measured here. W0 wiring is not merged, so the 6 A rows stay expected-to-disappear, not measured.
- No plan, manifest, registry, schema, flag, gate or default was changed. T-A8 stays NOT MET.

## 7. Adoption note (W781, 27 Dec 2026, coordinator class A)

| Edit | Result | Reason |
|---|---|---|
| E1, E2, E3, E4 (with N7), E5 | APPLIED to the plan | STATIC re-check on Clinic `origin/main`, Marketplace `0b860deb`, backend-components `main`: `ProductRegistration` is a W0 row; `Message.dedupeKey` exists; `jwt-auth.guard.ts` (backend-components, `auth` module SHARED, embedded in both services) reads `ControlCenterJitGrant` for internal principals; backend-components PR 186 exists. The 6/3/6/3/1/1/1 split of the 21 relations is taken from W730's note, not re-measured (MEASURED-SCRATCH). The E5 edge path rule for public routes is worded UNVERIFIED |
| E6 | NOT applied | The text "not named by Marketplace code" is wrong: `RefundDestinationChoice` is passed as a value in `growth/growth-zone-reads.ts`, created on a transaction alias in `growth/rewards/rewards-port.service.ts` and read by raw SQL in `reward-reconcile.job.ts`, and it is listed in `data-split-access.json`. It is reached but invisible to the T-A8 static reach (W782 V3), so it needs a wave decision (the reach has an alias blind spot), not a note that it stays outside the 164 |
| E7 | NOT applied | "no port, no wave, no declared mode" for the 11 MARKETPLACE models is wrong for 10 of 11: they are read through `MARKETPLACE_OWNED_READS` and `MARKETPLACE_OWNED_ACCESS` (W782 V7); only `VerticalBooking` is a raw delegate call. The correct section is W782's task list (`AH_C2_REGISTRY_GAPS_AND_PROVIDER_READS_TASKS_2026-12-27.md`) |
| M1 to M6 | APPLIED in marketplace PR 606 | per-model `shape` and notes only; counts unchanged; `phase-b-wave-check.mjs --reach <T-A8 report>`: 164 reached, 164 classified, PASS. The manifest is a hand-kept proposal file (no generator writes it) |
| M7 | honoured | unreached models stay out of the manifest |

Follow-up (not done here, outside "shape and notes only"): the manifest `gates.perWave.W0.relations` list names 5 relations while the plan threshold now names 6 (`ProductRegistration` added); changing a gate list is the coordinator's call.

Coordinator follow-up decisions (class A, W781): (1) `ProductRegistration` added to the manifest W0 gate relation list (6, like the plan), pending the productSecret owner-route follow-up (Marketplace PR 604 documents it as not covered by W0); (2) `RefundDestinationChoice` added to W4 as the 20th money table, owner conflict PLATFORM vs MARKETPLACE left open for W783. Manifest total 165, W4 32; edit in marketplace PR 606 head `eab28b3c`.

Superseding decision (class B, W781): `RefundDestinationChoice` is MARKETPLACE-owned (`AH_C2_REFUND_DESTINATION_CHOICE_OWNER_RECOMMENDATION_2026-12-27.md`), so the W4 addition above is reverted: manifest total 164, W4 31, plan W4 19 reached Pay models (the 20th money table is outside this manifest). `ProductRegistration` in the W0 gate list stays.
