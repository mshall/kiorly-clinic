---
review-repo: mshall/kiorly-clinic
review-head: c9a02bdb1175d104d8def533d6843c2a95f511b7
review-verdict: REQUEST_CHANGES
review-reviewer: claude-review-worker-q1004r
review-session: claude-review-q1004r-20261231
review-independence: SAME_FAMILY_INDEPENDENT
---

# Q-1004 N7 execution prep: independent review, REQUEST_CHANGES

Documents reviewed: `20261231T2030Z-...-n7-execution-prep-plan.md` and `20261231T2200Z-...-critical-path-map.md` at `c9a02bdb1`, against founder decision `SEP-N7-H0` option 2. Because the row's done condition is "ready for the founder-authorized step", I also checked the package against what has since merged (Clinic `origin/main` `4520b7060`, including the N7 documents from PR 1116 and the platform switch) and Workspace `7d42877e`. Read only. Nothing here is evidence and no criterion is MET.

Counts: 2 HIGH, 6 MEDIUM, 3 LOW. H1 and H2 need Clinic `infra/` changes, so they should land before H0 (the manifest candidate heads are still `null`).

## HIGH

**H1. The retire gates and the verifier require sessions that no service creates.** CODE-READ.
- `n7-legacy-login-lib.sh` `retire_gates` requires a live session of `kiorly_provider_jobs` and of `kiorly_marketplace_jobs`; `n7-verify.sh` requires the same (`service_connected`).
- `platform-provider` and `platform-marketplace` each get one `DATABASE_URL`, the runtime role (`providersplit-switch2`, `marketplacesplit-switch-write-env.sh:33`, Workspace `kx-provider-split-env.sh:57`). The Provider's jobs run inside that process.
- `AH_C2_SCHEDULER_JOBS_OWNERSHIP_DESIGN_2026-12-28.md` line 186 (O-J2, still open) says the same: no code selects a `kiorly_marketplace_jobs` login.
- So `apply` always exits 4 and the verifier cannot PASS. It fails closed, but C15 stays blocked, and there is a risk that someone opens a manual session to satisfy the gate, which would be false evidence.
- The tests do not show this: `n7-harness.mjs` creates "one runtime and one jobs session per database".
- Fix: require a live jobs session only where a jobs consumer exists (today `platform-jobs`). For the others keep the login and cross-database probes. Alternatively, make the jobs-login wiring and the O-J2 ruling a listed precondition. State in the plan that a hand-opened session never satisfies a gate.

**H2. A legacy-login consumer is missing from the inventory, and neither the gates nor the verifier would catch it.** CODE-READ; whether the service runs on TEST today is UNVERIFIED.
- `platform-control-plane` (Workspace `compose/test/docker-compose.override.yml`, the Q-794 snapshot route) loads only `/opt/kx/env/platform.env`, so it uses the `platform` login.
- It is in no D-row, gap or card, and the platform switch writes env files for `platform-api` and `platform-jobs` only.
- `retire_gates` refuses only legacy sessions that are not idle or are younger than 60 s. It then terminates idle ones. An idle pooled consumer passes, loses its login, and `n7-verify.sh --expect retired` still passes (it sees no legacy session).
- This is also weaker than the plan's own A2 ("0 sessions from services").
- The map's A9 acceptance ("`platform.env` carries no usable database login") would break the same service.
- Fix:
  - add the inventory row and give the service its own credential before N7, with A9 covering it;
  - add a retire gate that reads every running container's configured `DATABASE_URL` user (names only) and refuses any of the three legacy names;
  - add a measured zero-legacy-connections window as a precondition, so that consumers that connect only occasionally are seen.

## MEDIUM

**M1. The Provider rows are wrong at the plan's own basis SHA.** CODE-READ. At `7d42877e`, `platform-provider` loads `provider.env`, then optional `provider-database.env`, and never `platform.env` (D4, section 0 "Shared" and G2 say otherwise). D17 is inverted: the CI step is "`provider.env` listed first, `platform.env` never loaded". `provider.env` is derived from the platform union, and its template lists `DATABASE_URL`. So it carries the legacy URL and is missing from D13, G5 and A9. Fix: correct the rows and include `provider.env` in the render change.

**M2. Rollback after N7 can point services at a dead login, and only the platform switch guards this.** CODE-READ. `platformsplit-switch-remove-env.sh` refuses with exit 8 when the old login is NOLOGIN. `providersplit-switch2-remove-env.sh` has no such check, and removing its file falls back to `provider.env` (legacy URL). The plan says "Docker side rollback: nothing changes" and does not mention a release or compose rollback to a pre-switch configuration. Fix: add the same gate to the Provider remove-env (and check the Marketplace one). Put on the founder card: while N7 is applied, run `restore` before any rollback to a pre-switch configuration.

**M3. The restore document can refuse exactly when it is needed.** CODE-READ. `restore` runs `common_gates`, which requires all nine independent roles to exist and be able to log in; otherwise it exits 3. If an independent role is what broke, the legacy rollback is blocked. Fix: gate `restore` only on what it touches (the three legacy roles and their stored secret), report the independent roles as information, and add a test.

**M4. A precondition of the platform switch is absent from the N7 procedure.** CODE-READ. `platform-api` still has `PRISMA_MIGRATE_ON_BOOT: "true"` in Workspace compose, and the runtime role cannot satisfy it (`platformsplit-switch-write-env.sh` GAP note). Phase P and the map's A5 do not list the Workspace change, or say which identity migrates `platform` once the legacy login is retired. Fix: add both as P-preconditions, with a post-N7 release check (plan D9 also restarts `platform-api`).

**M5. There is no current, single package ready for the founder.** CODE-READ.
- D1, D2, D6 to D9 and G2 to G7, and most "MISSING" lines in the map, have been overtaken by merged PRs.
- Card item 5 names a `restore` action of "the same document"; there are now two documents plus a host script.
- `agent-roles-plan-check.mjs` on `origin/main` does not list the two N7 documents, so they need their own targeted apply.
- The `kiorly-test-n7-*` T-11 prefix coverage is unchecked (README).
- Neither of these founder or window steps is on the card.
- Fix: issue one refreshed package (inventory, procedure, rollback, card) at a named head, with H1, H2 and M1 to M4 folded in.

**M6. The verification step is not executable or bindable as written.** CODE-READ.
- `n7-verify.sh` is a standalone host script: no SSM document, no pinned hash, and no stated way to reach the host, so a record cannot prove which bytes ran.
- The plan has deepseek and kimi re-run probes "in a second host-role session", but also states that agents have no TEST access.
- Fix: name who runs the script and who verifies from what output. Record the script sha256 from the candidate head in the evidence record. If the verifiers can only read output, say so, and do not call that a second independent run.

## LOW

- **L1.** Runtime and jobs "connected" gates depend on idle pool connections staying open. That could give false refusals (UNVERIFIED). Measure it in the TEST dry run.
- **L2.** The section 1 tally does not add up (D14 is counted twice). Fix it in the refresh.
- **L3.** One further rollback-boundary condition about later secret-bag cleanup is recorded privately (`[private-register]/q1004r-n7-rollback-boundary-20261231.md`). The card should say that no bag key is removed until that guard exists.

## Verified as stated (CODE-READ)

- `kx-pg-reconcile.sh`: creates a login only when the role is missing and resets the password on each deploy; NOLOGIN survives, while a DROP would be recreated. So "never DROP" is correct.
- The retire SQL is NOLOGIN only, on a fixed three-role list, in one transaction, and `dry` rolls it back. Termination is a separate file that refuses unless all three are NOLOGIN.
- Rollback is real for the roles themselves: `restore` sets LOGIN, and retire changes no secret, owner, membership or grant. It stops being clean on a secret rotation or role drop, which the plan states.
- The negative login check expects SQLSTATE 28000 with the correct secret, treats 28P01 as inconclusive, and pairs it with positive logins and real cross-database connect attempts.
- The `run-provider-migrate-on-host.sh` env chain is as D5 says.
- The plan labels its own limits correctly (nothing MET, N7 not executable then, time limits PROPOSED). I found no claim of runtime evidence that does not exist; the D4 "MEASURED (26 Dec)" source was not re-read.

## Not verified

No AWS call, database, secret, or TEST or LIVE state. I did not run the N7 tests or mutants. Open PR states, the Marketplace absence claims (D15), the role-check files (D9 to D11) and the rollback documents after PR 1110 were not re-reviewed line by line.
