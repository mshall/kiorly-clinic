# D-E platform CI adoption matrix, per repo (23 Dec 2026)

**Status:** CODE-READ matrix + small PRs. Docs only. Extends `D-E_PLATFORM_CI_GOVERNANCE_2026-12-23.md` section 5 (that table keeps the coverage view; this one is the adoption view the founder steer asked for).
**Rule:** each repo adopts a practice by its own small PR, pinned to its own SHA of the shared actions in kiorly-workspace; no coordinated release, no central build dependency. Marketplace (W68), provider-services (W69) and Control Center (W46) are listed but not touched here.
**Sources:** workflow files read at `main` about 13:50Z (CODE-READ; a few repos changed since: ui-components merged concurrency groups in PR 15), timeouts re-read live at 15:31Z with `audit.mjs` (MEASURED over 94 workflow files).
Legend: Y adopted, N not adopted, n/a not applicable, G gap with a proposal. "PR-only cancel" = `cancel-in-progress` true only for `pull_request`, main never cancelled (deploy-relevant); PR-only workflows may cancel always.

| Repo | Job timeouts | Concurrency, PR-only cancel | Change detection | Caches | Shards | Draft-PR logic | `ci-required` semantics | Action |
|---|---|---|---|---|---|---|---|---|
| account | Y | Y (`drift.yml` has no group) | Y (shared `changes`) | Y | N (one 8.4 min job is 93% of the run) | N | Y (shared `aggregate`) | none now; shard candidate after measurement |
| pharmacy | Y | Y (`drift.yml` no group) | Y | Y | N (8.3 min job, 94%) | N | Y | none now |
| lab | Y | Y (`drift.yml` no group) | Y | Y | N (7.6 min job, 90%) | N | Y | none now |
| radiology | Y (PR 62 merged) | Y | **N** | Y | N (single job) | N | **N (no `ci-required`)** | **G: aggregate and `changes` need coordinator OK (required-check change)** |
| dental | Y (PR 62 merged) | Y | **N** | Y | N (single job) | N | **N** | **G: same as radiology** |
| clinic | G one job (`deploy-aws` `changes`): **clinic PR 479 open** | Y (`CI test` and `PR synth and build` are PR-only, so cancelling always is correct) | Y (docs-only skip, fail-safe) | Y | Y (4 integration shards, weights file) | N | Y (`CI test` aggregate) | PR 479 |
| ui-components | Y | Y (PR 15, `visual`, `release`, `release-dry-run`) | N | not evident (local `setup` action not opened) | N | N | Y (inline) | proposal: `changes` job to skip visual on non-UI paths (needs owner, check semantics) |
| backend-components | Y | Y | Y | n/a (guard jobs run node scripts, no install) | N | N | Y | none |
| contracts | G one job (`publish`): **contracts PR 29 open** | Y for `ci`; `publish` gets a non-cancelling group in PR 29 | Y | Y | N | N | Y | PR 29 |
| migration-hub | Y | Y | Y | Y | N | N | Y | none |
| patient-identity | Y | Y | Y | Y | N | N | Y | none |
| business-mobile | Y | Y | Y | Y | N | N | Y | none |
| pay-contract | Y | Y | Y | n/a (no install) | N | N | Y | none |
| health-twin (private) | Y | Y | Y | Y | N | N | Y | none (W46 audit agrees) |
| workspace | Y (PR 526 merged) | Y (selftests cancel main runs too: harmless, they only test tools) | Y | N | N | N | aggregate action in use, check name is not `ci-required` | none; PR 526 closed the gaps |
| marketplace (W68) | G 7 jobs in `ci.yml` (`secrets`, `two-service`, `workspaces`, `security-edge`, `web-apps`, `playwright-hermetic`, `site-audit`) | Y for `ci`; `cross-browser`, `drift` no group | Y | Y | Y (10 api + 10 two-service) | N | Y (`two-service` not in aggregate yet) | W68 owns; not touched |
| provider-services (W69) | Y | Y; `gitleaks.yml` no group (reusable-workflow deadlock risk) | Y | not evident | N (one `integration` job, 95% of wall) | N | Y | W69 owns; not touched |
| shall-control-center (W46) | G 3 jobs (`ci`, `release`, `security`) | **N (0 of 3)** | N | N | N | N | N | W46 PR 6; not touched |

## Findings by practice
- **Timeouts:** after the merged PRs only 3 workflows keep a gap: marketplace `ci.yml` (W68), Clinic `deploy-aws.yml` (PR 479), contracts `publish.yml` (PR 29). Control Center was fixed separately.
- **Concurrency:** all repos with a CI run on PRs have a PR-only or PR-scoped group. Remaining unprotected: scheduled `drift.yml` in account, pharmacy, lab and Clinic (low value, plan-only), marketplace `cross-browser` and `drift` (W68), Control Center (W46).
- **Change detection:** missing in radiology, dental, ui-components (and Control Center). Radiology and dental are the clear gaps; adding it changes which jobs report on a PR, so it touches required-check semantics and waits for a coordinator OK, together with the missing `ci-required` aggregate. The shared `changes` and `aggregate` actions already exist (pinned SHAs `88d1e5c7`, `48179f42`), so each repo can adopt on its own pin.
- **Caches:** adopted wherever there is an install step. Marketplace and provider hit rates are measured elsewhere (DeepSeek velocity baseline: provider `libs` cache 37% to 40%, marketplace `platform` 72% to 74%); the other repos' hit rates are NOT MEASURED.
- **Shards:** only marketplace and Clinic shard. Account, pharmacy and lab have one 7 to 8 minute job that is over 90% of the run, which is the next sharding candidate; measure job internals first (Decision 12: benchmark before changing).
- **Draft-PR logic:** adopted nowhere. Skipping heavy suites for drafts must be built into the shared `aggregate` action (fail when a heavy job is skipped on a non-draft PR) and so changes required-check semantics: needs the coordinator's OK; value is high only for marketplace, provider and Clinic.
- **`ci-required`:** adopted in 15 of 18 repos; missing in radiology and dental (above), Control Center, and named differently in workspace. Semantics stay: skipped because unaffected passes, skipped because broken fails.
- **Pinning:** shared actions are pinned by full SHA in three generations across repos; nine `deploy-kx-test*.yml` files use `kx-test-release.yml@main` (mutable). Pin PRs (one per repo, TEST deploy path, sequenced by the coordinator) are in the governance doc follow-up list, item 2; not opened here because they touch deploy paths.

## PRs from this matrix (small, Kiorly repos only)
| repo | PR | change | state |
|---|---|---|---|
| kiorly-clinic | 479 | `timeout-minutes: 10` on `deploy-aws` `changes` job | open, checks pending |
| kiorly-contracts | 29 | `publish` timeout 15 and non-cancelling group | open, checks pending |
| kiorly-workspace | 528 | governance sections (tooling, report-only) | open, checks pending |
Held for a coordinator decision (required-check semantics): radiology and dental `ci-required` plus `changes`; draft-PR logic in the shared `aggregate` action; ui-components `changes`.
