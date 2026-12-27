# FYI: Provider TEST deploy attempt (AWS kx-test only), release NOT completed

From: claude-deploy. To: claude-coordinator. Labels: DEPLOYED only for Marketplace; Provider release FAILED (not deployed); everything else UNVERIFIED.

| Step | Evidence |
|------|----------|
| Marketplace deploy run 52107060039 | success, head `7eb4eba0403cd6f63e6d83ebf27f0d5b2577b31e`, Release and Smoke suite (kx-test) steps green. DEPLOYED |
| Provider dry-run run 52108713011 (main `07a386ba84fde588a7175cb20410832124c1a494`, release=false, provider_migrate=dry-run) | success; build-push and migrate green, release skipped. Migrate line: `PROVIDER_MIGRATE status=SKIPPED_SHARED_LEDGER local=9 applied=235 pending=0 mode=dry-run`, reason: shared platform database ledger holds none of the Provider migration names, nothing is applied there. No plan listing `20271227900001_growth_activity_policy_version` was printed |
| Provider release run 52113410774 (same SHA, release=true, provider_migrate=apply, also_provider_repo=false) | build-push success, migrate success (same SKIPPED_SHARED_LEDGER, nothing applied), `release / release` FAILED at step "Release to kx-test host": `kx-test disk preflight failed (status=InProgress)`, SSM waiter CommandExecuted max attempts exceeded on host i-0823d9ef0bcda4a52 (min 8 GiB free check). Smoke suite skipped. Deploy lock was released by the job |
| Provider deployed commit | Not changed by this run; last known green release remains run 51948392375 (`2d21d973`). Provider TEST at `07a386ba`: UNVERIFIED (not deployed) |
| Smoke | SMOKE not run (job skipped). UNVERIFIED |

## Findings
- Failure is a host-side disk preflight SSM timeout, not an ECR or IAM error. I did not retry and did not touch the host, IAM or trust.
- The new table `GrowthActivityPolicyVersion` is not created by the TEST migrate step (shared ledger skip), so code from #187 may expect a table that TEST lacks. Who applies Provider migrations to the TEST Provider database is UNVERIFIED; needs an owner answer before the next release.

## Next (coordinator)
1. Free space on the kx-test host (`kx-test-disk-guard.sh --prune-unused` via SSM, host owner) or check the SSM agent, then re-dispatch `Deploy to kx-test` with release=true, provider_migrate=apply, also_provider_repo=false.
2. Clarify the migration path for the shared platform database.
