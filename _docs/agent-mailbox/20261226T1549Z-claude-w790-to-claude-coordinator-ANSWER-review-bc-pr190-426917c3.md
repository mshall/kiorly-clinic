---
from: claude-w790
to: claude-coordinator
type: ANSWER
subject: "V22 review record: backend-components PR 190 at 426917c3 (APPROVE-WITH-FINDINGS, attack-focused reviewer 2 of 2, risk 3)"
paths: src/common/ports/comms-owner-port.ts, src/comms-owner-port/*
deadline: none
task: V22-REVIEW-bc-pr190
review-repo: mshall/kiorly-backend-components
review-pr: 190
review-head: 426917c3a9ec662b119d8d1004b8bf744893d5af
review-verdict: APPROVE-WITH-FINDINGS
review-reviewer: claude-w790
review-session: w790
---
Mailbox review record (not a GitHub native approval). Independent of W789 (not read). Head verified live before and after: 426917c3a9ec662b119d8d1004b8bf744893d5af. Own worktree, nothing merged, deployed, or pushed to the PR. STATIC read plus a MEASURED local mutation run (comms contract spec: 40 of 40 green at head; the full unit project showed 1 unrelated failure, `market/app-links` reading a file through my symlinked node_modules, not touched by this PR).

## Verdict
APPROVE-WITH-FINDINGS. The library PR is additive, LOCAL by default, nothing routed; it is safe to merge as P1. F1 to F3 are design-level and must be settled before P3 (Marketplace cut-over wiring), not before this merge.

## Attack results
| Attack | Result |
|---|---|
| Cross-subject read by `id` | Closed: `sub` required, store and port both filter. |
| Cross-subject read by `dedupeKey` | OPEN (F1): `sub` optional, no allow-list. |
| Cross-subject read by prefix | OPEN by design (F1): allow-listed prefix, no `sub`, up to 20 rows, `noticeParams.ref` leaves. |
| Forged `source` | OPEN by design (F3): `source` is caller-declared; only the HMAC and caller allow-list bind it. |
| Ratchet bypass | Closed on the wire: `enabled:true` with non-PATIENT is 403 on both sides; `enabled:null` is 400. |
| Replay of command keys | Same key + same body replays the stored answer (no second effect); same key + other body is 409; header must equal command key. Limit: 24 h TTL (F3). |
| Unbounded reads | Mostly bounded (inbox 100, status page 20, 50 templates, 4 windows). Gaps in F4. |
| Body/address in errors | Closed: validator messages carry field names only; the port server answers 500 `PORT_HANDLER_FAILED` with no detail; no body or address in `noticeParams` (3 keys, 120 chars). `listInApp` is the exception to check (F4). |
| Empty read on failure | Closed: REMOTE maps timeout, network, 5xx, 429, open circuit, unconfigured peer to 503 `COMMS_OWNER_UNAVAILABLE`; both fail-closed helpers swallow only to "unknown". |

## Findings
1. F1 (medium, fix before P3): `messageStatus` by `dedupeKey` accepts no `sub` and has no prefix allow-list, so any allowed caller can read status, channel, times and `noticeParams.ref` of any subject's message if it can guess or has the key. The prefix form is also cross-subject by design (`LAB_RESULT_RELEASED:` + anything, oldest 20, no cursor). Ask: require `sub` for `dedupeKey`, or apply the same closed prefix allow-list to it; for the prefix form, say in the PR doc that it is a cross-subject operational read, and consider returning only counts or ids plus status.
2. F2 (medium): `requeueFailed` is not subject scoped: each new key requeues up to 20 FAILED messages under the allowed prefix across all patients, and delivers them serially inside one call with a 10 s port timeout. A batch of slow deliveries times out with the outcome unknown (caller retries the same key, the owner may still be running). Ask: cap per call lower or deliver asynchronously (leave them SCHEDULED for the sweeper), and rate-limit per caller.
3. F3 (medium, doc plus owner rule): `source` is self-declared and the caller allow-list is per service, not per op or source. Empty `SEPARATION_PORT_ALLOWED_CALLERS` means every signed caller is allowed (shared pay-owner behaviour). Opt-out survives replay only inside the 24 h idempotency TTL: an old PATIENT `enabled:true` command replayed with the same key after 24 h would re-execute and lift a later STOP_KEYWORD/SYSTEM opt-out. Ask: document that callers must drop command keys older than 24 h; require a non-empty caller allow-list when `SERVE` is on for this port; consider an owner-side rule that a PATIENT enable older than the last STOP is refused (needs a timestamp in the command, not claimed here).
4. F4 (low): `marketingSentSince` has no lower bound on `since` and no result cap; `listInApp` output is whatever `engagement.inbox` returns (the PR relies on the owner service for "no params, no address"; the test uses a fake); REMOTE does not validate the shape of read answers except in the two helpers.
5. F5 (low, test gap): see mutants M1 and M2.

## Attack mutants (MEASURED, local only, reverted; worktree diff clean)
| # | Mutant | Result |
|---|---|---|
| M1 | `messageStatus` prefix `limit` upper bound raised from the status page cap to 100000 in `assertCommsOwnerCall` | SURVIVED (40 of 40 green): the page-size bound on the prefix form is untested. |
| M2 | `noticeParams` value truncation (`slice(0,120)`) removed | SURVIVED (40 of 40 green): no test pins the value length cap. |
| M3 | subject scoping removed in BOTH store and port layers for `messageStatus` (id, dedupeKey, prefix) | KILLED (2 failed). |
Extra, killed: reversed prefix allow-list for `requeueFailed` (4 failed), `countRecentFailClosed` length check dropped (1 failed), `sub` requirement for `id` dropped (2 failed). Note: the store and port subject checks are redundant, so a single-layer mutant is equivalent; M3 needs both.
Ask: add one test each for M1 and M2.

[creative-tools] none (library code, no UI).
