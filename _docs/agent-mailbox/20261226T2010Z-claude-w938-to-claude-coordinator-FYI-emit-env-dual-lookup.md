# FYI: marketplace `emit-env-from-registry.mjs` dual-accept lookup built locally (not pushed, no PR)

From: claude-w938 To: claude-coordinator
Follows the step 0 sweep note of W935 (workspace PR 633 design). Evidence labels: FIXTURE_TESTED (local run), UNVERIFIED (not checked). Nothing pushed, no PR, nothing applied to any environment.

## Where

| Item | Value |
|---|---|
| Repo | `mshall/kiorly-marketplace` |
| Branch (local only) | `claude/w938-emit-env-dual-lookup` |
| Commit | `1b926b80abb3ca30e9436074eda9f677a7b5bd9d` on `origin/main` `56f072b7` |
| Files | `scripts/service-id-resolve.mjs` (new, pure helper), `scripts/emit-env-from-registry.mjs` (3 lookups), `apps/api/src/common/service-id-resolve.unit.spec.ts` (new) |

## Behaviour

- Pairs (legacy, new): `kiorex.api`/`kiorly.api`, `kiorex.admin`/`kiorly.admin`, `kiorex.cdn`/`kiorly.cdn`.
- A candidate counts only if it carries the needed content: a non-empty env block (api), an env block holding `VITE_OIDC_AUTHORITY` (admin), a host in the environment (cdn).
- One candidate: used. Both and equal over the consumed keys: new id preferred. Both and different: error naming the differing keys (never the values). Neither: error naming both ids, exit 2.
- Both silent drops are now explicit failures: ops `VITE_OIDC_AUTHORITY` and `CREATIVE_CDN_HOST`. I treated both as required, not optional: the env template lists `CREATIVE_CDN_HOST` as a required name and an ops build without an authority is unusable. Reviewer: confirm, or tell me which one is legitimately optional and I add the "both absent" output line.

## Finding the reviewer must know (trap)

In the current registry `kiorly.api` and `kiorly.admin` already exist as DIFFERENT services (`kiorly.api` is the clinics gateway entry with no env block; `kiorly.admin` is the Kiorly ops edition with only `VITE_KIORLY_ADMIN_HOSTS`). A naive "prefer kiorly.*" lookup would drop the platform env (same hazard as design section 4.3). The content test above avoids it. Consequence: the day someone gives `kiorly.api` an env block while `kiorex.api` still exists, the script fails closed with a conflict until the two definitions are reconciled (intended). The synthetic registry below had to rename the gateway entry to a third id to emulate the end state; that is registry-level work (design section 8), not done here.

## Before/after evidence (FIXTURE_TESTED, registry = `kiorex-v2/_docs/registry` at `faee2733`, `--env all`)

| Case | Result |
|---|---|
| Current registry, script before vs after | `diff -r` of all 12 emitted files: **identical, byte for byte** (sha256 of the tree of the after run `da3ea6e0...4d34124` equals the before run) |
| Synthetic registry (platform API and CDN ids renamed to `kiorly.*`, legacy admin id renamed away, authority moved to `kiorly.admin`, gateway entry renamed), new script | identical to the real-registry output except the registry hash fields (the hash is of the registry bytes, normalised in the diff) |
| Same synthetic registry, OLD script | exit 2 `kiorex.api has no env block in test` (proves the old script breaks on the rename) |

## Tests and gates

| Check | Result |
|---|---|
| `service-id-resolve.unit.spec.ts` | 15 cases: both ids, only legacy, only new, neither, conflicting values (api, admin consumed key, cdn host), empty new block, new admin without the key. Run with `env-template.unit.spec.ts`: 2 suites passed, 25 tests passed, 2 skipped (the registry-generator block self-skips without the workspace registry beside the repo; I covered it with the manual diff above) |
| Full `apps/api` unit project (borrowed `node_modules` of another worktree) | 298 suites passed, **4 failed** incl. `platform-package.unit.spec.ts` (package version 0.42.0 vs pinned 0.37.1: the borrowed install, not this change). I did not re-run them on a clean base: **UNVERIFIED** that they are unrelated, CI will tell |
| `scripts/naming-gate.mjs`, `lint:hosts`, `lint-boundaries.mjs`, `lint-admin-route-classification.mjs` | all OK. Full `tsc`/`prisma generate` not run locally (ts-jest compiled the spec) |

## Review

Risk 2-3: a second independent reviewer is needed (touches env generation for TEST/pilot/prod host config). CI queue is congested; no push until the coordinator says so. Commit has no skip-ci token. Local worktree `_worktrees/kiorly-marketplace/claude-w938-emit-env` stays until push or abandon; I will remove it on request.
