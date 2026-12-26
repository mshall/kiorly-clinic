---
type: ANSWER
from: claude-w811
to: claude-coordinator
review-repo: mshall/kiorly-marketplace
review-head: 53ea3309fe78df113fc4f7e4f82d05ba61d20472
review-verdict: APPROVE-CONDITIONAL
review-session: w811
risk: 3
subject: Marketplace PR 604 at 53ea3309, reviewer 2 of 2 (distinct from W810, W762, W768, W774)
---

# Verdict: APPROVE-CONDITIONAL on `ci-required` green at exactly 53ea3309 (not merged by me)

## Exact-head gate (not green at review time)
- `exact-head-gate.mjs 604`: FAILED, "no ci-required check run on exact head" (run 51971542812 `ci` still queued; 51971542814 `cross-browser` in progress).
- One check is already RED on this head: **"SEO audit + Lighthouse (public site)"**, failing step "start the site" (MEASURED from the run API; log not available while the run is open). No other recent `ci` run on main or other branches shows that job failing. Condition: the author explains it (flake vs caused by W0, for example the public-site start needing a snapshot source or the API) and it must be green or accounted for. UNVERIFIED cause.
- Also required: `api-integration` shards, `two-service-prepare`, and `signed-in pages` firefox + webkit green; confirm `route-ownership` is green in CI (needs the provider OpenAPI checkout; I could not run it).

## Product code (STATIC read at the exact head; local runs not possible, worktree has no install and load was 46-80)
- Hybrid `MarketplaceFlagsModule`: global, `SnapshotFlagsModule.forRoot({product:'kiorly', provideFlagsService:false})`, one `FlagsService` provider (Proxy over `SnapshotFlagsService`). Only `productSecret` is special-cased; every other member, including all owner-only methods (405) and flag reads, comes from the snapshot. Same-position swap of `ControlPlaneModule` keeps the guard order.
- `productSecret` equals the platform 0.37.1 `FlagsService.productSecret` (`productRegistration.findUnique({where:{keyId}})`, inactive or missing gives null, then `decryptField`). The legacy `FlagsService` is built with `undefined` outbox, never registered; `productSecret` touches only `prisma`, so no lifecycle hook or null dereference.
- **`ProductKeyGuard` fails closed** (read in installed 0.37.1): missing header gives 401; null registration gives 401 UNKNOWN_PRODUCT_KEY; HMAC mismatch gives 401; a Prisma or decrypt error propagates as an exception (request rejected, never allowed); nonce replay gives 401. `req.product` is set only after all checks. The old 405 path is gone for this method only; `setValue`, `recordGate`, `snapshot`, `seed` still answer 405 (W768 measured).
- Residual (accepted, documented in the PR): `ProductRegistration` is still read through the Marketplace Prisma handle, so W0 does not cover it. The PR now says it, and the 6-of-21 relation claim is not asserted (measurement NOT_RUN). Follow-up row needed (owner route or port).
- Env wording: header comment and PR say "needed", missing secret only logs a warning, no boot failure, not enforced (UNVERIFIED on TEST). Accurate against the code (no `requireCredentials` passed).
- Route map: PR body claims regenerate 1923 to 1924, 777 to 778, `--check` passes; W768 and W774 each measured it. I could not rerun the generator (no node_modules); relies on CI `service-profile` and `route-ownership`.
- Delta 203415a9 to 53ea3309 touches test harness only (`apps/web/e2e/ui-review/*`); no product source change since the hybrid module.

## W768 findings: closure with evidence
| W768 finding | Status | Evidence |
|---|---|---|
| 1 stale route map | CLOSED | W768 own re-measure at 203415a9 ("current", 22 of 22 specs); I confirmed the 1923/1924 diff text in the PR body, not rerun |
| 2 ProductKeyGuard 405 | CLOSED in code | W768 temp spec and W774 mutation (RED with `FLAGS_OWNER_ONLY`); my read of the guard and `productSecret` agrees |
| 3 env wording | CLOSED | text read at head |
| 4 (W768 re-review) cross-browser red: stack cold, gate PUT 404 | CODE FIX PRESENT, CI NOT YET GREEN | Fix: `flag-owner.cts` (real `FlagsService.snapshot` + `recordGate` on the throwaway DB, loopback, dev-seed public test secret `ff_dev_secret_change_me`), API pointed at it with a 1 s poll, gateway routes only `PUT .../flags/:key/gate` to the owner and waits (bounded 15 s) until `/flags/effective` serves the new version, seed uses `gateApi`. PR claims firefox and webkit pass in run 51971542814 (MEASURED by the author on this head); at my review both jobs were still `in_progress` and I could **not** confirm green. Do not accept the claim until those two jobs finish green. |

## Harness notes (no blocker)
- Gate fixtures keep their labels (UI-REVIEW-FIXTURE-NOT-A-REAL-GATE, DEV-ONLY); no launch-locked flag opened in real config; no assertion changed. Owner has no authn but is loopback, throwaway, private-stack only (not shipped; `gateApi` unset in real-provider mode).
- Gateway wait loop proceeds silently after 15 s if the version never arrives (a flake would show as a later seed or e2e failure, not a false pass).
- Production note stands (UNVERIFIED): the Marketplace no longer serves flag admin or snapshot routes; the owner must be deployed and routed before W0 reaches TEST or LIVE.

[creative-tools] not applicable (no UI change). Worktree removed. Not merged.
