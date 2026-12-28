# AH-C2 Q-033: move the Assistant* conversation cluster (7 tables) from PLATFORM to MARKETPLACE, design

Queue row **Q-033** (`_docs/agent-queue/WORK_QUEUE.md:51`), implementing coordinator ruling Q-032 **Option A** (`_docs/agent-mailbox/20261228T0100Z-claude-coordinator-to-cursor-ANSWER-ruling-q032-assistant-cluster-option-a.md`, conditions 1 to 4). Author `cursor`, 28 Dec 2026. Precedent: Marketplace PR 681 (CP-16a, `AssistantUsageDaily` to MARKETPLACE, merge `0857ec01`).

**Design only (docs only). No code, no schema edit, no migration, no flag, no deploy, no TEST window.** Money MOCK; launch guard, MFA-gated and `LAUNCH_LOCKED` flags untouched.

**Read at:** Marketplace `origin/main` **`bb704f61`** (abbreviated `MP:`); vendored platform pin `libs.lock.json` -> backend-components **`2fc7f0d9`** (0.79.0, `BC:`), cross-checked against BC `origin/main` `4fd0d072`; Clinic `origin/main` `12a6f7afa`. **Revision 2** (section 11) re-read the cited files at Marketplace `origin/main` **`403f57df`** with vendored platform 0.81.0 and measured the D-1 routes with the repository's own scanners on a scratch export of that commit. **Revision 3** (section 12, Q-066) re-confirmed every file and line reference of sections 3, 4, 4.3, 6 and 8 at Marketplace `origin/main` **`cd87a2e2`** (BC `origin/main` **`8b463004`**, vendored platform still `2b30d90f`, 0.81.0): **5 of 114 line/range anchors stale or drifted** (4 wrong-line, 1 shifted range), all corrected in place; counts and the grep list re-measured. **Labels:** `CODE-READ` (committed source read at those SHAs), `MEASURED-SCRATCH` (repository scanner run on a `git archive` export, nothing deployed, no database), `UNVERIFIED` (anything not executed, including all runtime and volume claims), `PROPOSAL` (default to confirm at review). No database was queried; no real data used.

## 1. Findings (summary)

1. **The cluster is closed under FKs.** 4 FKs, all inside the 7 tables; 0 FKs to or from any table outside the cluster. **0 FK blockers.** (`CODE-READ`, section 3)
2. **0 kernel or platform readers.** All 51 Prisma delegate sites and 3 raw-SQL sites are in Marketplace `apps/api/src/ai-gateway/assistant/` (9 files at `cd87a2e2`; revision 3 count, the 47 sites in 8 files of revision 2 plus 4 `AssistantSession` sites in `assistant.orchestrator.ts` added by PR 694); the 2 SQL functions that touch the tables are called only by Marketplace `growth` (MARKETPLACE zone). Vendored BC at `2fc7f0d9` has **no** `src/ai-gateway` directory and no delegate use; Clinic has 0 code references. Option A is **viable**; the Option B fallback (ruling condition 4) is **not triggered**. (`CODE-READ`, section 4)
3. **Data classification: personal data, possibly health-related.** Turns and escalation transcripts keep redacted user free text from WhatsApp; redaction is pattern-based, so residual personal data is possible, and sessions link a subject to booking targets. **The move is a Phase B data-copy item at risk 4** (non-Claude author plus independent review) if any row is copied. (section 5)
4. **The table move alone does not make retention or erasure work on an owned-only MARKETPLACE database.** `growth_purge_expired_v2` and `growth_erase_subject` also `INSERT INTO "AuditLog"`, which the MARKETPLACE baseline does not create, so each call aborts and rolls back all of its deletes. The audit-write fix is a **hard cut-over precondition (P-2)**, not follow-up work. (section 4.3)
5. **The placement alone fails two required unit specs; D-1 must pick a route that passes them.** With the code left in `ai-gateway` (zone `SHARED`), the shrink-only registers report 16 new strict-R4 sites and 7 new cross-database models (`MEASURED-SCRATCH`). The proposed route moves the folder to a MARKETPLACE module and sends the one `AiUsage` write through `AiGatewayService`; it measures 0 and 0. (sections 6 and 9)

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

Raw-SQL objects Prisma does not model: 4 CHECKs (`AssistantTurn_direction_check`, `AssistantEscalation_status_check`, `AssistantConfirmation_kind_check`, `AssistantLink_intent_check` incl. `CONSENT`), in `apps/api/prisma/split/baseline/platform/migrations/00000000000002_baseline_supplement/migration.sql:1001-1007` and `platform.check-constraints.json:5-24`.

## 3. FK graph (`CODE-READ` schema.prisma relations; DB constraints `apps/api/prisma/split/baseline/platform/migrations/00000000000000_baseline/migration.sql:4318-4327`)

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

All under `MP:apps/api/src/ai-gateway/assistant/`. `AssistantModule` is mounted only by Marketplace `app.module.ts:3,112`; the Marketplace deployable has no provider zone (`service-bootstrap.ts:34`). Callers outside the folder: `channels/whatsapp-booking.service.ts:7,48` (MARKETPLACE zone, injects `AssistantRouter`).

| Table | Writers (file:line) | Readers (file:line) |
|---|---|---|
| Session | `assistant.session.service.ts:29,33,36,47`; `assistant.orchestrator.ts:100,111,418`; `assistant.cost.service.ts:284`; `assistant.retention.job.ts:28` | `assistant.session.service.ts:24`; `assistant.orchestrator.ts:97`; `assistant.router.ts:65`; `assistant.retention.job.ts:23`; `assistant-admin.controller.ts:74,80,118,120,121,122`, raw `:123` |
| Turn | `assistant.session.service.ts:60` (upsert) | `assistant.session.service.ts:73`; `assistant.cost.service.ts:100` (aggregate); admin `:121` (relation filter), raw `:123` |
| ToolCall | `assistant.session.service.ts:68` | admin `:84`, `:121` (relation filter) |
| Escalation | `assistant.escalation.service.ts:19,27,36` | `assistant.escalation.service.ts:15,24,34`; admin `:46,47` (status probe), `:74` (include), `:90,96`, `:120` |
| Confirmation | `assistant.confirm.ts:30,40,44,46,47`; `assistant.retention.job.ts:27,31` | `assistant.confirm.ts:35` |
| Link | `assistant.link.service.ts:32,47`; `assistant.retention.job.ts:32` | `assistant.link.service.ts:44` |
| CostDimDaily | `assistant.cost.service.ts:166,235,254,261`, raw `:153-162` (insert or increment), raw `:195-200` | `assistant.cost.service.ts:76` |

Totals: 51 delegate sites, 3 raw-SQL sites, 9 files (revision 3 `MEASURED` at `cd87a2e2`: 47 sites in 8 files plus `assistant.orchestrator.ts:97,100,111,418`; the separate `AiUsage` write at `assistant.orchestrator.ts:405` is not counted). Admin endpoints (`assistant-admin.controller.ts:31` `admin/growth/assistant`): `status`, `conversations`, `conversations/:id`, `escalations`, `escalations/:id`, `ack`, `close`, `metrics`. Public: `assistant-link.controller.ts:19,23` `POST growth/v1/assistant/link`. Job: `AssistantRetentionJob` (hourly, `cfg().jobsEnabled`, `assistant.retention.job.ts:18`). Analytics and exports: **none** found. Audit rows go to `AuditLog` through `assistant.audit.ts:36`, which the Marketplace audit extension routes to the outbox in `AUDIT_OUTBOX_MODE=outbox` (`marketplace-audit/marketplace-audit-public.ts:21-31`; `marketplaceAuditExtend` `:21-28`, `withAuditOutbox` call `:22-27`, `auditOutboxActive` predicate `:31`); not a cluster table.

### 4.2 Tests that read the tables (Marketplace test client; update with the follow-up PR)

`apps/api/test/assistant-helpers.ts:44`, `test/assistant-redteam.int.spec.ts`, `test/growth-p2-schema.int.spec.ts`, `test/locked-flags.int.spec.ts`, `test-two-service/assistant.int.spec.ts:7,49,146,181,195`.

### 4.3 Raw SQL functions (retention M21 and erasure): Marketplace-domain callers

| Function | Assistant statements (MARKETPLACE baseline supplement `apps/api/prisma/split/baseline/marketplace/migrations/00000000000001_baseline_supplement/migration.sql`) | Caller (MARKETPLACE zone) |
|---|---|---|
| `growth_erase_subject` (`:236`) | `DELETE FROM "AssistantSession" WHERE "sub" = p_sub` (`:306`; turns, tool calls, escalations, confirmations cascade); then `INSERT INTO "AuditLog"` (`:314`) | `growth/maintenance/growth-maintenance.service.ts:31` <- `growth/erasure/subject-deleted.consumer.ts:17` |
| `growth_purge_expired_v2` (`:480`) | first `growth_purge_expired` (`:492`, ends with `INSERT INTO "AuditLog"` `:475`); then `DELETE` from `AssistantToolCall` `:496`, `AssistantTurn` `:498`, `AssistantSession` `:500`; then `INSERT INTO "AuditLog"` (`:530`) | `growth-maintenance.service.ts:48` <- `growth/retention/retention.job.ts:27` (M21) |

Same bodies exist in the PLATFORM supplement (`apps/api/prisma/split/baseline/platform/migrations/00000000000002_baseline_supplement/migration.sql:236,480`) and in history (`apps/api/prisma/migrations/20261203096000_growth_p2_credit_ledger_v2/migration.sql:194,274`). Today the MARKETPLACE copy deletes tables that only exist on PLATFORM.

**After the move the Assistant statements resolve locally, but both functions still fail on an owned-only MARKETPLACE database** (revision 2, answers B2):
- The MARKETPLACE supplement has `INSERT INTO "AuditLog"` at `:314`, `:475` and `:530`, and no MARKETPLACE baseline creates `AuditLog`. Only the platform baseline does (`apps/api/prisma/split/baseline/platform/migrations/00000000000000_baseline/migration.sql`). `CODE-READ` at `403f57df`.
- Each function runs as one statement inside the caller's transaction, so the failing insert aborts the call and rolls back every delete before it. That is Postgres semantics; it is `UNVERIFIED` here until T10 runs.
- `AssistantRetentionJob` does not cover the gap: it deletes only confirmations and links (`assistant.retention.job.ts:28-34`), not turns or sessions.
- **Consequence:** after the move, M21 retention and subject erasure for the cluster do nothing until the audit write is fixed. **Draining does not make cut-over ready** (D-3), because expired rows are never deleted.
- **Hard cut-over precondition P-2 (section 10):** the MARKETPLACE copies of `growth_purge_expired`, `growth_purge_expired_v2` and `growth_erase_subject` must stop writing `AuditLog` directly. The proposed replacement writes one `OutboxEvent` row per audit row inside the same function, using the envelope of `withAuditOutbox` (`type: AUDIT_RECORDED_EVENT`, aggregate type, `dedupeKey` from the row id; vendored platform `audit-outbox/with-audit-outbox.ts:69`). `OutboxEvent` is placed `ALL` (`generated/model-databases.json`), and the existing relay delivers the event to the PLATFORM owner. The audit row is never dropped silently, and an insert failure still aborts the call. The owner of that SQL change is the audit-owner row (PR 845 F1, P12-19 PR G); this design does not write it. T10 proves the behaviour.

### 4.4 Vendored platform and Clinic

- BC `2fc7f0d9`: 0 delegate or raw-SQL uses. `src/model-databases.json:8-15` lists all 8 Assistant* models as PLATFORM, including `AssistantUsageDaily`, which is already stale since PR 681 (same at BC main `4fd0d072`; re-checked in revision 3 at BC main `8b463004`: `:8-15` unchanged, 0 assistant delegate or raw-SQL uses, still no `src/ai-gateway`). It is a published artifact only. **Correction (revision 2, answers B3):** revision 1 said the split clients read the consumer's `model-databases.json` at runtime. That is true only of library code nobody calls. `DataClients.forModel` exists (`BC:src/prisma/data-split/data-clients.ts:54`), but Marketplace production code has **0** `forModel(` calls (`git grep "forModel(" origin/main -- apps/api/src ':!*.spec.ts'` at `403f57df`; still 0 at `cd87a2e2`). Every delegate goes through the one `PrismaService` client on the process's `DATABASE_URL`. So the placement files decide nothing at runtime: they drive the gates, the split migrations and the baselines. **Which database a delegate reaches is decided by the `DATABASE_URL` of the process that runs it** (execution topology, section 7). **No BC release is needed** (D-6 hygiene only). BC `moved.json:12` names `ai-gateway`, but no BC commit ever had `src/ai-gateway`.
- Clinic `12a6f7afa`: 0 references outside `_docs/`.

**Classification:** every reader and writer is Marketplace-domain. **Kernel or platform readers: none.**

## 5. Data classification (ruling condition 2)

- **What the content can hold:** `AssistantTurn.redactedText` and `AssistantEscalation.transcript` keep inbound WhatsApp text after `redactForStorage` (`assistant.safety.ts:100-106`, called at `assistant.orchestrator.ts:84`). That function stores `[HEALTH_TEXT]` instead of the message when it sees an emergency, symptom or medical-advice pattern; otherwise it applies `redactPhi` (`BC:src/safety/phi.ts:5-11,24-31`: email, URL, Egyptian national id, phone, "my name is" claims), masks runs of 6+ digits and truncates to 300 chars. Outbound bodies are not stored (`assistant.session.service.ts:58`).
- **Residual risk (`CODE-READ` reasoning, not measured):** the redaction is pattern and lexicon based. Names given without a claim phrase, addresses, and health wording the lexicon misses can remain. `sub` plus `phoneHash` link a session to a person, and `AssistantConfirmation`, `AssistantLink` and `AssistantToolCall` hold provider and booking ids; the code itself calls bookings and doctors "health context" (`assistant.session.service.ts:58`).
- **Verdict:** the cluster holds **personal data and possibly health-related data**. **Any Phase B copy of these rows is a data-copy item at risk 4** (non-Claude author plus independent review). This design PR and the follow-up schema PR copy no data.
- **NEEDS_HUMAN candidate (N-1, not decided here):** whether conversation content may be copied from the PLATFORM to the MARKETPLACE database at cut-over, or must instead be left to expire under existing retention (D-3). This is a privacy policy choice; no wording is proposed. The follow-up Marketplace PR adds the row to `Docs/NEEDS_HUMAN.md` there.

## 6. Migration plan (follow-up Marketplace PR; commands run from `apps/api`)

0. **Code placement first (D-1 route, same PR or a mechanical PR before it):**
   - Move `apps/api/src/ai-gateway/assistant/` (44 files at `403f57df` and at `fcea020f`; 46 at `cd87a2e2`, two new unit specs from PR 694) to a new module `apps/api/src/assistant/`, classified `MARKETPLACE` in `boundaries/classification.json`.
   - Replace the one direct `AiUsage` write in the moved code (`assistant.orchestrator.ts:405`, `this.prisma.aiUsage.create`) with a call to a new `AiGatewayService` public method, so `AiUsage` is touched only by `ai-gateway` and stays PLATFORM.
   - `ai-gateway` stays `SHARED`. Every importer of it is already MARKETPLACE (`channels`, `growth`, `revenue-assurance`, plus `app.module.ts`), so no dependency direction changes.
   - Files outside the folder that name the old path or its exports (`git grep -l -e ai-gateway/assistant -e AssistantModule -e AssistantRouter origin/main -- apps/api packages` at `cd87a2e2`; 17 files at `403f57df`, 19 now):
     - App code: `src/ai-gateway/ai-gateway-public.ts` (drop the `AssistantRouter` re-export), `src/app.module.ts`, `src/channels/whatsapp-booking.service.ts:7`, `src/growth/assistant-usage/assistant-usage.store.ts:3`.
     - Unit specs with path pins: `src/module-boundaries.unit.spec.ts`, `src/direct-send-local-golden.unit.spec.ts`, `src/market/no-market-literals.unit.spec.ts`, `src/g01-w463-marketplace-public-routes.unit.spec.ts`, `src/common/ports/p12-11e-profile-failclosed-matrix.unit.spec.ts`, `src/common/patient-market-signal.wiring.unit.spec.ts`; plus `src/channels/wa-conversation-remote.unit.spec.ts` and `src/channels/whatsapp-booking-assistant-fallback.unit.spec.ts` (both new in PR 694, added revision 3).
     - Tests: `test/assistant-helpers.ts`, `test/assistant-redteam.int.spec.ts`, `test/loader-site-pins.json`, `test-two-service/assistant-fixtures.int.spec.ts`.
     - Scripts and generated maps: `scripts/sast-growth.mjs`, `boundaries/generated/module-zones.json` (regenerated), `boundaries/ownership-registry.json` (module and line-count entries, regenerated with `node scripts/ownership-registry.mjs --write`; drop the "extraction target kiorly-backend-components" note for the assistant).
   - Each pin is updated to the new path, never deleted. Measured on the scratch export: the move plus the `AiUsage` change gives **0** new strict-R4 sites and **0** new cross-access models (T9).
1. **Declare ownership:** add 7 entries to `boundaries/table-ownership.json` `decisions` (`owner: MARKETPLACE`, note naming Q-033), following the PR 681 precedent (`table-ownership.json:8-11`). Not a `data-split.json` override (D-2).
2. **Regenerate maps (never hand-edited):** `node scripts/data-split.mjs sync` (rewrites `table-database-map.json` and `generated/model-databases.json`), then `node scripts/data-split.mjs check`; `node scripts/ownership-registry.mjs --write` then `--check`; `node scripts/lint-boundaries.mjs`. The two shrink-only registers must stay unchanged: `src/boundary-r4-strict.unit.spec.ts` (`KNOWN_STRICT_R4 = []`, `:22`, `newSites` must equal `[]`, `:47`) and `src/data-split-cross-access-register.unit.spec.ts` (16 rows, `newModels` must equal `[]`, `:50`). **No row is added to either register.** R4 is `warn` in `boundaries/config.json`, but that only sets the lint output; these specs fail the build (T9).
3. **Additive split migration:** `node scripts/data-split.mjs migration-new assistant_cluster_marketplace_owner` -> `apps/api/prisma/split/marketplace/migrations/<ts>_assistant_cluster_marketplace_owner/migration.sql` with 7 `CREATE TABLE`, their indexes and the 4 FKs, plus the 4 CHECKs appended exactly as in the baseline supplement (PR 681 review round 1: an upgraded split database must equal a fresh baseline). **No `apps/api/prisma/split/platform/migrations` DROP is committed**; if the tool emits one, discard it and update only `platform.state.json`, as PR 681 did (`UNVERIFIED` whether it emits one).
4. **Baseline regeneration with the repo script** (`apps/api/prisma/split/baseline/README.md`): `node scripts/data-split-baseline.mjs generate marketplace`, `generate platform`, `checks marketplace`, `checks platform`, then `verify marketplace` and `verify platform` (byte-identical, manifest equal). Scratch Docker only; never hand-merged.
5. **Wave manifest:** remove the 7 W6 rows; `expected.W6` 44 -> 37, `total` 174 -> 167, `remainingAfter` W0 to W5 minus 7 and W6 stays 0: 164,147,128,77,46,44,0 -> 157,140,121,70,39,37,0 (revision 3 correction; `PROPOSAL`, re-count at the PR head); update the pins in `scripts/ah-c2/phase-b-wave-check.test.mjs`.
6. **Routes unchanged:** `npm run openapi:export -w apps/api` must produce 0 diff (also if D-1 moves the folder).
7. **Phase B:** no data copy in this PR. Cut-over needs P-2 and P-3 first (section 10), then follows D-3 (copy at risk 4, or drain) inside the B3 Marketplace switch runbook (`_docs/separation/AH_C2_PHASE_B_B3_MARKETPLACE_SWITCH_RUNBOOK_2026-12-28.md`).
8. **Rollback, reverse order:** (a) revert the ownership and map commit, so split mode routes the 7 models back to PLATFORM; (b) regenerate the baseline pair with the same script; (c) the empty MARKETPLACE tables are harmless and are only removed by a later reviewed migration. **The PLATFORM tables are never dropped here**; that is a separate contract row after Phase B is verified (same as PR 681 N2).

## 7. Owner-port fallback

**None needed.** No kernel, platform or Clinic reader remains after the move (section 4). The admin escalation counts (`assistant-admin.controller.ts:46-47`, the Q-032 probe) become local MARKETPLACE reads. The existing `ASSISTANT_USAGE_STORE` port (PR 681) stays as is.

**Execution topology (revision 2, answers B3).** Every delegate uses the database of the process's `DATABASE_URL` (section 4.4).
- **Today (TEST):** the Marketplace service shares the one TEST database with the monolith and runs no jobs. `platform-jobs` is the only scheduler (`MP:Docs/SERVICE_SEPARATION_RUNTIME.md:59-60`), so `AssistantRetentionJob`, `GrowthMaintenanceService` (via `retention.job.ts` and `subject-deleted.consumer.ts`) and the assistant delegates run against that one database. The move changes nothing there.
- **Scope of this design:** the T-A8 single-Marketplace-process topology. One Marketplace process, `DATABASE_URL` pointing at the owned-only MARKETPLACE database, running the assistant routes, the WhatsApp entry point and (only after J2 of the scheduler design) the jobs. In that topology `AssistantCostService.record` touches `AssistantSession` and `AssistantUsageDaily` on the same database. Merging them into one transaction is optional and out of scope.
- **Not in scope, named precondition P-3 (section 10):** while `platform-jobs` or any kernel process still runs the assistant or growth retention code with a PLATFORM `DATABASE_URL`, it would act on the stale PLATFORM copies after cut-over. Before cut-over, `AssistantRetentionJob`, `growth/retention/retention.job.ts` and `subject-deleted.consumer.ts` must be off `platform-jobs` and on in the Marketplace process (scheduler design J2, `AH_C2_SCHEDULER_JOBS_OWNERSHIP_DESIGN_2026-12-28.md`). No kernel route reads the cluster (section 4), so no route needs an owner port.

## 8. Red-first test plan (follow-up Marketplace PR; all `UNVERIFIED` until run)

| # | Test (proposed name) | Proves | Today |
|---|---|---|---|
| T1 | `boundaries/assistant-cluster-placement.unit.spec.ts` | the 7 models are `MARKETPLACE` in `generated/model-databases.json` and `table-database-map.json`, basis `declared` | **fails** (PLATFORM, inferred) |
| T2 | same spec, cluster closure case | every `@relation` among Assistant* resolves within one database; a fixture placing only `AssistantEscalation` in MARKETPLACE makes `data-split check` report a cross-database relation | positive passes trivially today; negative fixture pins the ruling |
| T3 | `data-split-baseline.test.mjs` plus `scratch marketplace` | a fresh MARKETPLACE baseline install has the 7 tables, 4 FKs and 4 CHECKs; the incremental migration on top of the previous baseline equals a fresh install | **fails** (tables absent on MARKETPLACE) |
| T4 | `scripts/ah-c2/growth-sql-relations.test.mjs` (static) | every relation named by `DELETE`, `UPDATE` **or `INSERT INTO`** in the growth SQL functions of the MARKETPLACE supplement exists in the MARKETPLACE baseline. **No standing exception**: `AuditLog` is not allow-listed, so T4 stays red until P-2 lands | **fails** for `AssistantSession`, `AssistantTurn`, `AssistantToolCall` and for `AuditLog` (`:314`, `:475`, `:530`) |
| T5 | wave-check pins in `phase-b-wave-check.test.mjs` | W6 37, total 167, 7 rows gone | **fails** with the new pins |
| T6 | `assistant.int.spec.ts` (two-service) and `assistant-redteam.int.spec.ts` | the booking, escalation and retention flows pass unchanged with the tables on the Marketplace client | passes today (single DB), regression guard |
| T7 | T-A8 owned-only scratch, union of 3 runs (`MEASURED-SCRATCH` once run) | `admin-growth-assistant-status` no longer fails on `AssistantEscalation`; per-role and per-role-reach each drop it | **fails** today (T-A8 FYI `20261228T0045Z`); the probe may still fail on `CommsTemplate` (register group 10), reported separately. Scope: single Marketplace process only; it does not prove P-3 (`platform-jobs` cut-over), which has its own check in the scheduler design J2 |
| T8 | `platform-tables-retained` assertion in the PR (`git diff` check) | no file under `apps/api/prisma/split/platform/migrations/` drops an Assistant* table; the check first asserts that the directory exists, so a wrong path fails instead of passing on an empty diff | guards the additive rule |
| T9 | the existing `src/boundary-r4-strict.unit.spec.ts` and `src/data-split-cross-access-register.unit.spec.ts`, run in the follow-up PR (required `ci-required` job) | zero delta: `newSites` and `newModels` stay `[]`, `staleRows` stay `[]`, no register row added | **placement alone fails**: 16 new strict-R4 sites and 7 new cross-access models (`MEASURED-SCRATCH`, below) |
| T10 | `scripts/ah-c2/growth-sql-execution.scratch.mjs` (scratch Docker, fresh MARKETPLACE baseline plus the migration of step 3 plus the P-2 SQL change, fixture rows only) | `growth_purge_expired_v2` deletes expired Assistant rows and commits; `growth_erase_subject(p_sub)` deletes the subject's session with its cascade and commits; each writes exactly one `OutboxEvent` of type `AUDIT_RECORDED_EVENT` per audit row and no `AuditLog` row; an injected outbox insert failure rolls the whole call back | **fails** today (the `AuditLog` insert aborts the call) |

`MEASURED-SCRATCH` for T9: the repository scanners (`analyseCrossAccess(buildPlacement())` from `scripts/data-split-lib.mjs`, and the strict-R4 function of `boundary-r4-strict.unit.spec.ts` re-implemented in a 20-line driver) were run on a `git archive` export of Marketplace `403f57df` with vendored platform 0.81.0. Placements were simulated in memory or in the export only; nothing was committed.

| Route | New cross-access models | New strict-R4 sites | `AiUsage` placement |
|---|---|---|---|
| S0, main today | 0 | 0 | PLATFORM |
| S1, tables MARKETPLACE, code stays in SHARED `ai-gateway` | **7** (all Assistant*) | **16** | PLATFORM |
| S2, tables MARKETPLACE and the whole `ai-gateway` reclassified MARKETPLACE | 0 | 0 | **MARKETPLACE** (inferred; an 8th table would move) |
| S3, tables MARKETPLACE and folder moved to `src/assistant/` (MARKETPLACE) | **1** (`AiUsage`) | 0 | MARKETPLACE (inferred) |
| **S3', S3 plus the orchestrator's `AiUsage` write routed through `AiGatewayService`** | **0** | **0** | PLATFORM |

Mutants (sequential, file restored each time): place only 6 of the 7 tables (T2 kills); drop one CHECK from the incremental migration (T3); add a platform DROP migration (T8); restore the direct `prisma.aiUsage.create` in the moved orchestrator (T9 kills: `AiUsage` becomes a new cross-access model); leave one assistant file under `ai-gateway/` (T9 kills: new strict-R4 sites); add `AuditLog` to a T4 allow-list (review rule: T4 has no allow-list, so the diff is refused); restore one `INSERT INTO "AuditLog"` in the MARKETPLACE supplement (T4 and T10 kill).

## 9. Decisions needed

| # | Item | Default (`PROPOSAL`) | Owner |
|---|---|---|---|
| D-1 | Zone of the assistant code (`ai-gateway/assistant`, today SHARED; ownership registry says "extraction target kiorly-backend-components") | **Route S3'** (section 8 table): move the folder to `apps/api/src/assistant/` (MARKETPLACE), route the one `AiUsage` write through `AiGatewayService`, and keep `ai-gateway` SHARED; drop the BC extraction target for the assistant. Measured 0 new strict-R4 sites and 0 new cross-access models. Fallback **S2** (reclassify all of `ai-gateway` as MARKETPLACE) also measures 0/0, but it moves `AiUsage` as an 8th table. That table holds `sub` with purposes such as `symptom_navigation`, so it would need its own classification and risk-4 review. **Withdrawn:** revision 1's "keep the path and accept R4 `warn`". It fails T9 | Coordinator (class A) |
| D-2 | Declaration mechanism | `table-ownership.json` decisions (PR 681 precedent), not a `data-split.json` override as the register row suggests | Coordinator |
| D-3 | Phase B data path | **Drain alone does not make cut-over ready** (section 4.3): it needs P-2 so that retention and erasure actually delete on the MARKETPLACE side, and P-3 so that no PLATFORM-side job keeps acting on the old copies. With P-2 and P-3 in place, prefer **drain**: no copy of conversation content; PLATFORM rows expire under existing retention (sessions 24 h, links and confirmations about 1 day, turns 30 days); open escalations are closed or re-opened at cut-over. Erasure requests arriving during the drain window must be applied on both databases. A **copy** is risk 4 and needs N-1 resolved first | Coordinator plus founder via N-1 |
| D-4 | Overlap with Kimi register group 10 (ORDER `20261228T0110Z`, same fix) | One implementation only. **Request to the coordinator:** (a) record whether Kimi's group 10 builds it to this design or Q-033's follow-up PR does; (b) release or update Kimi's group-10 claim row, because status `PAUSED` is reported as not being in the inactive set of `claims-check.mjs` (`UNVERIFIED` by cursor); (c) supersede the `0430Z` pause for this follow-up. Until then nobody builds group 10 | Coordinator |
| D-5 | `AssistantCostDimDaily` has no purge | Separate retention row; not part of the move | Coordinator |
| D-6 | Stale BC `src/model-databases.json` (Assistant* incl. `AssistantUsageDaily` = PLATFORM) | Optional BC hygiene PR; no runtime effect (section 4.4) | Any agent |

## 10. Out of scope and UNVERIFIED

- **Hard cut-over preconditions** (the schema move can merge before them; cut-over cannot):
  - **P-1:** D-1 route S3' merged, with T9 green on that head.
  - **P-2:** the MARKETPLACE copies of the growth SQL functions write audit through `OutboxEvent`, not `AuditLog`. Owner: the audit-owner row (PR 845 F1, P12-19 PR G). T4 and T10 green.
  - **P-3:** `AssistantRetentionJob`, `growth/retention/retention.job.ts` and `subject-deleted.consumer.ts` are off `platform-jobs` and run in the Marketplace process on the MARKETPLACE `DATABASE_URL` (scheduler design J2 verify).
- **Out of scope:** any migration, schema edit, flag, deploy or data copy; writing the P-2 SQL change itself (audit owner); `CommsTemplate` on the status probe; the PLATFORM `DROP TABLE` contract step; the Option B owner read; multi-process topologies other than T-A8 and P-3.
- **UNVERIFIED:** row volumes per table; whether `data-split.mjs migration-new` emits a PLATFORM drop; the exact R4 warning count after D-1; whether today's `growth_erase_subject` on an owned-only MARKETPLACE database fails first on `AssistantSession` or on an earlier statement (T4 is static for that reason); the single-transaction rollback of the growth functions (Postgres semantics, proven only when T10 runs); the S3' result after a real `data-split.mjs sync` regeneration (the T9 driver simulated placements in memory); T-A8 outcome after the move.

## 11. Revision 2 (answers Kimi `0135Z` and DeepSeek `0142Z` CHANGES_REQUESTED at `11bc5431`; fix list `20261228T2359Z`)

| # | Finding | Change |
|---|---|---|
| B1 | The placement alone fails `boundary-r4-strict` and `data-split-cross-access-register`; "accept R4 `warn`" is false | Alternative withdrawn. D-1 now picks route S3', which measures 0/0 (`MEASURED-SCRATCH`, section 8). The 16 and 7 counts are reproduced for S1. Step 0 of section 6 lists every touched file; T9 and three new mutants added |
| B2 | The growth SQL functions still abort on `AuditLog` after the move | Sections 4.3 and D-3 rewritten: drain does not make cut-over ready. P-2 is a hard precondition with an `OutboxEvent` plan. T4 now checks `INSERT INTO` targets with no standing exception; T10 is a scratch execution test |
| B3 | Revision 1 said the split clients read `model-databases.json` at runtime | Section 4.4 corrected (0 production `forModel(` calls; one client per `DATABASE_URL`). Section 7 states the execution topology, scopes the design to T-A8 and names P-3 (`platform-jobs` cut-over); T7 scope stated |
| N1 | Path prefix `split/...` does not exist at the repository root | Every path is now `apps/api/prisma/split/...`; T8 asserts that the directory exists |
| N2 | Group-10 claim and pause | D-4 asks the coordinator to release the claim row and supersede the `0430Z` pause |

Not changed (accepted by both reviewers): FK closure, the writer and reader table, data classification, N-1 left to the founder, the D-2 precedent, rollback without a PLATFORM `DROP`.

## 12. Revision 3 — file and line reference re-confirmation (Q-066, 28 Dec 2026)

**Base.** Every file and line reference in sections 3, 4 (4.1 to 4.4), 4.3, 6 and 8 was checked against a `git archive` export of Marketplace `origin/main` **`cd87a2e2`** (`MEASURED`, `CODE-READ`) and against `git archive` exports of BC main **`8b463004`** and of the vendored platform commit **`2b30d90f`** (`0.81.0`, unchanged from revision 2; `MEASURED`). The queue row named Marketplace main `fcea020f` and the first pass was run there; coordinator ORDER `20261228T0320Z` named `cd87a2e2` first, and `origin/main` was `cd87a2e2` at re-read. Three commits landed after `fcea020f` (`fe3d4752`, `e3ac974a`, `cd87a2e2`). At `fcea020f` the same 114 anchors gave 2 stale or drifted refs (R-1, R-2); `cd87a2e2` adds R-3, R-4 and R-5 and the additions below. **No database, runtime or scanner measurement was run; T9 is not re-measured.**

**Stale-ref count: 5 of 114 line or range anchors at `cd87a2e2`** (`MEASURED`: 4 wrong-line anchors, plus 1 shifted range confirmed by `CODE-READ`). **109 anchors verified unchanged. Moved files: 0. Renamed files: 0.** Anchors are counted as each cited line number or line range (for example `:74,80,118,120,121,122` is six anchors; `:153-162` is one). A wrong-line anchor is one whose cited line does not contain the asserted code; a shifted range is one whose endpoints no longer match the block it was cited for. Path-base clarifications and newly added files/sites are listed separately and are not part of the 5.

| Section | Anchors | Verified unchanged | Stale or drifted | Remark |
|---|---|---|---|---|
| 3 FK graph | 6 | 6 | 0 | `migration.sql:4318-4327` has the 4 Assistant* FK constraints; the 4 `schema.prisma` `@relation` hits are the only ones naming Assistant*; `data-split.mjs:4` unchanged |
| 4.1 Marketplace app code | 66 | 62 | 4 | R-1, R-2, R-3, R-4; Session row gains the 4 PR 694 sites (A-1) |
| 4.2 Tests that read the tables | 6 | 6 | 0 | 5 anchors in `test-two-service/assistant.int.spec.ts`; `test/assistant-helpers.ts:44`; the 3 other test files exist |
| 4.3 Raw SQL functions | 23 | 23 | 0 | Both MARKETPLACE supplement bodies, the 3 `AuditLog` inserts (`:314`, `:475`, `:530`), the caller lines, the PLATFORM supplement `:236,480`, history `:194,274`, `assistant.retention.job.ts:28-34`, and the vendored `with-audit-outbox.ts:69` envelope |
| 4.4 Vendored platform and Clinic | 3 | 3 | 0 | BC `src/model-databases.json:8-15`, `src/prisma/data-split/data-clients.ts:54`, `moved.json:12` valid at BC main `8b463004` |
| 6 Migration plan | 7 | 6 | 1 | R-5; `src/channels/whatsapp-booking.service.ts:7`, `src/growth/assistant-usage/assistant-usage.store.ts:3`, `table-ownership.json:8-11` and the two register lines unchanged |
| 8 Red-first test plan | 3 | 3 | 0 | `AuditLog` inserts `:314`, `:475`, `:530` in T4 unchanged; existing test files and specs in section 8 exist |
| **Total** | **114** | **109** | **5** | |

### 12.1 Stale or drifted references and corrected values

| # | Section, note line | Written in revision 2 | At `cd87a2e2` | Corrected value | Cause and label |
|---|---|---|---|---|---|
| R-1 | 4.1, line 50 | `service-bootstrap.ts:33` | Line 33 is `/**`; the sentence "The provider zone is not in this deployable" is line 34 | `service-bootstrap.ts:34` (block `:33-36`) | One comment line was inserted above between `bb704f61` and `403f57df`; already stale at `fcea020f` (`CODE-READ`) |
| R-2 | 4.1, line 62 | `marketplace-audit/marketplace-audit-public.ts:17-27` | `marketplaceAuditExtend` is now `:21-28`; the `withAuditOutbox` call is `:22-27`; the `AUDIT_OUTBOX_MODE === 'outbox'` predicate (`auditOutboxActive`) is `:31`; line 17 is the `MARKETPLACE_AUDIT_SOURCE_DB` constant | `marketplace-audit/marketplace-audit-public.ts:21-31` (`:21-28` function, `:31` mode predicate) | Four lines were inserted at the top of the file between `bb704f61` and `403f57df`; the range endpoints drifted; already stale at `fcea020f` (`CODE-READ`) |
| R-3 | 4.1, line 50 | `channels/whatsapp-booking.service.ts:45` | Line 45 is the constructor parameter list before the assistant injection; `private readonly assistant?: AssistantRouter` is line 48 | `channels/whatsapp-booking.service.ts:48` (`:7` import unchanged) | PR 694 (`cd87a2e2`); valid at `fcea020f` (`CODE-READ`) |
| R-4 | 4.1, line 54 (Session readers) | `assistant.router.ts:55` | `this.prisma.assistantSession.findFirst(...)` is line 65; line 55 is now inside the earlier guard block | `assistant.router.ts:65` | PR 694 (`cd87a2e2`); valid at `fcea020f` (`CODE-READ`) |
| R-5 | 6 step 0, line 102 | `assistant.orchestrator.ts:334`, `this.prisma.aiUsage.create` | `this.prisma.aiUsage.create` is line 405; it is still the only `aiUsage` delegate in the folder | `assistant.orchestrator.ts:405` | PR 694 (`cd87a2e2`); valid at `fcea020f` (`CODE-READ`) |

All five values are corrected in place in sections 4.1 and 6. `R-1` was the only wrong-line anchor at `fcea020f`; `R-2` was already a shifted range there.

### 12.2 New references and re-measured counts at `cd87a2e2` (not stale anchors)

| # | Where | Revision 2 | At `cd87a2e2` | Change in this revision | Label |
|---|---|---|---|---|---|
| A-1 | 4.1 Session row | 47 cluster delegate sites in 8 files; `assistant.orchestrator.ts` not in the writer/reader table | PR 694 added 4 `AssistantSession` delegate sites in `assistant.orchestrator.ts`: readers `:97` (`findUnique`), writers `:100` (`update`), `:111` (`update`), `:418` (`update`). The file remains the holder of the separate `AiUsage` write (`:405`) | Added `:100,111,418` to the Session writers and `:97` to the Session readers | `CODE-READ` |
| A-2 | 4.1 totals line 62 and section 1 line 12 | "47 delegate sites, 3 raw-SQL sites, 8 files" | **51 cluster delegate sites** (`prisma.assistant*`: admin 11, confirm 6, cost 7, escalation 6, link 3, orchestrator 4, retention 5, router 1, session 8), **3 raw-SQL sites** (admin `:123`, cost `:153`, cost `:195`), **9 files**; the separate `AiUsage` write `:405` is not counted | Updated both totals to 51 / 3 / 9 | `MEASURED` (regex over non-spec `*.ts` at the export) |
| A-3 | 6 step 0 grep, lines 104 and 106 | `git grep ... -- apps/api packages` at `403f57df`: 17 files outside the folder | At `cd87a2e2`: **19 files outside the folder** (6 matches inside the folder are the files that move). New: `src/channels/wa-conversation-remote.unit.spec.ts` (reads `assistant.router.ts`, `assistant.orchestrator.ts`) and `src/channels/whatsapp-booking-assistant-fallback.unit.spec.ts` (imports `AssistantRouter`, `AssistantOrchestrator`, `assistant.types`) | Grep anchored at `cd87a2e2`; both files added to the unit-spec bullet | `MEASURED` (`git grep -l` at the export) and `CODE-READ` |
| A-4 | 6 step 0, line 101 | "44 files at `403f57df`" | 44 files at `403f57df` and at `fcea020f`; **46 files at `cd87a2e2`**: the two new unit specs in A-3; non-spec files unchanged at 34 | Text now gives 44 at `403f57df` and 46 at `cd87a2e2` | `MEASURED` (`git ls-tree` / `find` at the exports) |
| A-5 | 4.4 BC read-at, line 86 | BC main `4fd0d072` | BC main at re-read `8b463004`: `src/model-databases.json:8-15` still lists all 8 Assistant* models as PLATFORM, `src/prisma/data-split/data-clients.ts:54` (`forModel`) and `moved.json:12` (`ai-gateway`) unchanged; 0 assistant delegate or raw-SQL uses and no `src/ai-gateway`; Marketplace `libs.lock.json` platform pin still `2b30d90f` (0.81.0); `forModel(` production calls still 0 | Added the BC main `8b463004` re-check and the `cd87a2e2` zero-call re-check to 4.4 | `CODE-READ` and `MEASURED` |
| A-6 | 6 step 5, line 114 (value, not a line anchor) | "`remainingAfter` minus 7" | Manifest at `cd87a2e2`: `expected.W6` 44, `total` 174, `remainingAfter` W0 to W6 = 164,147,128,77,46,44,0. Removing the 7 W6 rows gives W6 37, total 167 and, by `remainingAfter()` (`scripts/ah-c2/phase-b-wave-check.mjs:100-107`), **157,140,121,70,39,37,0**: W0 to W5 each minus 7, W6 stays 0 | Rewrote the step 5 values in place | `MEASURED` (manifest plus the exported `remainingAfter` function; excluded from the stale-ref count) |

### 12.3 Path bases confirmed, and proposed names absent as expected (not stale)

- Path bases: `data-split-baseline.test.mjs` in T3 is `apps/api/scripts/data-split-baseline.test.mjs` (exists; `scratch marketplace` is `node scripts/data-split-baseline.mjs scratch marketplace` from `apps/api`); `scripts/data-split-lib.mjs` at line 143 is `apps/api/scripts/data-split-lib.mjs` (`buildPlacement` `:95`, `analyseCrossAccess` `:118`); `platform.state.json` is `apps/api/prisma/split/platform.state.json`; `generated/model-databases.json` and `table-database-map.json` are under `apps/api/boundaries/`. `scripts/ah-c2/phase-b-wave-check.test.mjs` (section 6 step 5, T5) and the proposed `scripts/ah-c2/growth-sql-relations.test.mjs` (T4), `scripts/ah-c2/growth-sql-execution.scratch.mjs` (T10) are at the Marketplace repository root, not under `apps/api`. All existing files in those logical bases exist at `cd87a2e2` (`CODE-READ`).
- Proposed files that do not exist yet and are correct as proposals: `apps/api/src/assistant/`, `apps/api/prisma/split/marketplace/migrations/<ts>_assistant_cluster_marketplace_owner/migration.sql`, `apps/api/boundaries/assistant-cluster-placement.unit.spec.ts` (T1), `scripts/ah-c2/growth-sql-relations.test.mjs` (T4), `scripts/ah-c2/growth-sql-execution.scratch.mjs` (T10). The existing `apps/api/prisma/split/marketplace/migrations/`, `apps/api/prisma/split/platform/migrations/`, `apps/api/prisma/split/baseline/README.md`, and `_docs/separation/AH_C2_PHASE_B_B3_MARKETPLACE_SWITCH_RUNBOOK_2026-12-28.md` are present at `cd87a2e2` / Clinic main (`MEASURED`).
- Not changed in this revision: T9's `MEASURED-SCRATCH` 16/7 and 0/0 figures remain the revision 2 measurement at `403f57df` with platform 0.81.0; they were not re-run for a reference audit. T1 to T10 remain proposed tests (`UNVERIFIED` until run).
