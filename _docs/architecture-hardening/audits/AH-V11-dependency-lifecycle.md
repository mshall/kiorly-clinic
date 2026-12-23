# AH-V11: Dependency lifecycle (Addendum 01 section V11, read-only)
Date 2026-12-23. Read-only audit by `gh api` (trees, file contents, compare, run metadata); no clones, no scans run, no code sent anywhere. Complements AH-V11a (repo health, vendored tgz sizes); not repeated here.
Evidence labels: MEASURED (API result), CODE-READ (file content), UNVERIFIED. Repos: all 13 requested, `main` at audit time.

## Summary (read this first)
| # | Finding | Label |
|---|---|---|
| 1 | No dependency update automation anywhere: no `dependabot.yml`, no Renovate config in any of the 13 repos | MEASURED (trees, 0 matches) |
| 2 | Dependabot alerts are off (`vulnerability-alerts` returns 404) and Dependabot security updates are `disabled` on all 5 repos queried (clinic, marketplace, backend-components, contracts, ui-components) | MEASURED |
| 3 | Shared libs are pinned by commit in `libs.lock.json` (3 repos) or by committed `.tgz` (7 repos); every pin is behind its source repo main | MEASURED (compare API) |
| 4 | Known-vulnerability gate: weekly `npm audit --audit-level=high` job was `success` in 7 of 7 repos on the 21 Dec scheduled run; counts below high are not published anywhere | CODE-READ (job conclusion only) |
| 5 | The weekly scan workflow is red overall in 7 of 7 repos (gitleaks fails in all 7, semgrep in 3); that is outside this audit, but it means nobody reads the weekly result | MEASURED |
| 6 | Security-sensitive: none of the above gives exploit detail. Summary line only: high/critical npm advisories on the root lockfiles were not observed on 21 Dec; coverage is partial (see Gaps) | CODE-READ |

## 1. Update automation inventory (MEASURED, recursive tree per repo)
| Repo | dependabot / renovate | Lockfile(s) | `.nvmrc` | Security-scan caller | Actions SHA-pinned (of remote `uses:`) |
|---|---|---|---|---|---|
| clinic | none | root + `infra/` | 26 | yes (weekly) | 2 of 45 |
| marketplace | none | root + `apps/mobile` | yes | yes | 54 of 83 |
| provider-services | none | root | none | no | 3 of 22 |
| backend-components | none | root | none | no | 4 of 17 |
| workspace | none | root, `e2e`, `_docs/decks`, `_docs/pdf` | none | yes (owns reusable) | not counted |
| ui-components | none | root | none | no | 17 of 17 |
| account | none | root | 26.13.1 | no | 2 of 42 |
| pharmacy | none | root | yes | yes | 3 of 35 |
| lab | none | root | yes | yes | 3 of 35 |
| radiology | none | root | none | yes | not counted |
| dental | none | root | none | yes | not counted |
| migration-hub | none | root (22 `package.json`) | none | no | not counted |
| contracts | none | root | 26.13.1 | no | not counted |
SHA-pin counts are CODE-READ greps of `uses:` lines under `.github/` (approximate: includes remote reusable workflows). Marketplace and ui-components already pin by SHA; clinic, account, pharmacy, lab mostly use tags (`@v7`, `@v4`).

## 2. Lockfile and pin policy (CODE-READ)
| Topic | Observation | Risk |
|---|---|---|
| CI install | `npm ci` in clinic, marketplace, pharmacy, lab, account CI and deploy workflows | OK |
| Lockfile coverage | Every repo has a root `package-lock.json`; nested lockfiles exist (clinic `infra/`, marketplace `apps/mobile`, workspace x3) | nested ones are not covered by the weekly audit (it audits the root lockfile only) |
| Shared libs, three mechanisms | (a) `libs.lock.json` pin by commit (marketplace, provider-services, backend-components), (b) committed `vendor/*.tgz` referenced as `file:` (clinic, pharmacy, lab, radiology, dental, account, marketplace), (c) `@kiorly/platform` built at a pinned commit | no single mechanism; Dependabot cannot update (a) or (b) |
| Unlocked lib installs | `libs.lock.json` entries `pay-contract` and `patient-identity` use `npm install --no-package-lock` in both backend-components and provider-services; the two lib repos' own transitive deps are therefore resolved at build time, not from a lockfile | non reproducible lib builds |
| Node version | clinic `engines >=24` with `.nvmrc` 26; ui-components `>=24`; provider `>=26`; account/contracts `>=26.13.0`; migration-hub `>=20`; security-scan jobs run Node 24; some deploy jobs `setup-node@v4` with Node 26 | drift between repos and between CI and deploy |
| Overrides | marketplace root `package.json` has an `overrides` block (contents not reviewed) | UNVERIFIED |
| Action pinning | mixed: tags and SHAs (table above) | supply-chain risk, Dependabot `github-actions` handles SHA bumps |

## 3. Version skew of shared libs (MEASURED, compare API pin..main)
| Lib (source repo) | Pin in libs.lock (backend-components, provider-services, marketplace platform) | Latest main | Behind | Functional change since pin |
|---|---|---|---|---|
| platform (`backend-components`) | `4de0287` 22 Dec 14:12 (marketplace, provider-services) | `32d4cfe` 23 Dec 01:46, version 0.1.0 | 2 commits | none in lib code: 3 files, all CI (`ci.yml`, `prepare/action.yml`, a CI polarity test) |
| contracts | `c2a9663` v2.0.0 | `f9563e8` v2.0.1, 21 Dec | 4 commits, 13 files | yes (minor); clinic already uses 2.0.1 |
| pay-contract | `bdb1e23` v2.0.0 | `fd911a1`, 20 Dec | 1 commit, 1 file | small |
| patient-identity | `58615f2` v0.5.0, 12 Dec | `a806fea` v0.7.0, 20 Dec | 3 commits, 16 files | yes (0.5 to 0.7) |
| engines (`workspace` path `@engines`) | `f6afd86` v1.0.0 | workspace main `5c0dc1f` | 135 commits, 216 files overall, **0 files** under `platform/engines` or `platform/testkit` | none |
| ui-components | no pin found in the consumers read | `ce41eb1` v0.5.0, 0 tags | n/a | consumption path UNVERIFIED |

Per-repo consumption of the `.tgz` libs (CODE-READ from `package.json` `file:` refs):
| Repo | contracts | patient-identity | vertical-framework | Notes |
|---|---|---|---|---|
| clinic | 2.0.1 (latest) | 0.6.0 (1 behind) | 1.10.0 | `field-visit` from a workspace package |
| marketplace | 2.0.0 | 0.5.0 | n/a | erx-core 0.6.0; `platform` from libs.lock |
| account, pharmacy, lab, radiology, dental | 2.0.0 | 0.5.0 | pharmacy 1.4.0; dental 2.0.0; radiology workspace package | all behind contracts 2.0.1 and identity 0.7.0 |
| provider-services | `vendor/` built from libs.lock (2.0.0) | 0.5.0 | n/a | |
Skew result: 7 of 8 consumers of `contracts` and 7 of 7 of `patient-identity` pin an older version than main (MEASURED). Latest published `vertical-framework` version was not resolved (source repo is the radiology workspace package, UNVERIFIED).

## 4. Known-vulnerability counts (only from existing CI output)
| Source | Result | Label |
|---|---|---|
| Weekly `npm audit --audit-level=high` job, run of 21 Dec | `success` in clinic, marketplace, pharmacy, lab, radiology, dental, workspace (gate = no high/critical in the root lockfile) | CODE-READ (conclusion; the job does not print counts, no count claimed) |
| Dependabot alerts | disabled, so no alert count exists | MEASURED |
| Repos with no scan at all | account, ui-components, backend-components, provider-services, contracts, migration-hub (no caller of the reusable scan) | MEASURED (no `security-scan` workflow) |
| Not covered | nested lockfiles (clinic `infra`, marketplace `apps/mobile`, workspace x3), code inside vendored `.tgz` beyond what the lockfile lists | CODE-READ |
Numeric counts below `high` are UNVERIFIED (no run was triggered, per the brief).

## 5. Stale pins and tarballs (CODE-READ trees + `package.json` refs; "unreferenced" is by `package.json` only, scripts and Dockerfiles not grepped)
| Repo | Stale item | Count |
|---|---|---|
| marketplace | `kiorex-*` tgz (engines x12, patient-identity x4, contracts, pay-contract, erx-core) also against the one-brand rule (see W31) | 19 files by name (V11a counted 13) |
| marketplace | `kiorly-contracts-2.0.0.tgz` present twice (two paths) | 1 duplicate |
| radiology | `kiorly-vertical-framework` tgz, 14 distinct versions 1.4.0 to 2.0.0 (also two copies at repo root); `api` uses the workspace package (`*`) | 14, likely all unreferenced |
| dental | `vertical-framework` tgz: 7 older than the referenced 2.0.0 | 7 |
| workspace | `kiorex-engines` 0.13.3, 0.13.4, 0.14.0 | 3 |
| pharmacy / lab / radiology / dental | `commerce-kernel` tgz in 4 different versions (0.1.0, 0.1.1, 0.1.2, 0.1.3) | skew, not stale |
| all product repos | contracts 2.0.0 and identity 0.5.0 while main is 2.0.1 and 0.7.0 | see section 3 |

## 6. Recommended lowest-cost policy (GitHub Free, zero spend, no new services)
| Rule | Detail | Cost |
|---|---|---|
| P1 Automation | Dependabot version updates, free on public repos: one `.github/dependabot.yml` per repo with `github-actions` + `npm` (each lockfile directory), weekly, `open-pull-requests-limit: 3`, one grouped PR for `dev-dependencies`, minor+patch only; majors by hand | 0 |
| P2 Alerts | Enable Dependabot alerts (free, owner setting, no PR); security updates only after P1 runs clean | 0 |
| P3 No auto-merge | Update PRs run the normal required checks; a human or coordinator merges; no gate weakening | 0 |
| P4 Shared libs | Libs are pinned by one `ref` (commit) in `libs.lock.json` or a versioned tgz. Weekly report-only job compares each pin with source main and writes a table to the job summary and one rolling issue; bump by a small PR that includes the proof run | about 1 min/week of Actions |
| P5 Reproducibility | `npm ci` only; every lib repo built by `libs.mjs` commits its lockfile, so `--no-package-lock` goes away | 0 |
| P6 Action pinning | New or touched workflows pin third-party actions by SHA with the tag in a comment; Dependabot keeps them current | 0 |
| P7 Node | One value per repo: `.nvmrc` is the source; `engines` matches; CI and deploy use `node-version-file` | 0 |
| P8 Audit scope | Weekly audit loops over all lockfiles in the tree; add the 6 uncovered repos through the reusable caller | few min/week |
| P9 Stale rule | A vendored tgz not referenced by any `package.json`, lockfile, script or Dockerfile is removed with the proof grep in the PR (ties to V11a R1 and W31) | negative (saves clone time) |
| P10 Cadence | Weekly triage of the Dependabot PR list and the skew report by the coordinator; critical advisories same day | 0 |

## 7. Small adoption PRs (each independent, reversible, one repo)
| # | Repo | Change | Size | Gate |
|---|---|---|---|---|
| 1 | workspace | `dependabot.yml` template + `libs-skew-report.yml` (reusable, report-only, summary + rolling issue) | 2 files | actionlint, runs on dispatch |
| 2 to 5 | clinic, account, pharmacy, lab | `dependabot.yml` (actions + npm, grouped, weekly). Clinic includes `infra/`. Claim `.github/dependabot.yml` only | 1 file each | normal CI |
| 6 to 9 | marketplace (hold, no merge), provider-services, backend-components, ui-components | same file; marketplace needs coordinator merge | 1 file each | normal CI |
| 10 to 12 | radiology, dental, migration-hub, contracts | same file | 1 file each | normal CI |
| 13 | backend-components, provider-services | `libs.lock.json`: commit lockfiles in `pay-contract`/`patient-identity` repos, change install to `npm ci`; bump pins to contracts `f9563e8`, pay-contract `fd911a1`, patient-identity `a806fea` | 2 to 4 files each | build + bootstrap smoke |
| 14 | provider-services, marketplace | bump `platform` ref `4de0287` to `32d4cfe` (CI-only delta, low value; do with the next lib bump) | 1 file | provider main green first |
| 15 | account, pharmacy, lab, radiology, dental | move `contracts` and `patient-identity` tgz to 2.0.1 / 0.7.0 (one PR per repo, after a compatibility check against `kiorly-contracts` changelog) | 3 files | typecheck + unit |
| 16 | account, ui-components, backend-components, provider-services, contracts, migration-hub | add the 9-line security-scan caller (overlaps W22 reusable workflow) | 1 file each | scan dispatch |
| 17 | radiology, dental, marketplace, workspace | remove unreferenced tgz with proof grep (marketplace is W31, held) | deletes | clean install + build |
| 18 | clinic, ui-components, migration-hub | align `.nvmrc` and `engines` | 2 files each | CI |
Order: 1, then 2 to 12 in parallel (low risk, PR volume capped by `open-pull-requests-limit`), then 13 and 15 (need review of lib changes), 16 to 18 as time allows. PR 1 and 2 to 12 can start without any separation step.

## 8. Gaps and unverified
- Dependabot alerts were checked on 5 repos only; the other 8 are assumed identical (UNVERIFIED).
- `ui-components` consumers: no `package.json` or lockfile reference found in clinic, marketplace, account, pharmacy, provider (UNVERIFIED how it is consumed).
- Marketplace `overrides` content and per-workspace dependency versions of about 50 `package.json` files were not read.
- Scripts and Dockerfiles were not grepped for tgz references, so "stale" means "not in `package.json`".
- npm advisory counts below high, and counts for nested lockfiles, are not obtainable without running a scan (not done by design).
- Weekly scan reds (gitleaks, semgrep) are not analysed here; they need an owner (see V11a, security-scan reusable work W22).
