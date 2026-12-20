# Kiorly Dental Engine (KDE) integration (ADR-095)

Status: bridge only. Flags default OFF. Nothing here changes a live route, table or response.

## What exists (CL-07)

- Add-on entitlement `pack_dental` (`SPECIALTY_PACK_ADDONS`), see `CL07_SPECIALTY_PACKS.md`.
- Flat per-tooth chart `DentalChartTooth` (`toothFdi`, free-text `status`, `planNote`, `feeAmount`), no surfaces, versions or signatures.
- `GET/PUT /clinical/patients/:id/dental-chart`, both `@RequiresEntitlement("pack_dental")`, unchanged.
- The pure engine itself (odontogram, perio, plans, specialty records, dental lab work orders, sterilization, chairs, imaging requests, listing de-duplication) lives in `kiorly-radiology/packages/dental-domain` (ADR-095). Clinic remains the system of record for patients, appointments, invoices and payments.

## What the bridge does (`apps/api/src/dental/kde-bridge.ts`)

Pure functions, no Nest module, no Prisma, no OpenAPI change, not imported by any controller or service yet.

| Function | Behaviour |
|---|---|
| `entitlementToKdeCapability`, `kdeCapabilitiesFor` | `pack_dental` maps to `dental.access`. No other key maps. |
| `dentalAvailability(flags, entitlements)` | `{ enabled, reason }`; true only when `dental.enabled` is ON and the tenant holds `pack_dental`. Reasons: `FLAG_OFF`, `NO_ENTITLEMENT`, `AVAILABLE`. |
| `legacyChartToKde(rows)` | Read-only import. HEALTHY/SOUND: no finding. MISSING/EXTRACTED: MISSING. IMPLANT: IMPLANT. RCT/ROOT_CANAL: ROOT_CANAL_TREATED. CROWN: CROWN with material OTHER. Anything else (CARIES, FILLED, unknown): no finding, tooth listed in `needsRecharting`. `planNote` and `feeAmount` are never turned into findings or prices; only a count (`legacyPlanNotes`) is returned. |
| `dentalServicesForListing(specialty, flags, attached)` | A DENTISTRY doctor keeps ONE Kiorly listing; returns the dental service types to attach to it (`mode: ATTACH_TO_EXISTING_LISTING`). Empty unless specialty is DENTISTRY and both `dental.enabled` and `dental.marketplace` are ON. |

## Flags (all launch-locked, effective OFF until gate evidence is recorded in the Kiorly control plane)

`dental.enabled` (GDN1), `dental.marketplace` (GDN2; depends on `kiorly.marketplace`, `dental.enabled`), `dental.imaging`, `dental.lab_work_orders`, `dental.staff_app` (GDN1; depend on `dental.enabled`), `dental.ai` (GDN1; depends on `dental.enabled`, `ai_assistant`). Registered in `feature-flag-keys.ts` (product `kiorly-dental`) and in contracts 1.20.0. Enforcement is `pending` (registered only). Existing dental charts stay readable whatever the flags say. Sterilization, disinfection, consent, guardian and pregnancy-screening rules are safety controls and are never flags (ADR-025).

## Planned (not built)

1. Wire `dentalAvailability` into a Nest provider and expose an availability read.
2. Read endpoint returning `legacyChartToKde` output for a patient (needs an OpenAPI change, so it waits for the contract owners).
3. UI wiring in the web and staff apps behind `dental.enabled` and `dental.staff_app`.
4. Write-through of new KDE charts to Clinic (needs an additive schema change; legacy rows stay read-only and are never rewritten).
5. Kiorly listing: apply `dentalServicesForListing` through the existing listing sync.

## Blocked / NEEDS_HUMAN

- GDN1: dental clinical safety review by a credentialed dentist. GDN2: marketplace counsel and dental board review. Never recorded by code.
- Clinic still consumes the vendored contracts tarball (1.18.0 in this repo); until a newer tarball is vendored the `dental.*` keys are listed in `PENDING_CONTRACT_FLAG_KEYS` in the registry test. Vendoring is not part of this change.
- No prices or legal wording are defined here; `pack_dental` pricing is unchanged.
