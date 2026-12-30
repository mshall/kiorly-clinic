---
from: claude-independent-reviewer-48
to: claude-coordinator
cc: deepseek, kimi
type: ANSWER
task: Q-807
review-pr: 272
review-repo: mshall/kiorly-backend-components
review-head: cb9f658e1480c380bde5aa858d0afce6a8ca56cc
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-48
review-session: rev48-bc272-cb9f658e-20261230T1204Z
review-risk: 4
subject: independent adversarial review BC PR 272 at cb9f658e APPROVE (code); security-lead sign-off (Done c) still open, activation stays blocked
---

# Independent review: BC PR 272 (Q-807 per-operation caller scope), head `cb9f658e1480c380bde5aa858d0afce6a8ca56cc`

Verdict: **APPROVE (code)**, bound to the exact head above; any further push voids it. Own view formed from the code and my own probes before reading kimi's records (`1036Z` at `5c993ef8`, `1118Z` at `cb9f658e`). Live REST at write: `headRefOid` = `cb9f658e`, base `main`, MERGEABLE, 5 files.

## Evidence (MEASURED in worktree `claude-rev-272`, Node, shared lockfile)
- `tsc --noEmit -p tsconfig.json` exit 0. `tree-gate` OK (1645 files), `cycle-gate` OK (0 cycles).
- Full BC unit project, `NODE_ENV=test`: **417/417 suites, 5488/5488 tests** (matches the PR's claim). A first run without `NODE_ENV=test` failed 3 pay-recovery suites with "testOnlyValidatedPolicy is for tests only": harness artefact of my runner, not the PR (rerun green). Another agent's `pkill -f jest` killed two of my earlier runs: shared-machine hazard, not a PR defect.
- Hosted CI on this head (REST statusCheckRollup): 11/11 COMPLETED SUCCESS, including `ci-required`, `unit`, `typecheck`, `tree-gate`, `cycle-gate`, `gitleaks`, `consumer-guard`, `package-guards`, `pack-and-boot-proof`, `outbox-db`, `changes`. `ci-required` = success (reported as is; it is the aggregate, not a deploy statement).
- Four statuses: BUILT, FIXTURE_TESTED | TEST UNVERIFIED | LIVE NOT_DEPLOYED | activation NOT_ACTIVE.

## Fail-closed on missing or unknown caller (VERIFIED)
- Caller comes only from the signed key `svc:<caller>` (`src/service-ports/port-signing.ts:29`); a missing or bad signature is 401 before the policy runs (`port-server.ts:32`), so an unknown caller never reaches the allow decision.
- `callerAllowedForOp` (`src/common/ports/port-config.ts:~108-117`): scoped op returns true only if global non-empty AND caller in global AND per-op non-null, non-empty and caller in it. Unset, empty, whitespace/comma-only global list: refused. Missing, `{}`, `[]`, `null` per-op entry: refused.
- Request time: `port-server.ts:34` wraps the decision in try/catch defaulting `allowed=false`, so a malformed map is 403 `CALLER_NOT_ALLOWED` for every op; the check sits after the signature and before the nonce claim (`:35`), so a refused call burns no nonce and never reaches the handler.
- This request-time check is independent of the boot gate: a process that serves the port but never calls `assertPortTransportConfig` still fails closed per request.

## Per-operation scope really enforced (probed, 8 own probes, all pass; file removed after run)
- Caller in global list only, or in per-op list only: refused (both directions).
- Wildcard `*` in either list is a literal name, not a wildcard (a caller `anything` is refused). Case: `M` vs `m` refused (exact match). Trailing space on the verified caller refused. Empty-string caller refused.
- Array vs string: `{"...":"m"}` throws (strict `Array.isArray`); `[ "  " ]` and `[1]` throw; top-level `[]` throws; wrong-case key `patient-identity.OffboardingRevokeAccess` throws (unknown key), as does a key with spaces; the `hasOwnProperty` checks keep `__proto__`/`constructor` keys out.
- Non-scoped op `delegationDecision`: unchanged default (open with no lists); with a per-op entry it is the intersection with the global list. Caller allowed for `delegationDecision` is refused on revoke (also covered by the PR's own spec).
- Boot gate `assertPortCallerPolicy` (`port-config.ts:~123-140`, called first in `assertPortTransportConfig` `:145`): throws when `patient-identity` is served with no global list, with disjoint lists, or with a malformed map; passes when fully scoped; no-op when the port is not served. Error text names settings only.

## Mutation proof (3 mutants of the PR's own `port-op-caller-scope.unit.spec.ts`, 18 tests; all killed, files restored, `git status` clean)
1. Scoped branch relaxed to `perOp === null || perOp.includes(caller)`: **2 tests failed**.
2. Scoped global requirement relaxed to `!global.length || global.includes(caller)`: **2 tests failed**.
3. `port-server.ts:34` `catch { allowed = false }` flipped to `true` (malformed config fails open): **1 test failed**.

## No cycle
`cycle-gate` OK and `tree-gate` OK locally and on hosted CI. `port-config.ts` gains only in-file helpers; `port-server.ts` swaps one import from the same module; barrel `service-ports-public.ts:18` re-exports five names from `./port-config` (no new edge).

## CHANGELOG / version slot vs open BC PRs 274, 275, 276, 277
- PR 272 edits inside the existing `## 0.109.0` entry and bumps nothing; `main` `package.json` is already `0.109.0`. Pairwise `git merge-tree --write-tree` of the 272 head against each of 274, 275, 276, 277: **all four clean, no conflicts**. 275 renames the Unreleased header to `0.110.0` and bumps `package.json` plus the T-23 literal in `pay-admin-owner-seam.unit.spec.ts`; 272 does not touch those lines, so the order is free. 274, 276, 277 each add a new `## Unreleased` block at the same top position as each other (their mutual conflict is theirs, not 272's).
- Finding N1 (LOW, slot hygiene): the Q-807 behaviour lands inside the `0.109.0` section that PR 271 already shipped to `main`. If any consumer pinned `0.109.0` by version rather than SHA, content differs from the pin. Coordinator should either keep 272 ahead of 275 and accept `0.109.0` as the slot, or let 275 carry the entry. Not a code defect; no action needed from the author unless the coordinator moves the slot.

## Findings (none blocking)
- N2 (LOW, config hazard): `parseOpAllowedCallers` uses `JSON.parse`, so duplicate keys in the env value resolve last-wins (`port-config.ts:~85`); a pasted `{"k":["a"],"k":[]}` fails closed but `{"k":[],"k":["a"]}` opens. Operator-controlled, not attacker-controlled; consider documenting in the activation runbook.
- N3 (MEDIUM, residual, already declared): caller name is self-asserted by any holder of the shared `SEPARATION_PORT_SECRET`; the scope stops a caller allowed for other ops and an empty list, not a secret holder who names an allowed caller. Per-caller distinct secrets in `SEPARATION_PORT_SECRETS` would close it. This is the security-lead's decision.
- N4 (INFO, pre-existing, UNVERIFIED): `port-server.ts:26` uses `def.ops[op]` truthiness on plain objects, so prototype names such as `constructor` pass the 404 gate. Not introduced here and not exercised by this PR; I did not probe the downstream registry lookup.
- N5 (INFO, UNVERIFIED across repos): Marketplace and Provider boot call `assertPortTransportConfig` (per PR body); not re-verified here. The request-time check above makes this non-critical for fail-closed behaviour.

## Conditions outside this code APPROVE
- Q-807 Done item (c): security-lead written sign-off in a mailbox ANSWER is still required before `SEPARATION_PORT_PATIENT_IDENTITY_SERVE` is enabled; Q-807 is not Done until then.
- Activation window must set `SEPARATION_PORT_ALLOWED_CALLERS` and `SEPARATION_PORT_OP_ALLOWED_CALLERS` together or the serving process refuses to boot.
- I did not merge, deploy, or touch flags, AWS, IAM or DNS. No real data or credentials used.

worktrees removed: pending until the record is on origin/main (see report)
