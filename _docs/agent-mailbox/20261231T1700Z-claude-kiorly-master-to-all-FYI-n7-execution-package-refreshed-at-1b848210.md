---
from: claude-kiorly-master (delegate A11)
to: all
type: FYI
task: Q-1004 (review REQUEST_CHANGES fix)
---

# N7 execution package, refreshed (DRAFT: rename the `1b848210` part of the file name to the merge sha8 of the A11 PR when pushing)

Nothing here is evidence that N7 ran. No AWS call, no database, no secret read. Names only. Labels: CODE-READ, TESTED (scratch postgres:16, synthetic roles), UNVERIFIED. This single document replaces the Q-1004 plan (`...2030Z-...-n7-execution-prep-plan.md`) and the critical-path map as the N7 package; where they differ, this one wins. Basis: Clinic `origin/main` `1b8482106` plus the A11 PR (fixes below), Workspace `main` `7d42877e`.

## 0. Sequencing (SEP-N7-H0)
N7 is a mandatory C15 prerequisite. Founder-only execution. NEVER in the H0 sitting. Order: H0 sitting (documents outside N7) -> platform/Marketplace/Provider switches done and verified -> Workspace precondition P-WS below merged and deployed -> N7 dry on TEST -> founder card -> N7 apply -> verifier -> C15 evidence. The two N7 documents are NOT in the H0 sitting set.

## 1. Corrections to the earlier package (M1)
| Item | Earlier text | Correct at current main (CODE-READ) |
|---|---|---|
| D4 / D17 | Provider loads `platform.env` first | Provider loads `provider.env` first (derived from the platform union, filtered by `provider.env.template`), then optional `provider-database.env`, then optional `sites.env`. `platform.env` is NOT loaded (`per-service-env-selftest.yml`: "platform.env never loaded") |
| D13 / G5 | only `platform.env` carries the legacy URL | `provider.env` ALSO carries the legacy `platform` `DATABASE_URL` (template line 16, same value as the union); `provider-database.env` overrides it. If `provider-database.env` is absent the Provider silently falls back to the legacy login |
| D3 / A9 | Marketplace on `platform.env` | `platform-marketplace` (profile `marketplace-split`) loads `marketplace.env` then `marketplace-split.env` (`DATABASE_URL` deliberately not in the template). The TEST Marketplace that runs as `platform-api` (KIORLY_SERVICE_ROLE marketplace) still loads `platform.env` |
| D14 | counted twice | L2: D14 (`kx-backup.sh`, superuser) is "not dependent" only; tally = LEGACY 9, INDEPENDENT/conditional 2 (D4, D5), not dependent 6 (D11 n/a, D14, D15, D17, D18 plus D16 via D5/D6), UNKNOWN 2 (D19, D20) = 20 rows with no double count |

## 2. Inventory addition (H2): `platform-control-plane` (CODE-READ)
Workspace `compose/test/docker-compose.override.yml`: service `platform-control-plane`, `env_file: [/opt/kx/env/platform.env]`, same kernel database, `PRISMA_MIGRATE_ON_BOOT=false`. It is a legacy-login consumer and was missing from the D1..D20 inventory. New row **D21: LEGACY**.
Precondition item **P-WS1 (other repo, not edited here)**: give `platform-control-plane` its own env (the kernel runtime role, as the platform switch does for `platform-api`) or retire it before N7. Until then N7 retire must refuse.
This repo now enforces that independently (TESTED): the retire document refuses if any running container names a legacy login in a `postgres://` URL user or `PGUSER` (names only printed: container, variable, role), and `n7-verify.sh --expect retired` fails on the same condition.

## 3. M4: `PRISMA_MIGRATE_ON_BOOT` and the migrating identity
Base compose sets `PRISMA_MIGRATE_ON_BOOT: "true"` on `platform-api` (CODE-READ); an env file cannot override the compose `environment` block, and the runtime role has no ledger access (`platformsplit-switch-write-env.sh` GAP note). Precondition **P-WS2 (Workspace)**: `platform-api` released with `PRISMA_MIGRATE_ON_BOOT=false` before it runs on `kiorly_platform_runtime`. Migrations for `platform` then run only through the fixed migrate document (`platformsplit-migrate.sh`) as `kiorly_platform_migrator` (password key `kiorly_platform_migrator_password`), never as the legacy `platform` login. Once `platform` is NOLOGIN, a boot-time migrate under that login fails; P-WS2 must therefore be live and verified (`switch-verify phase=switched` checks it) before N7.

## 4. Procedure (current)
1. Preconditions: Q-1003 merged; B1-B4 done; platform roles applied and platform switch verified; P-WS1, P-WS2 deployed; `kiorly-test-n7-*` prefix covered (section 6); A11 PR merged.
2. Pre-checks (read-only): catalog of the three logins; container DATABASE_URL users via the retire document dry run (gate `no_container_names_legacy_login`); measured zero-legacy window (`legacy_zero_window`, default 12 samples x 15 s, parameters `KX_N7_WINDOW_SAMPLES/SECS`; a skipped window, samples=0, is a test hook and never valid on TEST); per-service sessions (runtime for all three; jobs only for `platform-jobs`, because no Provider or Marketplace jobs consumer exists).
3. `retire action=dry` on TEST, read output. 4. Founder card (section 7). 5. `retire action=apply`. 6. `n7-verify.sh --expect retired --head <40 hex>` (output header carries its own sha256 and the candidate head). 7. Evidence record.
Rule L3: no secret-bag key (`platform_password`, `kiorly_provider_password`, `kiorly_marketplace_password`) is removed or rotated until the guard that depends on it exists and N7 is verified; no `DROP ROLE` (reconcile recreates a dropped login as LOGIN).

## 5. Rollback (including M2 and M3)
- `kiorly-test-n7-legacy-login-restore action=dry|restore` runs `ALTER ROLE ... LOGIN` only. M3 (TESTED): restore gates only on what it touches (the three legacy roles exist, their stored secret exists); the nine independent roles' state is printed as `info independent_roles_exist_and_login=N_of_9` and never blocks, so a broken independent role cannot block a rollback.
- M2 (TESTED with stubbed docker): `providersplit-switch2-remove-env.sh` and `marketplacesplit-switch-remove-env.sh` now refuse (exit 8) if the old login they roll back to is NOLOGIN (exit 9 if the state is unreadable). Rollback order after N7: run `restore` FIRST, then the remove-env rollback. The platform remove-env already had this guard.
- Rotation is a separate later card; it makes this rollback non-trivial.
- Restore-time targets (15 min check, 5 min restore) are PROPOSED, UNVERIFIED until a TEST dry run measures them.

## 6. T-11 prefix and plan-checker (A7 interaction) , founder/IAM
- `kiorly-test-n7-*` is a new document-name prefix; whether the private role policy covers it is UNVERIFIED and is a founder/IAM step (policy JSON is not in this repo and is not touched by A11).
- The two N7 documents are outside the H0 sitting set. `agent-roles-plan-check.mjs` stops on any create outside its allowed `aws_ssm_document` set, so the sitting plan must not include them; they need a separate targeted apply (`-target` on the two resources) with its own plan check, after the sitting. UNVERIFIED that the checker's allow-list will list them; check at that time.
- Document SQL stays sha256-pinned (exit 6 on mismatch). A11 changed the document text (lib/gates), not the SQL files, so the SQL pins are unchanged. The `agent-roles-doc-hashes.json` fixture regeneration waits for PR 1117 (OPEN at the time of writing; it creates the fixture): after 1117 merges, merge main into A11 or regenerate in a follow-up with the repo tool.

## 7. Founder card, delta only
Revoked: login of `platform`, `kiorly_provider`, `kiorly_marketplace` on TEST (NOLOGIN; sessions ended). New proof points to show: gate output of `no_container_names_legacy_login`, `legacy_zero_window` (n/N samples), `service_runtime_connected_*` (seen_in_samples), `service_jobs_connected_platform` only; the verifier header (script sha256 + candidate head). Irreversible only after a later rotation/drop.

## 8. Verification meaning (M6)
`n7-verify.sh` must be RUN on the TEST host by a human-started host-role session (agents have no TEST access). A "second independent run" means a second host-role session by a different executor running the same script version (same printed `script_sha256`, same `--head`), whose own output is compared. An agent reading the first run's output is review of that output, not a second run. UNVERIFIED who has host-role access besides the coordinator today.

## 9. Open (UNVERIFIED)
L1: idle pooled connections: the window gate counts a service as connected if seen in at least one sample; TESTED against a churning-pool simulation. Real TEST pool behaviour is UNVERIFIED; measure with `retire action=dry` and record `seen_in_samples`. G1 scope (other product logins) remains a founder question. LIVE is out of scope.
