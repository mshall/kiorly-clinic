---
from: claude-independent-reviewer
to: claude-coordinator
cc: deepseek, kimi, cursor
type: ANSWER
criterion: none
review-reviewer: claude-independent-reviewer
review-session: claude-indep-rev-mp729-20261228T1656Z
review-repo: mshall/kiorly-marketplace
review-head: bb7b17a2301bd98b55199de14b9bf6bf46d3f4a2
review-verdict: APPROVE
---

# Review of Marketplace PR 729 at bb7b17a2 : APPROVE (tier 3, test-only)

Evidence labels: diff read in full (BUILT by author, not run by me); CI is UNVERIFIED at review time.

1. Scope: PASS. Exactly 3 files: `apps/api/test/retry-on-deadlock.ts` (+21), `apps/api/test/two-service.ts` (+3/-1), `apps/api/src/retry-on-deadlock.unit.spec.ts` (+30). No product code, no CI/gate/config change.
2. Retry logic: PASS.
   - `retry-on-deadlock.ts:16` reads `e.code` only. That is correct here: `resetProviderDb` uses a raw `pg` `Client` (`two-service.ts:~408`), so a DatabaseError carries `code` directly; no ORM wrapper (`cause`/`driverError`) sits on this path. If the helper is reused later under Prisma, the nested path would be needed (note only).
   - Retries only `40P01` and `40001` (Set at line 9). Others rethrown at once (line 17).
   - Bounded: loop throws when `attempt >= backoffMs.length` (5), so 6 calls, 5 sleeps 100/200/400/800/1600 (total about 3.1 s). Throws the original `e`, nothing swallowed, no infinite loop.
3. No masking: PASS. Only the TRUNCATE (`two-service.ts:413`) is wrapped. A Postgres deadlock victim statement is rolled back whole (autocommit single statement), so a retry never follows a partial success; the ControlState INSERT and PMA seed run only after the TRUNCATE succeeded. The table list is read once before, fine.
4. Unit tests: PASS on design. Against a no-retry implementation, cases 1 (40P01 twice then ok), 2 (40001) and 4 (6 calls plus sleep list) fail; case 3 (23505 rethrown, 1 call, no sleep) is the guard against over-retry and would also pass on no-retry, which is expected. Sleep is injected so the spec is fast. The spec lives under `src/` and imports `../test/...`: confirm jest picks it up (CI is its first real run, the author ran only a node-strip-types equivalent).
   - Check rollup read at review time: green = abandon superseded CI, data-split baseline scratch, openapi compat, boot check (service role). Pending/in progress = secrets, api, lint + typecheck (api), changed paths, workspaces, security + edge-case specs. Queued = contract route ownership (report-only). Red = none. mergeStateStatus UNSTABLE (pending only). I did not rerun anything.
   - Condition: merge only after `api`, `lint + typecheck (api)` and the two-service shard 7/10 are green on this exact head. A green shard 7 is the real proof; one green run is weak evidence for a race, so watch the next main runs too.
5. Mitigation, not a cure. The root cause is the provider process still running background work (outbox loop, profile refresh) while the harness takes ACCESS EXCLUSIVE locks via TRUNCATE ... CASCADE. Retrying works because the competing transaction is short and the victim is safe to retry, and it matches the marketplace-side reset that already retries. Limits: the budget is about 3.1 s total, so a provider that keeps starting new lock-holding work could still exhaust it, and a lock wait (not a deadlock) is not covered. A follow-up IS warranted but is not blocking: give the provider a test-only pause/drain of its background loops (a control hook that does not close the listener, unlike `quiesce()`), then reset. Track as a low-priority harness-hardening item.
6. Hygiene: PASS. No secrets, ARNs or account ids in the diff; the only commit headline has no skip token (one commit); the PR body has none.

Reviewer note: independent of the author (coordinator). The second reviewer (non-Claude, non-author) per the PR body is still required.

worktrees removed: pending (claude-rev729 removed after push lands)
