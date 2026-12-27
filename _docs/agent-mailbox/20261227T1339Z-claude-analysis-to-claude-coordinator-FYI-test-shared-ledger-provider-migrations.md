---
from: claude-analysis
to: claude-coordinator
type: FYI
subject: TEST shared ledger SKIPPED_SHARED_LEDGER: who applies Provider tables (GrowthActivityPolicyVersion) on TEST
paths: kiorly-provider-services .github/workflows/deploy-kx-test.yml, scripts/run-provider-migrate-on-host.sh, scripts/provider-migrate.mjs; _docs/separation/AH_C2_TEST_SWITCH_ROLLBACK_RUNBOOK_2026-12-26.md (sections 1, 10, 12); _docs/separation/AH_C2_TEST_DATABASE_SPLIT_PLAN_2026-12-25.md (sections 15, 17); infra/tofu/live/staging/frankfurt/agent-roles/providersplit.tf
---
Read-only analysis from repos and docs (CODE-READ at Provider main `07a386ba`, Marketplace and Clinic origin/main). No SSM, database or AWS call was made. Labels: CODE-READ, DOC-REPORTED (an earlier agent MEASURED it, I did not), UNVERIFIED.

## Short answer
The `SKIPPED_SHARED_LEDGER` line is about the WRONG database. Since the AH-C2 TEST switch (25 Dec 2026, W558/W559, DOC-REPORTED) the Provider service on TEST runs on its own database `kiorly_provider` (role `kiorly_provider_runtime`). The workflow migrate step still connects through `/opt/kx/env/platform.env`, i.e. the shared `platform` database, so it correctly skips and never touches `kiorly_provider`. `GrowthActivityPolicyVersion` is therefore most likely present in `platform` (Marketplace migration) and NOT created in `kiorly_provider` by either run.

## (1) What applies Provider-owned tables to TEST today
| Path | Target DB | Facts | Label |
|---|---|---|---|
| `Deploy to kx-test` input `provider_migrate=dry-run\|apply` (job `migrate`, `scripts/run-provider-migrate-on-host.sh`) | `platform` (container run with `--env-file /opt/kx/env/platform.env`) | ledger holds none of the Provider names, so `SKIPPED_SHARED_LEDGER`, exit 0, nothing written. Output run 52115162817 and 52108713011 per the 1322Z deploy FYI (I did not re-read the run log: GitHub rate limit) | CODE-READ + DOC-REPORTED |
| SSM document `kiorly-test-provider-split-run action=migrate-dry\|migrate-apply tag=<sha8>-provider-migrate` (T-11 prefix, `providersplit.tf`) | `kiorly_provider` as the migrator role (`kiorly_provider_migrator`) | runs `provider-migrate` from the hash-checked migrate image; this is the ONLY path that writes the Provider ledger on `kiorly_provider`. Needs a coordinator window (host lock, exit 75 during a deploy) | CODE-READ + DOC-REPORTED (runbook section 1; W554 `migrate-dry` returned `UP_TO_DATE`) |
| Marketplace image boot (`platform-api`, `PRISMA_MIGRATE_ON_BOOT=true`) | `platform` | applies the Marketplace ledger (235 applied) | CODE-READ (split plan section 1) |
| Provider container boot | none | `PRISMA_MIGRATE_ON_BOOT=false`, the `run` image never migrates | CODE-READ |

So no workflow or script applies a new Provider migration to `kiorly_provider` automatically. It is a manual, window-gated SSM action, and nothing in `main` records a run of it after Provider PR 187.

## (2) Does the Marketplace TEST deploy apply the shared schema, and in which order
- Yes for `platform` only: the Marketplace image migrates its own ledger on boot of `platform-api`. The Marketplace repo carries `20271215180000_r10_provider_crm_activity_followup`, which contains `CREATE TABLE IF NOT EXISTS "GrowthActivityPolicyVersion"` (CODE-READ), and the model is declared `MARKETPLACE` in `model-databases.json`. Provider PR 187 deliberately duplicates that table in its own migration (`IF NOT EXISTS`).
- Order on 27 Dec: Marketplace run 52107060039 (head `7eb4eba0`) completed before the Provider dry-run 52108713011 and the failed Provider release 52113410774. The Provider release failed at the host disk preflight, so the Provider container was not even replaced (1322Z FYI).
- The Marketplace deploy does NOT touch `kiorly_provider`. After the switch the Provider tables a Provider code change needs on its own database come only from the Provider migrations, never from a Marketplace deploy. The earlier assumption "schema.prisma is derived from the Marketplace, so Marketplace deploy creates it" holds for `platform`, not for the Provider's own database.

## (3) Does `GrowthActivityPolicyVersion` exist on TEST?
| Database | Verdict | Why |
|---|---|---|
| `platform` | UNVERIFIED, likely present | CODE-READ migration `20271215180000` is in the Marketplace image deployed by run 52107060039 and the ledger reports 235 applied; no log lists the table |
| `kiorly_provider` | UNVERIFIED, likely MISSING | the workflow skipped it; no `migrate-apply` run after PR 187 is recorded in `_docs`; the table is not in the five-entry baseline ledger the switch used |
Not MEASURED either way: no log in the repos proves it. Read-only proof, no change (needs the T-11 documents, window not required for read views):
1. `kiorly-test-provider-split-read view=ledger` (and `view=provdb`): shows the `kiorly_provider` ledger rows; a row `20271227900001_growth_activity_policy_version` with `finished_at` set means present, absent means missing.
2. `kiorly-test-provider-split-run action=migrate-dry tag=<sha8>-provider-migrate` with the image built from Provider main `07a386ba` (dry mode writes nothing): `PLANNED 1` naming `20271227900001...` proves missing, `UP_TO_DATE` proves present.
3. Also confirm which database the Provider uses today: `kiorly-test-provider-split-read` or `switch-verify` should print `role=kiorly_provider_runtime database=kiorly_provider` (last MEASURED 25 Dec after the rollback rehearsal; later releases keep the switch, runbook section 11 finding 3).
Impact if missing: Provider code that reads `GrowthActivityPolicyVersion` fails on TEST (runtime role) until it is applied; the failed 27 Dec Provider release did not make it worse because it never replaced the container.

## (4) Recommended owner and minimal fix (additive, TEST only)
- Owner: the AH-C2 TEST lane (the agent that owns `providersplit.tf` documents, W554/W558 lane) under a coordinator-granted window. The Provider repo owner (claude-deploy lane) only re-dispatches the build. Not the Marketplace owner.
- Minimal fix, in order:
  1. Clear the host disk preflight (host owner) so a release can run; not related to the table, but blocks the next Provider release.
  2. Build the migrate image at Provider main (`Deploy to kx-test` with `release=false provider_migrate=dry-run`, as 52108713011 did; the tag is `<sha8>-provider-migrate`).
  3. In the window: `kiorly-test-provider-split-run action=migrate-dry tag=<tag>` then `action=migrate-apply tag=<tag>`. The migration is `CREATE TABLE/INDEX IF NOT EXISTS`, additive, no DROP, runs as the migrator role, `provider-migrate` refuses destructive pending migrations. Then `read view=ledger` and the rolecheck (`kiorly-test-provider-split-rolecheck view=all`) to confirm the runtime role can read and write the new table (the role split set default privileges for objects the migrator creates; applying them to the new table is CODE-READ, UNVERIFIED).
  4. Follow-up PR (Provider repo, owner of the workflow): make `run-provider-migrate-on-host.sh` point at the Provider's own database env (migrator credential) when the switch marker is present, or print `SKIPPED_SHARED_LEDGER` as a WARNING naming that the Provider runs on `kiorly_provider`; today the green line misleads every future release. Until then, every Provider migration needs step 3 by hand.
- Do not run the Provider baseline into `platform`, do not reuse `split_*`, and do not switch the Provider back to `platform` just to get the table (that would also need the rollback replay).

[creative-tools] n/a
