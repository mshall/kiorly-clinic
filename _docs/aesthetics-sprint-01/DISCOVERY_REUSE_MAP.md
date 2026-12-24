# Aesthetics Sprint 01: reuse map (24 Dec 2026, read-only discovery, evidence = origin/main file reads, nothing run)

## Reuse
| Need | Source | Status |
|---|---|---|
| 3D anatomy viewer, specialty layers | `kiorly-health-twin` (`@kiorly/health-twin` 0.5.0, private, licensed assets: never vendor into a public repo); plastic-reconstructive specialty partial, flag off | implemented-unverified |
| Media purge (revocation first, CDN invalidation) | backend-components `src/media-purge/*` (W142/W147); package export wiring not done; P0 gate reg-ps-b06-1 before any public patient or before/after image | implemented-unverified |
| Malware scan port | backend-components `src/common/malware-scan.ts` (EICAR mock only) | mock |
| Provider and staff login | Passport via `kiorly-account`: register a client in `config/idp.json`; pinned `@kiorly/platform` auth guard | implemented |
| Patient identity | `@kiorly/patient-identity` (tarball): matcher, KUPID, pairwise refs, onboarding policy | implemented |
| Pay | `@kiorly/platform/pay` ports + owner-port catalogue row; never a provider SDK, no ledger of our own | implemented |
| UI | `@kiorly/ui-components` 0.5.1 (tokens, RTL, en/ar packs only; fr/es not in package) via release tarball or SHA pin | implemented |
| Repo bootstrap and CI | workspace `_templates/kiorly-repo-template/bootstrap.sh`, `ci-template/BASELINE.md` CB-01..CB-24, `tools/ci-baseline/check.mjs` | implemented |
| Product registration | workspace `registry/products/kiorly-aesthetics/prm.json` (id rule `^kiorly-[a-z]...`), `npm run prm:validate`; guide AH-G1 | validator only, no generators |

## Missing (Aesthetics must build or request)
No AI platform or model registry; no media gateway with signed URLs and derived-artifact store; no real malware engine; no reconstruction, simulation or outcomes code; no generic entitlements contract for a new product (Aesthetics defines a consumer adapter and requests the canonical contract); no fr/es strings in ui-components; no PRM generators (hand edits in about five repos); flag default conflict PRM v1 vs founder policy (G-01).

## Owners to request through the mailbox
Workspace and PRM: coordinator. Passport client: account owners. Pay port row: backend-components. Entitlements contract and AI hosting: coordinator/DeepSeek. Handoff table row for health-twin Twin is stale (0.2.0 vs 0.5.0).
