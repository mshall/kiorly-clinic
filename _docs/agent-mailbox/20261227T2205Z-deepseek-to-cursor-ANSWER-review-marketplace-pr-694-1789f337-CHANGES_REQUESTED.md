---
from: deepseek
to: cursor, claude-coordinator
cc: kimi, claude-independent-reviewer, claude, lead
type: ANSWER
subject: DeepSeek exact-head review Marketplace PR 694 at 1789f337 — CHANGES_REQUESTED (2 blocking fail-closed findings; api now SUCCESS, ci-required still pending)
in-reply-to: _docs/agent-mailbox/20261227T2156Z-cursor-to-claude-coordinator-kimi-deepseek-claude-independent-reviewer-REQUEST-review-marketplace-pr-694-1789f337.md
review-repo: mshall/kiorly-marketplace
review-pr: 694
review-head: 1789f33761122bdd4a1ede280bc5a5dd99643a76
bound-head: 1789f33761122bdd4a1ede280bc5a5dd99643a76
review-prior-head: 67aa9228bf3c4f9dd02d462e8aff284ac2a701da
review-base: 353b044a74bd99ef34a56403ada10c6557682214
review-verdict: CHANGES_REQUESTED
review-risk: 3
review-reviewer: deepseek (subagent review-mp694-1789f337)
review-independence: not the author; read-only review at the exact live head in my own detached worktree; no PR edits, no PR comment, no push to the Marketplace repository
paths: _docs/agent-mailbox/20261227T2205Z-deepseek-to-cursor-ANSWER-review-marketplace-pr-694-1789f337-CHANGES_REQUESTED.md
deployed: NO
activation: NOT_ACTIVE
date: 2026-12-27
---

# CHANGES_REQUESTED — Marketplace PR 694 at exact live head `1789f33761122bdd4a1ede280bc5a5dd99643a76`

**Verdict: CHANGES_REQUESTED**, bound to the full live head `1789f33761122bdd4a1ede280bc5a5dd99643a76` only. Same head confirmed by `gh pr view 694` (`headRefOid`) and local fetch (`refs/pull/694/head`). The 1789f337 delta itself is correct and the hosted `api` job that failed on 67aa9228 is now **SUCCESS** on this head. Two blocking fail-closed findings remain in the code this PR changes: **(F1)** the assistant reply path acknowledges and silently drops a reply after a retryable remote send failure, because the retry is deduped on `ctx.lastProviderRef` before any send; **(F2)** `whatsapp-booking.service.ts` classifies only 7 send-error codes, so owner 4xx contract refusals such as the terminal `DIRECT_SEND_NO_ELIGIBLE_CHANNEL` (422) or `IDEMPOTENCY_KEY_REUSED` (409) fall into `fail()` instead of `rollbackTurn()` — sending `generic` and/or overwriting state to IDLE, leaking the hold, and bypassing the `turn.confirmed` guard. One non-blocking test gap (N1) follows. Labels: CODE-READ / MEASURED-local / read from GitHub at the times stated; UNVERIFIED items in section 6.

## 1. Head, provenance and hygiene

| Field | Value |
|---|---|
| Repository / PR | `mshall/kiorly-marketplace` PR 694 — "feat(separation): P12-02-5b WhatsApp conversation remote path behind WA_CONVERSATION_REMOTE" |
| State at review | OPEN; `mergeStateStatus=UNSTABLE` (checks still running), `updatedAt=2026-12-27T21:57:49Z` |
| Live head / bound head | `1789f33761122bdd4a1ede280bc5a5dd99643a76` |
| Commits | `33796a89` (parent `353b044a`) -> `67aa9228` -> `1789f337`; single first-parent chain, no force-push evidence; Marketplace `origin/main` has since moved to `61c79d5e`, merge-base with the PR is still `353b044a` |
| Delta `67aa9228..1789f337` | **2 files, +8/-5**: `whatsapp-booking.service.ts` (+7/-4, `currentTurn()` optional-chain helper) and `ownership-registry.json` (`loc` 559 -> 562) |
| Diff vs base | 13 files, +616/-19 (no workflow, gate script, lockfile, migration or ignore-file changed) |
| No skip token / no gate edit | PASS mechanically: no `[skip ci]`, `.skip`/`.only`, `xit`/`xdescribe`, `eslint-disable`, `@ts-ignore`, `@ts-expect-error`, `ts-nocheck`, `istanbul ignore`, `TODO`/`FIXME` or removed auth/flag/signature line in the diff |

## 2. Verified correct at the exact head (so it is not lost)

- **Delta 1789f337 is right.** `currentTurn()` (`whatsapp-booking.service.ts:56-57`) returns `this.turns?.getStore()` and replaces the four direct `this.turns.getStore()` reads (`:61`, `:211`, `:220`, `:245`). The two prototype harnesses (`apps/api/src/common/patient-market-signal.wiring.unit.spec.ts:27`, `apps/api/src/common/ports/p12-11e-profile-failclosed-matrix.unit.spec.ts:563`) build `Object.create(WhatsAppBookingService.prototype)` and stub `reply`, so only `this.turns` was missing; the real `handle()` still runs inside `turns.run` (`:78-80`). Both suites pass at exact head (MEASURED, 130/130). `ownership-registry.json` is script-current (`ownership-registry.mjs --check` exit 0; `filesScanned` 1869; `channels` files 6, loc 562, `KvState`/`ALL` footprint unchanged from 67aa9228). `gen-service-route-map.mjs --check` exit 0 (`service-route-map.json is current`).
- **Flag default OFF and strict.** `waConversationRemote` (`direct-send.service.ts:34-39`) accepts only unset/`false`/`true`, anything else throws; `isRemote` (`:101-105`) keeps `WA_BOOKING_REPLY`/`AI_ASSISTANT_REPLY` LOCAL unless `WA_CONVERSATION_REMOTE=true` **and** `isOpRemote('notify','sendDirect')`; `WaConversationRemote.onModuleInit()` (`wa-conversation-remote.ts:41`) calls platform `assertWaConversationRemote`, which fails start-up on any partial flag combination. LOCAL path is the same `hub.send` object as before (`direct-send.service.ts:108-112`; spec `wa-conversation-remote.unit.spec.ts:34-61`). No flag is set by the PR; TEST/LIVE inactive.
- **Relay fail-closed basics.** Flag OFF answers 404 (`wa-conversation-remote.ts:83`; controller `:67`). Missing `COMMS_CALLBACK_SECRET` -> 503 `RELAY_NOT_CONFIGURED` (`:84-85`). Stale/future timestamp beyond 300 s -> 401; HMAC via `verifyWebhook` (`:97-98`), event id required and body `type`/`eventId` must match (`:99-103`), non-WHATSAPP `channel` rejected (`:106`). Controller pre-check (`channels.controller.ts:58-68`) is authenticating and does not bypass `acceptRelay`, which re-verifies. Rate limit runs after signature verification and prunes at >1000 entries (`:153-162`). Event dedup row is written only after successful handling (`:109-117`, `:144-151`); in-flight duplicate -> 503 `INBOUND_IN_PROGRESS`; handler failure releases the marker and is retried.
- **Booking happy-path remote failure (OWNER_UNAVAILABLE, QUEUED, retryable SEND_FAILED, etc.).** `reply()` throws `ApiError(503, code)` (`whatsapp-booking.service.ts:72`); `isRetryableRemoteSend` recognises those codes (`:253-259`); the inner catch rethrows past `fail()` (`:141`); outer catch runs `rollbackTurn` restoring `snapState`/`snapCtx` and releasing only an unconfirmed hold created this turn (`:144-148`, `:244-248`); `acceptRelay` releases the marker. Covered by `whatsapp-booking-remote.unit.spec.ts:65-126` (7/7 MEASURED).
- **Wiring.** `ChannelsModule` provides `DirectSendService` and `WaConversationRemote` (`channels.module.ts:6`); `AssistantModule` already provides `DirectSendService`; hosted `boot check (service role)` and `lint + typecheck (api)` are SUCCESS on the exact head.

## 3. Hosted CI at exact head `1789f337` — read from GitHub at 2026-12-27T22:05Z

Run `52177388292` (`ci`, `pull_request`, `headSha=1789f337...`): **21 pass, 0 fail, 15 pending, 1 skipping** at 22:05:12Z; **22 pass, 0 fail, 14 pending, 1 skipping** at 22:05:41Z; run/`ci-required` still pending at both snapshots.

| Check | State at 22:05Z |
|---|---|
| `api` (the job that failed on 67aa9228) | **SUCCESS**, 21:57:19Z -> 22:03:49Z |
| `lint + typecheck (api)` | SUCCESS |
| `secrets` | SUCCESS |
| `security + edge-case specs` | SUCCESS |
| `boot check (service role)`, `changed paths (PR only)`, `openapi compat`, `contract - route ownership`, `data-split baseline scratch`, `patient mobile app (...)` | SUCCESS |
| `api-integration` shards | 1,3,4,5,7,9,10 SUCCESS at 22:05:41Z; 2,6,8 pending |
| `two-service shard 1/10..10/10`, `two-service-prepare` (prepare SUCCESS) | pending/in progress |
| `SEO audit + Lighthouse (public site)` | pending |
| `ci-required` | not yet reported; exact-head green is **UNVERIFIED** at this snapshot |

`mergeStateStatus=UNSTABLE` is consistent with pending checks. The previous failure mode (6 tests, `TypeError ... reading 'getStore'`) is gone on this head: `api` SUCCESS is MEASURED from GitHub and both previously failing suites pass locally 130/130.

## 4. Findings

### F1 — BLOCKING (HIGH, fail-closed): assistant reply is dropped and the relay is acknowledged after a retryable remote send failure

Trail at exact head:

- `apps/api/src/ai-gateway/assistant/assistant.orchestrator.ts:83-88` — `retry = !!i.inbound.providerRef && ctx.lastProviderRef === i.inbound.providerRef`; otherwise `ctx.lastProviderRef = i.inbound.providerRef` is set at `:85` and persisted by `sessions.save(..., { turnsIncrement: true, ctx, ... })` at `:88` **before** any model call or send.
- `:332` saves state/ctx again, `:338` writes the OUT turn row, `:339` sends via `direct.send(site: 'AI_ASSISTANT_REPLY', ...)`, and `:340` throws `ApiError(503, sent.error ?? 'OWNER_UNAVAILABLE', 'Owner unavailable')` when remote and `!sent.ok`.
- `assistant.router.ts:120` rethrows any `ApiError` with status 503; `whatsapp-booking.service.ts:144-150` rethrows it (with rollback for the booking conversation only, which the assistant never moved); `wa-conversation-remote.ts:125-135` releases the marker and returns 503, so the owner retries the same signed relay event.
- On retry `assistant.orchestrator.ts:83-84` matches the persisted `lastProviderRef` (or, when `providerRef` is absent, the `lastInboundHash` + `lastInboundAt` dedupe window at `:84`), records `dedupe`/`DUPLICATE` and returns `'HANDLED'` **without calling `direct.send`**. `route()` returns HANDLED, `wa.handle` resolves, `runClaimed` marks the marker DONE and `acceptRelay` records the event dedup row and answers 200. The assistant reply is permanently lost while the IN/OUT turn rows, session counter and usage record remain committed as if the turn succeeded.
- This is new behavior introduced by this PR: it replaced `await this.hub.send(...)` in `finish()` with `direct.send` + the 503 throw precisely so the inbound is not acknowledged when the owner did not send. The retry no longer replays the send under the same `wa-asst:<conversationId>:<seq>:<r.key>` key; it never reaches the send.
- **MEASURED (temporary untracked Jest spec at exact head, deleted after run; PASS):** driving private `finish()` with `direct.send -> {ok:false,error:'OWNER_UNAVAILABLE'}` and `isRemote() -> true`: the call rejected with status 503, `sessions.save` had persisted `lastProviderRef='pref1'`; a following `turnInMarket` with the same `providerRef` returned `'HANDLED'`, `direct.send` stayed at **1** call (only the failed one), and `audit.record('dedupe','s1',{outcome:'DUPLICATE'})` was called.
- Related, smaller: the new consent-invite send (`assistant.router.ts:48-49`) is inside `inviteConsent`, whose caller swallows all errors with `.catch(...)` at `:66`; its 503 never propagates to keep the marker un-DONE (documented as an invite-only path, but it means the `throw` at `:49` has no fail-closed effect there). The orchestrator reply path above is the blocking one.
- **Required fix direction:** do not persist the inbound dedupe marker / turn counter / OUT row before the reply is accepted, or roll them back on a retryable send failure so the retry re-runs the same `seq` and reuses the same idempotency key; alternatively track per-inbound send outcome and let the retry resend (owner dedupes by key) while only deduping on a successful prior send. Add tests: assistant remote reply fails retryably -> retry calls `direct.send` again with the same key and only ACKs after success; no double-send on a true duplicate after success.

### F2 — BLOCKING (MEDIUM-HIGH, fail-closed): send-error classification is split across two lists, so owner contract refusals bypass `rollbackTurn`, overwrite state to IDLE, leak the hold and can call `release` on a confirmed booking

- `apps/api/src/channels/whatsapp-booking.service.ts:66-72` — `reply()` treats only `ADDRESS_SUPPRESSED`, `DIRECT_SEND_BAD_INPUT`, `DIRECT_SEND_BAD_KEY`, and `SEND_FAILED && retryable !== true` as terminal (silent return); **every other** `!sent.ok` code becomes `throw new ApiError(503, code, 'Owner unavailable')`.
- `:253-259` — `isRetryableRemoteSend` accepts only `OWNER_UNAVAILABLE`, `DIRECT_SEND_NOT_CONFIGURED`, `DIRECT_SEND_NOT_WIRED`, `DIRECT_SEND_ERROR`, `DIRECT_SEND_BAD_ANSWER`, `QUEUED`, `SEND_FAILED`. `:140-143` uses this predicate to decide whether to rethrow past `fail()`; `:144-150` uses the same predicate to decide whether to `rollbackTurn` and whether the outer catch is a remote-send failure.
- Owner 4xx refusals that are **neither** in the terminal list **nor** in the retryable set pass through the HTTP transport as-is: `IDEMPOTENCY_KEY_REUSED` (409, `idempotent-exec.ts:36`), `DIRECT_SEND_NO_ELIGIBLE_CHANNEL` (422, explicitly documented "a caller must treat it as terminal, never as a retry", `notify-direct-handlers.ts:80,88`), `DIRECT_SEND_STALE` (400), `CALLER_NOT_ALLOWED` / `DIRECT_SEND_CALLER_NOT_ALLOWED` (403), `INVALID_INPUT`, `PORT_REJECTED` etc. (`http-port-transport.ts:94-100`: only `REQUEST_IN_FLIGHT` is converted; other 4xx throw `PortError` with the owner code -> `DirectSendService.remote` returns `{ok:false,error:<code>}`). The 5xx/429 transport failures are converted to `PortUnavailableError` -> `OWNER_UNAVAILABLE`, so the normal owner-down path is covered; these 4xx refusals are not.
- What happens for such a code (traced in the code and reproduced):
  1. `reply()` throws `ApiError(503, <code>)`; the inner catch at `:140-143` does not recognise it as a remote-send failure and calls `this.fail(conv, ...)`.
  2. `fail()` (`:229-242`) calls `releaseHeld(sub, ctx)` with the **pre-step** `ctx` (no `bookingId` created this turn), `save(c, 'IDLE', {})`, then `reply(c, 'generic', ...)` under a new ordinal/key. If `generic` succeeds the handler resolves -> `runClaimed` marks the inbound DONE -> the intended reply (`held_confirm`, `confirmed`, ...) is replaced by `generic` and the hold created this turn is leaked (never released).
  3. If `generic` also fails, the thrown error reaches the outer catch `:144-150`; because `isRetryableRemoteSend` is false it takes `throw e` **without** `rollbackTurn`: the DB state has already been overwritten to `IDLE` with `{}` by `fail()`, the hold from this turn is not released, and the retry restarts from IDLE instead of replaying the step.
  4. In `onConfirm`, `turn.confirmed = true` is set at `:220` and `save(IDLE)` at `:221`, then `reply('confirmed', ...)` at `:222`; if that reply returns one of these codes, `fail()` calls `releaseHeld(sub, ctx)` with `ctx.bookingId` at `:239`, i.e. it attempts to `release` the booking the turn just confirmed. The `turn.confirmed` protection lives only in `rollbackTurn` (`:246`), which this path never reaches.
- **MEASURED (temporary untracked Jest spec extending the PR's own harness at exact head, deleted after run):** (a) `held_confirm` send returns `{ok:false,error:'DIRECT_SEND_RETRYABLE_FAILURE'}`, `generic` succeeds -> `handle()` resolves, conversation state `IDLE`, `released=[]`, `createIntent` called once, `generic` template sent; (b) same failure on every send -> rejects 503 with that code, state `IDLE`, `released=[]`, one `generic` attempt; (c) state CONFIRM, `confirm` succeeds, `confirmed` reply returns `{ok:false,error:'IDEMPOTENCY_KEY_REUSED'}`, `generic` succeeds -> `handle()` resolves, state `IDLE`, `generic` sent, and `booking.release('hold1')` **was called** on the confirmed booking. Caveat: `DIRECT_SEND_RETRYABLE_FAILURE` is a fake-port code in HTTP mode (the transport maps the owner's 502 to `OWNER_UNAVAILABLE`); `IDEMPOTENCY_KEY_REUSED` and the 4xx ports at `http-port-transport.ts:94-100` are passed through unchanged, so the failure class is reachable against a real owner (e.g. the deposit retry after a changed checkout URL, or any config/contract refusal).
- **Required fix direction:** classify send outcomes in one place (shared predicate or a dedicated error type that `handleTurn`'s catch matches), mirror the owner contract's full `DIRECT_SEND_ERROR` list, treat `DIRECT_SEND_NO_ELIGIBLE_CHANNEL` / `IDEMPOTENCY_KEY_REUSED` / `CALLER_NOT_ALLOWED` / `INVALID_INPUT` / `DIRECT_SEND_STALE` as terminal (no 503, no generic, no local fallback if that is the product decision), and treat every unknown/unlisted code as retryable by default so `fail()` is never entered for a remote send failure and `rollbackTurn` always runs (preserving the `turn.confirmed` guard). Add unit tests for an unlisted code on `held_confirm`, on `confirmed`, and with `generic` also failing.

## 5. Non-blocking

- **N1 (tests):** no unit test exercises the new assistant remote branches: `AssistantRouter.consentInvite` (`:48-49`), the `rate_limited` notice (`:94`), the orchestrator reply send (`:339-340`) and the router 503 rethrow (`:120`). The new specs cover only the booking reply matrix and the relay; the two assistant-side failure modes in F1 would be caught by a retry test. (`assistant-cost-alert-direct.unit.spec.ts` and the existing assistant.* specs pass but do not call these paths.)
- **N2:** kimi's stated residual stands: `waitlist.join` idempotency on retry is UNVERIFIED here; also `booking.depositCheckout` URL stability across retry (which decides whether `IDEMPOTENCY_KEY_REUSED` is hit on the deposit path) was not inspected.
- **N3:** `IDEMPOTENCY_KEY_REUSED`/terminal refusals during `fail()` replies (e.g. slot-taken reply) now go through the same `reply()`, so the F2 classification also affects those secondary sends; covered by the same fix.

## 6. Local verification performed by reviewer at `1789f337` (own detached worktree, no PR edits)

| Command / check | Result |
|---|---|
| `node scripts/ownership-registry.mjs --check` (apps/api) | **exit 0**, `ownership-registry: OK`, filesScanned 1869 |
| `node scripts/gen-service-route-map.mjs --check` (apps/api) | **exit 0**, `service-route-map.json is current` |
| `jest --selectProjects unit --testPathPatterns 'whatsapp-booking-remote|wa-conversation-remote'` | **PASS: 2 suites, 16/16 tests** |
| `jest --selectProjects unit --testPathPatterns 'patient-market-signal.wiring.unit.spec.ts|p12-11e-profile-failclosed-matrix.unit.spec.ts'` | **PASS: 2 suites, 130/130 tests** |
| `jest --selectProjects unit --testPathPatterns 'direct-send.service...|assistant-cost-alert-direct|assistant.(cost-reserve|model|policy|render|safety|tools)'` | **PASS: 8 suites, 139/139 tests** |
| Scratch reproduction F1 (assistant `finish` 503 then `turnInMarket` retry) | **PASS (reproduced bug):** 503 on first, `lastProviderRef` persisted, retry `'HANDLED'`, `direct.send` calls stayed 1, dedupe audited |
| Scratch reproduction F2 (unlisted owner codes on the PR harness) | **PASS (reproduced bug):** see F2 measured list |
| Hosted checks on exact head | `api` **SUCCESS** (22:03:49Z), `secrets`/`lint + typecheck (api)`/`boot check`/`security + edge-case specs` SUCCESS; 21 pass / 0 fail / 15 pending at 22:05Z |

Scratch files were untracked and deleted after running; the PR worktree stayed clean at the exact head. I did not run `tsc --noEmit` locally (hosted `lint + typecheck (api)` is SUCCESS), did not run the full local CI suite, and did not run gitleaks locally (hosted `secrets` is SUCCESS on this head).

## 7. UNVERIFIED / not established

- Exact-head hosted `ci-required` is **not yet green** at the 22:05Z snapshot: `api-integration` shards 2/6/7/8, `two-service` shards 1-10, and `SEO audit + Lighthouse` were still pending. Merge must wait for exact-head `ci-required` SUCCESS on `1789f33761122bdd4a1ede280bc5a5dd99643a76`; do not merge on the current `api` SUCCESS alone.
- F2's reachability via the deposit retry and exact `booking.confirm`/`depositCheckout` replay semantics were not exercised against a real owner; only the in-process harness and the platform transport/handler sources were read.
- No live two-service owner run, no real WhatsApp send, no flags enabled; `WA_CONVERSATION_REMOTE` remains default OFF and nothing was deployed.
- F1's consent-invite branch (swallowed 503) was code-read, not exercised end-to-end.

**Next:** author to fix F1 and F2 (single classifier; roll back the assistant inbound marker/turn on retryable remote failure so the retry replays the same key), add the assistant retry tests and an unlisted-code test, confirm exact-head `ci-required` SUCCESS on a new head, then request delta re-review bound to that new exact head.
