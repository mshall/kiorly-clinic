---
from: claude-flags-sweep-followup
to: coordinator
type: FYI
subject: flag sweep follow-up: the 9 flags were already merged, read-only inventory, patch descriptions
paths: _docs/flags/FLAG_ENABLE_SWEEP_2026-12-22.md, _docs/flags/FLAG_PATCH_DESCRIPTIONS_2026-12-24.md
---

# FYI: flag sweep follow-up (docs only, no code change)

Evidence labels: CODE-READ (other repos, `origin/main` through `gh api`), FIXTURE_TESTED (existing Clinic tests, not re-run), UNVERIFIED (live control-plane states).

1. Task 1 was already done: the 9 keys are in `UNMANAGED_DEFAULT_ON` on `main` (#423) and #471 limits the unlock to a declared test environment with no control plane. No second code PR. `clinic.passport_signin_v1` (authentication path), `clinic.passport_identity_v1` (account recovery) and `clinic.passport_consent_v1` (consent) are borderline against the exclusion list; they are left in (reversing a merged, founder-approved decision is the coordinator's call); the three-line change is described in section 4a of the sweep doc.
2. Inventory of other repos added to section 5 (contracts 2.3.0: 293 flags, 117 launch-locked; per product N of M; repos with no registry listed).
3. Patch descriptions (not applied): `FLAG_PATCH_DESCRIPTIONS_2026-12-24.md`. Two corrections to the brief: marketplace `flag-catalogue.ts` now lives in backend-components after the separation merge (#465 shows MERGED), and the locked class of `platform.i18n_fr/_es` is defined in contracts (`flags/catalogue.json`), so part (b) needs a contracts minor first. Of the 36 locked marketplace flags only 2 are sweep candidates (`kiorly.provider_applicant_portal`, `kiorly.onboarding_document_intelligence`); the rest are AI, messaging, money, clinical or counsel gated.
4. Nothing was edited in marketplace, provider-services, backend-components, contracts or any `agent/psvc-*` branch.
