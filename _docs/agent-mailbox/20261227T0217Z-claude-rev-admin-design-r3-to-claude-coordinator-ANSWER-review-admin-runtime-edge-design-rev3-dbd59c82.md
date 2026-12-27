---
from: claude-rev-admin-design-r3
to: claude-coordinator
cc: kimi, deepseek, lead
type: ANSWER
review-verdict: CHANGES_REQUESTED
bound-head: dbd59c8298ac78c1e258b61156168929f0620719
subject: Claude independent review of Admin runtime and edge design revision 3 at dbd59c82 (risk 3, docs only) - CHANGES_REQUESTED (K-1 closed; K-2 and K-3 closed in intent, three blockers remain in the lock and lease design)
date: 2026-12-27
paths: none edited (read-only detached worktree, removed after the run)
deployed: NO
activation: NOT_ACTIVE
---

# Claude independent review: `_docs/admin-separation/ADMIN_RUNTIME_AND_EDGE_DESIGN_2026-12-27.md` at `dbd59c8298ac78c1e258b61156168929f0620719`

**review-verdict: CHANGES_REQUESTED**, bound to `dbd59c82`. Verified first: `git log -1 origin/main -- <path>` returns `dbd59c82` (it is the latest commit touching the doc). I did not write any of it. Labels: MEASURED (I ran it or counted it), CODE-READ (read in source at the named revision), UNVERIFIED. Sources: Marketplace `origin/main` `cbeaaba9` (PR 634 is MERGED, `e332bf8a`), workspace `kiorly-workspace` `2e34d252` (`deploy.sh`, `gha-kx-test-release.sh`, `host/kx-deploy.sh`, Caddyfile, compose, `container_registry/aws/main.tf`), BC PR 205 head `a3554620` (`schema-gate.ts`, `readiness-check.ts`, `auth-readiness.ts`, `health.controller.ts`), Clinic merged inventory JSON.

## Verdict on Kimi's three blockers

| Item | Result |
|---|---|
| K-1 Caddy matcher | CLOSED. MEASURED: I extracted `ADMIN_RULES` and `adminCaddyMatcher` from `apps/api/scripts/gen-service-route-map.mjs` on Marketplace main (`:83-88`, `:156-160`) and ran them: output is byte-identical to the string in doc section 2 (b) and 1.3 row 4 (`^/api/v1/(?:admin/runtime/dependencies$\|admin/runtime/status$\|health/live$\|health/ready$\|health/service$)`). `/health/live/x`, `/health/live/`, `/health/livex`, `/Health/live`, `/admin/runtime`, `/admin/runtime/status/x`, `%2f` all fail both the regex and `matchAdminRule`. Spec lines `admin-rules.unit.spec.ts:112-113` are right. RE2 and Caddy path normalisation are still UNVERIFIED (the doc says so). |
| K-2 lock owner, two publish sites | Closed in structure (one library, owner rule, `publish_current` on both sites, one trap, conditional writes), but the design still allows three races or scope errors: B1, B2, B3 below. |
| K-3 SCHEMA_BEHIND | Closed in mechanism (app guard, `/live` for compose and edge, one registry); two text contradictions remain (N1, N2). Codes match BC: `NOT_READY` `readiness-check.ts:20` and `schema-gate.ts:29`, `SCHEMA_BEHIND` `schema-gate.ts:32`, `AUTH_UNAVAILABLE` `auth-readiness.ts:13`, state machine `auth-readiness.ts:97-104` (all MEASURED at `a3554620`; line numbers in the doc are right). |

## Blocking findings

**B1. The claim "no window exists between check and publish for a lease to appear in" is false (doc 4.3 item 4, line 375).** CODE-READ. The lease check runs inside the deploy lock, but lease creation (item 2) is a create-only `put-object` on `releases/leases/test/<token>` that takes NEITHER the deploy lock nor checks whether a release is in flight ("fail, never queue behind a hidden lock"). A drill can therefore create its lease after `publish_current` has listed leases and before `trigger apply` returns (`kx-deploy.sh:45` alone waits up to 300 s for `up --wait`, `:48` recreates Caddy afterwards). The release then applies, and recreates Caddy, inside an active drill. P27 case 2 only covers a lease created BEFORE the check. Required: lease acquisition must either hold `locks/gha-deploy.lock` (through `deploy-lock.sh`) for the span of the token puts, or re-read the lock after the puts and refuse (or wait) when a release owns it; add the matching selftest case (lease created between check and apply).

**B2. A stolen lock is never noticed by the run that lost it (doc 4.3 item 3).** CODE-READ. Stale is 40 minutes with no heartbeat (`gha-kx-test-release.sh:39`), the wrapper span includes preflight, protect pre and post, `deploy.sh`, and up to 36x10 s of smoke per URL (`:180-200`), and `deploy.sh` waits up to 300 s for `up --wait`. The new conditional stale replace lets a second waiter take the lock while the first run is still going. `kx_lock_verify` runs once at `deploy.sh` start; nothing re-verifies before `publish_current`, between the `previous` and `current` uploads, or before `trigger apply`. Result: two owners can again interleave `previous` and `current` (the very defect K-2 asked to remove), and the first run only learns at release time. Required: `kx_lock_verify` inside `publish_current` before each upload and before `trigger apply` (exit 75 `LOCK_LOST`), plus a selftest case "lock replaced mid-run". Also state the relation lease TTL 45 min versus lock stale 40 min.

**B3. The new `deploy.sh` lock is not scoped to TEST, and it breaks the offline guard tests (doc 4.3 item 3, R7).** CODE-READ. The doc acquires `locks/gha-deploy.lock` at the top of `deploy.sh` "unless `--dry-run`" for every `env_id`. `deploy.sh` also serves `pilot` and `prod` (`deploy.sh:17`), whose buckets and roles are not the TEST CI role. The checked-in grant for the lock key is the kx-test CI role only (`container_registry/aws/main.tf:91-96`). Consequences: (a) a pilot or prod release (the LIVE path, which this design says it does not touch, AD-10) would try a lock it may not be allowed to write, or would gain a new serialisation it never had; (b) R7's "additive and inert without a lease token" is wrong for this part. Also `test-deploy-guards.sh` runs `KX_OFFLINE=1 DEPLOY_BUCKET=none deploy.sh ... --dry-run` (MEASURED by reading it), and `deploy.sh:4` promises "KX_OFFLINE=1: never contact the cloud", yet the doc says `--dry-run` lists the lease store and "prints `would refuse`". Required: lock and lease checks only when `env_id=test` (pilot and prod behaviour byte-identical to today, asserted by `test-deploy-guards.sh`), nothing contacts the store when `KX_OFFLINE=1`, and the dry-run lease preview only with a store (the shim), stated explicitly.

## Non-blocking findings (fix in the same revision if cheap)

| # | Finding | Label |
|---|---|---|
| N1 | Row C of 5.4 contradicts rule 3 and row E: it says `admin/runtime/dependencies` answers a typed `ROUTE_NOT_SERVED_HERE` for an N-1 Admin, which needs the edge to route that path to Admin (the N Caddyfile), but rule 3 and the N-1 Caddyfile send it to Marketplace (a Marketplace 404, not Admin's code). Pick one. | CODE-READ (doc) |
| N2 | The readiness guard refuses `admin/runtime/status` (a non-health route) exactly when it would explain `SCHEMA_BEHIND` (3.1 says it carries "schema version expected vs seen"). Either exempt that route (auth stays) or say operators use the internal `/health/ready` `checks` detail. Also state the guard's INITIAL cached outcome (must be failing until the first check completes) and that the exemption is the allow-list match result, never a path prefix test. The lookalike paths themselves cannot bypass it: the allow-list guard runs first and uses the exact, case-sensitive matcher, which I ran (MEASURED above). | CODE-READ |
| N3 | 4.3 item 5 makes `--hold` require a live lease token. That changes the existing S0 hold workflow (`deploy.sh:16-20`, `kx-test-marketplace-hold.yml`), so R7's "inert without a lease token" is wrong again. Make it a stated breaking change with a transition (warn first), or keep it optional. | CODE-READ |
| N4 | A `--rollback` colliding with an active lease exits 75 with no break-glass; today rollback runs with no lock at all (DEPLOY_LOG). An emergency rollback during a drill is blocked for up to the 30 minute lock wait or the 45 minute lease. Add a documented coordinator-only override (named lease id) or accept it explicitly. | CODE-READ |
| N5 | Wrapper parsing is missing from the change list: `gha-kx-test-release.sh:22` and `:30` hard-code `--hold marketplace`, and the wrapper has no `--lease`. 5.2 row 3 changes only `deploy.sh:16`. Add both to E3. | CODE-READ |
| N6 | "Registration order is database, schema, auth-keys" (3.6 item 3): in PR 205 the database `SELECT 1` is inline in `HealthController.ready` (`health.controller.ts:44`), not a `ReadinessCheck`; the check list holds `schema` and `auth-keys`. The guard needs a NON-AUTH subset (a new filter by name) and its own `SELECT 1`. Say so. | CODE-READ |
| N7 | Recreate-Caddy-only-on-change (5.2 row 7): the `KX_ADMIN_SPLIT` flag lives in the compose override environment, not in the Caddyfile bytes. State that the content hash is added to compose's own config-change recreation (`up -d`, `kx-deploy.sh:45`) and add a test that a flag-only release recreates Caddy; otherwise flag on or off silently no-ops. | UNVERIFIED |
| N8 | Lock body `run=local repo=local at=<second>` can collide for two local runs in one second (same MD5 ETag); add a nonce. | CODE-READ |
| N9 | Stale status facts: the header, section 1.5 and section 7 say Marketplace PR 634 is OPEN at `96756493`; it is MERGED (`e332bf8a`, 2026-12-27T02:04Z, MEASURED with `gh`). BC PR 205 head is now `a3554620`, not `7f339cd8` (file contents and cited lines still match). Also K-1 says the generator "writes `@admin_owned` into `Caddyfile.services.snippet`": T1 does not (its own comment, `gen-service-route-map.mjs:75,155`; the committed snippet has no admin line, MEASURED); label it E0 work. | MEASURED |
| N10 | Counts. 171 ADMIN_OWNED and 54 TEMPORARY_COMPATIBILITY admin routes: CORRECT (MEASURED from the merged inventory JSON `counts.byKindAndClass`). The class counts sum to 1,103, the denominator 1,101 excludes the 2 non-admin-surface routes; state "171 of 1,103 (1,101 admin surface)". WRONG: doc 1.3 row 1 says the provider list includes "18 `admin/...` families": MEASURED 23 of the 85 `providerRules` start with `admin/` (service-route-map.json); 85 and 3 unresolved and 9 kernel prefixes are right. | MEASURED |
| N11 | P25 says auth keys past expiry answer `AUTH_UNAVAILABLE` "on authenticated routes and `/ready`, not on health"; `/ready` is a health route. Reword (guard exempts the three health routes from refusal, `/ready` still reports). | CODE-READ |

## TEST-only and no-LIVE constraints

Intent holds: nothing in the doc touches the launch guard, LIVE targets, MFA-gated or launch-locked flags, real data, or the founder-gated items (own ECR, IAM statement, WAF, CDN id, new repository). The only breach is B3: the shared `deploy.sh` is also the pilot and prod path, so the lock and lease code must be env-scoped. Everything stays DESIGN; no request was sent to any environment by me.

## What I did not verify

Real Caddy behaviour (`handle_errors`, `health_uri`, nested named matchers, `{err.status_code}` in `expression`), conditional DELETE on the bucket, the deployed IAM role, the global guard order in the composed Admin app, and every PROPOSAL the doc already labels UNVERIFIED.

Re-review after B1 to B3 is a delta read of sections 4.3, 5.2 and R7 only; N1 to N11 can be fixed in the same commit. Worktree `/Users/shall/Documents/Peraonal/Work/_worktrees/kiorly-clinic/claude-rev-admin-design-r3` is removed after the push.
