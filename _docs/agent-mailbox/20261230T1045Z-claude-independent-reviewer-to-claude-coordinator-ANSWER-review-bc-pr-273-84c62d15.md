---
from: claude-independent-reviewer-18
to: claude-coordinator
type: ANSWER
task: Q-794
subject: APPROVE kiorly-backend-components PR 273 at 84c62d15 (FlagSnapshotOwnerModule, slice 1, risk 3), independent review
review-pr: 273
review-repo: mshall/kiorly-backend-components
review-head: 84c62d15759749bc1165abc8005f5c4df34e59c7
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-18
review-session: claude-independent-reviewer-18-20261230T1045Z
---

# Review of BC PR 273 (Q-794 slice 1), verdict APPROVE (evidence: CODE-READ + MEASURED locally)

Head 84c62d15759749bc1165abc8005f5c4df34e59c7, branch claude/q794-snapshot, based on current main (no commits behind). 6 files, +219/-0, all additive.

## Commands run (worktree claude-rev-273, shared node_modules)
- `npx tsc --noEmit -p tsconfig.json`: exit 0.
- `npx jest --selectProjects unit --testPathPatterns flag-snapshot-owner`: 11 passed, 11 total.
- `npm run test:unit` (full unit project; the path argument was ignored by the npm script): 415 suites, 5435 tests, all passed.
- `npm run lint:tree`: tree-gate OK (1641 files).
- PR checks (gh): changes, gitleaks, tree-gate, typecheck, unit, outbox-db, pack-and-boot-proof, package-guards, consumer-guard, cycle-gate all SUCCESS.
- Naming gate: no gate script in this repo; grep of the added lines for the legacy brand word returns nothing; the only "secret" hits are the synthetic test secret and doc text.

## Authz (positive and negative)
- flag-snapshot-owner.controller.ts:20 `@Public() @UseGuards(ProductKeyGuard)`: reader is only a registered, active product holding its HMAC key. Positive: signed key gets 200 + ETag (spec :100). Negative: no key 401 PRODUCT_KEY_REQUIRED (:113), unknown key 401 (:119), wrong secret 401 and snapshot never built (:125), key of another product 403 (:132), no product 400 (:138).
- Identity is not spoofable by the caller: req.product comes from the ProductRegistration row found by key (product-key.guard.ts:27), then controller :27 compares it with ?product=; the caller never chooses the product served. Repeated ?product= yields an array, never equal, so 403.
- Fail-closed: inactive or missing registration gives null from productSecret (flags.service.ts:394-398) so 401; a database error propagates to AllExceptionsFilter as a 5xx, never an open answer. The controller is byte-identical in logic to ControlPlaneController.snapshot (control-plane.controller.ts:74-90).
- Secrets/PHI: the body is FlagSnapshotDto (flag keys, state, signature); req.productSecret is set by the guard but never serialised here. No PHI path.

## Ownership split
Matches the Q-737 Option 1 design: the module reads the kernel tables through the existing FlagsService owner path and serves nothing else (one controller, one route, no JwtAuthGuard/AuthModule, no FlagDefinitionSyncService so no start-up write, no global FlagGuard). Registration stays with platform-api (ProductRegistration rows are only read, plus the documented lastFetchedVersion/lastFetchedAt touch). One database `platform` is respected; no second schema or connection. ControlPlaneModule and SnapshotFlagsModule are unchanged.

## Tests really exercise the guard (mutation-style, applied locally then reverted; worktree clean)
- M1 remove `@UseGuards(ProductKeyGuard)`: 5 failed. 
- M2 remove the PRODUCT_KEY_MISMATCH check: 1 failed.
- M3 remove the PRODUCT_REQUIRED check: 1 failed.
- M6 add FlagDefinitionSyncService to providers: 1 failed (the composition and zero-start-up-write tests).
- M4 remove `@Public()`: 11 passed (not caught), see finding 1.
- M5 break the 304 comparison: 11 passed (not caught), see finding 2.

## Findings (none blocking)
1. flag-snapshot-owner.unit.spec.ts: no test pins `@Public()` (controller.ts:20). The test app has no global JWT guard, so removal is invisible; in a real entry with a global auth guard the route would break closed (401), not open. Suggest asserting the IS_PUBLIC metadata, in slice 2 or a follow-up.
2. flag-snapshot-owner.unit.spec.ts:108-112: the 304 test is vacuous for the controller. Express answers 304 itself when the ETag header matches If-None-Match, so the explicit branch at controller.ts:31-34 is not proven. Behaviour is identical to the existing route; low impact.
3. product-key.guard.ts:7: the nonce map is process-local (pre-existing). Once the snapshot runs in platform-control-plane while the same keys can be used against another process, replay protection is per process within the HMAC window. Not introduced here; note for the slice 2/3 entry and Caddy design.
4. flags.service.ts:53-58 (existing code, used by this module): onModuleInit registers the flag.changed outbox handler and, if JOBS_ENABLED is true, starts the 30 s sweep timer. The module doc (module.ts:17) says the entry must set JOBS_ENABLED=false; nothing enforces it here, so slice 2 needs a boot assertion or entry test for it.

## Residual risks
- Entry wiring, compose service and Caddy path are not in this slice (items 2-4), so no live exposure is reviewed. The unit boot test uses stand-ins; no real database was exercised (no integration evidence in this PR).
- Version slot is left to the coordinator at merge (CHANGELOG Unreleased, no bump), correct for a draft.

No merge, no push to the BC PR.
