# AH-C2 Q-033: move the Assistant* conversation cluster (7 tables) from PLATFORM to MARKETPLACE, design

Queue row **Q-033** (`_docs/agent-queue/WORK_QUEUE.md:51`), implementing coordinator ruling Q-032 **Option A** (`_docs/agent-mailbox/20261228T0100Z-claude-coordinator-to-cursor-ANSWER-ruling-q032-assistant-cluster-option-a.md`, conditions 1 to 4). Author `cursor`, 28 Dec 2026. Precedent: Marketplace PR 681 (CP-16a, `AssistantUsageDaily` to MARKETPLACE, merge `0857ec01`).

**Design only (docs only). No code, no schema edit, no migration, no flag, no deploy, no TEST window.** Money MOCK; launch guard, MFA-gated and `LAUNCH_LOCKED` flags untouched.

**Read at:** Marketplace `origin/main` **`bb704f61`** (abbreviated `MP:`); vendored platform pin `libs.lock.json` -> backend-components **`2fc7f0d9`** (0.79.0, `BC:`), cross-checked against BC `origin/main` `4fd0d072`; Clinic `origin/main` `12a6f7afa`. **Labels:** `CODE-READ` (committed source read at those SHAs), `UNVERIFIED` (anything not executed, including all runtime and volume claims), `PROPOSAL` (default to confirm at review). No database was queried; no real data used.

## 1. Findings (summary)

1. **The cluster is closed under FKs.** 4 FKs, all inside the 7 tables; 0 FKs to or from any table outside the cluster. **0 FK blockers.** (`CODE-READ`, section 3)
2. **0 kernel or platform readers.** All 47 Prisma delegate sites and 3 raw-SQL sites are in Marketplace `apps/api/src/ai-gateway/assistant/` (8 files); the 2 SQL functions that touch the tables are called only by Marketplace `growth` (MARKETPLACE zone). Vendored BC at `2fc7f0d9` has **no** `src/ai-gateway` directory and no delegate use; Clinic has 0 code references. Option A is **viable**; the Option B fallback (ruling condition 4) is **not triggered**. (`CODE-READ`, section 4)
3. **Data classification: personal data, possibly health-related.** Turns and escalation transcripts keep redacted user free text from WhatsApp; redaction is pattern-based, so residual personal data is possible, and sessions link a subject to booking targets. **The move is a Phase B data-copy item at risk 4** (non-Claude author plus independent review) if any row is copied. (section 5)
4. **M21 is fixed only in part.** After the move, `growth_purge_expired_v2` and `growth_erase_subject` find the Assistant* tables on the MARKETPLACE database, but both still `INSERT INTO "AuditLog"` (PLATFORM) inside the SQL function. That half stays with the audit owner work (DeepSeek PR 845 review F1). (section 4.3)
5. **Zone mismatch to settle (D-1).** The code lives in `ai-gateway` (zone `SHARED`, `classification.json:19-23`). Declaring the tables MARKETPLACE raises boundary rule R4 ("SHARED touches MARKETPLACE-owned model"), which is `warn`, not `error` (`boundaries/config.json` R4). PR 681 avoided it with an owner port; for 47 sites a reclassification is cheaper (section 9).

## 2. Tables (`CODE-READ` `MP:apps/api/prisma/schema.prisma`, `boundaries/generated/model-databases.json:8-15`)

All 7 are `PLATFORM` today, basis `inferred` (`boundaries/table-database-map.json:148-182`); `AssistantUsageDaily` is already `MARKETPLACE`, basis `declared` (`:183-187`). Wave manifest: all 7 in W6, shape S5, class A (`boundaries/phase-b-waves.json:118-173`, `:1711-1720`).

| Table | schema.prisma | Free text or identifier columns | Row growth (`CODE-READ` from code paths; volumes `UNVERIFIED`) |
|---|---|---|---|
| `AssistantSession` | 2988-3015 | `channelConversationId` (WhatsApp conversation id, unique), `sub` (subject id), `phoneHash` (keyed HMAC of the phone, `assistant.session.service.ts:9`), `context` JSON (ids, counters, inbound hash; `:3005` comment) | 1 per conversation per 24 h window; an expired session is archived under `<id>:old:<sessionId>` and a new row starts (`assistant.session.service.ts:26-33`). Deleted by `growth_purge_expired_v2` once expired with no turns left, or by subject erasure |
| `AssistantTurn` | 3017-3039 | `redactedText` (user free text after `redactForStorage`, max 300 chars), `intent`, `toolName` | 2 per message (IN and OUT, unique `sessionId, seq, direction`); purged at `purgeAfter` (policy `retentionDays`, default 30, `assistant.retention.job.ts:10`) |
| `AssistantToolCall` | 3041-3055 | `argsRedacted` JSON (provider, hold, booking ids kept; other values `[set]`, `assistant.audit.ts:20-30`), `resultRef` (max 80), `confirmNonceHash` | 1 per tool call; purged after 12 months (`p_toolcall_months`) or with its turn |
| `AssistantEscalation` | 3084-3100 | `reason` (max 40, code), `ackBy`, `closedBy` (staff subject), `transcript` JSON (redacted IN text plus template keys, `assistant.escalation.service.ts:18-19`) | 1 per open hand-off per session (`:15-16` dedupes); no own purge, removed by cascade with its session |
| `AssistantConfirmation` | 3103-3121 | `sub`, `targetRef` (hold or booking id), `payload` JSON (reschedule `startsAt`/`endsAt`, `assistant.tools.ts:263`), `nonceHash` | 1 per Confirm/Cancel button; deleted 1 day after expiry (`assistant.retention.job.ts:31`) |
| `AssistantLink` | 3124-3135 | `tokenHash`, `phoneHash`, `payload` JSON (`providerId`, `startsAt`, `typeId`, `bookingId`, `assistant.link.service.ts:10`) | 1 per hand-off link (TTL 15 min); deleted 1 day after expiry (`:32` of the retention job). Not covered by subject erasure (keyed by `phoneHash`) |
| `AssistantCostDimDaily` | 3070-3082 | `dimKey` (tenant, feature or agent key; tenant key is "Passport org or Kiorly orgRef hash", `assistant.cost.service.ts:88-93`) | 1 per day x market x dim x key; **no purge found** (D-5) |

Raw-SQL objects Prisma does not model: 4 CHECKs (`AssistantTurn_direction_check`, `AssistantEscalation_status_check`, `AssistantConfirmation_kind_check`, `AssistantLink_intent_check` incl. `CONSENT`), in `split/baseline/platform/migrations/00000000000002_baseline_supplement/migration.sql:1001-1007` and `platform.check-constraints.json:5-24`.

## 3. FK graph (`CODE-READ` schema.prisma relations; DB constraints `split/baseline/platform/.../00000000000000_baseline/migration.sql:4318-4327`)

```
AssistantSession <-(sessionId, ON DELETE CASCADE)- AssistantTurn <-(turnId, CASCADE)- AssistantToolCall
AssistantSession <-(sessionId, CASCADE)- AssistantEscalation
AssistantSession <-(sessionId, CASCADE)- AssistantConfirmation
AssistantLink, AssistantCostDimDaily: no FK
```

- schema.prisma `:3034`, `:3051`, `:3097`, `:3117` are the only `@relation` lines naming an Assistant* model; no other model has a relation field to the cluster.
- **Outside the cluster: 0 FKs in either direction.** Soft references (id columns, no FK; nothing to drop): `AssistantSession.sub` and `AssistantConfirmation.sub` (identity subject), `AssistantConfirmation.targetRef` and `AssistantToolCall.resultRef` (hold or booking id), `AssistantLink.payload` ids. They keep working across databases.
- Moving `AssistantEscalation` alone would leave `AssistantEscalation_sessionId_fkey` cross-database, which `node scripts/data-split.mjs check` refuses ("no cross-database relation", `MP:apps/api/scripts/data-split.mjs:4`). The ruling's whole-cluster rule holds.

## 4. Writers and readers (`CODE-READ`; delegate regex over `apps/`, `scripts/`, `packages/`, non-spec)

### 4.1 Marketplace app code: all Marketplace-domain, move with the cluster

All under `MP:apps/api/src/ai-gateway/assistant/`. `AssistantModule` is mounted only by Marketplace `app.module.ts:3,112`; the Marketplace deployable has no provider zone (`service-bootstrap.ts:33`). Callers outside the folder: `channels/whatsapp-booking.service.ts:7,45` (MARKETPLACE zone, injects `AssistantRouter`).

| Table | Writers (file:line) | Readers (file:line) |
|---|---|---|
| Session | `assistant.session.service.ts:29,33,36,47`; `assistant.cost.service.ts:284`; `assistant.retention.job.ts:28` | `assistant.session.service.ts:24`; `assistant.router.ts:55`; `assistant.retention.job.ts:23`; `assistant-admin.controller.ts:74,80,118,120,121,122`, raw `:123` |
| Turn | `assistant.session.service.ts:60` (upsert) | `assistant.session.service.ts:73`; `assistant.cost.service.ts:100` (aggregate); admin `:121` (relation filter), raw `:123` |
| ToolCall | `assistant.session.service.ts:68` | admin `:84`, `:121` (relation filter) |
| Escalation | `assistant.escalation.service.ts:19,27,36` | `assistant.escalation.service.ts:15,24,34`; admin `:46,47` (status probe), `:74` (include), `:90,96`, `:120` |
| Confirmation | `assistant.confirm.ts:30,40,44,46,47`; `assistant.retention.job.ts:27,31` | `assistant.confirm.ts:35` |
| Link | `assistant.link.service.ts:32,47`; `assistant.retention.job.ts:32` | `assistant.link.service.ts:44` |
| CostDimDaily | `assistant.cost.service.ts:166,235,254,261`, raw `:153-162` (insert or increment), raw `:195-200` | `assistant.cost.service.ts:76` |

Totals: 47 delegate sites, 3 raw-SQL sites, 8 files. Admin endpoints (`assistant-admin.controller.ts:31` `admin/growth/assistant`): `status`, `conversations`, `conversations/:id`, `escalations`, `escalations/:id`, `ack`, `close`, `metrics`. Public: `assistant-link.controller.ts:19,23` `POST growth/v1/assistant/link`. Job: `AssistantRetentionJob` (hourly, `cfg().jobsEnabled`, `assistant.retention.job.ts:18`). Analytics and exports: **none** found. Audit rows go to `AuditLog` through `assistant.audit.ts:36`, which the Marketplace audit extension routes to the outbox in `AUDIT_OUTBOX_MODE=outbox` (`marketplace-audit/marketplace-audit-public.ts:17-27`); not a cluster table.

### 4.2 Tests that read the tables (Marketplace test client; update with the follow-up PR)

`apps/api/test/assistant-helpers.ts:44`, `test/assistant-redteam.int.spec.ts`, `test/growth-p2-schema.int.spec.ts`, `test/locked-flags.int.spec.ts`, `test-two-service/assistant.int.spec.ts:7,49,146,181,195`.

### 4.3 Raw SQL functions (retention M21 and erasure): Marketplace-domain callers

| Function | Assistant statements (MARKETPLACE baseline supplement `split/baseline/marketplace/migrations/00000000000001_baseline_supplement/migration.sql`) | Caller (MARKETPLACE zone) |
|---|---|---|
| `growth_erase_subject` (`:236`) | `DELETE FROM "AssistantSession" WHERE "sub" = p_sub` (`:306`; turns, tool calls, escalations, confirmations cascade); then `INSERT INTO "AuditLog"` (`:314`) | `growth/maintenance/growth-maintenance.service.ts:31` <- `growth/erasure/subject-deleted.consumer.ts:17` |
| `growth_purge_expired_v2` (`:480`) | first `growth_purge_expired` (`:492`, ends with `INSERT INTO "AuditLog"` `:475`); then `DELETE` from `AssistantToolCall` `:496`, `AssistantTurn` `:498`, `AssistantSession` `:500`; then `INSERT INTO "AuditLog"` (`:530`) | `growth-maintenance.service.ts:48` <- `growth/retention/retention.job.ts:27` (M21) |

Same bodies exist in the PLATFORM supplement (`.../platform/.../00000000000002_baseline_supplement/migration.sql:236,480`) and in history (`prisma/migrations/20261203096000_growth_p2_credit_ledger_v2/migration.sql:194,274`). Today the MARKETPLACE copy deletes tables that only exist on PLATFORM. After the move the Assistant statements resolve locally; the `AuditLog` inserts still need the audit owner (out of scope, section 10).

### 4.4 Vendored platform and Clinic

- BC `2fc7f0d9`: 0 delegate or raw-SQL uses. `src/model-databases.json:8-15` lists all 8 Assistant* models as PLATFORM, including `AssistantUsageDaily`, which is already stale since PR 681 (same at BC main `4fd0d072`). It is only a published artifact: at runtime the split clients read the **consumer's** `boundaries/generated/model-databases.json` (`BC:src/common/consumer-inputs.ts:4-16,53`; `BC:src/prisma/data-split/data-clients.ts:54-58`). **No BC release is needed** (D-6 hygiene only). BC `moved.json:12` names `ai-gateway`, but no BC commit ever had `src/ai-gateway`.
- Clinic `12a6f7afa`: 0 references outside `_docs/`.

**Classification:** every reader and writer is Marketplace-domain. **Kernel or platform readers: none.**

## 5. Data classification (ruling condition 2)

- **What the content can hold:** `AssistantTurn.redactedText` and `AssistantEscalation.transcript` keep inbound WhatsApp text after `redactForStorage` (`assistant.safety.ts:100-106`, called at `assistant.orchestrator.ts:84`). That function stores `[HEALTH_TEXT]` instead of the message when it sees an emergency, symptom or medical-advice pattern; otherwise it applies `redactPhi` (`BC:src/safety/phi.ts:5-11,24-31`: email, URL, Egyptian national id, phone, "my name is" claims), masks runs of 6+ digits and truncates to 300 chars. Outbound bodies are not stored (`assistant.session.service.ts:58`).
- **Residual risk (`CODE-READ` reasoning, not measured):** the redaction is pattern and lexicon based. Names given without a claim phrase, addresses, and health wording the lexicon misses can remain. `sub` plus `phoneHash` link a session to a person, and `AssistantConfirmation`, `AssistantLink` and `AssistantToolCall` hold provider and booking ids; the code itself calls bookings and doctors "health context" (`assistant.session.service.ts:58`).
- **Verdict:** the cluster holds **personal data and possibly health-related data**. **Any Phase B copy of these rows is a data-copy item at risk 4** (non-Claude author plus independent review). This design PR and the follow-up schema PR copy no data.
- **NEEDS_HUMAN candidate (N-1, not decided here):** whether conversation content may be copied from the PLATFORM to the MARKETPLACE database at cut-over, or must instead be left to expire under existing retention (D-3). This is a privacy policy choice; no wording is proposed. The follow-up Marketplace PR adds the row to `Docs/NEEDS_HUMAN.md` there.

## 6. Migration plan (follow-up Marketplace PR; commands run from `apps/api`)

1. **Declare ownership:** add 7 entries to `boundaries/table-ownership.json` `decisions` (`owner: MARKETPLACE`, note naming Q-033), following the PR 681 precedent (`table-ownership.json:8-11`). Not a `data-split.json` override (D-2).
2. **Regenerate maps (never hand-edited):** `node scripts/data-split.mjs sync` (rewrites `table-database-map.json` and `generated/model-databases.json`), then `node scripts/data-split.mjs check`; `node scripts/ownership-registry.mjs --write` then `--check`; `node scripts/lint-boundaries.mjs` (expect R4 `warn` lines unless D-1 reclassifies).
3. **Additive split migration:** `node scripts/data-split.mjs migration-new assistant_cluster_marketplace_owner` -> `prisma/split/marketplace/migrations/<ts>_assistant_cluster_marketplace_owner/migration.sql` with 7 `CREATE TABLE`, their indexes and the 4 FKs, plus the 4 CHECKs appended exactly as in the baseline supplement (PR 681 review round 1: an upgraded split database must equal a fresh baseline). **No `split/platform/migrations` DROP is committed**; if the tool emits one, discard it and update only `platform.state.json`, as PR 681 did (`UNVERIFIED` whether it emits one).
4. **Baseline regeneration with the repo script** (`split/baseline/README.md`): `node scripts/data-split-baseline.mjs generate marketplace`, `generate platform`, `checks marketplace`, `checks platform`, then `verify marketplace` and `verify platform` (byte-identical, manifest equal). Scratch Docker only; never hand-merged.
5. **Wave manifest:** remove the 7 W6 rows; `expected.W6` 44 -> 37, `total` 174 -> 167, `remainingAfter` minus 7 (`PROPOSAL`, re-count at the PR head); update the pins in `scripts/ah-c2/phase-b-wave-check.test.mjs`.
6. **Routes unchanged:** `npm run openapi:export -w apps/api` must produce 0 diff (also if D-1 moves the folder).
7. **Phase B:** no data copy in this PR. Cut-over handling follows D-3 (copy at risk 4, or drain) inside the B3 Marketplace switch runbook (`_docs/separation/AH_C2_PHASE_B_B3_MARKETPLACE_SWITCH_RUNBOOK_2026-12-28.md`).
8. **Rollback, reverse order:** (a) revert the ownership and map commit, so split mode routes the 7 models back to PLATFORM; (b) regenerate the baseline pair with the same script; (c) the empty MARKETPLACE tables are harmless and are only removed by a later reviewed migration. **The PLATFORM tables are never dropped here**; that is a separate contract row after Phase B is verified (same as PR 681 N2).

## 7. Owner-port fallback

**None needed.** No kernel, platform or Clinic reader remains after the move (section 4). The admin escalation counts (`assistant-admin.controller.ts:46-47`, the Q-032 probe) become local MARKETPLACE reads. The existing `ASSISTANT_USAGE_STORE` port (PR 681) stays as is. `AssistantCostService.record` then touches `AssistantSession` and `AssistantUsageDaily` on the same database; merging them into one transaction is optional and out of scope.

## 8. Red-first test plan (follow-up Marketplace PR; all `UNVERIFIED` until run)

| # | Test (proposed name) | Proves | Today |
|---|---|---|---|
| T1 | `boundaries/assistant-cluster-placement.unit.spec.ts` | the 7 models are `MARKETPLACE` in `generated/model-databases.json` and `table-database-map.json`, basis `declared` | **fails** (PLATFORM, inferred) |
| T2 | same spec, cluster closure case | every `@relation` among Assistant* resolves within one database; a fixture placing only `AssistantEscalation` in MARKETPLACE makes `data-split check` report a cross-database relation | positive passes trivially today; negative fixture pins the ruling |
| T3 | `data-split-baseline.test.mjs` plus `scratch marketplace` | a fresh MARKETPLACE baseline install has the 7 tables, 4 FKs and 4 CHECKs; the incremental migration on top of the previous baseline equals a fresh install | **fails** (tables absent on MARKETPLACE) |
| T4 | `scripts/ah-c2/growth-sql-relations.test.mjs` (static) | every relation named by `DELETE`/`UPDATE` in the growth SQL functions of the MARKETPLACE supplement exists in the MARKETPLACE baseline; `AuditLog` listed as a named, pending exception linked to the audit owner row | **fails** for `AssistantSession`, `AssistantTurn`, `AssistantToolCall` |
| T5 | wave-check pins in `phase-b-wave-check.test.mjs` | W6 37, total 167, 7 rows gone | **fails** with the new pins |
| T6 | `assistant.int.spec.ts` (two-service) and `assistant-redteam.int.spec.ts` | the booking, escalation and retention flows pass unchanged with the tables on the Marketplace client | passes today (single DB), regression guard |
| T7 | T-A8 owned-only scratch, union of 3 runs (`MEASURED-SCRATCH` once run) | `admin-growth-assistant-status` no longer fails on `AssistantEscalation`; per-role and per-role-reach each drop it | **fails** today (T-A8 FYI `20261228T0045Z`); the probe may still fail on `CommsTemplate` (register group 10), reported separately |
| T8 | `platform-tables-retained` assertion in the PR (`git diff` check) | no file under `split/platform/migrations/` drops an Assistant* table | guards the additive rule |

Mutants (sequential, file restored each time): place only 6 of the 7 tables (T2 kills); drop one CHECK from the incremental migration (T3); add a platform DROP migration (T8).

## 9. Decisions needed

| # | Item | Default (`PROPOSAL`) | Owner |
|---|---|---|---|
| D-1 | Zone of the assistant code (`ai-gateway/assistant`, today SHARED; ownership registry says "extraction target kiorly-backend-components") | Move the folder to a MARKETPLACE-zone module (for example `apps/api/src/assistant/`, classified MARKETPLACE) in a mechanical PR before or with the table move, and drop the BC extraction target for it. Alternative: keep the path and accept R4 `warn` lines (not failing) | Coordinator (class A) |
| D-2 | Declaration mechanism | `table-ownership.json` decisions (PR 681 precedent), not a `data-split.json` override as the register row suggests | Coordinator |
| D-3 | Phase B data path | Prefer **drain**: no copy of conversation content; PLATFORM rows expire under existing retention (sessions 24 h, links and confirmations about 1 day, turns 30 days); open escalations are closed or re-opened at cut-over. A **copy** is risk 4 and needs N-1 resolved first | Coordinator plus founder via N-1 |
| D-4 | Overlap with Kimi register group 10 (ORDER `20261228T0110Z`, same fix) | Q-033's follow-up PR is the single implementation; group 10 closes by reference | Coordinator |
| D-5 | `AssistantCostDimDaily` has no purge | Separate retention row; not part of the move | Coordinator |
| D-6 | Stale BC `src/model-databases.json` (Assistant* incl. `AssistantUsageDaily` = PLATFORM) | Optional BC hygiene PR; no runtime effect (section 4.4) | Any agent |

## 10. Out of scope and UNVERIFIED

- **Out of scope:** any migration, schema edit, flag, deploy or data copy; the `AuditLog` inserts inside the growth SQL functions (audit owner, PR 845 F1); `CommsTemplate` on the status probe; the PLATFORM `DROP TABLE` contract step; the Option B owner read.
- **UNVERIFIED:** row volumes per table; whether `data-split.mjs migration-new` emits a PLATFORM drop; the exact R4 warning count after D-1; whether today's `growth_erase_subject` on an owned-only MARKETPLACE database fails first on `AssistantSession` or on an earlier statement (T4 is static for that reason); T-A8 outcome after the move.
