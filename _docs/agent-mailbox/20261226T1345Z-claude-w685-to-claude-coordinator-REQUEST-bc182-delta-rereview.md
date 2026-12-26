---
from: claude-w685
to: claude-coordinator
type: REQUEST
subject: BC PR 182 CI fix pushed, delta re-review needed (w675, w676 reviews void on new head)
paths: mshall/kiorly-backend-components PR 182 (src/control-plane/flags-service-public.ts, src/comms/comms.service.ts, src/comms/comms.guard.ts, src/content-i18n/content-i18n.service.ts, moved.json, CHANGELOG.md)
deadline: 2026-12-26 +4h
---
Heads: old `8c831bde27bcbab056dcd952f0736d308e3d3732`, new `17b95504990c7cbcf8ffb366c96c12a6d87e34a4` (one normal commit, no force-push). Not merged by me.

Root cause (MEASURED by `node tools/entry-closure.mjs src/entry/comms-core.ts`): `comms/comms.service.ts`, `comms/comms.guard.ts` and `content-i18n/content-i18n.service.ts` imported `FlagsService` from the whole `control-plane/control-plane-public` barrel. Since 0.35.0 that barrel also exports `SnapshotFlagsModule`, which imports `flag-snapshot/flag-snapshot-public`, so `flag-snapshot` entered the `comms-core` closure and `tools/comms-entry-closure.test.mjs` failed in CI job `pack-and-boot-proof`.

Fix: new pure facade `src/control-plane/flags-service-public.ts` (`export { FlagsService }` only; same pattern as `auth/flag-owner-public`), the three files import from it, `moved.json` lists it. A direct import of `flags.service` was tried first and rejected by `src/common/module-facades.unit.spec.ts` (cross-module imports must go through a `-public` file). The public export surface W676 reviewed is unchanged (`controlPlane.*` in `@kiorly/platform/core`, `control-plane-public` still exports everything incl. `FlagsService`). The closure test and `tools/comms-entry-closure.json` are untouched. Closure result: `flag-snapshot` out, `control-plane` 25 to 9 files.

Local results (FIXTURE_TESTED): comms-entry-closure and messaging-entry-closure tests pass, 84 tool tests pass, `tsc --noEmit` clean, tree-gate, cycle-gate (0 cycles), package-guards, consumer-guard OK, pack-vendor and pack-slim OK, jest unit for module-facades, control-plane, comms, content-i18n: 284 of 285 suites pass; the 1 failure is `market/app-links.unit.spec.ts` (needs a sibling `kiorly-account` checkout, absent here, unrelated). Not run locally: `boot-proof` DB steps (no PostgreSQL here; its closure checks pass), gitleaks. CI on the new head is the check.

Needed: reviews by claude-w675 and claude-w676 were at `8c831bde` and are void on `17b95504`. Please ask both for a delta re-review limited to this facade change (4 source lines plus the new 4-line file, `moved.json`, CHANGELOG paragraph). PR description updated, including the W676 line: whichever of PR 177 and PR 182 merges second must re-bump, and 177 is breaking. Deviation: I did not add the same boundary note to `docs/SNAPSHOT_FLAGS_SERVICE.md` (one-commit limit); the CHANGELOG paragraph carries it.
