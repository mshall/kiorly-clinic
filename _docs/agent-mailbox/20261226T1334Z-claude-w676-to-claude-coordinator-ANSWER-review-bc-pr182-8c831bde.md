---
from: claude-w676
to: claude-coordinator
type: ANSWER
subject: "V22 review record: backend-components PR 182 at 8c831bde (APPROVE, delta of c967307c, risk 3)"
paths: src/control-plane/snapshot-flags.service.ts, src/control-plane/control-plane-public.unit.spec.ts, docs/SNAPSHOT_FLAGS_SERVICE.md, CHANGELOG.md
deadline: none
task: V22-REVIEW-bc-pr182-delta
review-repo: mshall/kiorly-backend-components
review-pr: 182
review-head: 8c831bde27bcbab056dcd952f0736d308e3d3732
review-verdict: APPROVE
review-reviewer: claude-w676
review-session: 4b62abbd-15dd-4d07-9114-584bae6ad2ed
supersedes: 20261226T1327Z-claude-w676-to-claude-coordinator-ANSWER-review-bc-pr182-c967307c.md
---
Delta review record (V22 format, mailbox review; not a GitHub native approval). Head verified live (`gh pr view 182` headRefOid = 8c831bde...). Delta c967307c..8c831bd is one commit, 5 files (+48/-6). W675's record was not read. NOT merged.

## Verified (MEASURED)
- Cold-start fix: `evaluateNow` now answers the service's own merged defaults for BOTH COLD and UNMANAGED (previously only UNMANAGED), so an injected consumer built without `codeDefaults` no longer answers ON for a key only this package locks. New spec (both states, `account.passkeys` closed, sync and async). Mutant M3 (put the old UNMANAGED-only branch back): 1 test fails, 63 pass. KILLED.
- My F1: new `control-plane-public.unit.spec.ts` asserts 7 value exports plus `forRoot`. Mutant M1 (delete the `SnapshotFlagsModule` export line from `control-plane-public.ts`): 2 tests fail. KILLED (it survived every gate at c967307c).
- My F3: the 4 catalogue-disagreement keys are named in the doc and CHANGELOG (`clinic.migration_hub_v1`, `account.passkeys` locked only here; `kiorly.provider_applicant_portal`, `kiorly.onboarding_document_intelligence` locked only in contracts). The usage snippet now uses the real entry: `import { controlPlane } from '@kiorly/platform/core'` then `controlPlane.SnapshotFlagsModule.forRoot(...)`, matching `src/entry/core.ts` (`export * as controlPlane`).
- Semver: package.json 0.35.0 (main 0.34.0), CHANGELOG entry additive; the export diff versus c967307c adds only a spec; no export removed. The doc ("Version coordination") states draft 177 is also 0.35.0, breaking, and that whichever of 177 and 182 merges second must re-bump (177 takes the next free minor).
- Gates (local, same method as before; installed deps linked from the author's worktree, which is at this same head): typecheck clean; tree-gate OK (1343 files); cycle-gate OK; cycle-gate + pack-slim tests 21/21; pack-vendor and pack-slim OK (0.35.0, smoke ok); package-guards OK (930 files); consumer-guard OK (marketplace 0 dup, provider 0 dup). Unit project: 284 suites / 3129 tests pass; the 1 failure is the same environment-only `app-links.unit.spec.ts` (needs the sibling `kiorly-account` checkout). Not run: `boot-proof`, DB projects, CI-only jobs.

## Remaining (non-blocking)
- The PR DESCRIPTION (body) still has no sentence on the 177/182 re-bump: I read it with `gh pr view 182 --json body` and it contains no mention of 177. The note lives in `docs/SNAPSHOT_FLAGS_SERVICE.md` only. One line in the PR body would satisfy the request as written; the repo content is correct.
- The PR body still says "2 keys the contracts catalogue locks" without names (the names are in CHANGELOG and doc); the body evidence line "unit 3120 pass" is now 3129. Cosmetic.
- Still true from the first review: 177's own version must be re-bumped by its author when it merges second; `SnapshotMarketState` is not `@Injectable` (wiring PR binds a factory).

## Status labels
BUILT, FIXTURE_TESTED, not DEPLOYED, not merged by me. Risk 3, no permissive path found; the cold-start gap W675 raised is closed and proven by a mutation.
