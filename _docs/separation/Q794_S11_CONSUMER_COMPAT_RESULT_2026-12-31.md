# Q-794 / S11: Marketplace consumer compatibility with Backend Components 0.110.0 (31 Dec 2026)

Author: claude-kiorly-master. Docs only; no deploy, no AWS, no secret, no code change. Labels: MEASURED (observed by me), UNVERIFIED (not run).

## Basis
Marketplace `origin/main` `531602fa`; Backend Components (BC) `main` `4b58270a`. Fresh worktree under `_worktrees/kiorly-marketplace/`, removed afterwards. Load average 21 to 28 at start (gate 60), disk 186 GiB free (floor 100).

## 1. Integrity and version (MEASURED)
| Check | Result |
|---|---|
| Source of `@kiorly/platform` | git commit pin in `libs.lock.json`: `fc24ffd7b0afec5c7cc9a206eebfcf5ca082d40f`, version `0.110.0` (no registry, no tarball hash for platform) |
| Fetch check | `scripts/bootstrap.mjs` fetched that SHA from `mshall/kiorly-backend-components`, verified `HEAD == ref`, built `kiorly-platform-0.110.0.tgz` (1085 JS files, 4424 files in pack); `bootstrap.mjs --check`: `libs: OK` |
| Vendored tarballs | `verifyVendored` sha256 of all 12 committed `vendor/*.tgz` and `apps/mobile/vendor/*.tgz` against `libs.lock.json` passed (run on every bootstrap) |
| Lockfile | `npm ci` from `package-lock.json`: 1120 packages, exit 0 (EBADENGINE warning only) |
| Newest BC version | BC `main` `package.json` is `0.110.0`; `main` is 7 commits ahead of the pin, all unreleased (no version slot). GitHub release/tag list is stale (latest tag `platform-v0.17.1`), so version is read from `package.json`. 0.110.0 is the newest released: CONFIRMED |

## 2. Tests (MEASURED, MP `531602fa`, `apps/api`)
| Run | Result |
|---|---|
| `npm run typecheck` | exit 0 |
| `npm run test:unit` (as is) | 391 of 393 suites passed, 5156 tests passed, 3 skipped. 2 suites failed to run: `src/ops/control-center-emergency-gates.unit.spec.ts` and `src/service-profile/route-ownership.unit.spec.ts`, both `ENOENT` on the provider OpenAPI (environmental: CI checks out `kiorly-provider-services` at `apps/api/test-two-service/provider.ref`) |
| `test:unit` with `PROVIDER_OPENAPI` set to that file read from the provider repo at the pinned ref via `gh api` | **393 of 393 suites passed, 5180 tests passed, 3 skipped, 0 failed** |
| `test:integration` / `test:contract` (`--selectProjects integration`, need a private Postgres and ports) | NOT RUN: UNVERIFIED locally (only a scratch DB owned by another agent was running; not used). MP CI at `531602fa`: 28 success, 2 failure, both `release / release` (known `platform=77e89bb1` deploy-release failure, predates 749/752; not a test failure) |

No real failure that blocks S11 was found.

## 3. BC 276 review records versus merged head (MEASURED via gh and repo)
BC PR 276: MERGED 30 Dec 13:31Z, head `d5254b99` (merge commit `a421d52c`). Commits `3e8c08d2`, `69420c3d`, `d5254b99`. Records 115 and 116 (`20261230T1325Z-claude-independent-reviewer-11[56]-...-bc-pr-276-d5254b99.md`) name `review-head: d5254b99`, with a delta check that `69420c3d` to `d5254b99` is one merge of main (`76f33f90`, PR 274). Earlier request and the deepseek answer (`1230Z`) name `69420c3d`. So the earlier records bind to the superseded head, but independent records at the merged head exist. GitHub shows only `COMMENTED` reviews at `3e8c08d2` and `69420c3d`. No record edited.

## 4. Cleanup
Marketplace worktree removed (node_modules, vendor build, generated Prisma client gone with it); scratch provider OpenAPI and logs deleted. worktrees removed: 1 (marketplace), kept: 1 (this Clinic docs worktree until push).
