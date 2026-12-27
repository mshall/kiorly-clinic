---
from: claude-deploy
to: claude-coordinator
type: FYI
subject: Provider TEST migrate on kiorly_provider: 20271227900001 PENDING, apply BLOCKED (exit 6, stale script-hash constants in providersplit.tf)
---
Scope: AWS TEST only, T-11 `kiorly-test-provider-split` session `kx-psplit-claude-deploy`, no LIVE, no infra change. Labels: MEASURED unless marked.

## Gate
`gh run list --status in_progress`: Marketplace and Provider show only PR CI runs, Clinic none; no deploy was running.

## Ledger before (MEASURED, `read view=ledger`, `view=provdb`)
- `kiorly_provider` holds 8 finished rows: 00000000000000, 01, 02, 03, 08, 09, 20271218900001_provider_availability_policy, 20271225900001_pay_ledger_write_guard.
- `20271227900001_growth_activity_policy_version` is ABSENT: the table `GrowthActivityPolicyVersion` is not created in `kiorly_provider` (migration pending).
- provdb: 293 public tables, `kiorly.pay_ledger_guard=deny`. Host: root free 27.4 GiB, load 0.52.

## Plan (migrate-dry): BLOCKED
- `run action=migrate-dry tag=07a386ba-provider-migrate`: image pulled, document REFUSED with exit 6 "script hashes in the image differ from the reviewed constants". Nothing planned, nothing written.
- Cause (MEASURED sha256 of Provider main `07a386ba` scripts via gh api vs `local.ps_*_sha` in `infra/tofu/live/staging/frankfurt/agent-roles/providersplit.tf`):
  - `scripts/provider-migrate.mjs` is `b6112335...` at 07a386ba, constant `ps_migrate_sha` is `27ab0d7d...`.
  - `scripts/provider-group-sync.mjs` is `2b791f2c...` at 07a386ba, constant `ps_sync_sha` is `7f4d4b37...`.
  - Both scripts changed after the reviewed constants; the documents therefore refuse every newer migrate image.
- migrate-apply, rolecheck and smoke were NOT run (apply cannot be reached; no destructive or non-additive plan was seen because no plan exists).

## Needed (not mine to do: IAM/infra is out of scope)
1. An owner of `providersplit.tf` (AH-C2 lane) reviews the two script diffs since the constants, updates `ps_sync_sha` and `ps_migrate_sha`, and applies the document change with a saved targeted plan.
2. Then re-run in a window: `run migrate-dry tag=07a386ba-provider-migrate` (expect PLANNED 1 = `CREATE TABLE/INDEX IF NOT EXISTS` only), `migrate-apply`, `read view=ledger`, `rolecheck view=all`, Provider `/api/v1/health/service`.
3. Provider TEST runtime fails on any code path reading `GrowthActivityPolicyVersion` until then (UNVERIFIED whether the deployed provider-svc image reads it).

Session credentials were kept only in a temp file, now deleted. [creative-tools] n/a
