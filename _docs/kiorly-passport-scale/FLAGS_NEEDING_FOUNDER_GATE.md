# Passport flags that need a founder gate (AWS TEST), 17 Dec 2026

Request: founder decision "we are still in the platform build phase, so features are enabled by default" for the Passport programme, without bypassing any control-plane MFA gate.
Evidence labels: OBSERVED = read from code on `origin/main` today. UNVERIFIED = not read on the hosted host (no legitimate authenticated read was available).

## Result of the classification

No Passport flag is an environment-default flag. Every one is declared `launchLocked: true` with gate text that names the founder gate (super-admin, MFA step-up) or a Kiorly-admin gate. Nothing was flipped, no migration was written, no PR changing a default was opened. Reasons:

1. The only "TEST default ON" lever in the code is the Clinic `UNMANAGED_DEFAULT_ON` set in `apps/api/src/feature-flags/feature-flags.service.ts` (founder decision 14 Dec 2026, Enterprise Launch V2 08B). It makes a launch-locked flag effective when the host has no control-plane snapshot. It is a code default, not TEST-only config: it applies to every organisation on the host, and the Clinic host `clinics.test.kiorly.com` also carries the live pilot organisation. Adding `clinic.passport_portal_v1` or `clinic.passport_identity_v1` to it would override the gate text written into those two flags ("OFF until enabled per organisation through the super-admin gate with MFA step-up"). That is a founder decision, not an engineering default (see Option A below).
2. The four vertical flags have no such lever at all. Pharmacy and Lab evaluate `evaluateFlag` over the control-plane snapshot with code defaults, and a launch-locked key absent from the snapshot is OFF (`no_snapshot_launch_locked`). Radiology and Dental evaluate a per-organisation `flags` configuration that is only effective with human gate evidence (`gateEvidence[key]`).
3. None of the six keys is in the contracts flag catalogue or the marketplace `flag-catalogue.ts` (searched `kiorly-contracts` and `kiorly-marketplace` origin/main). So even the control-plane gate cannot be recorded for Pharmacy and Lab yet: the key must first be registered (step 0 below).
4. `KX_PAY_ORCHESTRATION` is a process environment variable on the marketplace API (`process.env.KX_PAY_ORCHESTRATION === 'true'`), set outside git on the host. It starts the Kiorly Pay orchestrator and the patient/family financial routes. It is a money path; the founder kept Pay safeguards locked on 14 Dec (`UNMANAGED_KEEP_LOCKED`). Not changed.

No credentials were entered, no login was attempted, no hosted write was made.

## Exact list

| Key | Product / repo | Current value (OBSERVED in code) | Gate required | Admin path | Evidence needed |
|---|---|---|---|---|---|
| `clinic.passport_portal_v1` | Clinic (`kiorly-clinic`) | OFF. launch-locked, class Launch-locked, scopes G/M/O. Not in `UNMANAGED_DEFAULT_ON`. Hosted effective value UNVERIFIED (ps-03 and ps-02 progress: deployed with flag OFF) | Founder gate "PASSPORT_SCALE_01 front door": super-admin, MFA step-up, per organisation | Not registered in the marketplace catalogue yet, so step 0 first. Then Control Center flag console (admin.test.kiorly.com): `PUT /api/v1/admin/flags/clinic.passport_portal_v1/gate` (SuperAdminOnly + StepUp), then org value via `PUT /api/v1/admin/flags/:key/values` | gate id, approver, approval date, document URL (GateBody); synthetic TEST organisation id; founder MFA step-up |
| `clinic.passport_identity_v1` | Clinic | OFF, same as above | Founder gate "PASSPORT_SCALE_01 identity" (claim, two-person review, dispute/freeze/unlink, recovery), super-admin, MFA step-up | same as above | same; plus the recovery cooling-period and two-person-review sign-off the ps-02 notes name |
| `pharmacy.passport_portal` | Pharmacy (`kiorly-pharmacy`) | OFF. launch-locked, depends on `pharmacy.module`. Absent from any snapshot, so `no_snapshot_launch_locked` | Control-plane gate (super-admin, MFA step-up) | Step 0, then `PUT /api/v1/admin/flags/pharmacy.passport_portal/gate`; Pharmacy picks it up on its next snapshot poll (`FLAGS_POLL_ENABLED=true` must be set on the TEST host: UNVERIFIED) | as above; synthetic TEST pharmacy organisation id |
| `lab.passport_portal` | Lab (`kiorly-lab`) | OFF. launch-locked, depends on `lab.module` | same | `PUT /api/v1/admin/flags/lab.passport_portal/gate` after step 0 | same; synthetic TEST lab organisation id |
| `radiology.passport_portal_v1` | Radiology (`kiorly-radiology`) | OFF. launch-locked in the manifest; effective only when the organisation `flags` configuration lists it in `enabled` and `gateEvidence["radiology.passport_portal_v1"]` is non-empty (`pacs-integration.ts` `flagOn`) | Kiorly-admin gate, role `KIORLY_ADMIN` (setConfig `flags`). Exact route UNVERIFIED (grep found the `setConfig` path, not the HTTP route) | organisation configuration key `flags` via the Radiology setup/config API as `KIORLY_ADMIN` | a real gate evidence reference string (never a placeholder; the demo seed's `DEMO-SEED` string is not to be reused); synthetic TEST centre id |
| `dental.passport_portal` | Dental (`kiorly-dental`) | OFF. launch-locked, and also needs the practice activated (GDN1) | Two gates. (a) GDN1 clinical safety review recorded by a Kiorly admin: `POST` activation (`activate` in `apps/dental-api/src/onboarding.ts`, role `KIORLY_ADMIN`, `gateEvidence` required, sets `dental.enabled`). (b) the flag itself: `PUT /v1/admin/organizations/:id/flags` with `gateEvidence["dental.passport_portal"]` | as stated | GDN1 evidence reference (a credentialed dentist's review); a flag evidence reference; synthetic TEST practice id |
| `KX_PAY_ORCHESTRATION` | Marketplace API environment variable | OFF (default; only `'true'` enables). Value on the TEST host UNVERIFIED, set outside git | Not control-plane. Host environment change on the marketplace TEST host. Money path: needs an explicit founder yes that all Pay providers are mock in TEST | Marketplace host environment (SSM/launch config), then marketplace redeploy `Deploy to kx-test`. Nothing in git to change | founder yes; proof the PSP mode is MOCK on TEST; Pay journal and patient-pay routes then readable at `/api/v1/me/passport/...` (ps-06) |
| `kiorly.patient_insurance` | Marketplace catalogue, product `kiorly` (Kiorly) | OFF. launch-locked GM. Gate hint: PDPL review for membership identifiers, OCR vendor approved before card capture (NEEDS_HUMAN) | Control-plane gate, super-admin + MFA step-up, plus the PDPL review | `PUT /api/v1/admin/flags/kiorly.patient_insurance/gate` (key exists in the catalogue) | PDPL review document, OCR vendor approval |

Other flags named in the Passport progress files: none beyond the above. ps-06 states it adds no new registry flags (reuses `KX_PAY_ORCHESTRATION` and `kiorly.patient_insurance`). The two money flags are in the table.

## Step 0: registering the six keys (required before any gate can be recorded)

The marketplace control plane serves only flags in its catalogue (`apps/api/src/control-plane/flag-catalogue.ts`, built from `@kiorly/contracts` plus local entries). To record a gate the key must exist there. Two ways, both founder-visible:

- code: add the six keys to the contracts flag catalogue (additive, launch-locked, same class, scopes and gate text as in each product) and bump the pins; or
- admin: `POST /api/v1/admin/flags/definitions` (SuperAdminOnly + StepUp) with `product`, `class: LAUNCH_LOCKED`, `scopes`, `description`, `whenOff`.

Dental, Radiology and the Clinic manifests already declare the keys locally; the contracts catalogue and the marketplace catalogue do not.

## Options for the founder

- Option A (Clinic only, fastest): a one-line PR adding the two Clinic keys to `UNMANAGED_DEFAULT_ON`, plus the unit test. Effect: effective ON wherever the Clinic runs without a control-plane snapshot, including for the pilot organisation on `clinics.test.kiorly.com`; it does not apply when the host is managed (snapshot present). It overrides the MFA gate text for those two flags. Needs the founder's explicit yes in chat; not done.
- Option B (all six, recommended): the founder records the gates through the Control Center after step 0, per synthetic TEST organisation, with MFA step-up. Engineering then publishes synthetic portals and runs the hosted checks.
- Option C (verticals as a code default): a TEST-tier-only switch in each vertical, similar to the Clinic set. A new mechanism in four repos; not built because it would replace the founder gate by code.

## Synthetic TEST portals and hosted checks: not run

Blocked by the flags above (every staff publish route answers 403 FEATURE_DISABLED while the flag is OFF). Also no legitimate test login was found for the hosted verticals: ps-09 records "no dev login exists on kx-test" for the verticals, and the Clinic host holds the live pilot organisation, so no login was attempted there. Last hosted evidence (from the progress files, not re-run): unknown slug and flag-OFF answer a byte-identical 404 with `noindex, nofollow` and `no-store` on Pharmacy, Lab, Radiology and Dental; Clinic `/p/unknown` serves the SPA shell and `/api/v1/public/portal/unknown` answers 404. The 200 with `index, follow` check for a PUBLISHED synthetic page is UNVERIFIED on every product.

## V2 g2 (18 Dec 2026)
| Flag | Class | Needs | Note |
|---|---|---|---|
| `clinic.passport_v2_g2` | Launch-locked, OFF | Founder gate per organisation with MFA step-up | Guest conversion claims and registration timing samples. Not flipped. No FlagDefinition insert migration was added: the Clinic repo has no FlagDefinition table (flag definitions live in the catalogue file and the unmanaged-default-on set). |
## V2 g3 (18 Dec 2026)
- `clinic.passport_v2_commerce_v1`: universal receipts, QR registry, Vault cards, packages and entitlements. Launch-locked, OFF. Needs the founder MFA step-up gate per organisation before any TEST journey. No value changed.
## V2 g4 (sections 09 to 12): configuration, no registry flag

- No flag key was added and no launch-locked flag is touched. The module sits behind the environment switch `KX_PASSPORT_V2_G4` (default ON for TEST, `false` turns every route off).
- `KX_PERSONA_CLIENT_AUDIENCES` (JSON map of token client id to `patient|professional|business|staff|control-center`): unset means every persona switch refuses. Owner: infra/ops sets it per TEST client; the founder decides whether the privileged-admin client must be a separate Keycloak or Cognito pool with required MFA (existing decision: separate staff pool with required MFA).
- `KX_MIN_RETENTION_YEARS_<MARKET>` (for example `_EG`): legal sets the market minimum record retention; unset means no branch or institution closure can take effect. Needs a legal decision, not engineering.


## ps-07 addendum (21 Dec 2026): sections 22, 23, 24, 27
Four marketplace env switches (`PASSPORT_SUPPLY_INTELLIGENCE_ENABLED`, `PASSPORT_LAUNCH_READINESS_ENABLED`, `PASSPORT_MARKET_WAITLIST_ENABLED`, `PASSPORT_GROWTH_MEASUREMENT_ENABLED`) are code default OFF and true only in the kx-test template. They are not registry flags, so no control-plane MFA gate covers them. Nothing was flipped. Proposal for the founder gate: register them as launch-locked registry flags before any production enablement (launch readiness, waitlist and growth ingestion as LAUNCH_LOCKED with MFA step-up). Detail per area: `PROGRESS_ps-07.md` launch-readiness checklist.
