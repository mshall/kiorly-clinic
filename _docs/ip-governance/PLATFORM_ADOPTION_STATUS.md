# IP exposure gate: platform-wide adoption status

Neutral status table (repo names and states only; no terms, no findings). Owner: W525 (adoption), W524 (the shared gate in `kiorly-ui-components`). Decision: `D-KRIP-ACTION-1` section 4. Details of findings stay in private storage.

## Scope
- In scope: Kiorly repos that are PUBLIC and run GitHub Actions. Out: private repos (Actions disabled, local CI only), personal and legacy repos with no Kiorly content, `kiorly-aesthetics`.
- Reuse only: the composite action and script of `kiorly-ui-components` pinned by merged SHA. No copy of the scanner, no second scanner.

## Adoption path (design)
1. Thin per-repo workflow `ip-exposure.yml`: trigger `push` to the default branch and `workflow_dispatch`; read-only permissions; one job; `uses` the shared composite action by SHA; denylist from the repo secret `KIORLY_IP_DENYLIST`; `require: true` (a missing or empty secret fails closed).
2. Pull requests: no secret and no scan (the shared gate's trust model: a pass or fail on untrusted code would be an oracle for the list). No `pull_request_target`. Agents run the gate locally before a merge with the private file (`KIORLY_IP_DENYLIST_FILE`). So PR CI time and the required checks are unchanged (no `ci-required` edit).
3. Publication paths (packages, release assets, images, docs sites, source maps, screenshots): the release or publish job runs the same action with `require: true` over the tracked tree, the build output (`dirs`), the packed tarball (`tarballs`) and release notes or SBOM files (`file`) before anything is published.
4. Repos whose existing content already matches the list (historical, founder-known) need a sanitized baseline (tolerated entries that may only shrink) before `require: true` can be enabled on push; a request for that mode is with W524. Removing existing mentions is a founder decision and not part of this work.
5. Per repo: one small PR (title without the skip token), exact-head green `ci-required`, squash with `--match-head-commit`. Evidence per repo: workflow run id and conclusion, negative canary (synthetic denylist, synthetic match) shown red, missing-secret run shown failing closed, sanitized logs, measured overhead.

## Status (26 Dec 2026, MEASURED from trusted runs)
Gate pin: shared action `kiorly-ui-components` merge `fd63191` (baseline mode and trimmed key; clean repos still on `347e7b6`). Runs are push to the default branch plus dispatch, one job of 15 to 110 s, never on pull requests (no PR CI change).

| Repo | Visibility | Surface | Adopted | Evidence label | Blocker |
|---|---|---|---|---|---|
| kiorly-ui-components | public | package, Storybook, releases | yes (W524) | MERGED | none |
| kiorly-provider-sites | public | site renderer | yes | MEASURED (run green) | none |
| kiorly-provider-services | public | site renderer | yes | MEASURED | none |
| kiorly-lab | public | web | yes | MEASURED | none |
| kiorly-pharmacy | public | web | yes | MEASURED | none |
| kiorly-dental | public | web | yes | MEASURED | none |
| kiorly-patient-identity | public | package | yes | MEASURED | none |
| kiorly-pay-contract | public | package | yes | MEASURED | none |
| kiorly-contracts | public | package, release, generated catalogue | yes, plus tarball and SBOM scan in publish and release (dry run green) | MEASURED | baseline tolerates historical matches |
| kiorly-backend-components | public | platform artifact, schema source | yes, plus tarball scan in both release jobs | MEASURED (main run, schema-source dry run clean); platform dry run stopped earlier at the existing artifact inspection (3 new SQL files refused, not the IP gate), so that release step is FIXTURE_TESTED only | baseline tolerates historical matches |
| kiorly-business-mobile | public | app source | yes (baseline) | MEASURED | baseline tolerates historical matches |
| kiorly-account | public | web, brand tokens | yes (baseline) | MEASURED | baseline tolerates historical matches |
| kiorly-radiology | public | web, brand tokens | yes (baseline) | MEASURED | baseline tolerates historical matches |
| kiorly-clinic | public | docs, mailbox | yes (baseline, dispatch run green) | MEASURED | baseline; docs pushed with the skip token do not trigger the push run |
| kiorly-marketplace | public | web app | yes (baseline, PR 571) | MEASURED | baseline tolerates historical matches |
| kiorly-workspace | public | docs, CI library | PR 621 open | BUILT | repo `fitness` check red on main from an unrelated architecture ratchet (new cross-module imports in Clinic code); not mine to red-merge |

Baselines: committed `.github/ip-exposure-baseline*.json` hold HMAC keys and counts only, are valid only for the current denylist version, and may only shrink. Removing the historical mentions (generated flag catalogue, brand token CSS copies, old docs) remains a founder decision. A new or grown match fails the trusted run.
