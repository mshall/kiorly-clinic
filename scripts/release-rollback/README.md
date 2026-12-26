# Release Rollback Scripts

This directory contains scripts for executing and managing release and rollback procedures across a set of test cases (A-H). These scripts support planning, dry-running, and executing test windows, as well as generating evidence for release decisions. They are designed to operate in isolation without network access or AWS interaction, except where explicitly required during execution.

## Files

| File                         | Purpose                                                                 |
|------------------------------|-------------------------------------------------------------------------|
| `rr-lib.mjs`                 | Pure helpers for the release/rollback matrix harness. No network, no AWS, no deploy. |
| `rr-plan.mjs`                | Validates and renders the test rehearsal plan from `window-plan.mjs`.  |
| `rr-dryrun.mjs`              | Executes a local dry-run of the release/rollback matrix A-H.            |
| `rr-evidence.mjs`            | Formats results into launch-gates evidence for authorized tests.        |
| `rr-window.mjs`              | Executes the test window plan step-by-step, supporting resumable and idempotent operations. |
| `window-plan.mjs`            | Data file containing the executable test rehearsal plan.         |

## Commands

- `rr:test`
- `rr:plan`
- `rr:plan:check`
- `rr:window`
- `rr:dryrun`

## rr-window flags

- `--dry-run`
- `--window`
- `--case <id>`
- `--local`
- `--execute`
- `--done <step> --note "<text or run URL>"`
- `--fail <step> --note "<text or run URL>"`
- `--retry <step>`
- `--rollback <case>`
- `--cleanup <case>`
- `--status`
- `--profile business-only`

## Environment variables

- `RR_WINDOW_ID`
- `RR_WINDOW_APPROVAL`
- `RR_OUT`
- `RR_ACK_TEST_ONLY`
- `FI_ENV_LABEL`
- `FI_INSTANCE_ID`
- `FI_LOCK_FILE`
- `AWS_REGION`
- `DEPLOY_BUCKET`
- `BUILD_ID_URL`
- `EXPECT_BUILD`
- `MKT_READY_URL`
- `PROV_READY_URL`
- `MKT_REF_OLD`
- `MKT_REF_NEW`
- `MKT_TAG_OLD`
- `MKT_TAG_NEW`
- `PROV_TAG_OLD`
- `PROV_TAG_NEW`
- `PROV_IMAGE_TAG_OLD`
- `MIGRATE_IMAGE`
- `PROVIDER_CHECKOUT`
- `MARKETPLACE_CHECKOUT`
- `MKT_SHA_OLD`
- `MKT_SHA_NEW`
- `PROV_SHA_OLD`
- `PROV_SHA_NEW`
- `WORKSPACE_CHECKOUT`
- `MKT_TAG_E_NEW`
- `MKT_REF_E_NEW`
- `BUSINESS_RELEASE_CMD`
- `BUSINESS_ROLLBACK_CMD`
- `BIZ_TAG_OLD`
- `BIZ_TAG_NEW`
- `MKT_HOSTS`
- `FAIL_REF`
- `PG_CONTAINER`
- `PG_USER`
- `RR_LOCAL_SHADOW_URL`

## Cases

| ID | Title                                                  |
|----|--------------------------------------------------------|
| A  | Marketplace upgrade, Provider Services unchanged       |
| B  | Provider Services upgrade, Marketplace unchanged       |
| C  | Marketplace rollback alone                             |
| D  | Provider Services rollback alone                       |
| E  | Shared-package upgrade in one consumer, the other on a supported previous version |
| F  | Business product upgrade while Marketplace is unavailable |
| G  | Backward-compatible database change, older supported application versions |
| H  | Recovery from a failed deployment without customer data loss |

## Safety

- `rr-window.mjs` is dry-run by default; a TEST-scope run is refused unless its gate passes (see the comment block at the top of that file).
- `rr-dryrun.mjs` runs locally against a fake object store: no AWS, no network, no credentials.
- `rr-evidence.mjs` only validates unless `--write` is given.
- A local pass of these scripts never lifts a launch gate.
