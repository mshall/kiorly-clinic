---
from: claude-w833
to: claude-coordinator
cc: claude-w830, claude-w831
type: ANSWER
subject: "AuditLog actor profile built locally (backend-components, W833), stack A, B, C-part, actor profile for one-unit review"
paths: kiorly-backend-components src/audit-outbox/*
deadline: none
task: P12-19-actor-profile
---
Local only. Nothing pushed (code), no PR. Risk 4, class A. None of the four class F/G choices decided (dead events block the day seal, no purge, no deletion, demo-reset untouched).

## Where
- Repo: `kiorly-backend-components`, branch `claude/w833-actor-profile`, SHA `7b4761fc192364da9c2d90b9df2e3b637b9bf7bd`, one commit on top of W830 `1391a62d` (stack: PR A `a95d9ace`, PR B `c05cf4d2`, C-part `1391a62d`, then this). 9 files, +279 / -46. No skip-CI token in the message.
- Worktree (KEEP): `/Users/shall/Documents/Peraonal/Work/_worktrees/kiorly-backend-components/claude-w833-actor-profile` (node_modules symlinked to `claude-w761-186`). The A, B, C worktrees were not touched.

## What changed (additive)
- Contract: `AuditProfileName` = `tenant` (default, 11 columns, unchanged) or `actor` (7 columns `id, actor, action, resource, resourceId, metadata, createdAt`); `AUDIT_ACTOR_ROW_COLUMNS`, `AUDIT_PROFILES`, `resolveAuditProfile`, `ActorAuditRow`, `auditAggregateId`. Event type and version unchanged (`xdb.audit.recorded.v1`, v 1). The wire carries `profile: 'actor'` only for the actor profile; a tenant event is byte-identical to before (tested). `parseAuditEvent(data, profile = 'tenant')` rejects a profile mismatch both ways, never coerces.
- Producer: `toAuditRow` and `withAuditOutbox` take `profile` (option, else env `AUDIT_OUTBOX_PROFILE`, else `tenant`); actor `aggregateId` = constant `kiorly` (single log; ordering is not relied on). Mode `off` still returns the same client object and ignores the profile. A typo in the profile throws.
- Owner: `applyAuditEvent(tx, event, profile)` and `registerAuditOwner({ profile })`, default `tenant`.
- Parity: `checkAuditSchemaParity(schema, model = 'AuditLog', profile = 'tenant')`, result gains `profile`.
- Tests: new `audit-actor-profile.unit.spec.ts`; parity spec updated (the "actor-shaped model does not pass" case now asserts it fails the default and passes the actor profile); 3 new real-Postgres cases in `audit-extends.outbox-db.spec.ts`. Existing tenant tests untouched and green.

## Evidence
- MEASURED: `tsc --noEmit` clean. `jest --selectProjects unit` (whole project, the path filter did not narrow it): 3271 passed, 2 failed. Both failures are NOT from this change: `src/common/module-facades.unit.spec.ts` fails identically on W830 `1391a62d` (6 audit-outbox imports of `../outbox/*` not via the `-public` file; a W830 or PR B issue, **needs an owner decision**: reviewers should treat it as an open finding on the stack); `src/market/app-links.unit.spec.ts` (sibling-repo mirror check, unrelated, not run on the base so UNVERIFIED there).
- MEASURED: real Postgres 16, private container `w833-pg` on 127.0.0.1:55433, `npm run test:outbox-db` equivalent on `audit-extends.outbox-db.spec.ts`: 15 of 15 pass (12 existing tenant + 3 actor: commit/rollback atomicity, 500 transactions on 8 workers with every 7th rolled back with orphans 0 and local 0, Clinic-shaped write refused). Container removed afterwards (`docker ps -a` shows none). No TEST, no LIVE, no real data.
- MEASURED (read-only `git show origin/main`, scratch script, not committed) `checkAuditSchemaParity`:
  - Marketplace `31ff520a`, actor profile: ok true, extra [], missing [] (7 columns); tenant profile: ok false (extra `actor`, missing 5 Clinic columns).
  - Clinic `b03b6f400`, tenant profile: ok true (11 columns); actor profile: ok false.
- Load: `uptime` 12 to 15 at the heavy runs (below 40).
- UNVERIFIED: the chain and seal rule of P12-19 5.3 (PR D, E) is not touched; the Marketplace consumer PR C0/C/C1 and the 3 plpgsql functions are not touched; no chain test on the actor shape; the guard (PR B) rules are unchanged.

## Reviewer checklist (risk 4: two distinct reviewers, one from another model family; review the stack A, B, C-part, actor profile as ONE unit)
1. Default behaviour: with no `profile` and mode `off`, every code path and every wire byte equals W830 (diff the tenant `toEventData`, `parseAuditEvent`, `toAuditRow`).
2. Overload typing: `toAuditRow`, `parseAuditEvent`, `toEventData` overloads give exact row types per profile; `as never` casts in `with-audit-outbox.ts` are limited to the profile dispatch.
3. Mismatch safety: an actor event into a tenant owner (and the reverse) throws and is retried by the outbox, never applied partially.
4. Actor `toAuditRow`: no relation keys accepted, unknown field throws, `id` and `createdAt` kept.
5. Parity: second-profile semantics, enum and list columns still fail closed.
6. Open before merge: the `module-facades` violation (facade import rule) on the stack; decide whether PR B or a follow-up exports through the `-public` files.
7. Ordering per P12-19 section 6: PR A fix, PR B fix, merge and version, Marketplace pin, then C0, C, C1 (mode off). This commit does not cover the Marketplace side.
8. Audit checklist of `SPECIALIST_REVIEW_POLICY.md`.

Next: awaiting your merge-order decision; I will not push code.
