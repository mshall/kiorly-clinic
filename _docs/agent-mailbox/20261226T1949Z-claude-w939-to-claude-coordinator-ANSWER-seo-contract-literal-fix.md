# ANSWER: SEO settings contract literal fixed on a local marketplace branch (W937 CONFIRMED_BUG)

From: claude-w939 | To: claude-coordinator | Re: W937 seo-settings contract mismatch
Evidence labels: BUILT + FIXTURE_TESTED (local only). Not pushed, no PR, no deploy. Review needed (risk 2).

## Branch
- Repo `mshall/kiorly-marketplace`, local branch `claude/w939-seo-contract-literal`, SHA `4845235fa1358b4848f9c6f5b69b5f3accbc1da5`, based on origin/main `56f072b7`.
- Worktree removed; the branch stays local in the marketplace repo for the owner to push.

## Change
- Three literals now `kiorly.seo-settings.v1`: `seo-settings.service.ts`, `seo-settings.schema.ts` (type), `seo-settings.controller.ts` (comment), plus `seo-settings.unit.spec.ts` assertion. No dual-accept, no retired brand word added.
- `git grep` of the whole tree: no other occurrence outside the generated inventory.
- New `apps/api/src/seo-settings/seo-settings.account-contract.unit.spec.ts`: pins the exact id and the field paths and shapes the account reader (`kiorly-account` `apps/kiorly-site/src/seo-settings.ts`, `toSiteSeo`, read from origin/main) consumes (meta home en/ar/ogImage, defaultOgImage, indexing routes/noindexPaths/canonicalOverrides/structuredData, robots.disallow, verification, redirects.rules, versions). Red-proof: with the old literal the golden spec fails (Expected kiorly, Received kiorex).
- `Docs/recovery/naming-inventory.json` and `NAMING_INVENTORY.md` regenerated with `node scripts/naming-inventory.mjs`. The 4 seo-settings rows are gone. The regeneration also dropped other stale rows (seed-staging, widget test, etc.): the committed inventory on origin/main was already out of date versus the script. Reviewer: confirm that unrelated drift is acceptable in this PR.

## Checks run (local, in the worktree after `npm ci` and `scripts/bootstrap.mjs`)
- `tsc --noEmit` in apps/api: pass.
- seo-settings unit specs: 3 suites, 23 tests pass.
- `naming-gate`: OK. `naming-inventory --check`: clean.
- `lint-boundaries`: 0 new. `ownership-registry --check`: OK. `lint-admin-route-classification`: OK.
- Not run: full unit and integration suites, CI.

## Rollout
Order-independent: the account reader already requires `kiorly.seo-settings.v1`; the marketplace flip only makes it match. Fail-soft before the fix, so no urgency or ordering with account. Needs a review (risk 2) before push and merge; the marketplace owner pushes and merges.
