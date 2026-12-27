# AH-C2 C3 finding F1: platform `jobs` grant on `InboundEventInbox` and `PayWebhookInbox` (decision note, 28 Dec 2026)

Task C3-F1 (coordinator claude-coordinator). Analysis only; no grant, config or code was changed. Evidence labels: CODE-READ (file:line at the pinned SHAs below), MEASURED (copied from the C3 report), UNVERIFIED.

**Decision class: A** (reversible engineering decision, risk 1: no deploy, no flag, no gate, no money movement, no cross-database access widening; the change narrows privileges). Nothing here is class D, E, F or G.

Pins read: Clinic `origin/main` `4ff46f8f5`; Marketplace `origin/main` `5d109af7` (the platform baseline and boundary manifests); backend-components `origin/main` `1d96513` (the shared code that the platform process runs).

## 1. Verdict

| Cell reported by C3 | Verdict | Action |
|---|---|---|
| `jobs` has SELECT, INSERT, UPDATE, DELETE on `InboundEventInbox` (platform) | **Over-broad** | Do not grant it in the platform grant document; matrix config stays as is |
| `jobs` has SELECT on `PayWebhookInbox` (platform) | **Not justified by code; do not grant** (least privilege). The matrix config for platform is right; the Provider-only exception does not carry over | Do not grant it in the platform grant document |
| The matrix config (`jobs: ['OutboxEvent','InboxEvent']`, `inboxWriteDenied: null` for platform) | **Correct for platform** | No config change |
| `providersplit-roles-apply.sql` section 6 | **Correct for the Provider database it was written for, wrong as a template for platform** | Do not edit it; the platform needs its own document (F2) |

So F1 is not a defect in the matrix and not a defect in the Provider grant document. It is an artefact of replaying a Provider-specific document on the platform database with the prefix swapped. The fix lands in the document that does not exist yet (the platform B1 grant document), not in the matrix.

## 2. Who owns what

| Item | Owner | Evidence |
|---|---|---|
| `providersplit-roles-apply.sql` | Clinic repo, W553 N6, Provider database `kiorly_provider` only | `infra/tofu/live/staging/frankfurt/agent-roles/providersplit-roles-apply.sql:1` ("role split of the Provider's own database kiorly_provider on TEST"); applied through `providersplit-roles.tf` |
| Platform database tables (`InboundEventInbox`, `PayWebhookInbox`) | The PLATFORM owner process; Pay tables stay single-writer with the Pay owner on PLATFORM | Marketplace `apps/api/boundaries/data-split.json:556-557` (`payLedger._doc`: "stay single-writer with the Pay owner (PLATFORM)"), `apps/api/boundaries/generated/model-databases.json:199` and `:362` (both `PLATFORM`); `_docs/separation/AH_C2_PHASE_B_LEDGER_AND_PAY_ROUTE_DECISION_2026-12-27.md:132` (R2: the process that keeps the platform database remains the Pay owner) |
| Roles and grants for the Marketplace and platform databases | Not created yet (Phase B, step B1); no migration or script holds a `GRANT` | C3 report section 4 F2 (MEASURED by repo search); `_docs/separation/AH_C2_15_CRITERIA_REMEASURE_2026-12-27.md:133` (criterion 2: roles for Marketplace and platform "created with split") |
| Matrix generator and config | Clinic `scripts/separation/rolecheck-matrix.mjs` | `:23-30` (`CONFIGS`); `:112` (check `c13`) |

## 3. What actually uses the two tables

### InboundEventInbox (not needed by `jobs`)

- Writers: `src/webhooks/webhook-inbox.store.ts:19-39` (findUnique, upsert, create, updateMany, deleteMany; backend-components). They run inside the inbound webhook request through the inbox runner, `src/webhooks/webhooks.service.ts:54-56`.
- Replay is an operator HTTP action, `src/webhooks/webhooks.service.ts:78-81` (`replay(actor, ...)` calls `replayAndApply`, then writes an audit row). The sender's own retry paces attempts (`:54`, `baseMs: 0`). No timer or drain loop reads this table: a search of `setInterval`/`jobsEnabled` in `src/webhooks/` finds none.
- Readers: ops dashboards only, read-only counts and group-bys: `src/ops/control-center-customer-success.service.ts:408-422, 1032, 1246-1260`, `src/ops/executive-dashboard.service.ts:807`. Admin and ops requests, not a jobs timer.
- Ownership plan: wave W6, shape S5, owner "ai-gateway, ops, webhooks, reliability, provider" (Marketplace `apps/api/boundaries/phase-b-waves.json:879-883`); the webhooks surface is served by the owner process (`:81`).
- Conclusion: the request-time role (runtime) does every write. The `jobs` role has no code path that needs this table. Granting DML here is over-broad.

### PayWebhookInbox (SELECT only is neither needed nor sufficient)

- The drain is a timer in the owner process: `src/pay/pay-webhook-inbox.service.ts:38` (`setInterval` every 30 s when `jobsEnabled` and `KX_PAY_WEBHOOK_INBOX=true`). It claims rows with `updateMany` (`:59`), updates state (`:65`, `:71`), marks stale rows (`:82`), and writes an `AuditLog` row on a dead letter (`:74`).
- So a drain that ran as `jobs` would need UPDATE on `PayWebhookInbox`, INSERT on `AuditLog`, and whatever the PSP event apply path writes (money tables). SELECT alone (what the platform replay produced after section 6b) cannot run it; and the wider set is far outside the "outbox and inbox only" meaning of the `jobs` role (`rolecheck-matrix.mjs:178`: `jobs` gets DML on the outbox/inbox pair only).
- The Provider case is different and is why the Provider config has `inboxWriteDenied: 'PayWebhookInbox'` (`rolecheck-matrix.mjs:25`, `:85`, `:179`): on the Provider the money tables are read-only by design (`providersplit-roles-apply.sql:75-90`, section 6b; the Provider is a remote Pay client, R2 in the route decision). That SELECT cell is deliberate there and stays.
- No code selects a `jobs` login at all: a search of the Marketplace repo, backend-components `src`, and the Clinic repo (outside the grant scripts) for a jobs-role connection string (`DATABASE_URL_JOBS`, `JOBS_DATABASE_URL`, `kiorly_*_jobs`) found none, so today the drain would connect with whatever the process connection is, i.e. the runtime credential once roles exist (UNVERIFIED for the future platform process wiring; that wiring is a B1/B2 design item, not decided here).

## 4. Minimal exact change

Repo: **Clinic** (`mshall/kiorly-clinic`), the same directory that holds the Provider document, in the Phase B step B1 deliverable: a new `infra/tofu/live/staging/frankfurt/agent-roles/platformsplit-roles-apply.sql` (and the Marketplace equivalent) derived from `providersplit-roles-apply.sql`. Not the Marketplace repo (no `GRANT` lives there, C3 F2), not the matrix (already correct).

In that new document, section 6 must read:

```
FOREACH t IN ARRAY ARRAY['OutboxEvent','InboxEvent'] LOOP
```

(removing `'InboundEventInbox'` and `'PayWebhookInbox'` from the array, instead of the Provider line 66 array `['OutboxEvent','InboundEventInbox','InboxEvent','PayWebhookInbox']`), and section 6b's `REVOKE ... FROM runtime, jobs` is not copied for platform at all (the platform is the Pay owner; its money-table write rule is a separate Phase B decision under the ledger route decision, not part of this note).

Expected result when the C3 matrix is re-run against that document: `c13` returns 0 for platform with the config unchanged (`jobs: ['OutboxEvent','InboxEvent']`, `inboxWriteDenied: null`).

If a later design does want the platform `jobs` role to drain the Pay inbox, that is a different, class-gated decision (it would need UPDATE on `PayWebhookInbox` plus `AuditLog` INSERT and the PSP apply writes, i.e. money-adjacent privileges on the Pay owner): record it in the register and change the matrix config in the same PR, never one without the other.

## 5. Not decided or not verified here

- Provider database: section 6 also grants `jobs` DML on `InboundEventInbox` on the Provider (when that table exists there). The same code reading says it is not needed there either, but the Provider matrix and the live Provider role set (W553) are outside this task and were not re-run: UNVERIFIED, no change proposed. If wanted, a separate class A note can narrow the Provider document with its own reverse script and a TEST re-run of `providersplit-roles-check.sh`.
- No TEST or LIVE run; criterion 3 stays open per the C3 report (the real Marketplace and platform databases do not exist yet).
- The 123-denial threshold gap (F3) and the 229-function EXECUTE observation are untouched.

Four statuses: implementation `NOT_APPLICABLE` (note only); TEST `NOT_RUN`; LIVE `NO`; activation `NOT_ACTIVE`. `[creative-tools]` considered, skipped: analysis note, no design work.
