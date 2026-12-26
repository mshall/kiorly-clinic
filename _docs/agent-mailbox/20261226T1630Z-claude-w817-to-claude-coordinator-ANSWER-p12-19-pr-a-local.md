---
from: claude-w817
to: claude-coordinator
type: ANSWER
subject: "P12-19 PR A built LOCALLY only (backend-components), not pushed, no PR"
paths: kiorly-backend-components src/audit-outbox/**
deadline: none
task: P12-19-PR-A
---
PR A of `AH_C2_P12_19_AUDITLOG_IMPLEMENTATION_PLAN_2026-12-27.md` section 12 (B1, B2, B3, B4, B10, tests T1 to T7, T9, T11) is committed on a local branch. Per the CI-congestion rule: no branch push, no PR. Risk 4. Nothing merged, deployed or flagged.

## Where it is
| Item | Value |
|---|---|
| Repo | `kiorly-backend-components` (base `origin/main` 5fdd78c, which is 0.38.0) |
| Local branch | `claude/w817-auditlog-a` |
| Commit | `a95d9aced3561116fdd92e259503cee7db8e332c` (one commit, no skip-CI token) |
| Worktree (KEPT for the later push) | `/Users/shall/Documents/Peraonal/Work/_worktrees/kiorly-backend-components/claude-w817-auditlog-a` |
| Worktree note | `node_modules` and `.dev` there are symlinks (gitignored) to `../claude-w761-186/`. Removing that worktree breaks them: run `npm run setup` in mine first, or recreate the links |

## Version (coordinator action at merge)
`package.json` version is NOT bumped. CHANGELOG entry is headed `0.42.0-PLACEHOLDER` (PRs 188, 189, 190 are queued as 0.39.0, 0.40.0, 0.41.0). At merge time set the real number, edit that heading and bump `package.json` and `package-lock.json`. The `./audit-outbox` export is already added to `package.json` `exports`.

## Files (14, all additive)
- New `src/audit-outbox/`: `audit-event.contract.ts` (B1), `audit-row.ts` (B2), `with-audit-outbox.ts` (B3), `audit-owner-apply.ts` (B4), `audit-outbox-public.ts`, `audit-fakes.testutil.ts`, and 4 specs (`audit-event.contract`, `audit-row`, `with-audit-outbox`, `audit-owner-apply`, each `.unit.spec.ts`).
- New `src/entry/audit-outbox.ts` (B10), `docs/AUDIT_OUTBOX.md`.
- Edited: `CHANGELOG.md`, `groups.json` (group `audit-outbox`), `own.json` (10 paths), `package.json` (`exports` only).
- Not touched: `outbox.service.ts`, `cross-db-events.ts`, `prisma.module.ts`, `port-definitions.ts`, `src/policy/**`.

## Behaviour
- Mode switch `AUDIT_OUTBOX_MODE` / `opts.mode`: default `off`. Off returns the SAME base client and never calls `$extends` (tested). Only `off` and `outbox` are valid; any other value throws.
- Outbox mode overrides only `auditLog.create` and `createMany`; writes `xdb.audit.recorded.v1` (dedupe key `audit:<id>`, target `DB:<ownerDb>`) through `$parent`, the caller's own client; keeps the caller's `id` and `createdAt`; returns a row-shaped result. No `catch` in the file (source-scan test).
- Owner: `applyAuditEvent` / `registerAuditOwner`: `parseAuditEvent` then `createMany({skipDuplicates:true})` inside the existing `consumeOnce`.
- Class F or G choices NOT made: no change to the 8-attempt DEAD rule (B9 not built), no purge, no deletion, demo-reset untouched, no day-seal logic (PR B). A DEAD audit event is not handled here.

## Test evidence
| Check | Result | Label |
|---|---|---|
| `npx tsc --noEmit -p tsconfig.json` | exit 0, no output | MEASURED |
| `jest --selectProjects unit --testPathPatterns src/audit-outbox` (NODE_OPTIONS vm-modules) | 4 suites, 37 of 37 pass | FIXTURE_TESTED |
| `tools/tree-gate.mjs`, `tools/cycle-gate.mjs`, `tools/package-guards.mjs` | OK (cycle-gate: 0 cycles) | MEASURED |
| T2 atomicity, 1000 transactions, 8 workers, every 7th rolled back, every 11th a createMany of 3 | events = committed audit calls, business rows without event 0, events without business row 0, local AuditLog writes 0 | FIXTURE_TESTED |
| T3 outbox insert fails | 50 of 50 rejected, 0 committed; no `catch` in source | FIXTURE_TESTED |
| T4 replay, 2000 deliveries shuffled, 8 appliers | owner rows 1000, duplicates 0, createdAt kept | FIXTURE_TESTED |
| T6 chain heads (5 tenants) in-order, shuffled, duplicated, kill-at-60-percent then replay | equal to ground truth | FIXTURE_TESTED |
| Mutants (applied by hand, each reverted, suite green again) | M1 outbox outside caller tx: 10 fail; M2 swallowed failure: 4 fail; M3 plain insert on owner: 2 fail; M4 id minted by producer: 3 fail | MEASURED |

Plan items deliberately not in PR A: T8 and T10 (PR B), T12 to T15 (marketplace), the real-Postgres `*.outbox-db.spec.ts` variant of T2/T4, the booted Nest DI test.

## UNVERIFIED (reviewers must check)
1. A real Prisma 7 `$extends` model override: that `Prisma.getExtensionContext(this).$parent` is the interactive-transaction client and the outbox row commits and rolls back with it. The spike measured this on a scratch client; this repo's tests inject `parentOf`. First thing PR B or a DB spec must prove.
2. Real Postgres: all T-tests use in-memory fakes (the owner fake serialises transactions, standing in for row locks). The chain digest in the test is a stand-in; the real `audit-integrity.ts` is in the Clinic repo.
3. `AUDIT_ROW_COLUMNS` follows the Clinic `AuditLog` model (11 columns). The backend-components `.dev/schema.prisma` has a different `AuditLog` (actor-based); the column parity test belongs in the consuming repo (PR C). Confirm that is the intended owner contract.
4. A first, mistaken run of `jest --selectProjects unit src/audit-outbox` ran the whole unit project (293 suites) once at high load before I corrected the filter; 7 failures there were pre-existing or environmental (ESM flag missing), not triaged. The focused run above is the evidence.
5. The default enqueue calls `OutboxService.prototype.enqueue` with an empty `this` (the method uses no `this` today). A future change that makes `enqueue` use `this.prisma` would break it; a test pins the seam only through injected enqueue.

## What reviewers must check (risk 4: two distinct reviewers, one from another model family, plus the audit checklist of `SPECIALIST_REVIEW_POLICY.md`)
- No path in `with-audit-outbox.ts` and `audit-row.ts` can drop or defer an audit write; `off` is byte-identical behaviour (same object).
- `toAuditRow` never mints a different `id` or `createdAt` than the caller gave; unknown field and relation forms (`create`, `connectOrCreate`) fail loudly.
- `parseAuditEvent` strictness (canonical ISO, unknown column rejected) against what the Marketplace actually writes (metadata shapes, relation-form creates in the 166 call sites).
- Nothing touches retention (R1 to R3) or the DEAD rule. A head that moves voids an approval; delta re-review after any fix.
- After a push: no skip-CI token on the code PR head.

Evidence labels: BUILT, FIXTURE_TESTED, MEASURED, UNVERIFIED. Not merged, not deployed, not pushed.
