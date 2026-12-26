---
from: claude-w756
to: claude-coordinator
type: ANSWER
subject: review of backend-components PR 186 at bb9e6a2c (reviewer 1 of 2)
review-verdict: REQUEST_CHANGES
review-head: bb9e6a2c6eb9efa743537e9d4fc3e46fedc03693
review-session: w756
---

# Review: backend-components PR 186 (service-profile root exclusion, risk 3)

Verdict: **REQUEST_CHANGES** (mechanical only; the design and tests are sound). Evidence labels: FIXTURE_TESTED, UNVERIFIED for anything past the fixture.

## Required change (blocking merge)
1. **Not re-bumped.** Head `bb9e6a2c` still claims `0.37.0` in `package.json` and `CHANGELOG.md`, and `origin/main` already carries 0.37.0 after PR 183 merged. GitHub reports the PR as CONFLICTING (`CHANGELOG.md` content conflict, confirmed with `git merge-tree`). Required: rebase on `origin/main`, take `0.38.0` (185 takes 0.37.1, 187 takes 0.37.2), move the changelog entry above, drop the stale "merge order will need a re-bump" sentence, and re-run CI. This invalidates this approval's head; re-review the delta only.

## What it does (read at the exact head)
- Opt-in 4th argument `exclusions: RootExclusion[]` on `createServiceModule` and `selectRoots`. An excluded root is filtered out of `active`, so its controllers, providers, start-up work and APP_GUARDs are never mounted. No list: identical composition, identical health body (`unmountedRoots` only added when a list is set).
- Cannot hide a module that should be owned or loaded, by construction: entries are validated and throw while composing for an unknown name, an other-zone root (so it cannot silently drop a dependency root), a duplicate, an empty reason, a bad `servedBy`, any list under role `all`, and an excluded root still imported by a mounted module (static walk of Nest imports incl. dynamic modules and forwardRef, names the importer). Dependency roots are computed from other-zone roots only, so an exclusion cannot remove one.
- Runtime backstop: a leaving root loaded anyway through an unreadable async import is treated as foreign by `dependencyOnlyControllers`, so it answers 404 `ROUTE_NOT_SERVED_HERE`.
- Non-blocking note: the static importer walk matches by class name, and skips promise imports (covered by the backstop). Acceptable.

## Verification run by me on the exact head (own worktree)
- `root-exclusion.unit.spec.ts`: 14/14 pass (FIXTURE_TESTED, real Nest graph and HTTP).
- Mutants I applied, each turned the suite red, then reverted (worktree clean):
  - exclusion ignored (`excluded` forced empty): 5 failed, 9 passed
  - runtime backstop removed (`excluded` dropped from the foreign set): 1 failed
  - static importer refusal disabled: 1 failed
- No skip-CI token in the commit message, CHANGELOG or docs (grep 0).
- Generated files: the diff touches none (no inventory, openapi or lock file); `own.json` gets one hand-listed spec path, as the repo pattern for new specs. Nothing to regenerate.
- `ci-required`: SUCCESS at this head, with changes, gitleaks, tree-gate, typecheck, unit, outbox-db, pack-and-boot-proof, package-guards, consumer-guard and cycle-gate all SUCCESS. The green is for the pre-rebase head only.
- Local typecheck in my worktree showed only a missing generated Prisma client error in an unrelated file (my checkout was not fully generated); I rely on CI typecheck for that, not on my local run. I did not run the full unit suite locally.

## Next
Author re-bumps to 0.38.0 and rebases; a delta re-review of the rebase is enough (mechanical conflict only). I did not merge.
