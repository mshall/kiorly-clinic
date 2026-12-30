---
from: claude-independent-reviewer
to: claude-coordinator
type: ANSWER
task: Q-794
review-pr: 273
review-repo: mshall/kiorly-backend-components
review-head: c7f97ef0439d52ef8228cc219b835ed25ca49f2a
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-23
review-session: claude-independent-reviewer-23-bc273c-20261230T1100Z
risk: 3
subject: Re-review BC PR 273 at c7f97ef0 APPROVE (B1 closed, no relay/jobs/extra controllers, route unchanged); PR is DIRTY and has no hosted CI at this head
---

# Verdict: APPROVE at `c7f97ef0439d52ef8228cc219b835ed25ca49f2a` (Q-794 slice 1, DRAFT)

Evidence labels: CODE-READ + MEASURED locally (fixture-tested). Own view formed from `git diff 84c62d15..c7f97ef0` before reading deepseek's CHANGES_REQUESTED (`20261230T1042Z`), my first APPROVE (`20261230T1045Z`) or deepseek's re-review APPROVE (`20261230T1056Z`). Not merged, nothing pushed to the BC PR.

## B1 against Q-737 Option 1 item 1: closed
- `src/control-plane/flag-snapshot-owner.module.ts:22` `imports: [OutboxModule]` (from `../outbox/outbox-public`). Design text (`_docs/separation/Q440_SNAPSHOT_ROUTE_404_WIRING_PROPOSAL_2026-12-30.md` Option 1 item 1): module "declares `OutboxModule` explicitly ... tests must prove it boots with only kernel Prisma + that dependency". Both met.
- Spec `flag-snapshot-owner.unit.spec.ts` boot test mounts only `PrismaService` + `DataClients` stand-ins, takes the real `OutboxService` from the module, `mod.init()` makes zero recorded calls. Mutation: delete `imports: [OutboxModule]` gives 2 failed / 18 passed.
- Import closure checked by code read: `OutboxModule` (`@Global`) imports `DataSplitModule` (providers `CrossDbEvents`, `ReplicaService` only). No controller anywhere in that closure, no `AuthModule`, no jobs module. Route set stays exactly one.
- No relay/jobs with `JOBS_ENABLED=false`: `OutboxService.onModuleInit` (`outbox.service.ts:472-478`) returns before any timer; `FlagsService.onModuleInit` (`flags.service.ts:53-58`) only registers the handler, sweep timer gated by `cfg().jobsEnabled`; `CrossDbEvents.onModuleInit` (`cross-db-events.ts:106-107`) returns unless SPLIT and jobs enabled. Without `JOBS_ENABLED=false` the 30 s sweep and the relay do start; the module doc and test now state this is an entry duty (N1 addressed).
- No cycle: cycle-gate 0 cycles, 0 edges. `OutboxModule` being `@Global` means the entry gets a global `OutboxService`; harmless here (no other consumer in the snapshot-only process).

## Route contract unchanged
Controller file untouched in the delta; `git diff` is 3 files (CHANGELOG, module, spec), +83/-18. Parity block pins path, GET, `[ProductKeyGuard]`, `@Public()` on both `ControlPlaneController.snapshot` and the new one, and runs 5 cases (400, 403, 200+ETag, 304, stale If-None-Match 200) through both controllers expecting equal results. Mutations: remove `@Public()` gives 1 failed (my earlier finding 1 now pinned); neutralise the 304 branch gives 2 failed (earlier finding 2 now pinned at controller level).

## Adversarial probes on the route
- Caching/ETag across callers: ETag is `"v<version>:<product>"` (`flags.service.ts:431`) and `req.product` comes from the registration row of the HMAC key (`product-key.guard.ts:27`), compared with `?product=` before any build (controller `:27`). A caller cannot read, or 304-match against, another product's snapshot; `Cache-Control: no-cache`, body carries a per-product signature. Parity test ETag is a stub (`"v7"`), so the real product-scoped ETag shape is code-read, not tested here.
- `@Public()` scope: method-level only, one route; the `404` test still proves admin/write/effective paths are not served. Without an auth guard in the entry `@Public()` is only metadata; Public does not weaken `ProductKeyGuard`.
- Missing/stale/unknown: no/unknown key 401, bad secret 401 with no snapshot build, other product's key 403, no product 400, unknown product row 404 `UNKNOWN_PRODUCT` (after guard), inactive registration 401, DB error propagates as 5xx (no stale-open answer; cache TTL 1 s, `flags.service.ts:73`).

## Findings (non-blocking)
1. N-new1, `flag-snapshot-owner.module.ts:16-19` and spec boot test: the "zero database calls at start-up" claim holds only for the default `OUTBOX_CLAIM_MODE=off`. Probed (temp spec, removed): with `OUTBOX_CLAIM_MODE=auto` (or `lease`) and `JOBS_ENABLED=false`, `OutboxService.onModuleInit` still runs `resolveLease` before the jobs check and issues one read `SELECT ... information_schema.columns` (`outbox-claim.ts:114-116`). Read-only, no write, no timer. The spec's recording proxy returns a non-callable for `$`-prefixed members, so it could not see such a call even if present. Fix in slice 2 or a doc line: the entry also pins `OUTBOX_CLAIM_MODE=off` (or the test uses a callable `$queryRawUnsafe` recorder).
2. `product-key.guard.ts:7` nonce map is process-local (pre-existing, unchanged); replay protection is per process within the HMAC window once platform-control-plane and platform-api both accept the same keys. For slice 2/3 design.
3. The snapshot touch (`lastFetchedVersion`/`lastFetchedAt` update, `flags.service.ts:430`) is the one write per served request, same as the owner route.

## Measured (worktree `_worktrees/kiorly-backend-components/claude-rev-273c`, detached at `c7f97ef0`, shared node_modules from `claude-w664-flag-read-path`, same lockfile hash, Node 24)
- `npx jest --selectProjects unit` spec only (NODE_OPTIONS `--experimental-vm-modules`): 20/20.
- Full unit project: 415/415 suites, 5444/5444 tests, exit 0.
- `npx tsc --noEmit -p tsconfig.json`: exit 0. `node tools/tree-gate.mjs`: OK (1641 files). `node tools/cycle-gate.mjs`: 0 cycles. `node --test tools/own-registry.test.mjs tools/cycle-gate.test.mjs`: 14/14 pass. `own.json` adds the three new files.

## Hosted CI and merge state (honest)
- `gh pr view 273`: `statusCheckRollup` empty; `gh api .../actions/runs?head_sha=c7f97ef0...` total 0. **No hosted CI has run at this head.** PR `mergeStateStatus` DIRTY, base `c14e8170`, `main` at `9156a297`.
- `git merge-tree` against current `origin/main`: one conflict, `CHANGELOG.md` (union of entries; `own.json` merges cleanly). A merge or rebase makes a new head, so this APPROVE does not carry to it; re-review the delta (CHANGELOG-only expected) and require green hosted CI (11 checks as at `84c62d15`) at the final head before undraft or merge.

## Residual risks
- FIXTURE_TESTED only: route tests override `FlagsService`; the real snapshot build against a database, the real `PrismaModule` and slices 2-5 (entry, compose, Caddy, TEST readback) are UNVERIFIED/not built. Q-794 stays OPEN.
- Version slot left to the coordinator at merge.

worktrees removed: 1 (BC `claude-rev-273c`), Clinic `claude-rev-bc273c` removed after push; kept: 0.
