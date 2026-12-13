# Provider onboarding checkpoint — 4 Dec 2026 (evening sync)

**Audience:** any AI agent continuing Kiorex/Kiorly work.  
**Canonical handoff:** `_docs/LLM_HANDOFF.md` §2 / §11–12.  
**Rule:** one E09 composition (`@kiorly/engines` `providerOnboarding`) — do **not** invent a second credentialing engine.

## GitHub tips (pushed this session)

| Repo | Branch | Tip | Notes |
|---|---|---|---|
| `kiorex-workspace` | `main` | `d58ed31` | engines 0.13.4 + this checkpoint / handoff |
| `kiorex-platform` | `main` | `e99690ba` | PR [#2](https://github.com/mshall/kiorex-platform/pull/2) merged — E09 adapters |
| `kiorly-pharmacy` | `main` | `f156812` | Connect `providerPolicy` + engines 0.13.4 |
| `kiorly-lab` | `main` | `c565c90` | Connect `providerPolicy` + engines 0.13.4 |
| `kiorly-radiology` | `main` | `4570fcb` | Mode B `kiorex-connect` + E09 policy + engines 0.13.4 |
| `kiorly-dental` | `main` | `1b2a606` | Mode B `kiorex-connect` + E09 policy + engines 0.13.4 |
| `clinics-management` | `main` + `kiorex` | main `caed2b6e` / kiorex `3d06cf9d` | ON-04 + document-intelligence + engines 0.13.4; always `[skip ci]` on Clinic `main` |

## Where we are (evidence labels)

| Area | Status |
|---|---|
| Engines **0.13.4** `provider-onboarding` | BUILT + FIXTURE_TESTED (10 unit tests in `platform/test/provider-onboarding.test.ts`) |
| ADR-109 + gap analysis / tracker / product map | BUILT (docs under `_docs/onboarding/`) |
| Platform partner ConnKind CLINIC…DENTAL | BUILT + FIXTURE_TESTED |
| Platform: policy advice, doc-intel, guided MessagingHub, Mode D, gov registry gate, rad simulated handshake | BUILT + FIXTURE_TESTED (partner-onboarding units 35; partner-intake int 9) — on `main` via PR #2 |
| Ops UI: policy panel, doc-intel, licence-advice, Mode D panel, enrolment kinds | BUILT |
| Clinic ON-04 `providerPolicy` + `POST /onboarding/document-intelligence` | BUILT + FIXTURE_TESTED (golden e2e 3 passed / 1 skipped locally) |
| Pharmacy / Lab Connect `providerPolicy` (+ UI strip) | BUILT + FIXTURE_TESTED; **pushed** |
| Radiology / Dental Mode B Connect + `providerPolicy` | BUILT + FIXTURE_TESTED; **pushed** |
| Live EMS / EDA / MOH | BLOCKED — human gate (`KX_GOV_REGISTRY_LIVE` off; `governmentRegistryStatus` / licence-advice always need human `verify_licence`) |
| Provider Passport cross-org credential share | BLOCKED — `providerPassportShareEligibility` → `AWAITING_COUNSEL` |
| Live Radiology Passport client-credentials (G-XP-01) | UNVERIFIED — simulated path `KX_RADIOLOGY_HANDSHAKE=simulated` only |
| Joint Playwright Mode A/B/C full stack | UNVERIFIED |
| Live Meta WhatsApp template approval | UNVERIFIED (hub MOCK + internal template keys) |

## Engines 0.13.4 surface (pure, no I/O)

- `EGYPT_POLICY_PACK_V1`, `requirementsFor`, `assessRisk`, `activationGates`, `transition`, `straightThroughEligible`, `seedRequiredTasks`
- `analyseDocumentFixture` (always `decisionRequired: true`)
- `governmentRegistryStatus` / `defaultRegistriesForVertical`
- `enterpriseApplicationDraft` (Mode D, always FIXTURE)
- `documentNextActions`
- `providerPassportShareEligibility` (never `allowed: true`)

Vendored tarball: `kiorex-engines/kiorly-engines-0.13.4.tgz` → product `vendor/` pins.

## How to continue

1. Fetch all remotes; do not invent live gov APIs without founder `KX_GOV_REGISTRY_LIVE` + legal.
2. Platform tip is `origin/main` at `e99690ba` (PR #2). Local checkouts may lag — fetch before editing.
3. Clinic: `Work/kiorly-clinics-management` on `main` — push with `[skip ci]` unless founder asks to deploy; mirror to `kiorex`.
4. After shipping: refresh this checkpoint + `LLM_HANDOFF.md` §2/7/11/12.

## Explicit non-goals this wave

- Second onboarding engine
- Production-approving credentials from fixtures
- Enabling Cairo / residency override without the data-residency gate
- Touching Dr Ahmed live PHI / wiping S3 uploads
