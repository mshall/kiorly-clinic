# E51 (Health Twin 3D) gates 0-5 re-audit, 28 Dec 2026 (Q-226)

Docs only. Nothing built, enabled or deployed by this audit. Labels: BUILT, FIXTURE_TESTED, DEPLOYED, UNVERIFIED.
Sources: private repo `kiorly-health-twin` (`main` at `8fa76d2f7`, CI success 20 Dec; default branch has no commits since), its `docs/READINESS.md` (9-10 Dec text), and Clinic `origin/main` files named below. No patient data, no secrets.

## Gate table

| Gate | Claim in READINESS (9-10 Dec) | Current evidence (28 Dec) | Label |
|---|---|---|---|
| 0 inventory, rights, baseline | Pass, licence conditions open | Unchanged. Written licence confirmations (`LICENSING.md`) not evidenced as closed anywhere in Clinic `_docs`. | BUILT; licence closure UNVERIFIED |
| 1 shared engine, classic port | Engineering done, visual approval open | Engine at 0.5.0 on private `main` (`d99057af6` rename to `@kiorly/health-twin`; `72fe7c10f` fr/es; `de152c1b8` keyboard, contrast, accessible names). Founder visual approval: no record found. | FIXTURE_TESTED; approval UNVERIFIED |
| 2 asset pipeline, full body | Blocked on anatomy assets and anatomist review | No newer evidence. Specialty catalogue (BodyParts3D) exists, 0 clinically reviewed; no full-body, no female/pregnancy/paediatric anatomy. | BLOCKED; clinical review UNVERIFIED |
| 3 live data and reuse | Partial, local branches only | Changed: Clinic web wiring is now on `origin/main` (`apps/web/src/features/health-twin/`, merged via `031cb82c0`, `a15d6ed06`, #131 `b5b4bf1ac`, #136 `3d4ae4ade`); public repo holds only an adapter, route and `health-twin-stub.ts` (route absent without the private package). `scripts/build-web.sh` fetches the private tarball from a private bucket; `deploy-aws.yml` sets `HEALTH_TWIN: "1"`. Clinic unit tests present (`clinic-snapshot`, `marks`, `never-infer` node tests). Other consumers (patient web, Labs, Pharmacy, Radiology, Dental, Nursing, native): no evidence on main of this audit's reach. | Clinic: BUILT, FIXTURE_TESTED; others UNVERIFIED |
| 4 reviews | Not passed | No clinical, security, privacy, WCAG or mobile-performance review record found. Server-side feature gating for non-brain modules still absent (README). AI explanations not built. | NOT MET (UNVERIFIED) |
| 5 controlled rollout | Not started | Not started. | NOT MET |

## Deploy and flag state

- Latest `Deploy to AWS` runs on Clinic (all workflow_dispatch, 24 Dec): success at `d4240050f`, then two failures (`80dc974c7`, `de6f06559`). Whether the deployed web bundle contains the engine is UNVERIFIED from here; no deployed-asset check was made (read-only audit, no AWS access used).
- Flags: `clinic.health_twin_marks` is documented off (README); the marks endpoint stays dark. Specialty modules other than brain are off by build default.
- **Correction to the Q-226 premise "the flag stays off":** the founder decision of 12 Dec (#131) turned the generic **brain** module ON in every Clinic web build (`VITE_HEALTH_TWIN_SPECIALTIES=brain`), showing reference anatomy with credit and no patient data. This audit changes nothing: that line stays as the founder set it; the other modules and the marks flag remain off.

## Open items (owners)

1. Licence confirmations and founder visual approval (founder, class D/F).
2. Clinical review, security/privacy review, WCAG audit, device performance (gate 4, professional validation).
3. Server-side authorization before any non-brain module or marks flag turns on.
4. Deployed-bundle check on TEST after the next green deploy: DEPLOYED stays UNVERIFIED until then.
5. Private package on pinned version; public repos never vendor it.
