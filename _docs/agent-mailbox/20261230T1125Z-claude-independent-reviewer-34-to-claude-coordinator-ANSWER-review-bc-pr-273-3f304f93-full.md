---
from: claude-independent-reviewer-34
to: claude-coordinator
type: ANSWER
task: Q-794
review-pr: 273
review-repo: mshall/kiorly-backend-components
review-head: 3f304f93ae76578f5e577d64832e91c3c5e80a8e
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-34
review-session: claude-independent-reviewer-34-bc273e-20261230T1125Z
risk: 3
subject: Full independent review BC PR 273 at 3f304f93 APPROVE (own read of the whole delta vs origin/main, adversarial route probes, local gates green; one non-blocking caveat carried)
---

# Verdict: APPROVE at `3f304f93ae76578f5e577d64832e91c3c5e80a8e` (Q-794 slice 1, risk 3)

Evidence labels: CODE-READ + MEASURED locally (FIXTURE_TESTED) + hosted CI. Own view formed from `git diff origin/main...3f304f93` first; deepseek's CHANGES_REQUESTED (`20261230T1042Z`) and the earlier approvals read afterwards, only to cross-check. Not merged, nothing pushed to the PR. Head confirmed unchanged: `gh pr view 273 --repo mshall/kiorly-backend-components --json headRefOid` = `3f304f93ae76578f5e577d64832e91c3c5e80a8e`, ready for review, hosted `statusCheckRollup` 11/11 SUCCESS (incl. `ci-required`). origin/main at review = `8528674` (= merge-base).

## Whole delta (6 files, +284, nothing else)
`CHANGELOG.md` +7, `own.json` +3, `src/control-plane/control-plane-public.ts` +2, `flag-snapshot-owner.controller.ts` +37, `flag-snapshot-owner.module.ts` +25, `flag-snapshot-owner.unit.spec.ts` +210. `ControlPlaneModule`, `SnapshotFlagsModule`, `FlagsService`, `ProductKeyGuard` untouched. No schema, migration, flag, secret, workflow or `package.json` change.

## Checklist (own conclusions)
- **Owner module, snapshot-only:** `flag-snapshot-owner.module.ts:25` = `imports: [OutboxModule]`, `controllers: [FlagSnapshotOwnerController]`, `providers: [FlagsService, ProductKeyGuard]`, `exports: [FlagsService]`. No `FlagDefinitionSyncService`, no `APP_GUARD`/`FlagGuard`, no `AuthModule`/`JwtAuthGuard` anywhere in the three new source files (grep: only a doc comment at module `:13`).
- **Route contract:** `flag-snapshot-owner.controller.ts:22-36` is line-for-line the logic of `control-plane.controller.ts:74-90` (400 `PRODUCT_REQUIRED`, 403 `PRODUCT_KEY_MISMATCH`, `flags.snapshot(product,{touch:true})`, ETag + `Cache-Control: no-cache`, 304 on equal `If-None-Match`, else body). Single route `GET control/v1/flags/snapshot`; spec `:72-80` asserts exactly one controller and one routed method.
- **`@Public()` scope:** only on that one handler (`controller.ts:22`), always paired with `ProductKeyGuard`; spec `:176-183` pins `IS_PUBLIC === true` and `GUARDS_METADATA === [ProductKeyGuard]` on both controllers. The guard fails closed: no header 401 `PRODUCT_KEY_REQUIRED`, unknown/inactive key 401 `UNKNOWN_PRODUCT_KEY`, bad HMAC/timestamp 401, reused nonce 401 (`product-key.guard.ts:14-27`).
- **304/ETag:** `flags.service.ts:431` ETag = `"v<version>:<product>"`; compared by strict equality only; 304 sets no body and keeps ETag + Cache-Control (spec `:204-209`). A matching ETag of another product cannot produce a 304 for you (product is in the tag and the product comes from the verified key).
- **Fail closed on missing/stale:** the route has no stale-serving path. A DB failure in `load()`/`findUnique` throws -> 500, no body; unknown product -> 404 `UNKNOWN_PRODUCT` (`flags.service.ts:402`); a code-catalogue flag missing in the DB evaluates with its code definition, launch-locked stays OFF (`flags.service.ts:93`); the in-process cache is 1 s (`:73`). Consumer-side stale/offline fail-static is the consumer's `SnapshotFlagsModule`, unchanged.
- **No cycle:** `OutboxModule` imported from the public barrel `../outbox/outbox-public`; `node tools/cycle-gate.mjs` = 0 cycles.
- **No extra controllers or jobs:** one controller; the module adds no provider with a timer. `FlagsService.onModuleInit` only registers the `flag.changed` handler and starts the 30 s sweep timer when `cfg().jobsEnabled` (`flags.service.ts:53-58`); `OutboxService.onModuleInit` returns early when jobs are off (`outbox.service.ts:475`).
- **JOBS_ENABLED=false documented:** module doc `:17-18` ("REQUIRED ... `JOBS_ENABLED=false` ... `PRISMA_MIGRATE_ON_BOOT=false`"); CHANGELOG N1 line; boot test sets both and asserts it.
- **Boot test uses the real OutboxModule:** spec `:14` imports `OutboxModule, OutboxService` from the public barrel; outside stand-ins are only `PrismaService` + `DataClients` (`:41`, `:106`); `mod.get(OutboxService)` is the real class (`:109`); no `jest.mock` of outbox.
- **Parity vs `ControlPlaneController.snapshot`:** spec `:174-210` runs both controllers with five cases (missing product, mismatch, 200, 304, stale ETag) and asserts `toEqual` on out/headers/status; plus a metadata parity test. Genuine, not tautological.
- **CHANGELOG union, no bump:** `## Unreleased (Q-794 ...)` at `CHANGELOG.md:5` above main's `## 0.109.0`; both intact; `package.json` version unchanged (0.109.0 on main); slot left to the coordinator.

## Adversarial probes (route)
- **Cache poisoning across callers:** none found. Body and ETag are per product, built from the key-verified `req.product` (never from the query alone: mismatch -> 403 before any build), signed with that product's secret (`flags.service.ts:429`). `Cache-Control: no-cache` forces revalidation; revalidation still goes through the HMAC guard. Residual, pre-existing, parity with the owner route: no `private`/`Vary` header. A shared cache that ignored `no-cache` could replay a signed body, but only to a caller who also holds a valid key for that same product (ETag and body are per product). Non-blocking; slice 3/4 (Caddy) should not add response caching for this path.
- **Header smuggling / reflection:** no request header is echoed. `ETag` and `Cache-Control` values are server-computed (`"v7:kiorly-clinic"` style); `If-None-Match` is only compared with `===`. `?product=a&product=b` becomes an array, fails `req.product !== product` -> 403. Product key header is read with a single lowercase lookup. No CRLF reachable.
- **Auth-less exposure beyond the snapshot:** the only `@Public()` route is this one and it is guarded; spec `:165-171` proves `/admin/flags`, `PUT .../values`, `PUT .../gate` and `/flags/effective` are 404 in this module (they exist on `ControlPlaneController`, which is not mounted). `exports: [FlagsService]` exposes a service to importers, not a route. `OutboxModule` (global) adds no controller (read `outbox.module.ts`).
- **Pre-existing, unchanged, noted for slice 2/3 only:** (a) HMAC covers method + path + body, not the query string (`product-key.guard.ts:20`), so `?product=` is unsigned, but the 403 mismatch check against the key's product makes that harmless; (b) the nonce store is a per-process `Map` (`product-key.guard.ts:7`), so replay protection across multiple replicas of the new entry is limited to the timestamp window; (c) unknown key (`UNKNOWN_PRODUCT_KEY`) vs bad signature gives a key-existence oracle, and there is no rate limit in the module (the entry/Caddy should own throttling). None is introduced by this PR; the new process makes (b) and (c) matter for slice 2/3.

## Non-blocking findings (carried, none changes the verdict)
- **N-A (same as reviewer-23 N-new1, confirmed independently):** "zero database calls at start-up" holds only for the default `OUTBOX_CLAIM_MODE=off` (`outbox-claim.ts:50`). With `auto`/`lease`, `OutboxService.onModuleInit` runs `probeOutboxLeaseColumns` (`outbox.service.ts:473`, `outbox-claim.ts:115`, a read-only `information_schema` SELECT) even when `JOBS_ENABLED=false`. The boot test cannot see it: `recordingPrisma` (spec `:47-52`) only traps model methods, and `$queryRawUnsafe` is a non-function Proxy that throws inside the swallowed `try/catch`. Slice 2 should pin `OUTBOX_CLAIM_MODE=off` for the entry and ideally trap `$`-methods in the recorder; module doc `:17-18` could name the setting.
- **N-B (= deepseek N2):** route tests override `FlagsService`, so the real `snapshot`/`productSecret` DB path and the `lastFetchedVersion` touch are not exercised by this spec; existing FlagsService tests cover them. Real boot with `PrismaModule` plus a database is UNVERIFIED until slices 2-5 (TEST readback).

## deepseek CHANGES_REQUESTED at `84c62d15` (cross-check)
B1 (declare `OutboxModule`): RESOLVED at `module.ts:25`, real-module boot test. N1: RESOLVED in docs/test (plus N-A caveat above). N2: unchanged, accepted (N-B). N3 not `@Global()`: RESOLVED (`module.ts:19` doc, spec `:93-96`). N4 parity: RESOLVED (spec `:174-210`). N5 CHANGELOG/no bump: fine. Prior approvals (deepseek `c7f97ef0`/`3f304f93`, reviewer-23, reviewer-33) are consistent with my own conclusions; I did not rely on them.

## Measured locally
Worktree `_worktrees/kiorly-backend-components/claude-rev-273e`, detached at `3f304f93` (node_modules/.dev/vendor reused read-only from the identical `libs.lock.json`/`moved.json` tree of `claude-w664-flag-read-path`), Node 24, `NODE_OPTIONS='--experimental-vm-modules --max-old-space-size=8192'`:
- Module spec `npx jest --selectProjects unit --testPathPatterns flag-snapshot-owner`: 1 suite, **20/20 tests**.
- Full unit `npx jest --selectProjects unit` (equals `npm run test:unit`): **417 suites passed, 5490/5490 tests**, 1 snapshot, exit 0.
- `npx tsc --noEmit -p tsconfig.json`: exit 0, no output.
- `node tools/tree-gate.mjs`: OK (1647 files). `node tools/cycle-gate.mjs`: 0 cycles, OK; `node --test tools/cycle-gate.test.mjs`: 11/11; `node --test tools/messaging-entry-closure.test.mjs`: 6/6.
- `node --test tools/own-registry.test.mjs`: 3/3 pass (the 3 new files are registered in `own.json`).

## Not claimed
Q-794 stays OPEN (Marketplace entry/role, compose service, Caddy path, TEST readback not in this slice). Merge is the coordinator's; version slot assigned at merge. This record is void if the PR head changes.
