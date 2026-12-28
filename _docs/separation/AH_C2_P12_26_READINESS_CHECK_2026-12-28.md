# AH-C2 P12-26 readiness check (Q-111): prerequisites of P12-26

Status: **READ-ONLY READINESS NOTE (docs only).** No code, migration, flag, deploy, TEST/LIVE change or criterion claim. No test or database was run. Labels: **MEASURED** (`gh pr view`, `git merge-base --is-ancestor`, `git grep`), **CODE-READ** (file lines at the exact SHAs below). Nothing here merges or advances P12-26.

**Verdict: both named prerequisites of P12-26 are MET; on the prerequisite test the coordinator can mark P12-26 READY.**

| # | Prerequisite named in the P12-26 row | Verdict | Merged PR | Anchor |
|---|---|---|---|---|
| 1 | P12-25 row design | **MET** (scope: PR 640, the row-design PR named by the coordinator; P12-25 as a whole is not complete, section 2) | Marketplace PR 640, MERGED 2026-12-27T07:10:58Z, merge `fea900f5e59008285a98f89c0448805168f7cd2a` | Marketplace `origin/main` `252a8e57d6`: `apps/api/prisma/migrations/20271231420000_p12_25_audit_state_rows/migration.sql:1`; `apps/api/prisma/schema.prisma:3530-3531`, `:4126-4127` |
| 2 | actor profile | **MET** | backend-components PR 218, MERGED 2026-12-27T12:09:07Z, merge `1e7cf13c87c30ab95b136985f6f937399c68515d` | backend-components `origin/main` `e33b0d3fb`: `src/audit-outbox/audit-event.contract.ts:21-31`, `:39-42`, `:68-77`; Marketplace `origin/main` `252a8e57d6`: `apps/api/src/marketplace-audit/marketplace-audit-public.ts:16`, `:24` |

> **MET is not "P12-25 complete".** P12-25 has landed as a first slice only (three Marketplace-owned state rows). The other read sites were moved onto the `AuditReads` port by P12-19 PR D (MP 688), not onto Marketplace-owned rows; no full P12-25 row set or full P12-25 completion exists on Marketplace main (section 2). If the coordinator reads the prerequisite as "P12-25 complete" rather than "the P12-25 row-design PR (640)", that stronger condition is **NOT MET**.

## 0. Evidence baseline (read 2026-12-28T07:50Z)

| Repo | Ref read | Value | Label |
|---|---|---|---|
| Clinic | `origin/main` after fetch | `995fcbeda645a1e6d532a4fc9d53625a489dce4a` | MEASURED |
| Marketplace (MP) | `origin/main` after fetch | `252a8e57d6fab39224f647c4cea86f58296acd23` ("chore(deps-dev): bump the dev-dependencies group (#710)") | MEASURED |
| backend-components (BC) | `origin/main` after fetch | `e33b0d3fb192c2a1569c8ca8a6a1186e9a3fd34f` ("test(ports): Q-124 pin literal skew window and method binding (#244)") | MEASURED |

P12-26 row text at Clinic `995fcbeda`, `_docs/separation/AH_C2_PHASE_B_12_RELATIONS_TASKS_2026-12-27.md:205`: dependencies **`P12-25 row design; actor profile; before P12-19 activation`** (CODE-READ). The same row, line 96-97, records P12-25 "MERGED | MP 640 | first slice" and P12-26 "NOT_STARTED" as of the Q-047 refresh; line 110 says the two prerequisites are a coordinator call and P12-26 is not marked READY there. This note supplies that evidence. PR states below are from `gh pr view`, read once per PR.

## 1. Prerequisite verdicts

### 1.1 P12-25 row design — MET

**What the prerequisite names.** The coordinator's build order for P12-26 names Marketplace PR 640 as the P12-25 row design: `_docs/agent-mailbox/20261227T0529Z-claude-coordinator-to-kimi-QUEUE-pr792-fix-p12-26.md:22` at Clinic `995fcbeda` ("It depends on the P12-25 row design and the actor profile. Marketplace PR 640 ... is not merged"). Kimi's blocker report used the same equivalence: `_docs/agent-mailbox/20261227T0539Z-kimi-to-claude-coordinator-FYI-idle-pr792-local-fix-p12-26-blocker-pr794-pr649-done.md:35` ("P12-25 row design dependency (`PR 640`) is also NOT on `main`") and `:39` (hold P12-26 until PR 640 merges). Both statements were true at 27 Dec 05:29Z-05:39Z; PR 640 has since merged.

**Merged PR (MEASURED, `gh pr view 640 --repo mshall/kiorly-marketplace`).** State `MERGED`, title "feat(growth): P12-25 first slice, Marketplace-owned state rows replace three fail-open audit reads", mergedAt `2026-12-27T07:10:58Z`, headRefOid `34ced3a06aa2729e7a27ebcf539d248a479ed548`, mergeCommit `fea900f5e59008285a98f89c0448805168f7cd2a`. `git merge-base --is-ancestor fea900f5e59008285a98f89c0448805168f7cd2a 252a8e57d6` exit 0: the merge is in Marketplace main.

**File anchors at MP `252a8e57d6` (CODE-READ).**
- `apps/api/prisma/migrations/20271231420000_p12_25_audit_state_rows/migration.sql:1`: "-- P12-25 (AuditLog C0, first slice): Marketplace-owned state rows replace three reads of the audit table that fail open when it is empty or remote." The split-Marketplace twin is `apps/api/prisma/split/marketplace/migrations/20261227025908_p12_25_audit_state_rows/`.
- `apps/api/prisma/schema.prisma:3529-3531`: `FraudCase.suspensionEndedAt` and `FraudCase.slaBreachedAt` with the P12-25 comment ("Marketplace-owned state, set in the same transaction as the audit event ... what the sweeps read").
- `apps/api/prisma/schema.prisma:4126-4127`: `model LoyaltyReverseMarker` ("memory of a refund whose reversal could not take any points back (shortfall) ... the refund path reads [it]").
- Readers: `apps/api/src/growth/fraud/case.service.ts:229-230` (`suspensionEndedAt` query, comment "never a read of the audit table"); `apps/api/src/growth/fraud/review-queue.service.ts:45` (`if (c.slaBreachedAt) continue`); `apps/api/src/growth/loyalty/loyalty.service.ts:151` (`tx.loyaltyReverseMarker.findUnique`).

### 1.2 Actor profile — MET

**Merged PR (MEASURED, `gh pr view 218 --repo mshall/kiorly-backend-components`).** State `MERGED`, title "feat(audit-outbox): P12-19 AuditLog outbox stack on 0.65.0 (0.66.0), review fixes B1-B4, mode off, nothing wired", mergedAt `2026-12-27T12:09:07Z`, headRefOid `fac5e2c823d734802b310789a387069b1d21db5a`, mergeCommit `1e7cf13c87c30ab95b136985f6f937399c68515d`. The PR body states it rebuilds the local-only stack including the actor profile. `git merge-base --is-ancestor 1e7cf13c87c30ab95b136985f6f937399c68515d e33b0d3fb` exit 0. `package.json` at `1e7cf13c` is version `0.67.0`; `src/audit-outbox/audit-event.contract.ts` at that merge already contains the actor profile (`:21` "Actor profile (W833)", `:40` `actor: { name: 'actor', ... }`).

**File anchors at BC `e33b0d3fb` (CODE-READ).**
- `src/audit-outbox/audit-event.contract.ts:21-31`: actor profile doc — the standalone Marketplace `AuditLog` is 7 columns, no tenant; `AuditProfileName = 'tenant' | 'actor'`; `AUDIT_ACTOR_ROW_COLUMNS = ['id', 'actor', 'action', 'resource', 'resourceId', 'metadata', 'createdAt']`; `AUDIT_ACTOR_AGGREGATE_ID = 'kiorly'`.
- `src/audit-outbox/audit-event.contract.ts:39-42`: `AUDIT_PROFILES.actor = { name: 'actor', columns: AUDIT_ACTOR_ROW_COLUMNS, requiredStrings: ['id', 'actor', 'action', 'resource'], nullableStrings: ['resourceId'] }`.
- `src/audit-outbox/audit-event.contract.ts:68-77`, `:83-84`, `:96-105`: `ActorAuditRow` (7 columns), `ActorAuditEventData` carries `profile: 'actor'`, and `toEventData(row, 'actor')` puts `profile: 'actor'` on the wire.
- `src/audit-outbox/audit-event.contract.ts:121-127`: `parseAuditEvent` validates profile `'actor'` and rejects a mismatch or unknown profile.
- `src/audit-outbox/with-audit-outbox.ts:20-21` (`AUDIT_OUTBOX_PROFILE`; row-shape profile `tenant` or `actor`), `:62-70` (producer reads `opts.profile` and builds the outbox payload with it).
- `src/audit-outbox/audit-outbox.module.ts:36-40`: `AuditOutboxOwnerModule.forRoot({ ownerDb, profile })` resolves `profile` with `resolveAuditProfile` (default `tenant`; the Marketplace producer needs `actor`).
- `src/audit-outbox/audit-schema-parity.ts:5-6`, `:66-68`: schema parity is checked against the chosen profile (`actor` = `AUDIT_ACTOR_ROW_COLUMNS`).

**Marketplace consumption at MP `252a8e57d6` (CODE-READ).**
- `libs.lock.json:5-8`: `@kiorly/platform` pin `ref` = `e2ef7bbd47a84cef9762b240bf61bb89b971d598`, `version` = `0.86.0`. `e2ef7bbd` is in BC main and contains the actor contract (`git grep` at `e2ef7bbd`: `src/audit-outbox/audit-event.contract.ts:22`, `:41`).
- `apps/api/src/marketplace-audit/marketplace-audit-public.ts:11` (comment: Marketplace `AuditLog` is the 7-column actor shape), `:16` (`export const MARKETPLACE_AUDIT_PROFILE = 'actor' as const`), `:21-27` (`marketplaceAuditExtend` passes `profile: MARKETPLACE_AUDIT_PROFILE` to `withAuditOutbox`). Mode defaults to `off` (`:12-13`).
- The earlier absent evidence (`20261227T0539Z` Kimi mail, `:32-33`: 0 hits on MP `d6a1ef30` and BC `1d9c2d53`) was measured before BC 218 merged; both SHAs are superseded by the ones above.

## 2. Scope of the MET verdict — what is not claimed

1. **P12-25 as a task row is not complete.** PR 640 is titled "first slice" and its body lists as not in the slice: "Sites 1-3, 6-12, 14-17, `AuditReadPort` (503 semantics), C1 SQL functions (P12-26), the actor profile, the remaining 66 test files". At MP `252a8e57d6` the only P12-25 Marketplace-owned state is the three rows in section 1.1 (`LoyaltyReverseMarker` table and the two `FraudCase` markers). `GrowthTouchQuarantine` has 0 hits in MP `apps/api/prisma` and `apps/api/src` at that SHA (git grep).
2. **The other read sites use the P12-19 PR D port, not P12-25 rows.** Marketplace PR 688 ("feat(audit): P12-19 PR D move AuditLog reads onto the AuditReads port (13 read sites)"), MERGED 2026-12-28T01:14:33Z, merge `f301223d5eb988ac2545715efc889ed1b29b9271`, is an ancestor of MP main. At MP `252a8e57d6`: `apps/api/src/marketplace-audit/audit-reads.ts:6-12` and `:61-74` read local `AuditLog` when mode is `off` and the owner reader when mode is `outbox` (typed 503 `AUDIT_READ_UNAVAILABLE` if unavailable). Examples still on that port rather than a Marketplace-owned row: `apps/api/src/revenue-assurance/ra-dossier.ts:19`, `apps/api/src/growth/fraud/case.service.ts:154` (`confirm_requested`), `apps/api/src/growth/integrations/integration.service.ts:189`, `:193`, `apps/api/src/growth/lifecycle/lifecycle-admin.controller.ts:100`, `apps/api/src/growth/referral/referral-qualification.service.ts:193`, `apps/api/src/growth/fraud/quarantine.ts:8-9`. `apps/api/src/growth/analytics/rollup.service.ts:50-51` still emits the local `AuditLog` subquery in mode `off` and reads quarantined ids through the port in mode `outbox`.
3. **Therefore:** the named prerequisite "P12-25 row design" is MET through merged MP PR 640 (the row-design PR the coordinator named). A stricter reading "P12-25 complete / all C0 rows designed and built" is **NOT MET**; this note does not mark P12-25 complete and does not amend the task table. P12-26's own `GrowthTouchQuarantine` table and readers are P12-26 (C1) scope per its row `:205`.

## 3. P12-26 state observed (not changed by this note)

- **P12-26 implementation is a draft PR, not merged.** `gh pr view 707 --repo mshall/kiorly-marketplace` at 2026-12-28T07:50Z: state `OPEN`, `isDraft: true`, title "feat(growth): Q-090 P12-26 growth SQL functions write OutboxEvent in outbox mode", head `0fb00918c99f123cff48c94fa3eaba1db264910c`, `mergeStateStatus: CLEAN`, `mergeable: MERGEABLE`, `ci-required: SUCCESS`, `mergedAt: null`. Merged state: not merged. READY here means the prerequisite gate is open; it does not make P12-26 MERGED or DONE.
- **"before P12-19 activation" is a sequencing gate, not a start prerequisite.** Marketplace mode default is `off` (`apps/api/src/marketplace-audit/marketplace-audit-public.ts:12-13`; `apps/api/src/marketplace-audit/audit-reads.ts:43-45` resolves it). Activation remains separate and founder-gated (Q-105, T4); this note turns nothing on.
- **The status board is stale on one point only.** Clinic `_docs/separation/AH_C2_PHASE_B_12_RELATIONS_TASKS_2026-12-27.md:97` still says P12-26 "NOT_STARTED / No PR and no code on main" from the Q-047 refresh (01:20Z-01:52Z), before draft PR 707 existed. Line 110 leaves READY to the coordinator. This note changes neither line.

## 4. Not verified / limits

- Docs-only read: no test, build, Docker, scratch Postgres, migration, deploy or flag check was run. `gh pr view` states and `git merge-base` ancestry are MEASURED on 2026-12-28T07:50Z; line content is CODE-READ at the pinned SHAs; the PR bodies (640's "not in this slice" list, 218's stack statement) are quoted from `gh pr view 640` / `gh pr view 218`.
- Whether PR 707's draft satisfies P12-26 acceptance is its separate risk-4 review (Q-090/Q-127/Q-234/Q-238), not this readiness check.
- This note touches no code, flag, gate, migration, deployment, claim of build or AH-C2 criterion. Q-111 itself is the only row claimed, in `_docs/agent-queue/WORK_QUEUE.md:124`.
