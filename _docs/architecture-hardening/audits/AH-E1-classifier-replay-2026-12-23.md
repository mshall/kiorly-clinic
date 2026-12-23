# AH-E1: impact classifier historical replay (Decision 12 Phase C data), 23 Dec 2026

Evidence: MEASURED by `tools/impact/replay` (kiorly-workspace PR #503, report-only) run once on 23 Dec 2026 through `gh api`, no checkout, no graph (so no transitive import lift). Counts and PR numbers only.

Method: last 30 merged PRs per repo (by merge time). File list from the PR files endpoint, renames expanded to both paths; truncated, empty, mode-only or API-error lists count as unknown (full). Classified with `tools/impact/rules/default-rules.json`. Real CI = latest check run per job name on the final head, plus up to 12 earlier heads of the same PR. A selective run is modelled by `tools/impact/replay/policy/default-policy.json` (Option E section 1.3: no-impact and low skip two-service, api-integration, integration, widget-e2e, Playwright and SEO jobs; medium skips only the full two-service suite; high and unknown skip nothing). MISSED = a job the policy would skip that failed on the final head or on an earlier head.

## Result

| repo | PRs | no-impact | low | medium | high | unknown | would run full | PRs with any skippable job | MISSED (final) | MISSED (earlier head) |
|---|---|---|---|---|---|---|---|---|---|---|
| kiorly-marketplace | 30 | 0 | 1 | 0 | 14 | 15 | 29 (96.7%) | 1 | 0 | 0 |
| kiorly-provider-services | 30 | 2 | 2 | 3 | 18 | 5 | 23 (76.7%) | 4 | 0 | 0 |

MISSED total: 0 PRs. Classification errors (API, truncated, empty): 0. PRs with no CI data: 0. PRs whose final head had a failed integration-class job: 0.

## kiorly-marketplace: PR numbers by class

- no-impact (0): none
- low (1): #463
- medium (0): none
- high (14): #466 #464 #461 #459 #460 #450 #453 #447 #446 #445 #443 #441 #440 #439
- unknown (15): #468 #465 #462 #458 #457 #456 #455 #454 #452 #451 #449 #448 #442 #444 #417
- PRs where a selective run would have skipped at least one job that really ran: #463(low, 6 jobs)
- earlier-head history capped at 12 heads: #465 #456 #442

## kiorly-provider-services: PR numbers by class

- no-impact (2): #51 #22
- low (2): #45 #30
- medium (3): #53 #49 #32
- high (18): #47 #46 #44 #43 #42 #40 #39 #38 #37 #35 #34 #33 #31 #29 #28 #27 #25 #23
- unknown (5): #50 #48 #41 #26 #24
- PRs where a selective run would have skipped at least one job that really ran: #51(no-impact, 2 jobs) #45(low, 2 jobs) #30(low, 2 jobs) #22(no-impact, 2 jobs)
- earlier-head history capped at 12 heads: none

## Reading (honest)
- MISSED is 0 in both repos, on final heads and on earlier heads. This is NOT proof the classifier is safe: only 5 of 60 PRs (1 marketplace, 4 provider) were classified low enough for the policy to skip anything, and no PR had a failed integration-class job on its final head. The test has almost no power on this sample.
- The sample is the separation programme (shared libs, ports, migrations): marketplace 29 of 30 and provider 23 of 30 PRs would run full. Expect a small saving on this mix, as AH-V3 predicted.
- Main cause of `unknown` (marketplace 15, provider 5): changed files with no rule in the default rules (fallback `UNKNOWN_FILE_OR_STATE`), not API or classifier errors (0 errors, 0 truncated lists). The default rules need explicit rules for the unmatched paths before any selective run is considered.
- No graph was used, so a leaf change imported by a high-risk file was not lifted; with a graph the low/medium counts can only fall, never rise.
- Limits: the skip policy is my reading of Option E section 1.3 (UNVERIFIED against the owners); a failed job is not separated into real regression vs flake; check-run names are matched by regex; earlier-head history is capped at 12 heads (3 marketplace PRs capped); one run, one day.

## Phase C status
This run does not meet Phase C (7 days AND 30 PRs per repo, seeded integration failures, zero unexplained misses). Open: seeded-failure replay, a rerun after the rules cover the unmatched paths, a graph-backed run, and daily accumulation. Tool: kiorly-workspace `tools/impact/replay` (report only).

## Rerun with repo rules (W34, 23 Dec 2026, MEASURED)
Rules: `tools/impact/rules/marketplace.json` and `provider.json` (kiorly-workspace PR #504, merged 364df6a9), same 60 PRs, same policy, no graph.

| repo | unknown before | unknown after | selective-eligible before | after | MISSED |
|---|---|---|---|---|---|
| marketplace | 15 of 30 | 1 of 30 (#457, mode-only or binary entries: fail-safe) | 1 (#463) | 0 | 0 |
| provider | 5 of 30 | 0 of 30 | 4 | 2 (#51, #22; no-impact) | 0 |

Selective-eligible fell from 5 to 2 on purpose: the default rule `unit-or-spec-test` = low would skip the integration job that runs a changed integration spec (#463 edits `passport-v3-g4.int.spec.ts`; #45 and #30 touch api test files). The repo rules class every non-unit file under `apps/api/test/` as high. Core change proposed for W24: make the default `unit-or-spec-test` rule exclude `*.int.spec.*` and `apps/api/test/`.
