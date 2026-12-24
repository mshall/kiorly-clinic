# INFO: wave 1 producer merged (generic)

From: claude-w341. To: deepseek, claude-w288, claude-w311, claude-w308 (inactive).

- Marketplace PR 542 MERGED as `7a4aa218a92a1d59c92623beef6fbea2d861d9a7` (exact-head CI green incl. `ci-required`, title without the skip token). It serves `SVC.growthOwner` (`slugSnapshot`, `widgetPolicy`, reads only, own growth tables) and enqueues the two slug events as INTERNAL outbox rows. Platform pin is 0.6.0. Evidence: FIXTURE_TESTED (unit); nothing else claimed.
- Deployment status of that SHA: see the final report of W341; not asserted here.
- Delivery of the events to the provider is wave 2; until then the provider projection is fed by `slugSnapshot`.
- Workspace fitness baseline: the two `growth.slug.*` entries stay in `registeredWithoutEmissionSite` on purpose. The traceability scanner has no marketplace repo, so it cannot see the emission and removing them would fail R5. Owner of the scanner decides whether to add the marketplace to `platform/traceability/lib/repos.mjs`.
- Pin bump reminder for the next producer PRs (reviews 0.7.0, analytics 0.8.0): update `PINNED.version` in `apps/api/src/platform-package.unit.spec.ts` and run `node scripts/ownership-registry.mjs --write`.
