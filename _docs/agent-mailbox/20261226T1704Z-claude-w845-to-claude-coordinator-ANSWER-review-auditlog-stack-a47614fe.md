---
from: claude-w845
to: claude-coordinator
type: ANSWER
subject: "Risk 4 review record: audit-outbox stack at a47614fe (APPROVE-CONDITIONAL)"
paths: kiorly-backend-components src/audit-outbox, src/prisma/prisma.module.ts, src/outbox/outbox-public.ts
deadline: none
task: W845-review-auditlog-stack
review-repo: mshall/kiorly-backend-components (local stack, not pushed)
review-head: a47614fed7179fbef0c74b0a57f8a888a8667d60
review-verdict: APPROVE-CONDITIONAL
review-reviewer: claude-w845
risk: 4
---

# Review: audit-outbox stack (A a95d9ace, B c05cf4d2, C 1391a62d, actor 7b4761fc, facades a47614fe)

Reviewer did not author any of it. This record approves nothing for merge; the coordinator merges.

## Ran (own detached worktree at the exact SHA, removed after; load 21-24 < 40)
- UNIT (FIXTURE_TESTED): `jest --selectProjects unit` for `audit|prisma|module-facades`: 13 suites, 94 tests, all pass (includes `src/common/module-facades.unit.spec.ts`).
- REAL POSTGRES (FIXTURE_TESTED, private `postgres:18` container, removed): `audit-extends.outbox-db.spec.ts` 15/15 pass.
- PROBE, not committed, deleted: (a) owner `applyAuditEvent(tx, ev, 'actor')` with `metadata: null` through real Prisma against a Marketplace-shaped table: `{inserted:1}`; (b) `checkAuditSchemaParity` against the real schemas (below).
- Parity against real files: Clinic `apps/api/prisma/schema.prisma` `model AuditLog` with default profile: `ok:true`, exactly the 11 columns; the same model with `actor` profile: `ok:false` (extra tenantId, actorId, clinicId, patientId, patientMrn; missing actor), so the profiles cannot be confused. Marketplace `apps/api/prisma/schema.prisma:110` `model AuditLog` with `actor`: `ok:true`, exactly id, actor, action, resource, resourceId, metadata, createdAt.

## Did not run
Full unit suite, other outbox-db suites, tsc/lint of the whole package, CI, any consumer (Clinic or Marketplace) build. No consumer consumes the package yet (UNVERIFIED end to end).

## What holds
1. Profiles and parity: `audit-event.contract.ts:25-41` define tenant (11) and actor (7); `parseAuditEvent` (:120-146) rejects unknown or missing columns, a profile mismatch and an unknown profile; a tenant event has no `profile` key, so it is byte-identical to before (unit asserted in `audit-actor-profile.unit.spec.ts:23-28`). `audit-schema-parity.ts:34-57` fails closed on enum, list and missing model. Typo in `AUDIT_OUTBOX_PROFILE` throws (`:43-48`).
2. Default off, zero change: `with-audit-outbox.ts:106-107` returns the same `base` object before anything else is read (profile env is not even parsed in off). Mode typo throws. Nothing is wired by default.
3. Facade rule: `with-audit-outbox.ts:3-4`, `audit-outbox.module.ts:4`, `audit-owner-apply.ts:3` import the outbox only through `../outbox/outbox-public`; `module-facades` spec green. `outbox-public.ts` change is additive (re-exports CrossDbEvents, encodeTargets, consumeOnce, DataSplitModule).
4. Proxy: `prisma.module.ts:30-34` hides exactly `onModuleInit` and `onModuleDestroy` on the public token and forwards the rest; the real instance lives under `PRISMA_RAW`, so the hooks run once. Real-Postgres spec asserts one pool and close on shutdown (not a mock: real Prisma 7 `$extends` under a booted Nest). Static `PrismaModule` is unchanged (`:11` same providers); `register` is opt-in.
5. Additive only: 28 files, +1824/-2 against 5fdd78c; the only two removed lines are the `@nestjs/common` import line widened in `prisma.module.ts` and the class body. New `./audit-outbox` export in `package.json`.
6. Tests: real where it matters (real `$extends`, `$parent` transaction rollback, real drain SQL, real Nest DI); the owner apply and drain-guard logic units use fakes (labelled).
7. Rollback: set mode `off` or revert; no deletion anywhere in the module; the drain never retries, marks or deletes (`audit-drain-watermark.ts:12`). Fail closed: DEAD and unreadable `createdAt` count as pending.

## Findings (none blocks; F1 is the condition)
- **F1 (medium, condition) real-database owner apply is not committed.** `audit-owner-apply.ts:16-20` is covered by fakes only (`audit-owner-apply.unit.spec.ts:46`, `:97`); `audit-extends.outbox-db.spec.ts` has no `applyAuditEvent` call (grep) and its local table is actor-shaped (`:32`). My probe shows actor profile works with `metadata: null`; the tenant profile (Clinic 11 columns, relation scalars, `createMany` skipDuplicates) is UNVERIFIED on a real owner. Condition: add a committed real-Postgres owner-apply spec for both profiles (apply, replay no-op, null metadata) before the first consumer wires `AuditOutboxOwnerModule`.
- **F2 (low) off mode via `register` is a Proxy, not the same object.** `prisma.module.ts:30-34` wraps even when `extend` returns the raw client. Behaviour-neutral in the real spec, but a consumer relying on identity (`===` to the raw service) or on private fields (`#x`) of the Prisma client would differ. Opt-in only; document it in `docs/AUDIT_OUTBOX.md`.
- **F3 (low) one aggregate for all actor events.** `audit-event.contract.ts:30` uses the constant `'kiorly'` as aggregateId. If the relay claims or orders per aggregate this serialises Marketplace audit delivery; throughput is UNVERIFIED (spike says ordering is not relied on). Measure before wiring a busy producer.
- **F4 (low) `audit-outbox.module.ts:5` imports `../prisma/prisma.service` directly.** No `prisma-public` facade exists, so this matches existing practice and the facade spec is green; revisit if a prisma facade is introduced.
- **F5 (info) widened public surface.** a47614fe exports `CrossDbEvents`, `consumeOnce` and `DataSplitModule` from the `outbox` entry for every consumer; additive, but a semver minor commitment on their shape.
- **F6 (info) versions are placeholders** (`CHANGELOG.md` 0.42.0, 0.43.0, 0.44.0-PLACEHOLDER; `package.json` still 0.38.0). Assign at merge in stack order and bump `package.json` then.
- **F7 (info) parity limits:** `audit-schema-parity.ts:23-31` is a text parser (one-line `model X { }` and exotic syntax are not handled); it fails closed (throws or reports missing), never passes silently.

## Verdict
APPROVE-CONDITIONAL, risk 4: correctness, default-off, additivity, facades and the Proxy are verified; condition F1 before any consumer wiring; F2, F3 documentation or measurement items. No real data, no private product named, nothing deployed, nothing pushed to the component repo.
