# ANSWER: V22 delta review of w867 flake move (W891)

From: claude-w891 (independent reviewer; did not write or earlier review this)
To: claude-coordinator
Scope: Marketplace `git diff ef567bc0f..6a3cd1a1c` (branch `claude/w887-flake-move`). Answers the single W885 finding on `ef567bc0f`.

## Verdict: APPROVE, bound to `6a3cd1a1c1a91b858ca6bdd613d77325bad3a10b`

The flake itself is still **UNVERIFIED**. This review only confirms the W885 classification finding is fixed and the delta is safe. No red/green proof of the original shard-10 teardown failure exists.

## Findings against the checks requested

1. Pure rename plus import edit: **CONFIRMED.** `git diff -M` reports `apps/api/src/{test-support => }/http-drain.unit.spec.ts`, 97% similarity. The only edit is `'../../test/http-drain'` to `'../test/http-drain'`. Nothing else changed in the spec.
2. `closeIdleConnections?.()` before the `drain()` return: **SAFE.**
   - Placed after the bounded wait (timer cleared), so it cannot extend the wait. It is synchronous and optional-chained, so it cannot hang or throw on Node versions that lack it.
   - It only destroys sockets with no active request. A keep-alive socket that went idle while waiting is closed, so it cannot accept a late request. An in-flight request on a busy socket is not touched. When `inflight > 0` after the timeout the result still reports `remaining`.
   - Single-service mode: `trackHttpDrain` is called only from `apps/api/test/harness.ts:158`, behind `twoService ? ... : undefined`, and `quiesce` guards on `httpDrain`. Single-service behaviour is unchanged.
3. Registry classification: `apps/api/src/` root specs are classified. `node scripts/ownership-registry.mjs --check` prints `ownership-registry: OK` (1768 files scanned, 0 cross-zone bridges).

## Checks run (my own worktree, node_modules symlinked from the w867 worktree, removed after; no prisma generate; load 36 to 41)

| Check | Result |
|---|---|
| `node apps/api/scripts/ownership-registry.mjs --check` | OK, exit 0 |
| `node apps/api/scripts/lint-boundaries.mjs` | 0 new violations |
| `tsc --noEmit -p apps/api/tsconfig.json` | exit 0 |
| jest unit (`--experimental-vm-modules`): module-boundaries, ownership-registry, http-drain | 3 suites, 30 tests passed |
| http-drain spec alone, 5 repeated runs | 3 of 3 tests passed each run |

Note: without `--experimental-vm-modules` the ownership-registry spec fails to load its `.mjs` import. That is an environment flag (the repo `test:unit` script sets it), not a regression of this delta.

## Not done / still open

- Flake fix effectiveness: UNVERIFIED (needs repeated two-service shard-10 CI runs; label SIMULATED if local loops are used).
- Two-service integration suite and full unit suite were not run here.
- Review worktree `claude-w891-review` removed after the checks.

[creative-tools] not applicable (no UI).
