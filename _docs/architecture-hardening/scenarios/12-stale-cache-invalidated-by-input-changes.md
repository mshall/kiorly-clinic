# Scenario 12: Stale cache invalidated by input changes

Source: `ADDENDUM_01_ENGINEERING_VELOCITY_2026-12-23.md` section 24. Evidence rules: `EVIDENCE_TEMPLATE.md`. TEST and CI only, read-only or synthetic data, no real data, no deploy unless stated and approved.

**Can run today:** PARTIAL: key derivation not yet fully read (UNVERIFIED)
**Blocked by:** Read the cache key expressions in the shared setup action first
**Inference (24 Dec, W132, CODE-READ, NOT confirmed):** the `node_modules` cache key hashes only the root `package-lock.json`. A workspace `package.json` edit with no lock change would hit the cache and skip `npm ci`, the step that would reject it. Treat this as an INFERENCE until the controlled run below. Evidence: `evidence/12-2026-12-24-w132.md`.
**Runs in:** Clinic CI (lockfile, prisma schema, toolchain inputs in cache keys)

## Preconditions
- List every cache step and its key inputs. Synthetic draft PR on a scratch branch `scratch/ah-v13-<NN>-<runid>` (never main, never merged, closed and branch deleted afterwards). Claim the repo path in the claims table first.

## Steps
1. Run 1 warm (hit). Run 2: change `package-lock.json` by adding a synthetic devDependency (scratch only). Run 3: change `schema.prisma` with a comment only if keys include it.
2. For each, record hit/miss per cache step.
3. Controlled run that confirms or refutes the inference (scratch DRAFT PR only): run 4 edits a workspace `package.json` (add a synthetic devDependency to `apps/web/package.json`) and leaves `package-lock.json` untouched. Record the `node_modules` cache hit/miss and whether `npm ci` ran or was skipped. A hit with `npm ci` skipped confirms the gap (FAIL, stale-cache risk); a miss or an `npm ci` rejection refutes it.
4. Confirm a changed input yields a miss and a rebuilt cache; unchanged inputs still hit.

## Expected result
- Each changed input invalidates exactly the caches that depend on it; unrelated caches still hit (target >= 90% eligible hit rate).
- A hit after an input change = FAIL (stale cache risk).

## Evidence to capture (pass and fail)
- Hit/miss table per run and cache step, key strings (no secrets), run ids.

## Rollback
- Close PR, delete branch.
