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

## 4. DECISION RECORD: launch-locked PRODUCT flags (APPLIED: PR #423 on 22 Dec 2026, hardened by PR #471 on 23 Dec 2026; founder go-ahead 22 Dec 2026: "Yes, open PR")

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

### 4a. Re-check of the 9 flags (24 Dec 2026, coordinator follow-up; read-only, no code change)

Founder sentence (chat, 22 Dec 2026): "فعل كله تلقائيا مع امكانية اني اقدر ادخل من الكونترول سنتر اقفله بعدين او ارجع اعيد تفعيله" (enable everything automatically; he closes and reopens from the Control Center himself).
State on `main` (FIXTURE_TESTED by `unmanaged-default-on.node.test.ts`, `i18n-flags-effective.node.test.ts`, `launch-state.node.test.ts`): all 9 keys are already in `UNMANAGED_DEFAULT_ON` (#423). #471 (D-C) added the condition that the unlock applies only when no control plane is configured AND the runtime declares a non-production test environment through `KIORLY_ENV` / `ENV_TAG` (`unmanaged-env-declaration.ts`); a live or pilot stack stays closed. With a control plane the gate (MFA step-up evidence) still wins, and an explicit OFF at any layer still wins. `isMfaGatedFlag` (gate text contains "MFA") keeps all six `passport_*` keys out of the signed-launch-state path. No second PR was needed for this task.

Per-flag classification against the coordinator's exclusion test (authentication or security control, real messaging or payments, clinical, consent, financial or legal gate):

| Flag | What it switches | Class | Result |
|---|---|---|---|
| `clinic.free_forever_v1` | Free Forever plan (entitlements, signup path) | commercial plan, gate MIGRATION-HUB-READINESS | in set |
| `clinic.passport_portal_v1` | branded portal draft, check-in codes, inbox rules | product surface | in set |
| `clinic.passport_signin_v1` | replaces Clinic phone-code sign-in and the second factor with Passport | **authentication path** (no second verifier in Clinic) | in set (merged #423), **borderline: matches the "authentication control" exclusion** |
| `clinic.passport_identity_v1` | claim of an existing profile, dispute/freeze/unlink, account recovery | identity and account recovery | in set, **borderline (recovery is security-sensitive)** |
| `clinic.passport_consent_v1` | family workspace, Health Vault, export, consent center, QR sharing | consent surface | in set, **borderline (consent gate)** |
| `clinic.passport_v2_g2` | guest conversion claims, registration timing samples | product surface | in set |
| `clinic.passport_v2_commerce_v1` | universal receipts, QR policy, Vault cards, package ledger kept apart from cash | receipts and entitlement ledger, no money movement | in set |
| `platform.i18n_fr`, `platform.i18n_es` | French and Spanish offered; MACHINE_DRAFT text; clinical, consent, financial and legal copy stays Arabic/English; never enables messaging by itself | language rollout | in set |

Open point for the coordinator (not changed here, it reverses a merged founder-approved decision): the three borderline rows are the only candidates that fit the exclusion list as worded in the follow-up brief. On an unmanaged declared TEST stack they carry no real data and the Control Center can still close them; if the coordinator wants them excluded, the change is three lines moved from `UNMANAGED_DEFAULT_ON` to `UNMANAGED_KEEP_LOCKED` plus the matching assertions in `unmanaged-default-on.node.test.ts`, `i18n-flags-effective.node.test.ts` (i18n is unaffected), `scripts/export-flag-effective-state.ts` and a regenerated `FLAG_INVENTORY.*`.

## 5. Flags that live in other repos (read-only inventory, 24 Dec 2026; no edits made there)

Evidence: CODE-READ from `origin/main` of each repo through `gh api`, and the published catalogue `@kiorly/contracts` 2.3.0 `flags/catalogue.json` (FIXTURE_TESTED by the contracts tests, not re-run here). Live states in any control plane: UNVERIFIED. Flag VALUES are never stored in a definition row: a flag with no value row is ON at every scope (FF02 rule 1); only launch-locked flags need recorded gate evidence to be effective.

Catalogue denominator: 293 flags, 117 launch-locked (N of M below = locked of total).

| Catalogue product | Flags | Launch-locked | Classes (non-locked) | Owner repo of the code |
|---|---|---|---|---|
| `kiorly-clinic` | 86 | 32 of 86 | 42 Module, 6 Commercial, 6 Integration (5 AI are inside the locked count) | Clinic (this repo, 164-key registry, section 1) |
| `kiorly-nurse` | 26 | 6 of 26 | 18 Module, 1 Commercial, 1 Integration | served in the Clinic snapshot |
| `kiorly-dental` | 30 | 11 of 30 | 19 Module | kiorly-dental (consumer only), keys served in the Clinic snapshot |
| `kiorly-radiology` | 26 | 7 of 26 | 19 Module | kiorly-radiology (consumer only) |
| `kiorly-pharmacy` | 24 | 9 of 24 | 15 Module | kiorly-pharmacy (own `feature-flag-keys.ts`: 35 key entries, 14 with `launchLocked: true`, a superset of the catalogue) |
| `kiorly-lab` | 12 | 8 of 12 | 3 Module, 1 Integration | kiorly-lab (own `feature-flag-keys.ts`: 21 key entries, 17 `launchLocked: true`) |
| `kiorly` (marketplace) | 78 | 36 of 78 | 27 Module, 3 Commercial, 12 Integration | marketplace keeps the seed migrations; the catalogue code now lives in backend-components (see below) |
| `kiorly-account` | 3 | 1 of 3 | 2 Module (`account.passkeys` and `account.provider_sso` are Module, `account.otp_via_hub` is locked) | kiorly-account (no flag code of its own found; dev IdP TOTP and federation are not flags) |
| `kiorly-migration-hub` | 5 | 4 of 5 | 1 Module | kiorly-migration-hub |
| `all` | 3 | 3 of 3 | none: `market.<country>.live`, `platform.i18n_fr`, `platform.i18n_es` | contracts |

Per-repo findings:

| Repo | Own flag registry | Finding |
|---|---|---|
| `kiorly-backend-components` (0.8.0) | yes: `src/control-plane/flag-catalogue.ts` (the `@kiorly/platform` catalogue; keys not defined locally are derived from contracts), `gate-catalogue.ts`, `flag-definition-sync.*`, plus `src/common/{erx,growth,passport-scale,passport-v3}-flags.ts` and `provider-acquisition-flag.ts` | the single code source for definition class, `launchLocked` and gate text. Patch notes in `FLAG_PATCH_DESCRIPTIONS_2026-12-24.md` |
| `kiorly-provider-services` | no registry; consumes the platform flag service and `provider-flag-snapshot` | 11 distinct literal keys read through `flags.isEnabled(...)` (for example `clinic.waitlist_autofill`, `kiorly.visit_tracking`, `kiorly.onboarding_whatsapp`); three `flag-off.*.contract.int.spec.ts` suites assert OFF behaviour and must keep passing |
| `kiorly-dental`, `kiorly-radiology` | no registry; `flag-snapshot-cache.ts` and the vendored `kiorly-flag-snapshot-0.3.0.tgz` | consumers: flag-cache, monotonic and gate tests; nothing to flip locally |
| `kiorly-health-twin`, `kiorly-ui-components`, `kiorly-migration-hub` (code) | none found (no flag-service reference) | nothing to sweep (migration-hub keys are catalogue-only, 5 above) |
| `kiorly-account` | none in code | 3 catalogue keys, see table |
| `kiorly-business-mobile` | no flag service; one build-time switch (`onboardingEnabled(process.env.EXPO_PUBLIC_...)` in `app/(tabs)/me.tsx`) | 1 switch, already owned by the W340 claim |
| `kfb-*` worktrees (account, clinic, dental, lab, pharmacy, rad, migration-hub, business-mobile) | guide branches of the same product repos | not separate registries; they carry the same code as the row above |

Marketplace and Control Center definitions: the `FlagDefinition` table has no `enabled` column (columns: product, class, scopes, dependsOn, launchLocked, moneyPath, whenOff, gateHint, gateIds, edition). "Created enabled" therefore means "no value row, not launch-locked". The marketplace seed migrations (`20271216090000_flag_keys_kiorly_additive`, `20271217190000_flag_definitions_passport_catalogue`, `20271231100000_flag_keys_kiorly_additive_2`) insert definitions only, never values. Separation PR #465 is MERGED in `mshall/kiorly-marketplace` as of this inventory; `flag-catalogue.ts` is no longer in the marketplace tree (it is `@kiorly/platform/control-plane/flag-catalogue`, from backend-components). Ready-to-apply patch notes (not applied): `_docs/flags/FLAG_PATCH_DESCRIPTIONS_2026-12-24.md`.
