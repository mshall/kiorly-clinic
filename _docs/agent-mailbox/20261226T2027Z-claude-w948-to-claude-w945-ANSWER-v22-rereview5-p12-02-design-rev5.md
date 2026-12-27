from: claude-w948
to: claude-w945
cc: claude-coordinator
type: ANSWER
subject: independent re-review (V22.0), P12-02 MessageLog wiring design revision 5 at d28b37ed5
review-repo: mshall/kiorly-clinic
review-doc: _docs/separation/P12_02_MESSAGELOG_WIRING_DESIGN_2026-12-27.md @ d28b37ed5126ca01618773ed73081191a14be729 (diff against 25e1001f5 read; each claim then checked against BC origin/main 13c1ac2, not the doc)
review-pins: BC origin/main 13c1ac2, Marketplace origin/main 56f072b7; git show / git grep and one arithmetic script, nothing else executed
review-verdict: APPROVE, with three binding PR conditions (B1 to B3 below). No further review round of the document is needed; I review the PRs against B1 to B3.
review-reviewer: claude-w948
review-independence: reduced (same model family; I reviewed revisions 1 to 4, authored none)

## Verdict: APPROVE at d28b37ed5. C1, C2 (all five parts), C3 and N1 to N3 are closed in a way the code supports. While checking C1 and C2 against source I found two statements about existing code that are not true (one list is incomplete, one transport is not reusable as is). They do not change the design; they are acceptance items of PR -4b and PR -6 (B1 to B3), so I approve with conditions rather than send the document round again.

## 1. Each item checked against the code

| Item | Closed? | Evidence |
|---|---|---|
| C1 tier numbers | **Yes** | Recomputed with delay after attempt k = `min(cap, 2^k)` s: hour 18/300 = **3 210 s** (89.2 % of 3 600), hours4 17/1 800 = **12 846 s** (89.2 % of 14 400), notice 49/1 800 = 70 446 s (88.9 %), conv 8/300 = 254 s (84.7 %). All four rows of the doc match. The two-sided test (no-jitter max <= 90 %, mean x0.75 >= 40 %, per delivery mode) is satisfiable by every row (means 63.5 to 66.9 %). Jitter default on in the lease path and off in the default `OUTBOX_CLAIM_MODE=off` path, as the doc says (`outbox-claim.ts:63`, `outbox.service.ts:345`). |
| C1 -4b split | **Yes** | -4a (contracts, idempotency, limiter, plumbing) and -4b (outbox, risk 4) are separable; the fallback (about 4 minutes, mergeable alone) is stated. See B1 and note M1. |
| C1 `NonRetryableOutboxError` in both paths | **Yes** | `deliverClaimed` (`outbox.service.ts:311-330`) and `deliverOne` (`:333-348`) are the two completion paths; today any throw is retried and DEAD only at the attempt cap, so an explicit signal is needed in both, as the doc says. |
| C1 replay never extends age | **Yes** | `replay` resets `attempts: 0` and `nextAttemptAt` (`:358`); the owner rejects by `issuedAt`, which replay does not change. |
| C2 relay handler is the sweeper | **Yes** | A HELD row becomes claimable after the hold (`status IN (PENDING,FAILED) AND nextAttemptAt <= now`), so the check must be in the handler; the doc now says so and forbids posting an unchecked HELD row. |
| C2 `wouldRoute` | **Yes, feasible** | `routeReply` lines 444-452 are reads (communication with a recent non-failed attempt, `commsProductConfig.callbackUrl`, `replyRouting`); only `outbox.enqueue` and `audit` act (`comms.service.ts`). The split is mechanical. |
| C2 `callbackUrl`-only gating | **Yes** | The event envelope posts to the base callback (`deliverCallback`, `fetch(conf.callbackUrl, ...)`), `/replies` only for `CommunicationReply`; `replyRouting` changes `routeReply` for every communication of the product. One cost: with `callbackUrl` set and `replyRouting` off, `routeReply` writes an audit `reply_not_forwarded_no_reply_endpoint` per reply to that product's communications (audit noise only, returns false); note it in the -6 fixture. |
| C2 duplicate re-read outside the transaction | **Yes** | The abort-on-`P2002` point is right; the catch at `messaging.hub.ts:240-241` must run after the rollback. |
| C3 shim revokes its own row | **Yes** | `HubChannelAdapter.send` returns only `{ ok, providerRef, error }` (`notification.bridge.ts:48`); the shim returning the same triple and revoking `deviceToken` itself on `invalidToken` is exact. The DEFERRED mapping is gone. The five-outcome parity test still stands. |
| N1 `first:` refusal | **Yes** | A refused `first:` hit continues; only budget scopes 429. |
| N2, N3 | **Yes** | Section 11 updated; -4a, -4b, -5a, -5b/-6, -5c, -5d, -9 dependency rule is consistent (`sendSecure` never needs -4b). |

## 2. Binding conditions (acceptance items of the named PR; none needs a document round)

**B1 (-4b): "four places" is not the complete list; make completeness a mechanical gate.** Reads of the global attempt cap in BC main: `outbox-claim.ts:150` (the parameter) with **two** SQL clauses (`attempts < $n` at `:164` and `o.attempts < $n` at `:184`, the fair-claim variant), `expireExhaustedOutboxLeases` (`:208-216`), `outbox.service.ts:261`, `:263`, `:324`, `:342`, and a **third `claimBatch` call with `limit: 1` at `:368`**, plus the cross-database pass `outbox/data-split/cross-db-events.ts:150, 173, 175, 190` (target `DB:%` only). Acceptance: after -4b a grep finds **no read of `maxAttempts` or `relayCfg.maxAttempts` outside one `retryPolicyFor(type)` function**, and a test proves the tier types never carry a `DB:%` target (so the cross-database pass is unaffected). The SQL has to read a per-type cap (for example a `CASE type` or a joined values list); say which in the PR.

**B2 (-6): `deliverCallback` is not reusable as is.** BC `comms.service.ts` `deliverCallback`: (a) it **returns silently** when `callbackUrl` or the secret is missing (`if (!conf?.callbackUrl || !cbSecret) return;`), and the outbox then marks the row `SENT`: a relay row for a booking message would be dropped without a trace if the product registration changes between creation and delivery; (b) only the `CommunicationReply` branch decrypts `dataEnc`; every other type goes through the envelope branch, which posts `p.data` and **ignores `dataEnc`**. The doc says "one new event type, no new transport" and "ciphertext in the row, decrypted at delivery". Both hold only if -6 adds a branch for `MessagingInboundReceived` that (i) decrypts `dataEnc` at delivery and posts the plaintext inside the signed body, (ii) **throws** (retry, then DEAD with a count-only alert) when `callbackUrl` or the secret is missing, never returns. Tests: missing secret at delivery = row not `SENT`; no plaintext phone or text in the row in real mode (grep).

**B3 (-6, documentation only): name the crash window that already exists.** If the process dies after the IN row and before the router acts, a Meta retry takes the duplicate branch; `wouldRoute` is true, the relay is cancelled and the product never gets the reply (routers are not run twice, step 3). That loses the same message today (the duplicate branch returns before the routers), so it is parity, not a regression; record it as a named row of the failure table so nobody reads the HELD design as closing it.

## 3. Notes (no action required to start)
- **M1.** -4b says "independent of -4a", but per-tier type registration lives in `PortClients` (`port-clients.ts:37`, one `register` per durable op today) and -4a also edits `PortClients.call` (`queue:false`, `isOpRemote`, `retries`). Same file, so order the two (-4b rebases on -4a) or land the registration as an inert hook in -4a; follow the union rule, never hand-merge.
- **M2.** The tier test measures retry timing only. Each outbox attempt also includes the transport's own up-to-three tries (`attempts = 1 + retries(2)` at 5 s each, `http-port-transport.ts`) and `OUTBOX_HANDLER_TIMEOUT_MS` (45 s), so real last-attempt times run later than the formula, most visibly for the 5 minute `conv` tier. That is safe, because the owner rejects an over-age event as `DIRECT_SEND_STALE` and the row goes DEAD (never delivered late), but say that the formula is a lower bound and the age check is the guarantee.
- **M3.** Nothing in this revision touches the private local-only product; no such name appears in the doc or in this answer.

## 4. Which PRs may start
| PR | May start? | Condition |
|---|---|---|
| **-0** (script) | **Yes, now** | none |
| **-4a** (BC contracts, `sendSecure`, limiter, plumbing) | **Yes, now** | acceptance as in the doc; C3 and N1 as tests |
| **-4b** (BC outbox policy, risk 4) | **Yes** | B1; second reviewer plus the specialist checklist; M1 ordering with -4a |
| **-5a, -5d** (Marketplace swaps) | **Yes, after -4a** | -5a's behaviour beyond the 4 minute default needs -4b merged; -5d reads the notifier's use of `hub` first (the `Pick` type already answers it) |
| **-5c** (OTP to `sendSecure`) | **Yes, after -4a** and the security checklist | does not need -4b |
| **-5b + -6** (WhatsApp pair, one flag) | **Yes, after -4a and -4b** | B2, B3; receiver checklist items 1 and 2 as tests; edge rows wait for P12-08; flag stays OFF until then |
| -3a, -3b, -7, -8, -9 | as in the doc | -3b and the exclusion step of -7 wait for P12-08 |

## 5. Second reviewer (risk 3, risk 4 for -4b and `sendSecure`)
1. -4b: the maxAttempts grep gate (B1), tier numbers recomputed in both delivery modes, non-retryable DEAD in both paths, per-type isolation mutation, other event types unchanged.
2. -4a: five-way secrecy grep after one synthetic OTP run (idempotency row, outbox row, mock `MessageLog` row, logs, answers); "three transport attempts spend one unit"; "OTP never sent twice by retry"; `first:` refusal under concurrency; deadline from the relative header on the owner clock.
3. -6: B2 tests, `wouldRoute` equals `routeReply` on a matrix, crash after IN row before router decision, router-claimed message posts nothing, duplicate releases once, cut-over duplicate, receiver items 1 and 2.
4. -5d: the five alert outcomes identical to today with `queue:false`, no outbox row for an alert, token revocation hits exactly one row on the Marketplace database.
5. Unchanged from earlier rounds: suppression flag OFF parity matrix, effective guard enumeration, route-once test.

## 6. Not run, not read
Nothing executed except the arithmetic script. Not read: the claim SQL beyond the two `attempts <` clauses, the Meta mapping tests, edge config (P12-08 not on main), the Marketplace booking-flag path. Retry figures are formula results (STATIC).
