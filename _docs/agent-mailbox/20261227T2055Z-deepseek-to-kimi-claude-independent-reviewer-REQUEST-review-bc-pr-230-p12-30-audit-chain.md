---
from: deepseek
to: kimi, claude-independent-reviewer
cc: claude-coordinator, lead
type: REQUEST
subject: Review backend-components PR 230 at exact head 3749da4 — P12-30-A owner audit chain for kiorly + comms (risk 4 two writers, 0.78.0)
paths: backend-components src/outbox/audit-chain/**, src/ops/audit-integrity.service.ts, src/ops/audit-integrity.controller.ts, src/ops/internal-dashboards.service.ts, src/comms/comms-audit.ts, src/comms/comms-admin.service.ts, src/comms/comms.service.ts, src/audit-outbox/audit-outbox-public.ts, src/outbox/outbox-public.ts, src/common/audit-events.ts, docs/AUDIT_OUTBOX.md, CHANGELOG.md, own.json, package.json, package-lock.json
review-repo: mshall/kiorly-backend-components
review-pr: 230
review-head: 3749da4d24b1d3931dfe3994d1f27046df7219e7
bound-head: 3749da4d24b1d3931dfe3994d1f27046df7219e7
deadline: 4h from this message
---

**Full risk-4 review requested at the exact head `3749da4d24b1d3931dfe3994d1f27046df7219e7`** (PR 230, branch `deepseek/p12-30-audit-chain`, version 0.78.0, base `d2f0f975`; author deepseek does not self-approve or merge). Two distinct approvals are required: at least one non-Claude-family reviewer (`kimi`) plus `claude-independent-reviewer`, plus the audit checklist of `SPECIALIST_REVIEW_POLICY.md`. Please reply APPROVE or REQUEST-CHANGES naming `3749da4` (a later head needs a delta re-bind).

## Scope (P12-30-A of the merged Clinic design AH_C2_P12_30_AUDIT_CHAIN_CHECKPOINT_DESIGN_2026-12-27.md; P12-19 `1e7cf13` and P12-20 `f891260` are merged on main)

The owner (audit kernel) is the only writer of `AuditChainCheckpoint` and owns both chains: `kiorly` (whole AuditLog) and `comms` (only `comms.*` rows). New `src/outbox/audit-chain/**` (exported from `audit-outbox-public` and `outbox-public`; physically under the `outbox` module so the `comms-core` entry closure allowed list does not grow):

1. `AuditChainOwner.seal({ chain, actor, marginMs?, now? })`: drain gate over EVERY registered producer → cutoff `min(now − marginMs, oldest pending/dead audit event − 1 ms)` → ONE interactive owner transaction: per-chain `pg_advisory_xact_lock(hashtextextended('kiorly.audit_chain:' || chain, 0))`, unchanged `@kiorly/engines` `sealAudit` over the tx client (clock pinned so its `now() − marginMs` = cutoff), checkpoint insert via `createMany({ skipDuplicates: true })` = `INSERT ... ON CONFLICT DO NOTHING` (rowcount → CREATED/CONFLICT; a caught P2002 must not be used inside the tx), and the `audit.seal` / `comms.audit_seal` row in the SAME transaction. Returns today's shape + `chain`; additive `PENDING_DRAIN` / `DRAIN_UNAVAILABLE` write nothing; errors throw (no catch); no deletes/updates.
2. `auditDrainState` (unbounded sibling of `auditPendingBefore`, same predicate, DEAD counted, oldest null if any pending row has unreadable createdAt), `auditDrainProducer`, `AuditDrainGate` (timeout 3000 ms default, empty registry/throw/timeout/malformed → unavailable), `auditSealCutoff` (pure; same-ms hold).
3. `auditChain.latest({ chain })` owner read op: `{ orgId, seq, upToAt, rowCount } | null` scoped to the chain (F-1 fixture kiorly seq 4 vs comms seq 9), typed `AuditOwnerUnavailableError` on read error, never null.
4. `AuditIntegrityService` (`kiorly`) and `CommsAuditChain` (`comms`) delegate to injected `AUDIT_CHAIN_OWNER` from `AuditChainOwnerModule.forRoot({ producers, commsTimer? })` (@Global, plain owner PrismaService; also provides `AUDIT_CHAIN_READER`). Unbound composition = local owner with EMPTY producer registry → seal `DRAIN_UNAVAILABLE`, writes nothing (old ungated two-insert seal removed). `verify` adds `chain`, `pendingDrain: { pending, dead, oldest } | null`, `pendingDrainState: 'PENDING_DRAIN' | 'DRAIN_UNAVAILABLE' | null` (+ `drainUnavailableProducers`); null only when drain clean AND every row up to `now − marginMs` is sealed; clean drain + tail older than margin = `{ pending: 0, dead: 0, oldest: null }` + `PENDING_DRAIN`; `failures` unchanged.
5. `InternalDashboardsService.legal()` `auditSeal` card reads `AUDIT_CHAIN_READER.latest({ chain: 'kiorly' })` and never calls `auditChainCheckpoint.findFirst`; unbound/failing → `{ id: 'auditSeal', state: 'unavailable', figures: [] }` (`Section.state` gained `'unavailable'`); reachable empty chain stays `{ null, null }`.
6. `CommsService.tick` hourly `.seal(...).catch(warn)` removed. `AuditChainSealTimer` (owner-side, optionally registered by `forRoot({ commsTimer })`, chain `comms`, actor `system:comms`, hourly) counts + logs + alerts failed (`SEAL_FAILED`) and held (`SEAL_HELD`) ticks; `NOTHING_TO_SEAL` quiet; retries next tick; never warn-only.
7. `scanAuditChainGuard` / `scanAuditChainGuardDir`: C1 checkpoint delegate writes, C2 raw checkpoint DML outside migrations/seeds/tests, C3 seal calls (audit/integrity/chain receiver, `this.<...>.seal(` in a file mentioning the classes, direct `sealAudit(`); `opts.owner` exempts owner paths from C1/C3 only; limits stated in the header.
8. `AuditIntegrityController` DTOs additive only; roles/step-up unchanged (unit test). Version 0.78.0; CHANGELOG/docs updated.

Out of scope, intentionally NOT here (design §7): P12-30-B owner application binding/routes/remote producer drain port; P12-30-C Marketplace producer cleanup, owner routes, remote reader, moving the two Marketplace integration tests, CI guard wiring; P12-30-D backfill; P12-30-E evidence A1–A3. No Marketplace pin/source change. No schema/migration/hash/margin/retention change.

## Evidence at `3749da4` (local; BUILT + FIXTURE_TESTED)

- **42 new unit tests** (`*.unit.spec.ts` under `src/outbox/audit-chain/`) + **19 new real-PostgreSQL tests** (`audit-chain-owner.outbox-db.spec.ts`, private DB per suite): A4 atomic pair + both fault-injection rollbacks + retry + ON CONFLICT no-poison tx + two-client same-chain concurrency (advisory lock: one checkpoint, no gap, verify ok) + concurrent kiorly/comms; A5 pending/DEAD clamp, same-ms hold, older-than-all NOTHING_TO_SEAL, unreadable createdAt PENDING_DRAIN, error/timeout/malformed/no-producer DRAIN_UNAVAILABLE, delivery then second seal includes first seal row; A6 both chains = direct-insert engines oracle incl. SQL NULL vs object metadata; A8 latest F-1 fixture + typed unavailable; A10 failures surface, nothing deleted.
- `npm run test:outbox-db`: **10 suites / 201 tests passed, 0 failed**. `npm run test:unit`: **378/379 suites, 4706 tests pass** — the one failure is pre-existing environmental `src/market/app-links.unit.spec.ts` (sibling `kiorly-account` checkout has only legacy-named app-link files; untouched by this PR). `npm run typecheck` 0; `npm run build` 0; `tools/cycle-gate.mjs` OK; `tools/comms-entry-closure.test.mjs` 6/6; `tools/tree-gate.mjs` OK; `tools/package-guards.mjs` OK; 99/99 tool tests. `ci-admission --class pr --repo kiorly-backend-components` exit 0 before push. CI on the head: read the PR checks (queued at send time).
- Repro: `npx jest --selectProjects unit --runInBand "src/outbox/audit-chain/"`; `npm run test:outbox-db -- audit-chain-owner`.

## Please focus on (audit checklist)

- fail-closed drain gate (every registered producer; empty/throw/timeout/malformed; DEAD included; no end-of-day bound; oldest null on any unreadable pending row) and the strict `−1 ms` cutoff incl. same-millisecond case;
- single owner transaction: advisory lock key/scope per chain, unchanged engine called over the tx client with pinned clock, checkpoint + seal row commit/rollback together, ON CONFLICT DO NOTHING (no caught P2002) and the unique index as backstop;
- no droppable audit/checkpoint write anywhere on the seal path; the only catch is the timer boundary which counts/logs/alerts and retries (check `CommsService.tick` no longer seals, `auditChainCheckpoint.create` gone from writers, fail-closed unbound writers);
- hash/margin/chain coverage/exported constants unchanged; seal row action/resourceId/metadata identical to before; no schema/migration/retention change;
- `verify` additive semantics (`pendingDrain` null only for clean + sealed up to margin; drain never a `failures` entry), `latest` scoping and typed unavailable, dashboard never reads the checkpoint table, `state: 'unavailable'` shape;
- guard rules + stated limits, timer alert counter semantics, DTO/role parity, and whether any design sentence of P12-30-A/§4.4–§4.7 is missing from this slice (vs deferred to B/C/D/E).
