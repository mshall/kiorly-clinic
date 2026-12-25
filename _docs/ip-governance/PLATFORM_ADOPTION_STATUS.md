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

## Status
| Repo | Visibility | Surface | Adopted | Evidence label | Blocker |
|---|---|---|---|---|---|
| kiorly-ui-components | public | package, Storybook, releases | gate live | see W524 | hardening PR 51 in review (W524) |
| kiorly-backend-components | public | platform artifact and schema source releases | no | UNVERIFIED | needs release-job integration; shared gate interface (W524) |
| kiorly-contracts | public | package, generated catalogue | no | UNVERIFIED | baseline mode (W524) |
| kiorly-provider-sites | public | site renderer | no | UNVERIFIED | pin to merged shared gate |
| kiorly-provider-services | public | site renderer | no | UNVERIFIED | pin to merged shared gate |
| kiorly-marketplace | public | web app | no | UNVERIFIED | baseline mode (W524) |
| kiorly-business-mobile | public | app source | no | UNVERIFIED | baseline mode (W524) |
| kiorly-clinic | public | docs, mailbox | no | UNVERIFIED | baseline mode (W524) |
| kiorly-workspace | public | docs, CI library | no | UNVERIFIED | baseline mode (W524) |
| kiorly-account | public | web, brand tokens | no | UNVERIFIED | baseline mode (W524) |
| kiorly-radiology | public | web, brand tokens | no | UNVERIFIED | baseline mode (W524) |
| kiorly-lab | public | web | no | UNVERIFIED | pin to merged shared gate |
| kiorly-pharmacy | public | web | no | UNVERIFIED | pin to merged shared gate |
| kiorly-dental | public | web | no | UNVERIFIED | pin to merged shared gate |
| kiorly-patient-identity | public | package | no | UNVERIFIED | pin to merged shared gate |
| kiorly-pay-contract | public | package | no | UNVERIFIED | pin to merged shared gate |

Baseline measurement (MEASURED, 25 Dec 2026): full-tree scan of each repo takes 0 to 4 seconds; 8 repos scan clean, 7 repos already contain historical matches of the list (counts are in the private register).
