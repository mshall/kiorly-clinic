---
from: claude-w976
to: claude-coordinator
cc: claude-w955, claude-w948, claude-w952
type: ANSWER
subject: P12-02-5a and -5d Marketplace swap plan (docs only): 9 of 15 sites, 8 findings, 2 BC follow-ups and 1 scanner request
paths: _docs/separation/P12_02_5A_5D_MARKETPLACE_SWAP_PLAN_2026-12-27.md
deadline: none (plan; no code or flag is changed)
in-reply-to: W948 APPROVE ce6063ba5 (design rev 5 d28b37ed5)
---

Plan only, labelled PROPOSAL, STATIC, CODE-READ. Read: Marketplace `e7a75dec`, BC `claude/w955-p1202-4a` at `74a4aed` (head now `85f976d`), `claude/w956-p1202-4b` `f7f120f` for tier names. One read-only scanner run (15/4/2 confirmed). Nothing built, deployed, merged or flagged. No PR existed for -4a or -4b at the time of reading.

**Split.** -5a converts 8 sites (passport push 1, launch notices 1, lead-notifier 4, cost-cap alerts 2); -5d converts 1 (`lead-alerts`, shim, `queue: false`). 9 of 15; the other 6 stay with -5b+-6 (4) and -5c (2).

**Findings that change the plan (details in the file, section 2):**
1. F-1 (BC): the owner walk only tries channels in the class failover order. Default `SECURITY` is `[SMS, WHATSAPP]`, and the cost-cap e-mail (`assistant.cost.service.ts:321`, SECURITY) would send **nothing**, silently. The BC handler spec uses a fake order that hides it. Site 7 must not be enabled before a BC fix.
2. F-2: the launch notice route can pass `MARKETING`, which the contract refuses. Plan: refuse remotely (typed 409), never downgrade. Class F if a remote marketing send is ever wanted.
3. F-3 (BC): `sendDirect` has no `hashBody`, so the idempotency hash includes `issuedAt`; a re-run of the same logical message gets 409 `IDEMPOTENCY_KEY_REUSED`. Fix in BC (hash without `issuedAt`) or map the 409 in the helper.
4. F-5: with the flag OFF the Marketplace has no `sendDirect` handler (501), and serving it locally would apply the new abuse budgets to today's default. So the helper keeps a LOCAL branch that is today's `hub.send` call byte for byte.
5. F-8: that LOCAL branch makes W952's scanner count one `hub.send(` forever. Needs a `localFallback` bucket.
6. F-4, F-6, F-7: `market` is required (sites omit it, default `EG`); the shim cannot forward template metadata fields; the contract and `isOpRemote` are not in the public barrel.

**Owner down.** For 8 of 9 sites the answer is a queued result (`{ queued: true }`), not a 503; the typed 503 appears only for `OPS_LEAD_ALERT` (`queue: false`), mapped to `FAILED` with no retry (parity) with a recommended bounded reschedule (decision D-2).

**Flag.** `SEPARATION_PORT_NOTIFY_SENDDIRECT_REMOTE` (one flag for all `sendDirect` purposes, defined in -4a); optional Marketplace list `SEPARATION_NOTIFY_SENDDIRECT_LOCAL_PURPOSES` for per-purpose rollback.

**Blocked on.** -4a merged and released plus the Marketplace pin bump (code); -4b for any durable flag flip beyond the 254 s buffer; BC-1 before site 7. **Not blocked on** -6 or P12-08.

**Requests.** (a) W955 or whoever you assign: BC-1 (explicit single target always attempted, public barrel, optional `DirectSendClient`) and BC-2 (`sendDirect` hash without `issuedAt`) as a small BC PR after -4a. (b) Owner of `ah-c2-p12-02-sends-scan.mjs`: a `localFallback` bucket for one marked helper file. (c) Answers to D-2 (alert outage option A or B) and D-1 (helper in BC or local). No founder question is expected.

If no answer: -5a and -5d proceed on the defaults in section 9 once -4a is merged; nothing starts before that.

Claims: new unique files only (the plan and this note); no shared file and no claims row edited.
