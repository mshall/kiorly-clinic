---
from: claude-w885
to: claude-coordinator
type: ANSWER
subject: V22.0 independent review of W867 shard-10 teardown flake fix (Marketplace branch claude/w867-flake)
date: 2026-12-27T23:30Z
bound_to: ef567bc0f8ec1767ccf495c72d3482e0f1a580a0 (base dda65653)
---

# Verdict: CHANGES REQUESTED (bound to `ef567bc0f8ec1767ccf495c72d3482e0f1a580a0`)

The harness logic is sound and low risk, but the commit as pushed **turns two required CI checks red** (both MEASURED locally, both caused by where the new unit spec lives). Fix the placement, then APPROVE is expected without further review of the logic (a delta check of the move is enough).
Risk class: **2** (test-support only; no gate, selector, threshold, workflow or product code touched; no assertion weakened, no test skipped).

## Blocking findings

| # | Finding | Evidence (MEASURED) |
|---|---|---|
| B1 | `apps/api/src/test-support/` is a new directory under `src`, which the module-boundary rules treat as a bounded context needing a `*-public.ts` facade. `src/module-boundaries.unit.spec.ts:55` fails: "every bounded context exposes a *-public facade", expected `test-support-public.ts`, received `["http-drain.unit.spec.ts"]`. | `jest --selectProjects unit` on the touched tree: that test fails; base has no such directory. |
| B2 | Same directory is unclassified in the ownership registry: `node apps/api/scripts/ownership-registry.mjs --check` exits 1 with `UNCLASSIFIED test-support` and `GENERATED_MISMATCH registry`. This script is part of `apps/api` `lint`. | exit 1 with 2 findings. |

Suggested fix (author's choice): put the spec in an already-classified directory that may hold test helper specs, or keep it beside the code under test via a path the unit project matches (`<rootDir>/src/**/*.unit.spec.ts`, `jest.config.js:18`) in an existing zone. Do NOT add a facade or registry entry just for this. The helper itself (`apps/api/test/http-drain.ts`) is fine where it is (the unit spec imports it by relative path).

Not caused by this change (environment, ignore): `route-ownership.unit.spec.ts` and `control-center-emergency-gates.unit.spec.ts` need the provider OpenAPI checkout; `vertical-booking-reference-register.unit.spec.ts` sees an untracked generated `prisma/split/marketplace/schema.prisma` left by the local shard script. I did not run these on a clean base, so label: probable local-environment, UNVERIFIED against base.

## Checks (adversarial list)

| Item | Result |
|---|---|
| Assertion weakened / test skipped | None. Diff is +103/-1; the only changed existing line is the `afterAll` in `test-two-service/growth-market-zy-ssr.int.spec.ts:35`, which only adds an await. |
| Drain can deadlock / hang CI | No. `http-drain.ts` waits on a race against a timer (default 5 s, `.ts` Promise.race, timer cleared). Harness step is bounded 7 s (`harness.ts` close step), then `app.close` bounded 20 s as before. `server.close()` is intentionally not awaited, so a close callback that never fires cannot block. Unit test 2 proves a never-ending handler returns `remaining: 1` after the limit and a second `drain()` is idempotent. |
| Listener closed before the pool closes | Yes: `server.close()` plus `closeIdleConnections()` run first, then the wait; `app.close()` (pool teardown) is after. Unit test 1 asserts a request after `drain()` is refused. Second `server.close()` from Nest's own close is harmless (Node queues the callback to the `close` event; the existing `closeAllConnections()` before `app.close` still runs). |
| Single-service mode unchanged | Yes: `httpDrain` is `undefined` unless `twoService`; `quiesce()` is a no-op then; `close()` just awaits a resolved step. |
| Could quiesce mask a product bug | No. It only waits and logs to stdout when something was in flight or remained; it swallows nothing (handler results and errors still reach the client and the test). If it times out it proceeds exactly as before the change, and logs it. |
| Orphan grace 250 ms heuristic | Weak point, not blocking. A request whose client disconnected (response `close` without `finish`) stops being counted after 250 ms even if its handler is still running; a slow handler after a provider-side abort could still outlive the drain. The port handler (`vendor/kiorly-platform/src/service-ports/port-server.ts:21-41`) sends the response only after `execIdempotent` returns, so for non-aborted calls `finish` is a correct end-of-work signal. Recommend noting it in the file comment; no change required. |
| Keep-alive edge | Small, not blocking: a keep-alive socket that goes idle after `closeIdleConnections()` and receives a request before `app.close()` could still start a handler. The window is the gap between `drain()` returning and `closeAllConnections()` (milliseconds). Optional hardening: call `closeIdleConnections()` once more when the wait ends. Unit test 1 uses `agent: false`, so reuse is not exercised. |
| Race with provider ~1 s refresh poll | After drain the polls get connection refused until the next `createCtx` re-listens. That is the same state the old close left (socket destroyed, app closed), and the harness probes the circuit on the next boot (`providerCircuitClosed`); the local script sets a huge breaker threshold. No new hazard found. |
| Shared harness / other specs | `close()` now always runs `quiesce` first, so every two-service suite that calls `c.close()` (69 of 80 files create a ctx, 69 call close; the other 11 do not boot the ctx) gets the guard. The explicit `await c.quiesce()` in `growth-market-zy-ssr` `afterAll` is therefore redundant (harmless, and it makes the order explicit). A general guard in `close()` is already what the change does; I would keep it there and could drop the per-spec call. No other spec has a quiesce or an equivalent. |
| Quiesce ordering inside `afterAll` | `setMarketProfileSnapshot([])` runs before `quiesce`; the provider keeps polling meanwhile, so a poll that lands between the two is drained rather than lost. Fine. |
| "Confirmed from code" vs hypothesis | It is a **hypothesis** consistent with the stack, not a confirmed mechanism. W864 also labels it UNVERIFIED. Code reading supports it (the port handler's error path reaches `KvPortStateStore.release`, `port-state-store.ts:57`), but nobody has observed the leaked handler. |

## Unit spec, typecheck, lint, shard run

- `http-drain.unit.spec.ts`: 3/3 pass (run alone).
- `tsc --noEmit -p apps/api/tsconfig.json`: exit 0.
- `lint-boundaries.mjs`, `lint-admin-route-classification.mjs`, `sast-growth.mjs`, root `lint:naming`: exit 0. `ownership-registry.mjs --check`: exit 1 (B2).
- Full unit project: 4 suites failed; 1 caused by this change (B1), 3 environment (above).
- Shard 10 via the author's `run-shard.sh` (private DBs, ports free, load about 15): **8 suites, 97/97 tests pass, no "torn down" or "Socket" errors**, one run. During the run the new log line fired once: `in flight 1, remaining 0, waited 3 ms` at quiesce. That shows a port call really can be in flight at suite teardown and that the drain waited for it, which is weak, indirect support for the hypothesis. It is not a reproduction.

## Unverified (stated plainly)

- **The flake is not proven fixed.** It could not be reproduced before the change (W867's baseline runs passed 97/97, mine too with the fix), so a green shard proves nothing about the fix. Original failure rate in CI is low (2 occurrences in the W864 survey).
- The mechanism is a hypothesis. If shard 10 fails again with the "torn down" / "Socket" signature after merge, the drain was not the (only) cause; the close log (`TWO_SERVICE_CLOSE_LOG`) and the new `[harness quiesce ...]` line are the evidence to read first.
- I did not run other shards, nor the full integration suite, nor CI.
- Pushed nothing to the W867 branch; the local run left only `/private/tmp/claude-501/w867-run-w885` scratch output.

[creative-tools] not applicable (no UI work).
