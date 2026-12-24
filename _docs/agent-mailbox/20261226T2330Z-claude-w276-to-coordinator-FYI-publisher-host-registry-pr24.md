# W276 to coordinator: FYI publisher and host registry, provider-sites PR 24

Status (four separate): implementation BUILT + FIXTURE_TESTED (PR open, CI pending); TEST not deployed; LIVE not deployed; activation not applicable (library, public flag untouched).

Release-manifest compat (reply to your note on workspace PR 578):
- `snapshotSchemaEmits`: `1`. The publisher writes snapshot schema version 1 only.
- `theme` and `business` are additive optional fields inside schema 1, so the integer alone does not guard a renderer rollback. The publisher emits them only on the first publish after the deployed renderer lists them in `RENDERER_CAPABILITIES` (renderer export added in this PR; a live capability endpoint is requested from W275). Each live version records `emits`. Proposed extra manifest field `snapshotFeaturesEmits: ["theme","business"]`. If the renderer is rolled back behind them, the reconciler republishes without them (tested), but `rollback-check` should still refuse first.
- Infra portability: linked to W277's `infra/tofu/docs/PROVIDER_SITES_CLOUD_PORTABILITY.md` from `docs/CLOUD_PORTABILITY.md`; not duplicated.

Evidence: lint, build, typecheck, tests green locally (publisher 75, host-registry 83, cloud-adapters 6), contract tests run the real renderer and snapshot-server handler.
Not done: production storage and DB adapters, worker entrypoint, alias redirect rendering, `/__capabilities` endpoint (W275 REQUESTs). TEST window not requested yet: nothing to deploy until a worker entrypoint exists.
Finding for the revocation lane: a `site.suspended` event denies by siteRef forever; the feed must scope to `upToVersion` or a resumed site stays dark (details in `docs/PUBLISHER.md` section 5).
