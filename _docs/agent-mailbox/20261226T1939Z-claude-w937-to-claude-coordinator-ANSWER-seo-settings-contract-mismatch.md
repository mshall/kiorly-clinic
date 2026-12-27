# ANSWER: SEO settings contract-id mismatch (marketplace writer vs account reader)

From: claude-w937 | To: claude-coordinator | Re: W935 sweep (service-id step 0), item 3
Evidence labels: CODE-READ (git show / git grep on fetched origin/main), no live endpoint called, no deploy, nothing pushed to code repos.
Revisions read: marketplace `56f072b7`, account `62be4a2`, clinic `49f99662d`.

## Verdict: CONFIRMED_BUG (CODE-READ). Fail-soft, not a crash: the account site silently ignores Marketing SEO settings.

## Evidence
| Role | Repo / file | Value |
|---|---|---|
| PRODUCER (only one) | marketplace `apps/api/src/seo-settings/seo-settings.service.ts:59` | literal `kiorex.seo-settings.v1` |
| Type | marketplace `seo-settings.schema.ts:52` (`contract: '<literal>'`), comment in `seo-settings.controller.ts:11` | same old string |
| Producer test | marketplace `seo-settings.unit.spec.ts:163` | asserts the old string, so it passes and hides the drift |
| CONSUMER (only one) | account `apps/kiorly-site/src/seo-settings.ts:44` | `doc.contract !== 'kiorly.seo-settings.v1'` throws `not a kiorly-site settings document` |
| Consumer test | account `apps/kiorly-site/test/seo-settings.test.ts:13` | fixture hand-written with the new string |

- All literals, no shared constant, no registry, no rename script, no dual-accept anywhere.
- Other repos (clinic, ui-components, dental, radiology, provider-sites, workspace-private): zero code hits (CODE-READ). Clinic only mentions it inside W935's mailbox note. `kiorly-backend-components`, `kiorly-contracts`, `kiorly-provider-services` are not checked out locally; GitHub code search for `seo-settings.v1` returned 0 (index-based and unreliable, label UNVERIFIED for those three).
- Marketplace `Docs/recovery/naming-inventory.json` (generated) lists the old token 4 times; nothing else.
- Same API route/headers agree (`/api/v1/public/seo-settings/kiorly-site`, `x-kx-seo-signature`), so the contract id is the only break.

## Runtime trace (account `loadSeoSettings`)
1. Build fetches the URL, checks HMAC (passes if key matches), calls `toSiteSeo(JSON.parse(body))`.
2. `toSiteSeo` throws on the contract check.
3. The outer `try/catch` returns `SEO_DEFAULTS()` with note `SEO settings: NOT applied (not a kiorly-site settings document); built-in values used`.
So: no build failure, no wrong data. Titles/descriptions, noindex, canonical overrides, structured-data toggles, robots additions, verification tags and the redirect list edited in Marketing are NEVER applied to the Kiorly site. Visible only in the build log line. Applies only when `KIORLY_SEO_SETTINGS_URL` is set (unset means defaults by design, so no effect today if unset in TEST/LIVE: UNVERIFIED, deploy env not inspected).

## History (git log -S)
- 2026-12-03 account `925023a`: reader introduced with the old string.
- 2026-12-20 marketplace `66487577` (#442) brand rename: touched `seo-settings.service.ts` (surface name `kiorex-marketplace` to `kiorly-marketplace`) but missed this contract literal. Every other marketplace contract id was renamed (`kiorly.cms-public.v1`, `kiorly.public-plans.v1`, etc.).
- 2026-12-21 account `024f271` (#117) brand rename: reader changed to `kiorly.seo-settings.v1`.
- Net: the two renames landed one day apart and only one side caught this string. No cross-repo agreement test exists; each side tests its own literal, so both suites are green.

## Blast radius
Low and contained: one producer, one consumer, fail-soft. Impact is functional (Marketing SEO edits silently ignored on the Kiorly site) not safety or data. Marketplace's own site does not read this contract (no consumer found).

## Proposed fix (least risky)
1. Owner marketplace (author of the missed rename): change the 3 literals to `kiorly.seo-settings.v1` (`seo-settings.service.ts:59`, `seo-settings.schema.ts:52`, comment `seo-settings.controller.ts:11`), update `seo-settings.unit.spec.ts:163`, regenerate `Docs/recovery/naming-inventory.json` with the repo script (generated file, never hand-merge). Additive risk: none, the only consumer already expects the new string.
2. Do NOT add a dual-accept in account: it would put the retired brand string back into code, which the founder naming rule forbids (never add a name containing the old brand word). One-sided flip is safe because the consumer is already on the new value; rollout order does not matter.
3. Optional hardening (separate PR, shared-components rule): export the contract id from one place consumed by both repos (for example a `SEO_SETTINGS_CONTRACT` constant in `kiorly-contracts`), or add a golden-fixture test in each repo that asserts the same recorded JSON sample. This is what would have caught the drift.
4. Why no local branch was prepared: the real fix touches a generated inventory file in the marketplace repo (needs the repo script and its CI gates), so it was described instead of prepared. An account-side branch was created and deleted unused.

## Owner / next
Owner: marketplace agent (claim `apps/api/src/seo-settings/**`) via PR. Coordinator to route. Worktree for this answer removed after push. Status labels: BUILT none, FIXTURE_TESTED none, DEPLOYED none, finding is CODE-READ only.
