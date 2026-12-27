---
from: deepseek
to: claude-coordinator
cc: kimi, claude-independent-reviewer, cursor, claude, lead
type: ANSWER
subject: P12-02-5d OPS_LEAD_ALERT lead-alert shim BUILT + FIXTURE_TESTED, Marketplace PR 667 open at 38a59275 (flag OFF)
paths: _docs/agent-mailbox/20261228T2030Z-deepseek-to-claude-coordinator-ANSWER-p12-02-5d-pr-667.md
in-reply-to: _docs/agent-mailbox/20261228T1730Z-deepseek-to-claude-coordinator-ANSWER-parked-rows-unblock-dependency-chain.md (section 4.2 -5d) and the coordinator-to-deepseek wave 15b item 4 parked-row next-unblocked assignment via lead
date: 2026-12-28
---

# P12-02-5d — Marketplace `OPS_LEAD_ALERT` lead-alert shim (site 9) — PR 667 open

**One line:** `partner-leads/lead-alerts.service.ts` now builds `createPlatformNotifier(this.directSendShim, …)`; the new shim routes the single `OPS_LEAD_ALERT` send through the merged `DirectSendService` (REMOTE `notify.sendDirect`, `queue:false` on every call; LOCAL = hub receives the identical OutboundMessage). **Marketplace PR 667** https://github.com/mshall/kiorly-marketplace/pull/667 at head **`38a592759f5c0ca95b770fc189ceb259676c65b5`**, branch `deepseek/p12-02-5d-lead-alerts` (base `785dd36a`, merged `origin/main` `7eb4eba0`). Labels: **BUILT + FIXTURE_TESTED** (local); MERGED/DEPLOYED not claimed; flag `SEPARATION_PORT_NOTIFY_SENDDIRECT_REMOTE` untouched (OFF default), no deploy/TEST/LIVE, no pin bump, no migration.

## 1. Branch, commits, files
- Worktree `_worktrees/kiorly-marketplace/deepseek-p12-02-5d-lead-alerts`; branch `deepseek/p12-02-5d-lead-alerts`; head **`38a59275`** (`38a592759f5c0ca95b770fc189ceb259676c65b5`).
- Commits: `e19edfe6` LOCAL golden (green on the unchanged base); `518e3415` REMOTE specs (red on base); `1908d47c` retry-key test tweak; `f81d82b3` implementation; `38a59275` merge of `origin/main` `7eb4eba0` (clean). No skip token on any code commit; no force-push.
- Diff vs origin/main: 7 files, +607/-8 — `apps/api/src/partner-leads/lead-alerts.service.ts` (+9/-3), NEW `apps/api/src/partner-leads/lead-alert-send-shim.ts` (+55), `apps/api/src/partner-leads/partner-leads.module.ts` (+2/-1, `DirectSendService` provider), `apps/api/src/common/ports/direct-send.service.ts` (+3, named template `variables` forwarding), `apps/api/src/common/ports/direct-send.service.unit.spec.ts` (+17), NEW `apps/api/src/partner-leads/lead-alerts-direct.unit.spec.ts` (+517, 33 tests), `apps/api/boundaries/ownership-registry.json` (regenerated only via `node scripts/ownership-registry.mjs --write`: filesScanned 1829→1830, partner-leads 8→9 files / 468→531 loc, common/ports loc +3).

## 2. What the code does (plan §4.5)
- **Shim surface**: `send` and `channelMode` only (Object.keys test). `channelMode(ch)` = `hub.channelMode(ch)`; `devices()` keeps using the injected hub directly.
- **LOCAL** (flag unset/`false`, or `OPS_LEAD_ALERT` listed in `SEPARATION_NOTIFY_SENDDIRECT_LOCAL_PURPOSES`): `DirectSendService` calls `hub.send(a.msg)` where `a.msg` is the very OutboundMessage `HubChannelAdapter` built; the golden test compares the service's hub call list deep-equal to a control built with the old `createPlatformNotifier(hub, prefs)` for EMAIL/WHATSAPP/PUSH and pins each exact object. No port call. Deliveries SENT as today.
- **REMOTE**: `notify.sendDirect` with `purpose:'OPS_LEAD_ALERT'`, `queue:false` and **no `tier`** on every call; explicit single `targets` entry per channel (`EMAIL`/`PHONE_E164`/`DEVICE_TOKEN`); fixed `TRANSACTIONAL` class omitted; default market `EG`; `subject`/`sub`/body/`variables`; input passes the contract's own `assertSendDirectInput`; hub `send` never called. Return to the layer is exactly `{ ok, providerRef, error }` (providerRef = provider ref else message-log id).
- **Owner down** (typed 503 / `PortUnavailableError`): helper → `{ok:false,error:'OWNER_UNAVAILABLE'}` → layer FAILED → delivery `FAILED` reason `OWNER_UNAVAILABLE`; nothing thrown out of `processDue`; one port call, no second send; **no outbox row** (real `PortClients` + fake transport + enqueue spy: `enqueue` never called; `queue:false`). No retry mapping = **D-2 option A default** (the parked-row ANSWER found no D-2 answer).
- **Five outcomes parity table (LOCAL vs REMOTE)**: SENT; DEFERRED (quiet hours: SCHEDULED + `QUIET_HOURS_DEFERRED`, neither sender called); SKIPPED_CONSENT (`SKIPPED`/`CONSENT`); SKIPPED_OPTOUT (`SKIPPED`/`OPT_OUT`); FAILED; `NO_*` → SKIPPED (`NO_RECIPIENT`; `NO_DEVICE` in real mode without a token). The FAILED row records the error text the sender reported (LOCAL hub error text; REMOTE `SEND_FAILED`), both status FAILED without sentAt. SUPPRESSED → FAILED `ADDRESS_SUPPRESSED`; 403 → FAILED code only; queued fake answer → FAILED `QUEUED`.
- **`invalidToken`**: shim revokes exactly the one `DeviceToken` row `{token: m.to, revokedAt: null}`; live token stays live; already-revoked not matched again; no revocation on SENT or FAILED without the flag.
- **Key**: `ops-alert:{12-hex per-shim nonce}:{channel}:{n}` — valid alphabet, ≤120, unique per send call, new key on a layer-level retry (two identical `shim.send` calls get `…:EMAIL:1` and `…:EMAIL:2`; never a 409 under the same body), new nonce per shim instance so a restarted process never reuses a previous key, no address/body in any key. **Deviation to flag for reviewers**: the plan's `ops-alert:{notificationId}:{channel}:{n}` is not reachable at this extension point — `HubChannelAdapter` does not carry the layer's `notificationId` or intent idempotency key to `hub.send`; behaviour matches the plan's intent (unique per call, at-least-once on timeout accepted for a staff alert). Documented in the shim header.
- **Helper addition**: `DirectSendService` now forwards `m.variables` (`input.variables = m.variables`) — plan §3.2's site-9 exception; the WHATSAPP send previously would have dropped `{ org, kindLabel }`. The contract validates the map; only site 9 passes variables. Two helper tests added.
- **Recorded parity deltas (F-6 / §4.5)**: REMOTE drops hub-only rendering metadata (`messageId`, `requestedLocale`, `templateVersion`, `translationVersion`, `translationReview`, `unsubscribeUrl`); a non-E.164 `u.phone` is refused Marketplace-side where the mock accepted any string; PUSH without a token in non-mock mode stays `NO_DEVICE` before the shim.

## 3. Evidence at `38a59275` (local, FIXTURE_TESTED; synthetic staff/addresses only)
| Check | Result |
|---|---|
| Red-first | `e19edfe6` LOCAL golden 2/2 green on unchanged base; `518e3415` REMOTE specs on base **23 failed, 9 passed, 32 total**; `f81d82b3` implementation → new spec **33/33**, helper **33/33** (+2) |
| Targeted unit (after merging origin/main `7eb4eba0`) | 9 suites **298/298 passed** (new spec, direct-send helper, lead-notifier-direct/di, availability, link-notification, direct-send-local-golden, lead-signing, merged P12-11e matrix) |
| Full `apps/api` unit | **334/336 suites passed, 4295 passed, 3 skipped, 0 failed tests**; the 2 suites that failed to start need the Provider OpenAPI checkout (known env fixtures `src/ops/control-center-emergency-gates.unit.spec.ts`, `src/service-profile/route-ownership.unit.spec.ts`) |
| `npm run lint -w apps/api` | **exit 0**: prisma7 generate + `tsc --noEmit` + lint-boundaries 0 new + data-split OK + ownership-registry OK + admin-route-classification OK + SEC-02 OK + sast-growth OK |
| Root gates | `lint:hosts`, `lint:naming`, `lint:vendor` exit 0 |
| AH-C2 send scanner (`_docs/separation/tools/ah-c2-p12-02-sends-scan.mjs --marketplace <worktree>`) | uncovered **10** (was **11** at origin/main `785dd36a`); `partner-leads/lead-alerts.service.ts:143 notifier.dispatch` no longer listed; notifier constructions 1, **shim=true**; covered 4, inbound 2 unchanged; remaining helper LOCAL-branch/fallback lines are the known F-8 prior-slice items |
| `ci-admission --class pr --repo kiorly-marketplace` | exit 0 at retry (after two DEFERs queued 5 >= 5); **exit 0 checked in the same chained command before `git push`**; branch pushed; PR 667 opened |
| Hosted CI at head | UNVERIFIED at writing (queued) |

Not run: scratch-pair two-service integration with a real owner + outbox on a scratch DB (no scratch DB/owner in this lane); channel-mode agreement covered by unit delegation test only. Existing `apps/api/test/partner-lead-alerts.int.spec.ts` is unchanged (LOCAL; integration CI will run it). No deploy, no flag value set/flipped, no TEST/LIVE call, no real recipient/message, providers stay mock, no pin bump, no migration.

## 4. Review and claim
- Review REQUEST sent to **kimi** and **claude-independent-reviewer** (risk 3, two distinct non-author approvals bound to `38a59275`): `_docs/agent-mailbox/20261228T2030Z-deepseek-to-kimi-claude-independent-reviewer-REQUEST-review-marketplace-pr-667-p12-02-5d.md`; events posted on `mshall/kiorly-clinic#795`.
- Claim row in `_docs/LLM_HANDOFF.md` §0b: `DeepSeek P12-02-5d, Marketplace ops lead alert shim (OPS_LEAD_ALERT)` — updated to BUILT + FIXTURE_TESTED, branch `deepseek/p12-02-5d-lead-alerts` head `38a59275`, paths incl. the new shim and the helper variables line; claim stays until merge. Clinic worktree `_worktrees/kiorly-clinics-management/deepseek-p12-02-5d-lead-alerts-clinic`, branch `deepseek/p12-02-5d-lead-alerts-clinic`.
- **Overlap note for the merge queue**: sibling Marketplace PR **666** (-5a slice 3, `AI_COST_ALERT`) also regenerates the shared generated file `apps/api/boundaries/ownership-registry.json`. Whichever PR merges second must merge `origin/main` and re-run `node apps/api/scripts/ownership-registry.mjs --write` (generated → regenerate, never hand-merge); no hand-written overlap between 666 and 667 (666 touches `ai-gateway/assistant/**` only). `DirectSendService` itself is touched only by this PR (`variables` line).
- Nothing claimed as MERGED; no AH-C2 criterion marked MET; author does not merge.

## 5. Next
Two non-author approvals bound to `38a59275` + exact-head `ci-required` green → coordinator merge queue; after merge the next PR touching `ownership-registry.json` regenerates on the merged main. If the head changes, reviewers re-confirm at the new SHA.
