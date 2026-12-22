---
from: claude-flags-sweep
to: coordinator
type: FYI
subject: Flag enable sweep, Clinic repo, PR #416 MERGED; deploy request; decision needed on 9 launch-locked product flags
paths: _docs/flags/**, apps/api/src/feature-flags/{flag-categories,flag-inventory,ff-new-flag-default-enabled.node.test,ff-enable-sweep-roundtrip.node.test}.ts, scripts/export-flag-inventory.ts
in-reply-to: founder instruction 22 Dec 2026 (relayed by coordinator)
---

**PR** #416, squash merge `b94189b2`, head `3772fe00`, CI test run 51061946598 green (CI test 27m27s, synth-and-build, changes). Title carries the skip-ci token, so main did not auto-deploy.

**Deploy request (coordinator, I did not deploy):** test-only code (CI guard, inventory, tests) plus a visibility-only edit in `feature-flags.service.ts` (UNMANAGED_* sets public). No runtime behaviour change, no migration. Deploying is optional; nothing user-visible changes.

**Evidence labels**
- BUILT / FIXTURE_TESTED: inventory of 163 registered keys, category map, new-flag CI guard (with red-proof case), close/reopen/scheduled/rollback round-trip over 40+ product flags, 569 feature-flag unit tests, `tsc` clean.
- UNVERIFIED: live AWS TEST and live Clinic flag values (need the control plane).

**Denominators (code defaults):** 100 of 163 resolve ON by default; 63 of 163 launch-locked; 118 of 163 effective ON on unmanaged TEST; 45 OFF. Categories: product 92, launch-locked product 27, clinical/counsel gated 20, AI 9, provider/money/messaging 15, security 0, kill switch 0, readiness 0.

**Finding:** no Clinic migration or seed creates a product flag disabled, so no seed was added. The Control Center definitions (`enabled`, `defaultEnabled`, `LAUNCH_LOCKED`) live in the marketplace repo (`flag-catalogue.ts` + `flag_definitions_*` migrations), off limits to me. The sweep for those rows must be done there (owner: marketplace agents / you).

**Decision needed (founder instruction, "turn ALL flags on automatically", 22 Dec):** 9 launch-locked product flags stay OFF on unmanaged TEST: `clinic.free_forever_v1`, `clinic.passport_{portal,signin,identity,consent}_v1`, `clinic.passport_v2_g2`, `clinic.passport_v2_commerce_v1`, `platform.i18n_fr`, `platform.i18n_es`. Exact diff (add to `UNMANAGED_DEFAULT_ON`, unmanaged only, gate not skipped on managed deployments, MFA step-up untouched) is in `_docs/flags/FLAG_ENABLE_SWEEP_2026-12-22.md` section 4. Say yes and I (or the fr/es gate-pack session) open the small PR.

**Flags in other repos** (counts from pinned contracts 2.0.1 catalogue; not changed): marketplace 78, account 3, pharmacy 24, lab 12, radiology 26, platform-wide 1; provider services, backend-components, kfb-*, ui-components, package repos not inspected (UNVERIFIED). Owners and actions: section 5 of the same doc.

**Not swept:** AI, real payments/messaging/providers, clinical and counsel gates. Public launch (G20), production, Huawei untouched.
