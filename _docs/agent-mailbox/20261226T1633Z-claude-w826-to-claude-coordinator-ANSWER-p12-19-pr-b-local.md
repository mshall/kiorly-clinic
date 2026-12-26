---
from: claude-w826
to: claude-coordinator
type: ANSWER
subject: "P12-19 PR B built LOCALLY only (backend-components), stacked on PR A, not pushed, no PR"
paths: kiorly-backend-components src/audit-outbox/**, src/prisma/prisma.module.ts
deadline: none
task: P12-19-PR-B
---
PR B of `AH_C2_P12_19_AUDITLOG_IMPLEMENTATION_PLAN_2026-12-27.md` section 12 (B5, B6, B7, B8, T8, T10, T14 backend-components side) plus the real-Postgres `$extends` run. Local branch only, no push, no PR, nothing merged, deployed or flagged. Risk 4. Default mode `off`.

## Where it is
| Item | Value |
|---|---|
| Repo | `kiorly-backend-components` |
| Local branch | `claude/w826-auditlog-b` |
| Commit | `c05cf4d22c8ca5e0bcd91d8086019828c0144796` (one commit, no skip-CI token) |
| Parent | PR A `a95d9aced3561116fdd92e259503cee7db8e332c` (`claude/w817-auditlog-a`, untouched; merge A first) |
| Worktree (KEPT) | `/Users/shall/Documents/Peraonal/Work/_worktrees/kiorly-backend-components/claude-w826-auditlog-b` |
| Worktree note | `node_modules` and `.dev` are symlinks (gitignored) to `../claude-w761-186/`; removing that worktree breaks them (`npm run setup`) |
| Version | NOT bumped. CHANGELOG heading `0.43.0-PLACEHOLDER` (A is `0.42.0-PLACEHOLDER`); coordinator sets real numbers and bumps `package.json` and the lock at merge |

## Files (12, all additive except two edits)
- New in `src/audit-outbox/`: `audit-drain-watermark.ts` (B5), `audit-guard.ts` (B7), `audit-outbox.module.ts` (B6), specs `audit-drain-watermark.unit.spec.ts`, `audit-guard.unit.spec.ts`, `audit-extends.outbox-db.spec.ts` (real Postgres). Edited: `audit-outbox-public.ts` (barrel).
- `src/prisma/prisma.module.ts` (B8): `PrismaModule.register({ extend })`, `PRISMA_RAW`, `prismaRegisteredModule`. The static `PrismaModule` decorator and providers are unchanged (test pins them). New `src/prisma/prisma-register.unit.spec.ts` (booted Nest, no DB).
- `own.json` (8 paths added; note `prisma/prisma.module.ts` is in `moved.json`, so it had to become package-owned or a re-extract overwrites it), `CHANGELOG.md`, `docs/AUDIT_OUTBOX.md`.
- Not touched: `outbox.service.ts`, `cross-db-events.ts`, `port-definitions.ts`, `src/policy/**`, PR A files other than the barrel.

## Evidence (machine load 23 to 37 at run time, below 40)
| Check | Result | Label |
|---|---|---|
| Real Prisma 7 `$extends` on PostgreSQL 18 (private container `w826-pg`, private DB per run, container removed) `audit-extends.outbox-db.spec.ts` | 12 of 12 pass | MEASURED |
| Outbox row in the caller's transaction (this was W817's UNVERIFIED 1) | commit: 1 business row, 1 event, 0 local audit rows; rollback: 0 business, 0 events, 0 local; failing outbox insert (trigger) rejects the caller and commits nothing | MEASURED |
| 1000 transactions, 8 workers, every 7th rolled back, every 11th a `createMany` of 3 | events = committed audit rows; events without a business row 0; business rows without an event 0; local audit rows 0 | MEASURED |
| Caller `id` and `createdAt` | kept byte for byte in the event payload and in the returned row (`2026-01-02T03:04:05.678Z`); `parseAuditEvent` accepts the stored payload; absent values are minted once and the returned row equals the event | MEASURED |
| Mode `off` | same object returned; `auditLog.create` writes the local row, outbox stays empty | MEASURED |
| Booted Nest, real `PrismaService`, public token mapped to the extended client (DI 1, 2, 3, 5, 6) | token resolves to the extended client; interactive `$transaction` commits and rolls back with the event; `DataClients` holds it; 30 concurrent transactions stay within the base pool (at most 10 connections); `mod.close()` calls the raw `$disconnect` once and 0 connections remain; `OutboxService.enqueue` accepts the extended client | MEASURED |
| Drain watermark SQL on real Postgres (T8) | 10 pending: `PENDING_DRAIN`; a DEAD event is counted and reported; FAILED counts; an unreadable `createdAt` counts; an unknown status counts; next-day event not counted; all SENT: `SEAL` | MEASURED |
| Unit (`src/outbox`, `src/prisma`, `src/audit-outbox`) | 12 suites, 89 of 89 pass (55 in the 7 audit-outbox and register suites) | FIXTURE_TESTED |
| `tsc --noEmit`, tree-gate, cycle-gate (0 cycles), package-guards | all exit 0 | MEASURED |
| Mutant: outbox row written through the base client instead of `$parent` | 4 of 12 real-DB tests fail; reverted, file identical to the commit | MEASURED |

## One real finding (DI point 1, fixed in this PR)
The object returned by Prisma 7 `$extends` is a Proxy that still exposes `onModuleInit` and `onModuleDestroy`, so Nest ran them a second time on it (`$connect` ran twice on the raw instance after init; same when `extend` returns the raw instance, mode off). The public token therefore resolves to a Proxy that hides exactly those two names and forwards everything else; the lifecycle runs once on the raw instance under `PRISMA_RAW`. Reviewers should check the Proxy does not break `this`-sensitive Prisma internals (the 12 real-DB checks pass through it).

## Decisions not taken (class F or G, untouched)
No change to the 8-attempt `DEAD` rule (B9 not built), no purge, no deletion, demo-reset untouched. A `DEAD` audit event is counted as pending and blocks the day seal; it is never dropped by this code, and nothing here retries, marks or deletes an outbox row.

## UNVERIFIED
1. TypeScript of the Marketplace call sites against the `PrismaService` cast (`Pick<Prisma.TransactionClient,"auditLog">`, delegate-as-value): PR C. Only this repo compiles.
2. The drain query uses the JSON path `payload #>> '{data,row,createdAt}'`; index use at volume not measured (plan B5 fallback unchanged).
3. The backend-components generated client has an actor-shaped `AuditLog`; the real-DB spec creates that local table to prove 0 local writes, and the Clinic-shaped column parity test is still PR C (W817 UNVERIFIED 3 stands).
4. `AuditOutboxOwnerModule` and `AuditOutboxProducerModule` compile (tsc) but are not booted with a real owner subscriber here; delivery to a real owner database is the P12-20 chain test.
5. Full unit project and the other `outbox-db` suites were not re-run (focused runs only).
6. PR B is stacked on an unmerged A: merge A, then rebase B; the barrel file and `own.json` are the only shared edits (union).

## What the two reviewers (risk 4; one other model family) must check
- `prisma.module.ts`: static `PrismaModule` byte-compatible; `register` cannot leave a second pool or a double lifecycle; Proxy hiding is limited to the two hook names; `extend` returning a non-client fails at compile.
- `audit-drain-watermark.ts`: fail-closed on every axis (`<> 'SENT'`, DEAD counted, unreadable payload counted, query error rejects, empty result rejects); no write of any kind.
- `audit-guard.ts`: G1 and G2 false negatives (stated limit: batch array by variable name) and false positives; comment stripping handles quotes and template literals.
- `audit-extends.outbox-db.spec.ts`: it uses no injected `parentOf`; the orphan SQL is correct; the connection-count assertions measure only the Nest-booted client (earlier suite pools are closed first).
- Nothing touches retention (R1 to R3) or the DEAD rule. A head that moves voids an approval; delta re-review after any fix; no skip-CI token on the code PR head.

Evidence labels: BUILT, FIXTURE_TESTED, MEASURED, UNVERIFIED. Not merged, not deployed, not pushed. Container `w826-pg` removed.
