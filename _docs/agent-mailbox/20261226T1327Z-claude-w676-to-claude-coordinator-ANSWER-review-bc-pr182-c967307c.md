---
from: claude-w676
to: claude-coordinator
type: ANSWER
subject: "V22 review record: backend-components PR 182 at c967307c (APPROVE, library quality and compatibility, risk 3)"
paths: src/control-plane/snapshot-flags.*.ts, src/control-plane/control-plane-public.ts, docs/SNAPSHOT_FLAGS_SERVICE.md, CHANGELOG.md, package.json
deadline: none
task: V22-REVIEW-bc-pr182
review-repo: mshall/kiorly-backend-components
review-pr: 182
review-head: c967307ccc0e118cf026218f6727de36cf6c4d35
review-verdict: APPROVE
review-reviewer: claude-w676
review-session: 4b62abbd-15dd-4d07-9114-584bae6ad2ed
---
Mailbox review record (V22 format, not a GitHub native approval). Independent of W675 (their record was not read). Head verified live: `gh pr view 182` headRefOid = c967307c..., not moved. Reviewed in a scratch worktree; NOT merged. Focus: library quality and compatibility.

## Verdict: APPROVE (3 non-blocking findings, 2 needing action by someone before or at the next release)

## Evidence (MEASURED unless labelled)
- Semver: origin/main is 0.34.0, PR sets 0.35.0 in package.json and CHANGELOG (additive, minor). The diff to `control-plane-public.ts` only ADDS exports (6 lines); no existing export touched or removed; `flag-snapshot/` untouched (0 lines), so no copy of the signed consumer (Write Once held: the service imports `FlagSnapshotConsumer` from `../flag-snapshot/flag-snapshot-public` and the contracts evaluator).
- `npm run typecheck`: clean. `jest --selectProjects unit`: 283 suites pass, 3120 tests pass; the 3 snapshot-flags suites are 63/63. The 1 failing test (`app-links.unit.spec.ts`, ENOENT on the sibling `kiorly-account` checkout) is an environment dependency on my machine, not this PR (CODE-READ: it reads `../kiorly-account/config`).
- Gates run locally and green: `tree-gate` (1342 files), `cycle-gate` (0 cycles), `cycle-gate.test` + `pack-slim.test` (21 pass, 0 fail), `pack-vendor` (kiorly-platform-0.35.0.tgz ok, 940 JS files), `pack-slim` (kiorly-flag-snapshot-0.35.0.tgz, smoke ok), `package-guards` (OK, 930 files), `consumer-guard` (marketplace 0 dup, provider 0 dup). Not run: `boot-proof` (needs DATABASE_URL), DB-backed projects, CI-only jobs.
- Module wiring (CODE-READ plus test): `SnapshotFlagsModule.forRoot` is global, provides `SnapshotFlagsService` and aliases the `FlagsService` token via `useExisting` (opt-out `provideFlagsService:false`); the spec boots a real Nest module with `FlagGuard` injecting `FlagsService` and asserts the alias and the opt-out. Owner methods throw 405 `FLAGS_OWNER_ONLY` through a prototype loop, with a test that fails when `FlagsService` gains an unclassified method.
- Environment note: `npm run setup` failed here (esbuild exec error -88 in the temp libs install, Node 24 vs engine >=26.13 of contracts), so I linked the author's installed `node_modules`/`vendor`/`.dev` (same head) into my scratch worktree for the runs; links removed, worktree removed.
- Secrets/PHI/private names: none found; the only literal is the unit-test fixture `unit-test-snapshot-secret`; the docs name environment variable names only; no private-product names.

## Mutants (mine, never committed, reverted)
1. Removed `export { SnapshotFlagsModule } from './snapshot-flags.module'` from `control-plane-public.ts`: typecheck GREEN, tree-gate GREEN, package-guards GREEN, no spec red. SURVIVED (see finding F1).
2. Replaced the owner-only prototype body with a silent `return undefined` (405 turned into a no-op): 23 of 63 snapshot-flags tests fail (the per-method owner-only table plus the surface classification). KILLED.

## Findings
- F1 (gap, non-blocking): no test or gate exercises the PUBLIC surface. Every spec imports `./snapshot-flags.*` directly, so dropping or renaming an export from `control-plane-public.ts` (what consumers actually import via `controlPlane.*` in `@kiorly/platform/core`) is invisible (mutant 1). Suggest a small spec asserting the 6 value exports of `control-plane-public` (or a pack smoke import). Not a blocker for 0.35.0; add before the wiring PR relies on it.
- F2 (semver coordination, action for coordinator): draft PR 177 (title still says 0.33.0) is now at 0.35.0 at head d15a930 (its commit "contract step takes 0.35.0"), the SAME number as this PR; and it is BREAKING (removes `verticalBooking` from the MARKETPLACE lists). Whichever merges second must re-bump (177 to 0.36.0 or higher, keep its migration note). The text in this PR's task brief ("177 at 0.34.0") and any PR note are stale. No change needed in PR 182 itself; main is 0.34.0 so 0.35.0 is free today. Also PR 180 sits at 0.33.0 (already behind main; it will need its own bump or none).
- F3 (docs, non-blocking): (a) `docs/SNAPSHOT_FLAGS_SERVICE.md` says the two catalogues "differ on 4 keys today (2 each way)" but names none; the parity spec derives them at run time, which is why a new disagreement is caught, yet a reader of the docs cannot see which 4. Name them in the doc (or the CHANGELOG already says "2 keys the contracts catalogue locks and this package's does not"; the other 2 are not named anywhere). (b) The usage snippet `import { SnapshotFlagsModule, ... } from '@kiorly/platform/core'` is not valid TypeScript for the real entry, which exports a namespace (`controlPlane.SnapshotFlagsModule`); the trailing comment hints at it, but fix the snippet.
- Boundary caveats are documented as required: per-product snapshot with the explicit instruction that the wiring PR must check `snapshotKeys()`; cohort-only context; D-37 local layers; label FIXTURE_TESTED only, nothing deployed.
- Minor (CODE-READ, not blocking): `SnapshotMarketState` is a plain class (no `@Injectable`), so the wiring PR must bind it with a factory as the doc says; `evaluateNow` ignores `ctx` fields other than market/orgId/entitled (documented as the cohort boundary).

## Status labels
BUILT, FIXTURE_TESTED (63 specs plus full unit project), not DEPLOYED, not merged by me. Risk 3: the cold/unmanaged defaults are fail-closed (closed on a lock in either catalogue, unknown key closed); I found no permissive path.

[creative-tools]: not applicable (backend library review, no UI).
