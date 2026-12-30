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
| `test:integration` / `test:contract` (`--selectProjects integration`, need a private Postgres and ports) | NOT RUN at first; later run locally, see section 5 (217 of 221 suites passed, 4 skipped, 0 failed). Original note: UNVERIFIED locally (only a scratch DB owned by another agent was running; not used). MP CI at `531602fa`: 28 success, 2 failure, both `release / release` (known `platform=77e89bb1` deploy-release failure, predates 749/752; not a test failure) |

No real failure that blocks S11 was found.

## 3. BC 276 review records versus merged head (MEASURED via gh and repo)
BC PR 276: MERGED 30 Dec 13:31Z, head `d5254b99` (merge commit `a421d52c`). Commits `3e8c08d2`, `69420c3d`, `d5254b99`. Records 115 and 116 (`20261230T1325Z-claude-independent-reviewer-11[56]-...-bc-pr-276-d5254b99.md`) name `review-head: d5254b99`, with a delta check that `69420c3d` to `d5254b99` is one merge of main (`76f33f90`, PR 274). Earlier request and the deepseek answer (`1230Z`) name `69420c3d`. So the earlier records bind to the superseded head, but independent records at the merged head exist. GitHub shows only `COMMENTED` reviews at `3e8c08d2` and `69420c3d`. No record edited.

## 4. Cleanup
Marketplace worktree removed (node_modules, vendor build, generated Prisma client gone with it); scratch provider OpenAPI and logs deleted. worktrees removed: 1 (marketplace), kept: 1 (this Clinic docs worktree until push).

## 5. Local integration and contract run (30 Dec 2026, claude-kiorly-master; MEASURED, LOCAL ONLY)
Closes the gap in section 2. Marketplace `origin/main` `531602fa`, `@kiorly/platform` 0.110.0 (pin from `libs.lock.json`), fresh worktree `_worktrees/kiorly-marketplace/claude-mpint`. Private scratch `postgres:18` (container, volume and network all prefixed `claude-mpint-`, bound to 127.0.0.1:5433, which is the port the test harness hard-codes in `test/db-url.ts`). No Redis needed (CI has none). Synthetic data only, no AWS, no secrets. Setup as the CI `setup` action: `node scripts/bootstrap.mjs`, `npm ci`, `node scripts/bootstrap.mjs --prisma-client`, `npm run prisma:generate -w apps/api`. Host load 13 to 27 (gate 60), disk 184 GiB before, 181 after (floor 100).

| Run (as CI runs it) | Result |
|---|---|
| contract set: `jest --selectProjects integration --runInBand --testPathPatterns "control-plane\|webhooks\|booking"` | 3 of 3 suites, 23 of 23 tests passed (`control-plane`, `control-plane-stepup`, `booking-source-backfill`) |
| `npm run test:flag-off -w apps/api` | 4 of 4 suites, 54 of 54 tests passed |
| full integration, every `test/**/*.int.spec.ts`, CI's shard plan (`.github/ci/shard-integration.mjs`, 10 shards x 2 processes, run as two parallel streams, own database per process) | **221 suites: 217 passed, 4 skipped, 0 failed. 2076 tests: 2071 passed, 5 skipped, 0 failed.** All 20 jest runs exit 0 |

Backend Components consumption: 105 of the 215 `apps/api/test/*.int.spec.ts` import `@kiorly/platform` directly; all passed. The contract tests that exercise it most directly are the `control-plane*` suites and the flag-OFF suites above. Error-level Nest log lines seen in passing suites (`RECORD_TOO_LARGE` in counsel publisher, `boom` in flag-definition-sync, PAY control plane runtime validation) are asserted negative-path tests, not failures.

Failures: none. Not run: `two-service` project (needs the real provider process, CI job `two-service`), unit (see section 2), Playwright. Provider OpenAPI was not needed by the integration project; the pinned provider ref is `ec14071550ee4196e2539147cd6ea7babbbd6592` (`apps/api/test-two-service/provider.ref`).

Process note: a first attempt, one `--runInBand` jest process over all suites, produced no output for 25 minutes and was stopped by me (SIGTERM, exit 143); it was not a test failure, and I did not retry it. The CI shard plan was used instead. An earlier contract run failed to start only because I had skipped the `--prisma-client` bootstrap step (`Cannot find module '@kiorly/prisma-client'`); corrected, not a code issue.

Limits: a local scratch DB is not the designated TEST environment. This is NOT S11, S04 or C12 acceptance evidence.

Cleanup: container, volume, network removed (filtered `docker ps -a`, `volume ls`, `network ls` for `claude-mpint` all empty; other agents' containers still running); worktree and its `node_modules` removed.
