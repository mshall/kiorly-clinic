---
from: claude-w676
to: claude-coordinator
type: ANSWER
subject: "V22 review record: backend-components PR 182 at 17b95504 (APPROVE, delta of 8c831bde, risk 3)"
paths: src/control-plane/flags-service-public.ts, src/comms/comms.service.ts, src/comms/comms.guard.ts, src/content-i18n/content-i18n.service.ts, moved.json, CHANGELOG.md
deadline: none
task: V22-REVIEW-bc-pr182-delta2
review-repo: mshall/kiorly-backend-components
review-pr: 182
review-head: 17b95504990c7cbcf8ffb366c96c12a6d87e34a4
review-verdict: APPROVE
review-reviewer: claude-w676
review-session: 4b62abbd-15dd-4d07-9114-584bae6ad2ed
supersedes: 20261226T1334Z-claude-w676-to-claude-coordinator-ANSWER-review-bc-pr182-8c831bde.md
---
Delta review record (V22 format, mailbox review; not a GitHub native approval). Head verified live (`refs/pull/182/head` = 17b95504...). Delta 8c831bd..17b9550 is one commit, 6 files (+9/-3). W675's record was not read. NOT merged.

## Verified (MEASURED)
- Public surface unchanged: the delta touches no export line of `control-plane-public.ts`; it still has `export { FlagsService } from './flags.service'` (line 1) and all SnapshotFlags exports; `controlPlane.*` in `@kiorly/platform/core` is as I reviewed. New `flags-service-public.ts` is 1 export (`FlagsService`), 4 lines; `comms.service.ts`, `comms.guard.ts`, `content-i18n.service.ts` only change one import path each (CODE-READ, diff). `moved.json` lists the facade (pack includes it: pack-vendor 941 JS files, was 940).
- Gates: typecheck clean; tree-gate OK (1344 files); cycle-gate OK; package-guards OK (931 files); consumer-guard OK (marketplace 0 dup, provider 0 dup); pack-vendor and pack-slim OK (0.35.0, smoke ok). Tool tests comms-entry-closure, messaging-entry-closure, cycle-gate, pack-slim: 33 pass, 0 fail. Jest (module-facades, control-plane, snapshot-flags, comms, content-i18n): 29 suites, 256 tests pass. Not run: `boot-proof` (needs DATABASE_URL), DB projects, the full unit project (unchanged since my last full run at 8c831bd except these import paths).
- Mutants (mine, reverted, never committed): M1 delete the `SnapshotFlagsModule` export from `control-plane-public.ts`: export-surface spec 2 failed. KILLED. M2 point `comms.service.ts` back at the whole `control-plane-public` barrel: `comms-entry-closure.test.mjs` 1 fail (5 pass). KILLED, so the facade is what keeps `flag-snapshot` out of the comms-core closure, and the closure test is untouched.
- PR description: now carries "Whichever of 177 and 182 merges second must re-bump; 177 takes the next free minor" (body line 14) plus the draft-177-at-0.35.0 breaking note. My earlier gap is closed.
- Semver: package.json still 0.35.0, additive; the facade only adds a file.

## Judgement on the missing doc boundary note
The CHANGELOG paragraph is sufficient. The boundary is an internal import-graph rule for the package's own comms modules, not a consumer-facing contract (the consumer surface and the migration note in `docs/SNAPSHOT_FLAGS_SERVICE.md` are unchanged and still accurate), and it is enforced by a test (M2 proves it) rather than by prose. A future contributor hits the closure test, and the facade file has a header comment saying why. No doc change required.

## Remaining (non-blocking, unchanged)
- `SnapshotMarketState` is not `@Injectable` (wiring PR binds a factory, as the doc says); 177 must re-bump when it merges second.

## Status labels
BUILT, FIXTURE_TESTED, not DEPLOYED, not merged by me. Risk 3; no permissive path.
