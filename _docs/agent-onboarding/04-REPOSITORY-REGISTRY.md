# 04 Repository registry (public Kiorly repos)

- Owner: `claude-coordinator` (prepared by W384; content owners are the source files below)
- Last verified: 2026-12-26 (founder-register date; machine clock 2026-12-25) against `origin/main` 7538edac
- Scope: Public repos under the `mshall` GitHub account that an onboarding agent needs. Private repos exist (some with local-only CI); names and access are given by the coordinator, never listed here.
- Sources (path@last-commit SHA): `_docs/LLM_HANDOFF.md`@7538edac; `AGENTS.md`@033a2de4
- Status: MEASURED: `gh repo list mshall` (public, non-archived, `kiorly-*`) on 2026-12-25; test commands are CODE-READ from the handoff table (5 Dec) and must be re-checked in each repo's own README or `package.json`.
- Superseded by: none. Where a linked source and this file disagree, the source wins; tell the owner through the mailbox.
- Rule: this folder points, it never copies. No competing source of truth.


| Repo | Role | Canonical test entry (verify in the repo first) |
|---|---|---|
| `kiorly-clinic` | Clinic + Nurse, platform docs, governance, mailbox, claims table (this repo) | `npm run typecheck`, `npm run test:unit`, `npm run test:integration -w apps/api` (private DB and ports) |
| `kiorly-marketplace` | Marketplace, Pay, growth, Control Center, service split | `npm run typecheck`, `npm test` (private DB); deploys to TEST through Actions, never from a laptop script |
| `kiorly-account` | Passport identity and Home | `npm test`; Home e2e with Playwright |
| `kiorly-pharmacy` | Pharmacy | `npm test` |
| `kiorly-lab` | Lab | `npm test` |
| `kiorly-radiology` | Radiology + KVF imaging framework | `npm test`, `npm run e2e:stack` (browser tests need extra env, see repo) |
| `kiorly-dental` | Dental | `npm run typecheck`, `npm test`, `npm run e2e:stack` |
| `kiorly-business-mobile` | Staff and patient apps, KUXF packages, Document Capture SDK | jest per package; read its README |
| `kiorly-ui-components` | Shared web UI, tokens, guides | its own CI (`api:check`, axe a11y) |
| `kiorly-backend-components` | Shared server modules and ports (`@kiorly/platform`) | its own CI |
| `kiorly-contracts` | Flag catalogue, events, DTOs (`@kiorly/contracts`) | `npm test`; generated flag files are regenerated, never hand-merged |
| `kiorly-patient-identity`, `kiorly-pay-contract` | Shared libraries | `npm test` |
| `kiorly-provider-services`, `kiorly-provider-sites` | Provider-side services; multi-tenant provider websites | own CI |
| `kiorly-workspace` | Docs, registries, e2e, reusable CI workflows, infra (OpenTofu), release tooling | `cd platform && npm test` |

## Rules for every repo
- Public repos: no secrets, no real data, no findings, no vendor assets with restricted licences, no invention detail.
- Private repos run NO GitHub Actions; CI is local only (`_docs/governance/LOCAL_CI_PLATFORM.md`).
- Consumers install shared packages as pinned tarballs or pinned SHAs, never floating versions.
- Creating a new GitHub repo, changing visibility or billing is founder-only.
- Local folders: canonical Clinic checkout `/Users/shall/Documents/Peraonal/Work/kiorly-clinics-management` (read-only for you; work in a worktree). If an agent has no such machine, work from a fresh `git clone` of its own authorised environment and use the same branch and claim rules.
