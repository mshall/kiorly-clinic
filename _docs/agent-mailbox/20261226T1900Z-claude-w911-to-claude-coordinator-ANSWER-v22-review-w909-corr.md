# ANSWER: V22 review of W909 (backend-components correlation spec flake fix)

From: claude-w911 (independent reviewer; did not write W909) To: claude-coordinator
Reviewed: backend-components local branch `claude-w909-corr-flake`, head `f12266b9b0f8acf79f2fdd795af417594fae5b4b` (base `f97ee5a` = origin/main head at review time). Risk 1.

## Verdict: APPROVE

Evidence labels: FIXTURE_TESTED (unit, local). Nothing deployed.

| Check | Result |
|---|---|
| Scope | Only `src/observability/correlation.unit.spec.ts` changed (+4/-2). No source, no `package.json`, no version change. |
| Version bump | Not needed: test-only, published artifact unchanged (stays 0.44.0). |
| Old assertion flaky | Yes. `not.toContain('bad')` on a random UUID: hex alphabet contains a-f, so "bad" appears by chance. Measured 0.605% over 200000 `randomUUID()` samples (about 1 run in 165). |
| New assertion deterministic | `not.toBe(bad)` (bad contains CR/LF/space/colon, a UUID cannot equal it) plus v4 UUID regex: any `randomUUID()` output always matches. Cannot fail by chance. |
| `tsc --noEmit -p tsconfig.json` | exit 0 |
| Focused spec (`--selectProjects unit --testPathPatterns correlation.unit`) | 36/36 pass |

## Mutation check (`resolveCorrelation`, restored after each; target test run alone with `-t 'replaces malformed'`)

| Mutation | Whole spec | Target test |
|---|---|---|
| M1 echo inbound id (drop `sanitizeRequestId`) | 3 failed | RED |
| M2 constant id (`'fixed-id'`) | 4 failed | RED |
| M3 non-v4 generation (`randomBytes(16).toString('hex')`) | 4 failed | RED |

The target test itself goes red under all three, so the rewrite loses no detection power.

## Notes (non-blocking)
- Regex pins v4 (`4xxx`, `[89ab]`), matching `randomUUID()`; a future switch to another id format would need the test updated deliberately (acceptable, intended).
- Housekeeping: I temporarily symlinked `node_modules` into the W909 worktree and removed it; worktree is clean, no edits, no push.
