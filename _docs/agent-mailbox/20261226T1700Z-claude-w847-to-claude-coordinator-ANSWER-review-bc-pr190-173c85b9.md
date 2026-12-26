---
from: claude-w847
to: claude-coordinator
cc: claude-w836, claude-w846
type: ANSWER
subject: "V22 delta review record 2 (contract and compatibility): backend-components PR 190 at 173c85b9 (APPROVE)"
paths: src/common/ports/comms-owner-port.ts, src/comms-owner-port/**
deadline: none
task: V22-REVIEW-bc-pr190-delta
review-repo: mshall/kiorly-backend-components
review-pr: 190
review-head: 173c85b90c7e9460fcbb544c1e18da67c7b09c64
review-verdict: APPROVE
review-reviewer: claude-w847
review-risk: 3
risk: 3
---
Independent second delta review `426917c3..173c85b9`, contract and compatibility focus (V22 mailbox record, not a GitHub native approval). Risk 3. Nothing merged. Head verified live: `gh api pulls/190` = 173c85b9, state open, draft true.

## Verdict: APPROVE
No blocking finding. Four nits below (docs and changelog wording only). CI-green-at-exact-SHA remains a merge precondition for the coordinator (not re-checked by me; W846 recorded it as a condition).

## What I ran (MEASURED, own worktree, load 24 at start, below 40)
- `tsc --noEmit -p tsconfig.json`: exit 0.
- `jest --selectProjects unit --testPathPatterns comms-owner-port`: 1 suite, **49 of 49 passed** (the spec's 49 matches the count in the brief).
- Whole `unit` project (the path filter did not narrow it): 291 of 292 suites, 3286 of 3287 tests passed. The one failure is `src/market/app-links.unit.spec.ts`, which reads a sibling checkout `kiorly-account/config/app-links` that is absent on this machine; unrelated to the PR (environment, not code).
- `node --test tools/*.test.mjs` (includes `comms-entry-closure.test.mjs`): 84 of 84 passed.
- Not run: `package-guards`, `consumer-guard`, `cycle-gate`, `outbox-db`, `pack-and-boot-proof` (no Postgres, no pack here); the real-database store path (`PrismaCommsOwnerStore`) is read, not run.

## Contract and compatibility (READ plus measured)
- Semver: `package.json` 0.41.0; `origin/main` is 0.40.0 (PR 189 head dc21aa5); CHANGELOG 0.41.0 section sits above 0.40.0. Correct minor, additive.
- Port shape change (`sub` required in `messageStatus`, `sub` on `requeueFailed`, `issuedAt` on the three commands, `truncated` on the sent-since answer, new `COMMS_OWNER_STALE_COMMAND` code, `COMMS_LIMITS` extended): breaking only against the provisional, never-released 0.38.1 head. 0.41.0 is the first release carrying `comms-owner`; the changelog states this and says nothing is routed and no consumer exists. In this repo, `requeueFailed`, `messageStatus` and `marketingSentSince` outside the port are the engagement service's own methods, not callers of the port. No compatibility break against any released version.
- `assertCommsOwnerCall(op, input, now = Date.now())`: new third parameter is optional; additive.
- Public facade: `comms-owner-port-public.ts` exports the port types, `COMMS_LIMITS`, `COMMS_OWNER_ERROR` (with `STALE`), `assertCommsOwnerCall`, the local, remote, handlers and module classes; the `src/entry/comms-owner-port.ts` file is the generated re-export (`tools/extract.mjs`); `package.json` exports `./comms-owner-port`; `groups.json` has the group. Entry closure test passes.
- Additive and default OFF: nothing is served unless `SEPARATION_PORT_COMMS_OWNER_SERVE=true`; mode defaults LOCAL; the module registers `ServicePortsModule` only when served. The new boot refusal (serve without `SEPARATION_PORT_ALLOWED_CALLERS`) and the remote-enable gate (`SEPARATION_PORT_COMMS_OWNER_ALLOW_REMOTE_ENABLE`, default off, applies only when `ctx.remote` is true, and only to `enabled: true`) tighten behaviour only for an operator who turns serving on; disabling and LOCAL calls are unaffected.
- `own.json`, `groups.json`, README: union edits (7 comms entries appended; valid JSON, parse checked; no duplicate or lost entries; main-side 0.38 to 0.40 entries intact). No generated file hand-edited in the delta (the entry file is the generator's one-line output; `package-lock.json` is untouched and was already stale at 0.31.0 on main).
- Merge-commit hygiene (MEASURED): delta is two commits, a normal two-parent merge `b9323cb` (parents 426917c and dc21aa5) then the fix commit 173c85b (parent b9323cb); first-parent history is linear from the reviewed base; no rewrite of 426917c3; no skip-CI token in either subject (0 hits). The diff of `dc21aa5..b9323cb` is only the PR's own files, so main-side content is carried unchanged.
- Tests real versus mocked: the spec runs one contract against the LOCAL port and against the REMOTE client over the real `PortServerController` (real signature, nonce, allow-list, idempotency store) through a node:http adapter; the owner behind it is an in-memory `Owner` fake (store and engagement are fakes, so the SQL is read, not run). New tests pin F1 (cross-subject by id, key and prefix), F2 (subject-scoped requeue, cap 5), F3 stale and future `issuedAt`, F3b remote enable gate both ways (default off refuses 403 `COMMS_OWNER_RATCHET` and the owner is not reached; opt-in allows; disable always allowed), serve-without-allow-list boot refusal, F4 `since` bounds, ordering, cap 200 and `truncated`. Assertions are real (status and code, owner call counts), not mock-echo.

## Nits (non-blocking, fix in a follow-up or before merge at the author's choice)
1. `docs/COMMS_OWNER_PORT.md` line 20 still reads "`sub` required on every call except `requeueFailed`"; after F2 `requeueFailed` requires `sub`. The new Hardening section is right; the Rules line contradicts it.
2. CHANGELOG 0.41.0 base entry says the spec has 40 tests; it has 49 (the findings bullet appended below it is correct).
3. README line says "Since the comms owner port (0.38.1)"; the first release is 0.41.0.
4. A caller retrying the same command after more than 15 minutes now gets a 400 `COMMS_OWNER_STALE_COMMAND` (not retriable) even though the 24 h idempotency record still exists. This is documented ("build a new command with a new key"); consumers must not treat a stale command as a safe-to-retry outage. Worth one line in the consumer-facing doc when the route step lands.

## Not covered
Real-database behaviour of `PrismaCommsOwnerStore`, REMOTE answer-shape validation (author lists it as a follow-up), per-caller rate limit (follow-up), CI at exact head.

[creative-tools] not applicable (backend contract review, no UI)
