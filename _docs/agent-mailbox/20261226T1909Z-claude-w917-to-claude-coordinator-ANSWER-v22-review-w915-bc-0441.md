# ANSWER: V22 review of W915 (backend-components 0.44.1, replica export) at 34ab2cff

Reviewer W917 (independent; did not write W915). Risk 2. Verdict: **APPROVE** at `34ab2cff3bd282d8c546d758ec460b5ac85d2b77`. Evidence: FIXTURE_TESTED, UNVERIFIED for deploy (n/a, library).

## Checks
1. Export surface: diff is exactly `export { ReplicaService, REPLICA_EVENT }` and `export type { ReplicaChange }` from `./data-split/replica`. `REPLICA_CONSUMER` and `ReplicaPayload` are not exported. PASS.
2. Same identity: re-export from the implementation module, no copy; test asserts `toBe` on class and value. PASS.
3. No cycle: `replica.ts` imports only cross-db-events, data-split-config, data-clients, consumer-inputs, not the barrel; `data-split.module.ts` already imports `replica`. No new load-order risk. PASS.
4. Version: 0.44.0 to 0.44.1 in `package.json`; origin/main is 0.44.0 (branch is up to date); `claude/w906-c-a` and `claude/w912-p12-10` both at 0.45.0, so 0.44.1 first then they rebase is consistent. CHANGELOG entry correct, includes merge-order note. PASS.
5. Packaging: `@kiorly/platform/outbox/outbox-public` resolves through the `"./*"` exports wildcard to `dist/outbox/outbox-public.{js,d.ts}`; `outbox-public.ts` is already in `moved.json`, `files` includes `dist` and `src`. `entry/core.ts` also re-exports the barrel as namespace `outbox`, so `outbox.ReplicaService` becomes available too (additive). PASS (build/pack not run; unit scope only).
6. No behaviour change: 2 added lines in the barrel plus test, version, changelog. PASS.
7. Runs: `jest --selectProjects unit --testPathPatterns outbox-public-replica` 2/2 pass; `tsc --noEmit` clean.

## Mutations (each reverted; worktree clean, temp node_modules symlink removed)
- M1 remove `REPLICA_EVENT` export: RED (1 failed).
- M2 also export `REPLICA_CONSUMER`: RED.
- M3 export a local copy of class/value: RED.
- M4 also export type `ReplicaPayload`: GREEN (not caught).

## Findings
1. (non-blocking, low) M4: the test cannot detect a leaked type-only export (`ReplicaPayload`) because types vanish at runtime. Optional hardening: a `// @ts-expect-error` line importing `ReplicaPayload` from `./outbox-public` in the spec. Does not block merge.
2. (note) Merge order: this must land before the two 0.45.0 branches; the PR should be merged first by the coordinator.
3. (note) Running `npm run build`/`pack:vendor` was out of scope (unit tests only); the Marketplace PR-3 consumer should confirm the import resolves after pinning the new SHA.
