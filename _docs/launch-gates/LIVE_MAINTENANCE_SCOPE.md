# Routine-LIVE maintenance scope (W599, 26 Dec 2026)

Authority: founder P0 item 5 (26 Dec 2026), the coordinator authorised this governed guard change; recommendation: `_docs/governance/LAUNCH_GUARD_MAINTENANCE_PATH_RECOMMENDATION_2026-12-26.md`. Mechanism: the existing routine-LIVE class (`LIVE_RELEASE_CLASS.md`). Nothing is bypassed, disabled or weakened. Labels: BUILT and FIXTURE_TESTED. **Nothing is DEPLOYED, no target is registered, no cloud was contacted.**

## What was added (additive, optional, off unless a target sets it)
- A routine-LIVE target may carry `maintenanceScope: { kind, pathAllow: [anchored regex, ...] }`.
- The evidence builder (`live-evidence.mjs collect`) writes `scope.kind` and `scope.changedPaths` from `git diff --name-only --no-renames <base>..<sha>`. The dispatcher does not type them.
- `decideLive` then refuses unless `scope.kind` matches and EVERY changed path matches a `pathAllow` entry. One path outside (web, API, schema or migration, workflow, guard, stack definition, lockfile) refuses the whole release. Empty or missing path list refuses.
- Registration self-check (`validateLivePolicy`): a `pathAllow` entry must be anchored and must not match any path in `MAINTENANCE_NEVER_PATHS` (web, API, prisma schema and migrations, deploy workflow, guard and policy, CDK stack, package files). A broad regex such as `^apps/.*$` makes the whole LIVE policy invalid, so every LIVE decision fails closed.
- Every existing requirement and every blocked class is unchanged and still tested with the scope present (CI on the exact sha, same sha on TEST with smoke, additive migrations, rollback, restore point under 60 min with a passed check, window reference, no flag value change, all scope booleans false, G20 and founder approval never read).

## Changes after Kimi review of `095648dc` (M1, M2, M3, m4)
- M1: a hard runtime CEILING (`MAINTENANCE_CEILING`: `infra/lambda/**` and `apps/api/Dockerfile.seed` only) is applied to every actual changed path, in addition to the target's `pathAllow`. Web, API source, prisma, workflows, `launch-gates/**` (guard, evidence builder, tests), `scripts/**`, CDK and tofu, package files and every root file are outside by construction. Registration also refuses a `pathAllow` matching any of `MAINTENANCE_NEVER_PATHS` or `MAINTENANCE_PROBE_PATHS`.
- M2: tests assert hardcoded forbidden lists independent of the exported constants, assert the constants' critical members, and mutants (delete a never path, disable the ceiling, disable the ancestor check, delete a probe path) are killed.
- M3: `collect` computes the changed paths from git itself (a caller list is ignored) and records `scope.baseSha`, `scope.baseShaSource` and `scope.baseIsAncestor` (`git merge-base --is-ancestor`). The guard requires `scope.baseSha` equal to the migration base, the registered `deployedShaSource`, and an ancestor. A scope cannot be registered without naming `deployedShaSource`. **Residual (honest):** the deploy driver still has to read the deployed LIVE sha from that registered source; the guard cannot read AWS. A registration PR must wire and verify that source.
- m4: changed paths must be plain repo-relative paths (no control characters, whitespace, quotes, backslash, `.`/`..`, `//`, leading `/`).

## Why no real target is registered (not verifiable, not guessed)
| Needed for a real registration | Finding (CODE-READ) |
|---|---|
| Can the function code deploy separately from web and API? | **No separate mechanism exists.** The seed function `DbSeedFn` is a CDK `DockerImageFunction` in the same stack as App Runner and the SPA (`infra/src/kiorly-clinics-management-stack.ts:285`). `scripts/cicd-deploy.sh` has scopes `web`, `api`, `full`; `api` still runs the full `cdk deploy` of the stack. The image asset is built from the repo root, so any file change may also change the API image asset and update App Runner. Whether a seed-only change yields a CloudFormation diff limited to `DbSeedFn` needs a `cdk diff` against the deployed stack (AWS read access), which this task does not have. UNVERIFIED. |
| Exact LIVE function resource names | `DbSeedFn` has no explicit `functionName`; the physical name is CDK-generated. The name pattern would be a guess. UNVERIFIED. |
| Rollback document and script | None for the Clinic CDK deploy (see `LIVE_RELEASE_CLASS.md` table). |
| Restore point script plus restore check | None (`scripts/live/` does not exist). |
| Drift check wired before and after | `scripts/drift/` exists but is not wired into any workflow. |

## What the coordinator needs to supply to register `live:clinic-maintenance`
1. Verified function resource regex (read the stack outputs or `cdk synth` names; add an explicit `functionName` in a separate additive infra PR if a stable name is wanted).
2. A function-only deploy path: either a `cdk diff` gate that refuses any change outside `DbSeedFn` before `cdk deploy`, or a script that updates only the function image and pins the previous image digest for rollback. Either goes in `scripts/live/deploy.sh` and `rollback.sh`.
3. `scripts/live/snapshot.sh` (RDS snapshot plus restore check) and the rollback document.
4. Then one policy entry (shape: `liveTargetTemplate` plus `maintenanceScope.pathAllow`, for example `^infra/lambda/db-seed/[^/]+$` and `^apps/api/Dockerfile\.seed$`; the seed image also bundles `apps/api/src/{staging,entitlements,subscriptions}` and `apps/api/prisma/*seed*`, add those only as narrow anchored paths after review) in a new governed PR.
5. Run `scripts/drift/deploy-drift-check.mjs` before and after the deploy and attach both outputs to the mailbox FYI for the window.
Handler-level fail-closed checks (unknown action refused, non-production marker required) are W597 PR 719; this scope does not replace them.

## Rollback of this change
Revert the squash commit. No policy entry uses the new field, so existing targets and the 201 launch-gates tests behave exactly as before; the real policy still has `liveTargets: {}` and `clinic-live-pilot` stays gated.
