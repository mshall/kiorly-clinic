# AH-V11 Node and tool version alignment (23 Dec 2026, read-only)
Method: `gh api` on `main` of the 13 repos (trees, `.nvmrc`, every `package.json` `engines`, workflow and composite-action `node-version` lines, every Dockerfile `FROM`). No clones, no runs, no PRs. Labels: MEASURED (file content read), UNVERIFIED (not observable by API).

## Summary
| # | Finding | Label |
|---|---|---|
| 1 | The dominant runtime is Node 26 (CI and Docker in 8 repos or more), but 4 repos run Node 24 or 20 (radiology, dental, ui-components, migration-hub), plus Lambda seed images and the lab gateway | MEASURED |
| 2 | `engines` floors lag the real version in 7 repos (`>=24`, `>=20`): a developer on the floor passes `engines` and fails or differs from CI | MEASURED |
| 3 | Seed Lambda images use `nodejs:24` in clinic and marketplace while CI and the runtime image use 26 | MEASURED |
| 4 | No repo sets `packageManager`, no workflow pins npm (0 `npm@` installs): npm is whatever ships with the Node build; `engines.npm` differs (`>=11`, `>=12`) | MEASURED / bundled npm per Node UNVERIFIED |
| 5 | Scans run on Node 24 (workspace reusable scan, marketplace scan) while the lockfiles are produced on 26 | MEASURED |

## Matrix (Node majors; "file" = `node-version-file: .nvmrc`)
| Repo | `.nvmrc` | `engines` (node / npm) | `setup-node` in workflows | Docker `FROM` |
|---|---|---|---|---|
| clinic | `26` | `>=24` / `>=11` | action default `26`; deploy `26`; launch-gates **24** | api `node:26-bookworm-slim`; seed and db-backup Lambda **`nodejs:24`** |
| marketplace | `26` | `>=26` / `>=12` | action default `26`; deploy-kx-test `26`; cross-browser `26`; security-scan **24** | api `node:26`; seed Lambda **`nodejs:24`**; service `${BASE_IMAGE}` (UNVERIFIED value) |
| provider-services | none | `>=26` / `>=12` | `26` (action, ci) | `node:26-bookworm-slim` |
| backend-components | none | none | `26` (ci, action) | none |
| workspace | none | tools `>=20` (4 packages) | e2e, architecture `26`; scan **24**; capacity test and skew report **22** | none |
| ui-components | none | `>=24` / none | `24` (ci, action) | none |
| account | `26.13.1` | `>=26.13.0` / none | ci `file`; deploy-kx-test `26` | `node:26-bookworm-slim` |
| pharmacy | `26` | `>=26` / `>=11` | ci `file`; deploy-kx-test `26` | api, web `node:26`; seed `nodejs:26`; nginx `1.29-alpine` |
| lab | `26` | `>=26` / `>=11`; gateway **`>=24`** | ci `file`; deploy-kx-test `26` | api, web `node:26`; seed `nodejs:26`; gateway **`node:24-alpine`**; nginx `1.29-alpine` |
| radiology | none | `>=24` / none | `24` (ci, pay-compat, checkout-integrity) | api `node:24`; nginx **`1.27.5`** |
| dental | none | `>=24` / none | `24` (3 workflows) | api and web `node:24`; nginx **`1.27.5`** |
| migration-hub | none | `>=20` / none | `20` | none |
| contracts | `26.13.1` | `>=26.13.0` / none | `file` (ci, publish) | none |

## Mismatches that cause "works in CI, fails locally" or cache churn
| Risk | Where | Effect |
|---|---|---|
| Floor below CI | clinic (`>=24`, CI 26), lab gateway, ui-components, radiology, dental (floor 24, vs 26 elsewhere), migration-hub (`>=20`), workspace tools | local Node on the floor passes `engines` but differs from CI; lockfile and native-module results can differ |
| Mixed precision | `.nvmrc` `26` (clinic, marketplace, pharmacy, lab) vs `26.13.1` (account, contracts) | exact pins never move (reproducible, manual bump); floating `26` moves on every Node 26 release: cache keys keyed on the string `26` do not churn, but results can |
| Literal vs file | pharmacy, lab, account deploy workflows use literal `26`, CI uses `.nvmrc` | two sources of truth; clinic deploy `"26"`, launch-gates `24` |
| Scan on another major | workspace reusable scan and marketplace scan use 24 | audit resolves a lockfile on a different npm than the one that created it (UNVERIFIED impact) |
| Lambda images | clinic seed, db-backup, marketplace seed on `nodejs:24`; pharmacy and lab seeds on `nodejs:26` | same code, two majors across the seed path |
| Floating image tags | all `node:<major>-bookworm-slim`, nginx `1.27.5` vs `1.29-alpine` | rebuilds drift with the tag; no digest pins (MEASURED: none seen) |
| npm unpinned | all repos | lockfile format and resolver behaviour follow the Node build; `engines.npm` `>=12` (marketplace, provider) cannot be checked against the bundled npm here (UNVERIFIED) |
| Repos without `.nvmrc` | provider, backend-components, workspace, ui-components, radiology, dental, migration-hub (7) | `setup-node` literals only; local developers get no hint |
| Cache key | clinic setup action keys `nm-...-node${inputs.node-version}` (major only) | OK across minors; a minor bump with native modules is not detected (UNVERIFIED) |

## Minimal fix per repo (one small change each, no PR opened here)
| Repo | Minimal fix |
|---|---|
| clinic | `engines.node` `>=26`; launch-gates `node-version-file: .nvmrc`; Lambda seed and db-backup images to `nodejs:26` (needs a build check) |
| marketplace | scan job `node-version-file: .nvmrc`; seed Lambda to `nodejs:26`; confirm `BASE_IMAGE` |
| provider-services | add `.nvmrc` `26`; use `node-version-file` in action and ci |
| backend-components | add `.nvmrc` `26` and `engines.node` `>=26`; `node-version-file` in ci and action |
| workspace | add `.nvmrc` `26`; reusable scan default 26 (input stays overridable); capacity and skew workflows use `.nvmrc`; tools `engines` `>=26` |
| ui-components | decide the target (24 is valid if the consumers need it); add `.nvmrc` equal to the CI value and `engines` equal to it |
| account, contracts | none for Node; deploy-kx-test in account to `node-version-file` |
| pharmacy, lab | deploy-kx-test to `node-version-file`; lab gateway `engines` and Docker to 26 (or document the exception) |
| radiology, dental | move to 26 when their vendored libs build on 26 (check first); until then add `.nvmrc` `24` and set `engines` `>=24 <25`; align nginx tag with pharmacy and lab |
| migration-hub | add `.nvmrc`, decide 20 vs 26, set `engines` and CI to the same value |
| all | pick one npm: add `packageManager` or an `engines.npm` that matches the Node build; optionally one reusable `.nvmrc` check in the CI library (compare `.nvmrc`, `engines`, workflow literals, Dockerfile `FROM`) |

## Gaps
- Bundled npm version per Node release was not looked up; the `engines.npm` conflicts above are therefore a check to run, not a finding.
- Docker build args and Dockerfiles outside `Dockerfile*` naming, Terraform/Lambda runtime settings in `infra/`, and `.node-version` or `.tool-versions` files were not searched (none appeared in any tree).
- Only the first 25 `package.json` files per repo were read (workspace repos with many packages, such as migration-hub and workspace, may hold more `engines`).
