# Free Forever plan

Flag: `clinic.free_forever_v1` (Launch-locked, scopes global / market / org, **default OFF**). Evidence: **BUILT**, **FIXTURE_TESTED** (unit + local integration). Not deployed-tested, not enabled anywhere.

Purpose: let a small clinic onboard and use the system for free with fixed limits, then move up to a paid plan when it needs more. **Collecting money is out of scope**: there is no price, no card step and no charge. An upgrade only records an intent, behind the existing blocked payment gate (`clinic.kiorly_pay_gateway`).

## Model (reuse, no new PlanKey)

Free Forever is an **overlay on the entitlement model**, not a new `PlanKey`. `EntitlementsService.resolve()` asks the registered overlay (`FreeForeverService`) to replace the base plan map **before** tenant overrides are applied. So `@RequiresEntitlement`, `assertWithinLimit` (`max_clinicians`) and the nav presets keep working unchanged, and no enum migration or `Record<PlanKey, ...>` change is needed. An enrolled organisation still sits on its existing subscription row (base plan `LITE` when it signed up free).

| Piece | File |
|-------|------|
| Limits and modules as data | `apps/api/src/free-forever/free-forever.plan.ts` |
| Pure rules (limits, downgrade, recommendation, intent) | `free-forever.core.ts` |
| Overlay, enforcement, enrol, intent | `free-forever.service.ts` |
| Routes `/free-forever/*` | `free-forever.controller.ts` (class-level `@RequiresFeature`) |
| Overlay port | `apps/api/src/entitlements/entitlement-overlay.port.ts` |
| Tables (additive) | `FreeForeverEnrolment`, `FreeForeverUpgradeIntent`, migration `20271216110000_free_forever_plan` |

## Limits (data, change only in `free-forever.plan.ts`)

| Resource | Limit | Enforced |
|----------|------:|----------|
| Clinicians (`max_clinicians`) | 1 | via the entitlement map (existing `assertCanAddClinician`) |
| Branches (`max_branches`) | 1 | via the entitlement map |
| Assistant seats (`max_assistant_seats`) | 1 | via the entitlement map |
| Patients (not deleted) | 100 | `PatientsService.create` -> 402 `FREE_FOREVER_LIMIT_REACHED` |
| Appointments per calendar month (not cancelled, month of `startsAt`) | 60 | `AppointmentsService.create` -> 402 |
| Storage | 250 MB | **defined, not measured or enforced** (no per-tenant byte ledger yet; UNVERIFIED) |

Modules ON: `mod_clinical`, `mod_front_desk`, `mod_invoices` (record keeping only). Everything else is explicitly OFF: reports, revenue view, expenses, HR, payroll, operations, integrations, data explorer, AI, telehealth video, deposits, card / InstaPay / Fawry, messaging and WhatsApp reminders (**no messaging cost**), staff mobile app (the ADR-025 safety-alert inbox stays open on every plan), packs, multi-branch, enterprise.

**Marketplace commission is not changed** by this plan: it defines no commission key and does not touch commission rules.

## Upgrade path

Ladder: Free Forever -> Solo (`LITE`) -> Team (`PRO`) -> Center (`CLINIC`) -> Enterprise (contact sales). `recommendUpgrade()` picks the smallest plan on the ladder whose `PLAN_MATRIX` limits fit current usage and any wanted modules. `POST /free-forever/upgrade-intent` stores one OPEN intent per organisation (`targetPlan`, `paymentStep = BLOCKED_BY_PAYMENT_GATE`, reasons). It records no amount and takes no payment. Moving the organisation onto the paid plan and calling `FreeForeverService.graduate()` belongs to the paid-activation unit and is **not wired** here.

## Downgrade rule: never delete

`planDowngrade()` always returns `deleteCount: 0`.

- A resource already past its Free Forever limit refuses **new** rows only (402 on create). Existing rows stay readable and editable.
- A module the previous plan had and Free Forever does not become **read-only** (reads work, writes answer 402), reusing the SUB-01 `liteGrace.readOnlyKeys` mechanism with no end date. Data is never hidden.
- `GET /free-forever/downgrade-preview` shows the effect before `POST /free-forever/enrol`; the enrolment stores a counts-only snapshot (no PHI).

## Flag OFF = no behaviour change

The overlay applies only when the flag is ON for the organisation **and** an ACTIVE enrolment exists. Both hooks in patients and appointments are a no-op otherwise, and entitlements resolve exactly as before (proven by `free-forever.service.node.test.ts` and the integration test). The `/free-forever/*` routes answer 403 `FEATURE_DISABLED`.

## Known gaps (UNVERIFIED)

- Storage limit not measured or enforced; limit checks are count-then-insert (a race can exceed a cap by one).
- Provisional-patient creation from the booking flow and the integration booking path (`createForIntegration`) are not capped yet.
- No web UI for the plan or the limit banners; no contracts catalogue entry published to the Clinic pin yet (key listed in `PENDING_CONTRACT_FLAG_KEYS`).
- Not deployed-tested; flag stays OFF; enablement needs the founder's gate and per-organisation switch.

## Tests

`free-forever.core.node.test.ts`, `free-forever.service.node.test.ts` (unit), `free-forever.integration.test.ts` (real DB), plus the flag registry, enforcement, controller-coverage and bounded-context tests.
