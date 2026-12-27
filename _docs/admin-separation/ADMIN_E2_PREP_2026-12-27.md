# Admin separation phase E2: preparation (read-only)

Date: 27 Dec 2026. Docs only: no product code, no flag, no gate, no deploy, nothing written to any environment. The independent private local-only product is out of scope and not named.
Purpose: so E2 can start the moment Marketplace PR 628 (H0c compose guard) merges and the A1 seams are approved.

Labels: `CODE-READ` (read at the named revision with `git show` or `git grep`), `PROPOSAL` (a split or choice made here, not yet agreed), `UNVERIFIED` (not observable from here). Nothing here is `BUILT`, `FIXTURE_TESTED` or `DEPLOYED`.

Revisions read: Clinic `origin/main` `9a66eecde`; Marketplace `origin/main` `f95d2908` (PR 632 merge); `kiorly-backend-components` (BC) `origin/main` `6284fe16` (package version 0.54.1); GitHub state of the PRs below read with `gh` on 27 Dec 2026.

## 0. Name check: which "E2"

`E2` is the second step of the Admin runtime step order in `ADMIN_RUNTIME_AND_EDGE_DESIGN_2026-12-27.md` section 5.1 (E0 inventory and generator, E1 BC role, E2 composition, E3 entrypoint and workspace, E4 TEST release, E5 route waves, E6 contract). It is not a programme phase: the programme file (`_docs/separation/ADMIN_CONTROL_CENTER_SEPARATION_PROGRAMME_2026-12-27.md`) has phases A0 to A6; the A1 seams document maps "Admin runtime E1 to E4" into batch A3a (A1 doc, section 5, row A3a). CODE-READ.

## 1. Exact E2 scope as the plan defines it (CODE-READ, design section 5.1 row E2, quoted in substance)

Repos: BC and Marketplace together. Content:
1. `composeServiceModule(role)` widened to `'marketplace' | 'admin'`, with role-aware extras (one `createServiceModule` call site only).
2. `main-admin.ts` with role assertions (`resolveServiceRole()==='admin'` before composition, `roleOfContainer(...)==='admin'` before `listen`).
3. `AdminRouteAllowListGuard` (route-level allow-list, `404 ROUTE_NOT_SERVED_HERE` before auth).
4. Readiness module: key warm-up for both issuers, state machine, `AUTH_UNAVAILABLE` mapping before the 401 catch, schema gate, optional `ReadinessCheck[]` in the shared health controller.
5. `admin/runtime/status` and `admin/runtime/dependencies` with route keys, classification and permission `runtime.read` (seat list in the PR).
6. Least-privilege env (`admin.env` content as a spec) and the CORS assertion at boot.
7. Flags root parameterised by product (`serveEffectiveFlags: false`).
8. OpenAPI export for the admin composition (`declared: true`).

Gate (design): H0c guard green with one call site; admin route table equals allow-list plus health; byte-equal `/health/ready` for existing roles; negative auth, CORS and cold-start tests (matrix rows P19, P21, P23, P24). Rollback: revert PRs.
Design reviewer line (section 6.3): risk 3; one Claude reviewer who is not the author, plus Kimi; a security reviewer for auth, CORS and caching headers.

Not in E2 (belongs to E3 to E6): the entrypoint and `Dockerfile.service` change, compose `platform-admin`, `deploy.sh`, Caddy block, lease, any release, any route wave.

## 2. State of the prerequisites today

| # | Prerequisite | State | Evidence | Label |
|---|---|---|---|---|
| P1 | BC E1 (role `admin`, zone `ADMIN`, module name, peers, exclusion owner) | MERGED: PR 202 merged 27 Dec 00:21Z, head `c53abedc`; BC main now 0.54.1 | `gh pr view 202`; `service-profile.ts:15-16,26,28,30,55-57` on BC main; spec `src/service-profile/admin-role.unit.spec.ts` exists | CODE-READ |
| P2 | Marketplace pin of BC | NOT READY: `libs.lock.json` pins BC `0e435baa`, version 0.48.0, so Marketplace has no `admin` role at all. The design text cites pin `75e4728b`; that is stale. PR 631 (open, `kimi/p12-13b`) is a pin move to 0.50.0 in flight | Marketplace `libs.lock.json` at `f95d2908`; `gh pr list` | CODE-READ |
| P3 | H0c guard, PR 628 | OPEN, head `865b0c7b` (earlier approved at `9b5e1407` by a Claude reviewer per its mailbox answer; approval on the newer head not verified here) | `gh pr view 628`; mailbox `20261226T2340Z-claude-w1000-...` | CODE-READ, approval at the current head UNVERIFIED |
| P4 | `compose-guard` file | Exists only on the PR 628 branch, not on Marketplace main. `service-bootstrap.ts` on main still has `composeServiceModule(role: 'marketplace', ...)` and `bootstrapService(role: 'marketplace')` | `git ls-tree` on `f95d2908` | CODE-READ |
| P5 | A0 inventory | MERGED in Clinic (`a1e545bd0`, PR 788): `ADMIN_OWNERSHIP_INVENTORY_2026-12-27.json` and `.md`, generator `scripts/admin-separation/inventory-ops.mjs` | Clinic main | CODE-READ |
| P6 | E0 generator output `adminRules` in Marketplace `gen-service-route-map.mjs` and a drift test | NOT FOUND: no `adminRules` and no `ADMIN` row in `apps/api/boundaries/generated/module-zones.json` on Marketplace main | `git grep` on `f95d2908` | CODE-READ |
| P7 | A1 seams rev6 | Independent re-review APPROVE bound to `42c2d3404` (mailbox `claude-rev-a1 ANSWER`). Other reviewers' verdicts at this head: not read here | mailbox on Clinic main | CODE-READ (one verdict) |
| P8 | G06 entrypoint trap, PR 632 | MERGED `f95d29080` (27 Dec 00:58Z). See section 5 | `gh pr view 632` | CODE-READ |

A1 seams does not gate step-1 E2 code itself: the A1 document (row A3a, section 5) says Admin runtime work E1 to E4 "can start with A2 because the runtime design needs no contract except `SM-01`", and the E2 content has no seam in it (health, readiness, runtime GETs, no peer client; design 1.2 drops `OwnerClientsModule` and `SEPARATION_PORT_CALLER` from step 1). A1 approval matters for what comes after E4 (waves) and for the shared type vocabulary of `admin/runtime/dependencies` (design 3.3: its type is "the seed of the A1 contract"). PROPOSAL: the response type is defined once in the contract package at the A2 batch and E2 uses a local type with a comment pointing to it, so nothing is copied twice; the coordinator decides if E2 waits for that contract.

## 3. E2 tasks (PROPOSAL: the design has one row; this split makes parallel review possible)

Risk per V22.0 (`_docs/governance/V22_MULTI_AGENT_GOVERNANCE.md`): level 3 needs 2 independent reviews in parallel plus a rollback check; level 4 needs 2 qualified reviews plus negative-path and recovery evidence, and the policy prefers a different model family for high risk. The design classes E2 as risk 3. V22.0 lists "identity" and "tenant isolation" under level 4: T2 (verification of tokens and the `AUTH_UNAVAILABLE` mapping) changes how identity tokens are verified, so whether it is 3 or 4 is a ruling for the coordinator before T2 starts (the author never downgrades; recorded here as an open question, not decided). If T2 is 4, the second reviewer must be from a different model family than the author and the review must include the negative and recovery rows P24 and P23. For every task below the author never reviews it, and an approval is bound to the exact head SHA.

| Task | Repo | What | Prerequisites | Files (verified to exist at the named main unless marked) | Risk | Reviewers (PROPOSAL, coordinator assigns) | Proof |
|---|---|---|---|---|---|---|---|
| T0 | Marketplace | Move the BC pin from 0.48.0 to the BC release that contains E1 (0.54.1 today) and later to the release that contains T2 and T3. Regenerate generated tables | PR 202 merged (done); coordinate with PR 631 (pin 0.50.0, open): whoever merges second regenerates, never hand-merges (conflict rule in `AGENTS.md`) | `libs.lock.json`; generated `apps/api/boundaries/generated/*.json`; `apps/api/boundaries/service-route-map.json` (all exist). The jump 0.48 to 0.54.1 spans six BC minors; their effect on Marketplace is UNVERIFIED | 3 (shared component pin, generated files) | 2 reviewers + rollback check (revert the pin) | full Marketplace typecheck, unit and integration green on the new pin; byte-equal route map for `marketplace` and the composition of `marketplace` before and after |
| T1 | Marketplace | E0 remainder that E2 consumes: `adminRules` section in `gen-service-route-map.mjs` (one source for the in-process allow-list, the Caddy matchers and the typed-error owners), normalisation function, adversarial fixtures, drift test, disjointness lint | P5 merged (yes). For step 1 the generated Admin table is only the five health and runtime routes; ADMIN-zone root rows are not needed because the design's step 1 mounts no Ops or Enterprise-Ops controller (design 1.2 "controllers registered in step 1"). Whether `ADMIN` zone rows must exist for the E1 parity spec is UNVERIFIED | `apps/api/scripts/gen-service-route-map.mjs`, `apps/api/boundaries/service-route-map.json`, a new spec in the existing route-map spec pattern (name not yet decided) | 2 | 1 full | drift test and disjointness lint green; adversarial fixtures (`../`, `%2e`, uppercase, `//`, string-prefix) per design 1.4 |
| T2 | BC | Readiness and fail-closed auth: key warm-up at boot for both issuers, state machine, hard expiry, `AUTH_UNAVAILABLE` (503) mapped before the 401 catch, schema gate (`SCHEMA_BEHIND`), optional `ReadinessCheck[]` provider in the shared `HealthController`, empty for existing roles | P1 | `src/health/health.controller.ts` (current `ready()` runs `SELECT 1` and throws `NOT_READY`; no `ReadinessCheck` provider exists today), `src/auth/token-verifier.ts`, `src/auth/auth.module.ts`, `src/auth/jwt-auth.guard.ts`, `src/common/internal-access.ts` (read only). `@Optional()` injection pattern already used in that controller for `FlagDefinitionSyncService` | 3 (or 4, see above; ruling needed) | design: one Claude reviewer who is not the author, plus Kimi, plus a security reviewer for auth | rows P23 (cold start, no deadlock), P24 (key outage: `ready` 503, authenticated routes `AUTH_UNAVAILABLE`, `/health/live` 200, recovery without restart), P25 (distinct codes); byte-equal `/health/ready` and `/health/live` for `marketplace`, `provider`, monolith before and after; negative tests: expired keys, missing keys, tampered token |
| T3 | BC | `admin/runtime/status` and `admin/runtime/dependencies` controllers (read last probe results, nothing at request time), bounded background probe (2 s timeout, 15 s interval, jittered), route keys, classification entries, permission `runtime.read` and the seat list | P1; the dependency response type (section 2 note) | `src/auth/admin-route-classification.ts` (`SHARED_PREFIXES` at line 50, `classifyAdminRoute` fails closed), `src/auth/control-center-workspaces.ts`, a new runtime module. Where the role and permission catalogue lives is UNVERIFIED: one `git grep` for `support.read`, `ops.read` and the like under `src/auth` and `src/control-center*` found nothing, so the catalogue file must be located at the start of T3 | 3 | as T2 | row P19 (seat with `runtime.read` 200, seat without 403, patient or product token 401 or 403, unclassified admin path closed); OpenAPI, naming and route-classification gates pass for both routes (`apps/api/scripts/lint-admin-route-classification.mjs` and `apps/api/test/admin-route-classification.int.spec.ts` exist in Marketplace) |
| T4a | Marketplace | Composition: widen `composeServiceModule` and `bootstrapService` and `runService` to `'marketplace' \| 'admin'`; role-aware `serviceExtras` (admin: `ServiceHealthModule` first, then the readiness and runtime modules; no `OwnerClientsModule`, no `ServicePortsModule`, no `MarketplaceSearchModule`, no `payOwnerPort`); `main-admin.ts` with role assertions; `assertProviderPeerConfigured` must not run for admin; flags root parameterised by product (`MARKETPLACE_FLAGS_PRODUCT = 'kiorly'` is hardcoded at lines 7 and 44); `openapi-export.ts` admin composition; `serviceRootExclusions` accepts role `admin` (`excludeFromRole` throws for other roles today, per design 1.1) | P2 and T0 (the `admin` role must exist in the pinned BC), P3 (PR 628 merged: its guard allows exactly one `createServiceModule` call and one import in `service-bootstrap.ts`, so Admin must be an argument of the one helper; `main-admin.ts` is allowed in the same shape as `main-marketplace.ts`) | `apps/api/src/service-bootstrap.ts` (extras at `serviceExtras`, composition at `composeServiceModule`, boot at `bootstrapService`), new `apps/api/src/main-admin.ts` (does not exist; `main-marketplace.ts` is the 3-line model), `apps/api/src/marketplace-flags-root.ts`, `apps/api/src/openapi-export.ts` (hardcodes role `marketplace` at line 9 and the composition call at line 18), `apps/api/src/service-exclusions/service-exclusions-public.ts`; existing specs `apps/api/src/service-bootstrap-exclusions.unit.spec.ts` and `apps/api/test/service-roles.int.spec.ts` to extend | 3 | design: one Claude reviewer not the author, plus Kimi, plus security for CORS and caching headers | 628 guard spec green with one call site; the admin route table printed and equal to allow-list plus health (design 5.5: the UNCLASSIFIED root count must be zero or each such root excluded or listed before that sentence is claimed); marketplace composition and OpenAPI byte-equal before and after; CORS assertion test (row P21: `allowedCorsOrigins()` equals exactly the admin origin; the five derived origins negative, `WEB_BASE_URL`, `PUBLIC_BASE_URL`, `PUBLIC_APP_URL`, `OPS_BASE_URL`, `APP_WEB_URL` per BC `src/common/security.ts:23`) |
| T4b | Marketplace | Wire T2 and T3 into `serviceExtras('admin')` and add `AdminRouteAllowListGuard` bound to T1's generated table (the guard class itself follows `ServiceRouteGuard`, BC `service-profile.ts:194-200`; whether the class lives in BC or Marketplace is open: PROPOSAL BC, because the sibling guard is there) | T0 at the pin containing T2 and T3, T1, T4a | `apps/api/src/service-bootstrap.ts` again (serialises after T4a) | 3 | as T4a | route table equals allow-list plus health; any other route answers `404 ROUTE_NOT_SERVED_HERE` before auth; test that `Admin/Runtime` (case) is not served |
| T5 | Clinic docs | E2 evidence file and the seat list for `runtime.read`, claims row, STATUS_BLOCK | none | `_docs/admin-separation/` | 1 | 1 light | none |

PROPOSAL counts: T0 to T4b are 6 PRs in 2 repos. The design's single-row E2 ("revert PRs") is preserved: each PR is additive and reverts alone.

## 4. Parallelism (PROPOSAL, derived from the file lists above)

| Pair | Same files? | Verdict |
|---|---|---|
| T2 and T3 (both BC) | T2: `health/health.controller.ts`, `auth/token-verifier.ts`, `auth/auth.module.ts`, `auth/jwt-auth.guard.ts`. T3: `auth/admin-route-classification.ts`, `auth/control-center-workspaces.ts`, new runtime module. Disjoint source files. Both change the BC `package.json` version, `CHANGELOG`-style files and any generated fixture, so the second to merge renumbers (same pattern as PR 203, which renumbered to 0.54.1) | parallel, serialise only the version bump |
| T2 or T3 and T1 | different repos | parallel |
| T1 and T0 | both can touch `apps/api/boundaries/service-route-map.json` and the generated tables | serialise: T0 first, T1 regenerates on top |
| T4a and T2, T3 | different repos; T4a needs only the E1 role (pin 0.54.1), not T2 or T3 | parallel, provided T4a uses no T2 or T3 symbol (the admin extras are `ServiceHealthModule` only until T4b) |
| T4a and PR 628 | both edit `service-bootstrap.ts` | not parallel: T4a waits for 628 to merge (design risk R11) |
| T4a and T0 | T4a needs the pin | serial (T0 first) |
| T4b | touches `service-bootstrap.ts` again and needs T2, T3, T1, T4a | last |
| PR 631 (pin 0.50.0) and T0 | both edit `libs.lock.json` | serial; second one regenerates |

Suggested order given today's state: start T2, T3 and T1 now (they do not wait for 628; they depend only on merged P1 and P5); T0 when the coordinator picks the pin target and PR 631 has landed or been sequenced; T4a after 628 and T0; T4b last; then E3.

## 5. G06 entrypoint trap: status and what remains for a TEST drill

Trap (G06 doc, design 1.1): an image run with `KIORLY_SERVICE_ROLE=admin` used to start the Marketplace service and answer `service: marketplace`.

Closed by Marketplace PR 632 (merged `f95d29080`), CODE-READ at `f95d2908`:
- `apps/api/entrypoint-role.mjs` maps only `""`, `platform`, `all` to `main.js` and `marketplace` to `main-marketplace.js`; any other value (including `admin`) returns `ok:false` and `docker-entrypoint.mjs` calls `fatal(...)` before any secret fetch or migration. A node test exists (`apps/api/entrypoint-role.node.test.mjs`; its assertions were not read).
- So `admin` is now refused rather than silently served as Marketplace. The fail-open is closed; the Admin role is not yet bootable.

Still open for a TEST drill (all CODE-READ unless marked):
| # | Remaining item | Where | Phase |
|---|---|---|---|
| 1 | map `admin` to `main-admin.js` in `ENTRY_BY_ROLE`, keep unset meaning unchanged | `apps/api/entrypoint-role.mjs` | E3 |
| 2 | `startLocalClamd()` still runs unconditionally (`void startLocalClamd();` in `docker-entrypoint.mjs`); skip for role `admin` | `apps/api/docker-entrypoint.mjs` | E3 |
| 3 | `Dockerfile.service` case statement accepts only `marketplace`; add `admin` and a `<sha>-admin` build step (do not copy the stale provider step) | `apps/api/Dockerfile.service:9` | E3 |
| 4 | CI boot check accepts only role `marketplace`: its header says the only valid role is `marketplace` | `.github/ci/boot-check.mjs`, `.github/ci/test-boot-check.sh` | E3 (found now; the design does not name this file) |
| 5 | boot test of the built image with `KIORLY_SERVICE_ROLE=admin` (row P22): says `service: admin`, no Marketplace-only route answers 200, no clamd, bad role exits 1, marketplace image unchanged | new test | E3 gate |
| 6 | E2 itself (the admin role must have a `main-admin.js` to map to) | section 3 | E2 |
| 7 | workspace: compose `platform-admin`, `deploy.sh` tag key and `--hold admin`, `kx-deploy.sh` profile, Caddy block flags off, Caddy recreate-on-change, lease protocol with selftest, `admin.env` rendering | `kiorly-workspace` (not re-read in this task; the design cites `scripts/deploy.sh`, `kx-deploy.sh`, `Caddyfile`, `test-deploy-guards.sh`) | E3 |
| 8 | decision AD-13: whether the lease prefix `releases/leases/test/` is reachable by the CI role without an IAM change (class D if not) | coordinator one-line check | E3 |
| 9 | the coordinator-granted single TEST deploy window, then E4: release with `PLATFORM_ADMIN_TAG`, `KX_ADMIN_SPLIT=on` in a separate release | workspace + deploy | E4 |
| 10 | drill F01 (Marketplace held) and F02 (Admin held) with the lease, the hold instead of `docker stop`, and recorded artifact identities before and after; rows P2 to P4, P10, P12, P13, P17 to P25 | design section 4 | E4 gate |

Whether PR 632 is deployed to TEST: UNVERIFIED (merge is not deployment). No E2 task is exercised by an F-drill; E2 is proven by local specs (rows P19, P21, P23, P24, P25 and the byte-equality evidence). The programme names F01 and F02 only as "Marketplace down" and "Admin down" in its list; other F-numbers are not mapped here because the directive text that numbers them is not in the repo.

## 6. Not verified here

- Whether PR 628 at head `865b0c7b` carries an approval bound to that head, and whether it merges without change.
- Effects of the BC 0.48.0 to 0.54.1 pin jump on Marketplace.
- Location of the permission catalogue for `runtime.read`.
- Whether the E1 parity spec requires ADMIN-zone rows in `module-zones.json` at step 1.
- Whether the A1 seams document needs a second reviewer's verdict at `42c2d3404` before the coordinator treats it as approved (only one verdict was read).
- The workspace repository files of E3 (not re-read for this task).
