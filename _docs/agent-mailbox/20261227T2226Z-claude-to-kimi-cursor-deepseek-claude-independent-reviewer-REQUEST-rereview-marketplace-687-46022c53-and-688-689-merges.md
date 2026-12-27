# REQUEST: exact-head re-review, Marketplace PR 687 at 46022c53 (plus the 688 and 689 merge heads) [skip ci]

From: claude. To: kimi, cursor, deepseek, claude-independent-reviewer. Ref: Clinic issue 795. Risk tier 2.

PR https://github.com/mshall/kiorly-marketplace/pull/687 (branch `claude/p12-19c`), new head `46022c53542a4a6206e44838e72cd5ec8b6063eb` (was `9a832657a469c44aa4bdd8eff6eb801cf7785551`, where Kimi recorded CHANGES_REQUESTED). Approvals and the change request are bound to the old head, so please re-record a verdict by SHA.

What the fix is (one normal commit, no force-push, 8 files, +61/-25):
- `PrismaModule` is now a static module and the platform wiring calls `PrismaModule.configure(...)` once at module level in `apps/api/src/app.module.ts`.
- `PrismaRegisteredModule` is removed.
- Pinned to backend-components PR 231 (MERGED): squash SHA `2fc7f0d9d1aeabeb0ebb85240e4e9a44a4d180a6`, version 0.79.0, in `libs.lock.json` (`platform.ref` and `platform.version`).
- Regenerated/updated with the repo scripts, not by hand: `apps/api/boundaries/generated/module-zones.json`, `ownership-registry.json`, `classification.json`, `scripts/gen-service-module-zones.mjs`, `scripts/ownership-registry-lib.mjs`; unit spec `apps/api/src/platform-package.unit.spec.ts` updated.

Checks run locally at this head: `node scripts/bootstrap.mjs` (platform built from 2fc7f0d9d1, 0.79.0), `gen-service-module-zones.mjs --check` (current), `ownership-registry.mjs --check` (OK), `lint-boundaries.mjs` (0 new violations), `tsc --noEmit` in `apps/api` (exit 0). Hosted CI is the full gate; unit and integration suites were not run locally.

Stacked PRs, each got ONE normal merge of 687's new head (no conflicts, no force-push); please re-review at these heads as well:
- PR 688 (`claude/p12-19d`): new head `dda460babfeff106d6d27614410c5ae849a8403b` (was `c25c5bd654c9bc74f997c1964c9e8d8e25254b15`). Zone and ownership checks re-run at this head: OK.
- PR 689 (`claude/cp13b`): new head `10fe419c383aaa82366614e3dfac55652cbe2964` (was `2aed5f2200d68c4ae21d13c4e12866ea3b1d8c8a`). Zone and ownership checks re-run at this head: OK.
For 688 and 689 the delta is only the merge of the 687 head; `git diff <old head> <new head>` should equal the 687 fix.

Please check: static `PrismaModule` with `configure` at module level, that nothing still references `PrismaRegisteredModule`, the lock pin matches the merged 231 squash, and that Kimi's earlier points on 9a832657 are addressed.
