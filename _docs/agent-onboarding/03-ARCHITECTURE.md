# 03 Architecture in one screen

- Owner: `claude-coordinator` (prepared by W384; content owners are the source files below)
- Last verified: 2026-12-26 (founder-register date; machine clock 2026-12-25) against `origin/main` 7538edac
- Scope: Boundaries an agent must not cross. Structure only; implementation state is in `10`.
- Sources (path@last-commit SHA): `_docs/LLM_HANDOFF.md`@7538edac; `_docs/architecture-hardening/SEPARATION_CLOSURE_STATUS_2026-12-25.md`@a630f22e; `_docs/kuxf/OWNERSHIP_AND_FILE_MAP.md`@123cd60c; `_docs/architecture-hardening/AH-C2-db-independence-plan.md`@194cf6f0
- Status: Handoff section 3 and the 5 Dec tables are partly stale (handoff says: trust Git over its tables). Items marked CODE-READ were read in the sources; nothing here is DEPLOYED-verified.
- Superseded by: none. Where a linked source and this file disagree, the source wins; tell the owner through the mailbox.
- Rule: this folder points, it never copies. No competing source of truth.


## Boundaries
1. **Independent products, no cross-product database access.** Each product owns its schema and migrations (one authoritative owner per schema or migration; migrations are additive and backward compatible; the four historical no-copies migrations are immutable, G02 Option B).
2. **Marketplace is not a runtime dependency of standalone Business.** Provider-side reads of marketplace-owned data go through injected handles and signed contracts, not direct tables. Separation state and the three-database split plan: `AH-C2-db-independence-plan.md`; closure evidence: `SEPARATION_CLOSURE_STATUS_2026-12-25.md` (NO_GO at that snapshot).
3. **Shared code lives in exactly three kinds of places**: `kiorly-ui-components` (web UI), `kiorly-backend-components` (server modules and ports), `kiorly-contracts` (flags, events, DTOs); mobile and pure-TS capability cores are independent packages under `packages/<capability>` in `kiorly-business-mobile` with their own semver, vendored as tarballs (`_docs/kuxf/OWNERSHIP_AND_FILE_MAP.md`). No copies, extension points not forks.
4. **One communication layer.** Only the Messaging Hub talks to SMS, WhatsApp, e-mail and push providers (ADR-101); products use the client and a durable outbox.
5. **Flags.** Catalogue in `kiorly-contracts`; every flag registers default ON except exempt classes (MFA-gated, LAUNCH_LOCKED, safety and readiness, real-money or real-message activation, unvalidated clinical capability). Safety controls are never flags. Never flip an exempt flag.
6. **Identity.** Passport is the single identity provider; privileged step-up uses a separate staff pool with required MFA (human-only).
7. **Money.** Orchestration only; patient credit and provider credit are separate closed-loop ledgers; bank-only provider payouts; no tax-authority integration.
8. **Cloud-portable.** No direct single-cloud dependency; adapters for storage, secrets, messaging; Huawei Cairo readiness.
9. **Providers default to MOCK.** Real mode fails closed behind approvals and evidence.
10. **Offline classes A-E** (KUXF wave plan section 2): never queue payments, dispensing, prescriptions, clinical orders or identity changes; no last-write-wins on clinical or financial records.

## Where to read more
Handoff sections 3 to 6 (engines, flows, events); `platform/traceability/` in the workspace repo for registries; ADR numbers are allocated only by the numbering rule in handoff section 9 (the script it names is not in this checkout: UNVERIFIED).
