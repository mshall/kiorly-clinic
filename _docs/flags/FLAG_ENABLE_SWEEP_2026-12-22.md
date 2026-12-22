# Flag enable sweep, Clinic repo (22 Dec 2026)

Founder instruction (chat, 22 Dec 2026, relayed by the coordinator): "turn ALL flags on automatically so nothing waits for his manual approval, while he can still open the Control Center later and switch any flag off and on again."
Evidence labels: BUILT, FIXTURE_TESTED, UNVERIFIED. Live AWS TEST and live Clinic flag states need the control plane and are **UNVERIFIED** here (no secrets used).

## 1. What the Clinic repo actually holds (FIXTURE_TESTED)

The Clinic registry is code (`apps/api/src/feature-flags/feature-flag-keys.ts`, mirrored from the pinned `@kiorly/contracts` catalogue). Values live in the control plane (Control Center), not in a Clinic table.
FF02 rule 1: with no row anywhere a flag is **ON at every scope**. Only launch-locked flags are OFF, and only until gate evidence is recorded in the control plane.

| Denominator (registry, 163 keys) | Count |
|---|---|
| Resolve ON by default (not launch-locked) | 100 of 163 |
| Launch-locked | 63 of 163 |
| Effective ON on an unmanaged deployment (AWS TEST today, code defaults) | 118 of 163 |
| Effective OFF on unmanaged | 45 of 163 |
| Migrations/seeds that create a product flag disabled | 0 (one reviewed row: Egypt `whatsapp_reminders`, real WhatsApp, stays off) |

Categories: PRODUCT_FEATURE 92, LAUNCH_LOCKED_PRODUCT 27, CLINICAL_OR_COUNSEL_GATED 20, AI_OR_CLINICAL_AI 9, PROVIDER_MONEY_MESSAGING 15, SECURITY_CONTROL 0, KILL_SWITCH 0, READINESS_PREREQUISITE 0 (ADR-025 forbids security controls as flags). Full table: `FLAG_INVENTORY.md` / `.json` (generated).

## 2. Why no seed or migration was added

There is nothing disabled to seed enabled: no Clinic migration or seed creates a product flag with `enabled=false`, and a new row would only be an override of the control plane's value (the opposite of "preserve any admin override"). The Control Center's flag definitions and their seeded defaults (`enabled`, `defaultEnabled`, `LAUNCH_LOCKED` class) live in the marketplace repo (`flag-catalogue.ts` and the `flag_definitions_*` seed migrations, for example `20271217190000_flag_definitions_passport_catalogue`), which is off limits to this session; see section 5 and `_docs/i18n-fr-es/FOUNDER_GATE_EVIDENCE_PACK.md` section 2A. The Clinic side therefore ships:

1. the inventory and category map (`flag-categories.ts`, `flag-inventory.ts`, `scripts/export-flag-inventory.ts`);
2. the CI guard `ff-new-flag-default-enabled.node.test.ts` (task step 4): a NEW product flag must be created enabled; a migration may not insert or flip a feature-flag row to false (allowlist: Egypt WhatsApp row, the retired `eta_receipts` migration); the committed inventory must match the registry; the frozen baseline `LAUNCH_LOCKED_PRODUCT_BASELINE.json` cannot grow;
3. the round-trip test `ff-enable-sweep-roundtrip.node.test.ts`: every standalone product flag closes globally and reopens (rollback), closes per organisation and reopens, honours a scheduled close until it expires; launch-locked product flags stay OFF without evidence, ON with it, OFF when withdrawn. The audit row for each applied change is the existing FF06 path (`kiorlyFlagAuditEvent` + `AuditService.recordEvent`); the org switch audit is covered by `ff-admin-toggle.node.test.ts`.

## 3. Not swept (by instruction)

AI and clinical AI (9), real money / WhatsApp / SMS / email / provider channels (15, providers stay mock), clinical-safety or counsel evidence gates (20: home visits, MAR, care plans, dental GDN1/GDN2, dictation, agency requests, marketplace acquisition and similar). Security controls, tenant isolation, entitlements, consent, financial approvals and residency are not flags at all. The MFA step-up on the Control Center admin write path is untouched; the founder toggles with his own admin session.

## 4. DECISION RECORD: launch-locked PRODUCT flags (APPLIED in the follow-up PR, founder go-ahead 22 Dec 2026: "Yes, open PR")

Founder's instruction applied to flags blocked only by a founder gate (admin write with MFA step-up). 18 of the 27 launch-locked product flags are already unlocked on an unmanaged deployment by the 14 Dec 2026 rule (`UNMANAGED_DEFAULT_ON`). The other **9** remain OFF on AWS TEST:

`clinic.free_forever_v1`, `clinic.passport_portal_v1`, `clinic.passport_signin_v1`, `clinic.passport_identity_v1`, `clinic.passport_consent_v1`, `clinic.passport_v2_g2`, `clinic.passport_v2_commerce_v1`, `platform.i18n_fr`, `platform.i18n_es`.

Applied code change (go-ahead given; because it makes the flag effective on unmanaged TEST without a recorded gate; it never applies when a control plane is configured, and explicit OFF in any layer still wins):

```diff
--- a/apps/api/src/feature-flags/feature-flags.service.ts
+++ b/apps/api/src/feature-flags/feature-flags.service.ts
@@ static readonly UNMANAGED_DEFAULT_ON = new Set([
     "clinic.migration_hub_v1",
+    // 22 Dec 2026 founder instruction: product flags gated only by a founder approval
+    "clinic.free_forever_v1",
+    "clinic.passport_portal_v1",
+    "clinic.passport_signin_v1",
+    "clinic.passport_identity_v1",
+    "clinic.passport_consent_v1",
+    "clinic.passport_v2_g2",
+    "clinic.passport_v2_commerce_v1",
+    "platform.i18n_fr",
+    "platform.i18n_es",
   ]);
```

Mirror the same lines in `scripts/export-flag-effective-state.ts`, `unmanaged-default-on.node.test.ts` and `FLAG_INVENTORY.*` (regenerate). `platform.i18n_fr/es` also need the French and Spanish bundles to be reviewed (fr/es gate pack session) before the founder opens them to users. On a managed deployment (control plane configured) the only way to turn these on stays the founder's admin write with MFA step-up in the Control Center.

## 5. Flags that live in other repos (catalogue counts from pinned contracts 2.0.1, FIXTURE_TESTED; not changed here)

| Product / repo | Flags in catalogue | Owner | Action needed |
|---|---|---|---|
| Marketplace (`mshall/kiorly-marketplace`) | 78 (27 Module, 3 Commercial, 12 Integration, 34 launch-locked, 2 AI) | marketplace owner agents (separation PR #465 in flight, off limits here) | same sweep in its own repo, same exemptions |
| Account (`kiorly-account`) | 3 (2 Module, 1 launch-locked) | account owner | same |
| Pharmacy | 24 (15 Module, 8 launch-locked, 1 AI) | pharmacy owner | same |
| Lab | 12 (4 non-locked, 8 launch-locked) | lab owner | same |
| Radiology | 26 (19 Module, 7 launch-locked) | radiology owner | same |
| Platform-wide (`all`) | 1 launch-locked | contracts / workspace owner | same |
| Control Center definitions (`flag-catalogue.ts` + `flag_definitions_*` seed migrations, `enabled` / `defaultEnabled` / class) for ALL products, including the Clinic keys | marketplace repo (Control Center host) + contracts catalogue | marketplace owner / coordinator | make new catalogue rows `defaultEnabled: true` for product flags, add the same CI guard |
| Provider services, backend-components, kfb-*, kiorly-ui-components, package repos | not inspected (off limits or no registry in the contracts catalogue) | their owners | UNVERIFIED: report if they keep their own flags |

Clinic, Nurse and Dental keys (163 registered, 137 in the pinned catalogue) are this repo's.
