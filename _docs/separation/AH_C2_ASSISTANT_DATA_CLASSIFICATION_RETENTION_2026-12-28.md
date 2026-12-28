# AH-C2 Q-067: data classification and retention table for the 7 Assistant* tables (M21 purge, subject erasure)

Queue row **Q-067**. Author `claude-queue-pull-3`, 28 Dec 2026. Companion to the cluster design note `_docs/separation/AH_C2_ASSISTANT_CLUSTER_MARKETPLACE_DESIGN_2026-12-28.md` (sections 4.3, 5, D-3, D-5, P-2).

**Docs only. No code, no schema edit, no migration, no flag, no deploy, no data read.** N-1 (may conversation content be copied from PLATFORM to MARKETPLACE at cut-over) stays untouched and founder-only; nothing here decides it.

**Read at:** Marketplace `origin/main` **`43173168`** (`MP:`, vendored platform pin `2b30d90f`, 0.81.0). At this head the 7 tables already live in the MARKETPLACE baseline (`MP:apps/api/prisma/split/baseline/marketplace/migrations/00000000000000_baseline/migration.sql`, `AssistantCostDimDaily` at `:1131`), `boundaries/table-database-map.json` declares them MARKETPLACE, and the code is in `MP:apps/api/src/assistant/` (the older note's `ai-gateway/assistant` paths are stale). `AssistantUsageDaily` (already MARKETPLACE since PR 681) holds only counters and is out of scope. **Labels:** `CODE-READ` (committed source at that SHA), `UNVERIFIED` (not executed; no database, no volumes). Paths below are relative to `MP:apps/api/` unless stated.

## 1. Result in one view

| # | Finding | Label |
|---|---|---|
| F-1 | **`AssistantCostDimDaily` has no purge and no erasure, and its `dimKey` holds the raw subject id.** For a known subject the TENANT key is `sub:<sub>` (`src/assistant/assistant.orchestrator.ts:362`, `src/assistant/assistant.router.ts:77`), written by `assistant.cost.service.ts:154` (reserve) and `:261` (upsert, which also runs when the cap is 0, the default `costPerTenantDayMinor: 0` at `assistant.config.ts:37`). Neither `growth_purge_expired_v2` nor `growth_erase_subject` names the table. So a pseudonymous subject id plus daily token and cost figures survive erasure indefinitely. The design note section 2 describes the key as "Passport org or Kiorly orgRef hash"; that is only the parameter comment at `assistant.cost.service.ts:88`, the callers pass `sub:`. | `CODE-READ` |
| F-2 | **`AssistantLink` is outside both SQL functions.** It is deleted only by `AssistantRetentionJob` (1 day after expiry, `assistant.retention.job.ts:32`), a timer that runs only when `cfg().jobsEnabled` (`:18`). It carries `phoneHash` and no `sub`, so subject erasure cannot reach it. | `CODE-READ` |
| F-3 | **Effective tool-call retention is the turn retention, not 12 months.** `AssistantToolCall` cascades from `AssistantTurn` (`schema.prisma:3051`), and turns are deleted at `purgeAfter` (default 30 days, `assistant.config.ts:41`, set at `assistant.session.service.ts:62`). The 12-month `p_toolcall_months` rule only bites if a policy sets `retentionDays` above 365. | `CODE-READ` |
| F-4 | **Sessions without a subject are never erased by subject erasure.** `growth_erase_subject` deletes `WHERE "sub" = p_sub` (`baseline_supplement/migration.sql:306`); a session of an unverified number has `sub` NULL and only `phoneHash`. They leave through retention only (session window 24 h after last message, then purge once no turns remain, 30 days by default). | `CODE-READ` |
| F-5 | **Both SQL functions still write `AuditLog` directly** (`:314`, `:475`, `:530` of the MARKETPLACE supplement) and no MARKETPLACE baseline creates `AuditLog`; the function abort then rolls back every delete. This is the cluster note's P-2, restated in section 5. | `CODE-READ` (abort behaviour `UNVERIFIED` until T10) |
| F-6 | **`AssistantAudit.record` writes `AuditLog` from application code** (`assistant.audit.ts:36`) and swallows failure (`.catch(() => undefined)`), so on an owned-only MARKETPLACE database the Assistant audit trail would drop silently, unlike the SQL functions which abort. Separate from P-2 and not listed in the cluster note. | `CODE-READ` (no run) |

## 2. Classification and retention per table

Retention clock facts: session window 24 h (`assistant.policy.ts:41`, `LIMITS.sessionHours`); confirmation TTL 10 min (`:36`); link TTL 15 min (`:37`); turn retention `retentionDays` default 30 (`assistant.config.ts:41`, per-market policy can change it, `:69`). Purge entry points: **M21** = `growth_purge_expired_v2` (`MP:apps/api/prisma/split/baseline/marketplace/migrations/00000000000001_baseline_supplement/migration.sql:480`, called from `src/growth/maintenance/growth-maintenance.service.ts:48` by `src/growth/retention/retention.job.ts:27`, every 6 h, only when `jobsEnabled`, `:19`); **ERASE** = `growth_erase_subject` (supplement `:236`, called from `growth-maintenance.service.ts:31` by `src/growth/erasure/subject-deleted.consumer.ts:17`); **JOB** = `AssistantRetentionJob.runOnce` (hourly, `assistant.retention.job.ts:18,21`).

Class key: **P** personal data (identifier or linkable), **H?** possibly health-related (booking, doctor or free text that can carry symptoms), **O** operational only.

| Table (`schema.prisma`) | Fields holding personal or health-related data | Class | Retention from code | Erasure path |
|---|---|---|---|---|
| `AssistantSession` (`:2988`) | `sub` (subject id), `phoneHash` (keyed HMAC of the phone, `assistant.session.service.ts:9`), `channelConversationId` (WhatsApp conversation id), `context` JSON (ids, counters, inbound hash; booking and provider ids make it H?, `:3005` comment) | P, H? | Window 24 h from last message (`assistant.session.service.ts:23,51`). M21 deletes it when `expiresAt < now` and no `AssistantTurn` remains (`supplement:500`), so its life is bounded by the last turn's `purgeAfter` (30 days default). JOB closes stale ones (`retention.job.ts:23-29`) but does not delete | ERASE `DELETE ... WHERE sub = p_sub` (`supplement:306`); children cascade. Not reached when `sub` is NULL (F-4) |
| `AssistantTurn` (`:3017`) | `redactedText` (inbound text after `redactForStorage`, max 300 chars; stored as `[HEALTH_TEXT]` on emergency, symptom or advice patterns, `assistant.safety.ts:99-106`), `intent`, `toolName` | P, H? (redaction is pattern based, residual risk in note section 5) | `purgeAfter = now + retentionDays` (`assistant.session.service.ts:62`); M21 `DELETE WHERE purgeAfter < now` (`supplement:498`) | Cascade from the session (ERASE); otherwise M21 only |
| `AssistantToolCall` (`:3041`) | `argsRedacted` JSON (provider, hold, booking ids kept, everything else `[set]`, `assistant.audit.ts:21-30`), `resultRef` (max 80, `assistant.session.service.ts:68`), `confirmNonceHash` | P (opaque ids), H? (booking or provider) | M21 `DELETE WHERE createdAt < now - 12 months` first (`supplement:496`), but the cascade from its turn removes it at turn purge (F-3) | Cascade via turn via session (ERASE) |
| `AssistantEscalation` (`:3084`) | `transcript` JSON (redacted inbound turn text plus template keys, built at `assistant.escalation.service.ts:18-19`), `ackBy`, `closedBy` (staff subject ids), `reason` (max 40, a code) | P, H? (a second copy of the redacted text) | No own purge. Removed only when its session is deleted (cascade, `schema.prisma:3097`), so the transcript copy outlives its turn rows until the session goes (the session waits for the last turn) | Cascade from the session (ERASE, subject sessions only) |
| `AssistantConfirmation` (`:3103`) | `sub`, `targetRef` (hold or booking id), `payload` JSON (reschedule times), `nonceHash` (hash only, `assistant.confirm.ts:30`) | P, H? | JOB deletes 1 day after `expiresAt` (`retention.job.ts:31`); also cascades from the session | JOB, or cascade via session (ERASE). Holds `sub` itself but is not deleted by `sub` directly |
| `AssistantLink` (`:3124`) | `phoneHash`, `tokenHash` (hash only), `payload` JSON (`providerId`, `startsAt`, `typeId`, `bookingId`, `assistant.link.service.ts:10`) | P (phone hash), H? | JOB deletes 1 day after `expiresAt` (`retention.job.ts:32`); TTL 15 min; **not in M21** | **None** (F-2): no `sub`, no FK to a session; only the JOB timer |
| `AssistantCostDimDaily` (`:3070`) | `dimKey`: `sub:<sub>` for TENANT when the subject is known, else `market:<m>` (`assistant.orchestrator.ts:362`, `assistant.router.ts:77`); FEATURE and AGENT keys are not personal | P for TENANT rows, O otherwise | **No purge** (F-1) | **None** (F-1) |

Not personal: `AssistantUsageDaily` (day and market counters). No Assistant table stores outbound message bodies (`assistant.session.service.ts:58`) or a phone number in the clear.

## 3. The `AssistantCostDimDaily` no-purge gap (separate row, D-5)

| Item | Value |
|---|---|
| Table | `AssistantCostDimDaily`, key `(day, market, dim, dimKey)` (`schema.prisma:3070-3082`) |
| What accumulates | one row per day x market x dim x key, written at every assistant turn that has a key (cap 0 writes too, `assistant.cost.service.ts:260-262`) |
| Personal part | TENANT rows keyed `sub:<sub>` (F-1) |
| Existing deletes | none in `growth_purge_expired_v2` (`supplement:480-531`), none in `growth_erase_subject` (`supplement:236-317`), none in `AssistantRetentionJob` (`:21-35`); the table appears in `src/` only in raw INSERT and UPDATE statements and Prisma `update`/`upsert` calls (`assistant.cost.service.ts:154,196,235,254,261`) |
| Consequence | erasure incomplete for subjects who used the assistant; unbounded growth `UNVERIFIED` (no volumes read) |
| Fix shape (proposal, not decided here) | add to M21 a delete older than a stated window (the breaker needs only the current day, `dayKey`) and to ERASE a delete of `dim='TENANT' AND "dimKey" = 'sub:' || p_sub`. Both go through the same SQL change that fixes P-2, so they ship once. The window, and whether the key should be hashed instead, are choices for the owner of the cluster follow-up |

## 4. Gaps against the existing cluster note

| Note text | Corrected or added |
|---|---|
| Section 2 table, `AssistantCostDimDaily`: tenant key is "Passport org or Kiorly orgRef hash" | Code passes `sub:<sub>` or `market:<m>` (F-1) |
| Section 4.3: the AssistantLink row says "not covered by subject erasure" | Confirmed, and it is also outside M21 (F-2) |
| Section 2: `AssistantToolCall` "purged after 12 months or with its turn" | Effective bound is the turn retention (F-3) |
| Section 4.3: P-2 covers the three SQL functions | `assistant.audit.ts:36` is a fourth, application-level `AuditLog` write (F-6) |
| Sections 3 and 4.1 paths under `ai-gateway/assistant` | Code is now `apps/api/src/assistant/` at `43173168`; the Q-066 anchors need one more pass after the move (not done here) |

## 5. P-2 `OutboxEvent` envelope reference

P-2 (cluster note sections 4.3 and 10): the MARKETPLACE copies of `growth_purge_expired`, `growth_purge_expired_v2` and `growth_erase_subject` must replace each `INSERT INTO "AuditLog"` (`supplement:314`, `:475`, `:530`) with one `OutboxEvent` insert in the same function, using the envelope of `withAuditOutbox`: `type: AUDIT_RECORDED_EVENT`, `aggregateType: AUDIT_AGGREGATE_TYPE`, `aggregateId: auditAggregateId(row, profile)`, `dedupeKey: auditDedupeKey(row.id)` (BC `src/audit-outbox/with-audit-outbox.ts:69` at pin `2b30d90f`, `CODE-READ` via `gh api`). `OutboxEvent` is placed `ALL`. The delivery path is exercised by `MP:apps/api/test/audit-outbox-replay-chain.int.spec.ts` (imports `AUDIT_RECORDED_EVENT` at `:5`). Owner of the SQL change: the audit-owner row (PR 845 F1, P12-19 PR G); this note writes none of it. The function result JSON (`v_result`) becomes the event data; it holds counts and a SHA-256 of the subject (`supplement:315`), not the subject id. The F-1 deletes would add counts to that JSON only.

## 6. Out of scope and UNVERIFIED

- N-1 (copy versus drain of conversation content) is untouched.
- No function was executed; abort-and-rollback behaviour, row volumes and the cost-table growth rate are `UNVERIFIED` (T10 of the cluster note proves the first).
- Whether `safeMeta` (`assistant.audit.ts`) strips `dimKey` from the `budget_dim_overrun` audit metadata (`assistant.cost.service.ts:240-248`) was not checked, so whether the PLATFORM `AuditLog` also holds `sub:` keys is `UNVERIFIED`.
- Legal retention minima per market are not decided here; the day counts are what the code does, not what the law requires (professional validation is class F).
