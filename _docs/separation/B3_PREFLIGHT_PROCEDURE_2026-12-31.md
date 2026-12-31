# B3 pre-switch preflight procedure (Marketplace, TEST) (31 Dec 2026)

Author: `claude`. **Docs only. DRAFT / PROCEDURE.** Nothing was run on TEST, LIVE, AWS or any database; no flag, MFA or secret touched; no AH-C2 criterion marked MET (only `scripts/separation/ah-c2-verify.mjs` can). Basis: Clinic `origin/main` `c500f7e43` (MEASURED, `git rev-parse`). Fills the gap named in `B1_B4_WINDOW_READINESS_2026-12-31.md` (B3 row) and `AH_C2_PHASE_B_B3_MARKETPLACE_SWITCH_RUNBOOK_2026-12-28.md` section 1 ("`preflight`: not in this PR") and section 5. Labels: CODE-READ, UNVERIFIED, PROPOSAL, MISSING. Four statuses: implementation DOCS ONLY (no executable document); TEST NOT_RUN; LIVE NO; activation NOT_ACTIVE.

## 1. Existence check (done before writing)

| Looked for | Result |
|---|---|
| `marketplacesplit-switch-preflight.sh` / `.tf` document under `infra/tofu/live/staging/frankfurt/agent-roles/` | **absent** (only snapshot, freeze, write-env, remove-env, verify, lib exist) |
| Any `_docs/separation` preflight for B3 | none. `AH_C2_Q147_B2_B4_WINDOW_PREFLIGHT_SCRATCH_DRYRUN_2026-12-28.md` is a B2 to B4 scratch checklist (its section 3 row 11 leaves "Pay-owner eight operations, flag snapshot" UNVERIFIED), not a B3 gate |
| Pattern to copy | `providersplit-switch2-preflight.sh` (CODE-READ): one table of PASS/FAIL rows, read only, final line `switch_preflight=PASS|FAIL passed=N failed=N total=N blockers=...` |

So the executable document is MISSING. This file is the procedure plus the specification of the read only preflight view. DECISION (PR 1053 review B1): it is NOT a new SSM document (a 37th `aws_ssm_document` is outside the 36-name `agent-roles-plan-check.mjs` set and the G-2 Option B permission set, which stay narrow). It is `kiorly-test-marketplace-split-switch-verify` with the allow-listed parameter `check=preflight` (default `state` = the old verify view); the code is in the PR, running it still needs the founder agent-roles `tofu apply` (not done here). Until it exists the window owner runs the manual read-only shapes in section 4.

## 2. Purpose

One read-only gate in front of B3 step 1 (`switch-snapshot mode=apply`). Every row PASS, or B3 does not start. It answers: is the host, the shared copy, the Pay owner and the flag state fit for the snapshot, freeze, write-env, release and switch-verify chain?

## 3. Preconditions

| # | Precondition | Source |
|---|---|---|
| 1 | B2 done, `b2-verify view=all` PASS and `view=restore` PASS (`restore-verify.pass` present) | B2 runbook; reconciliation |
| 2 | Q-019 read and decided (`MemAvailable` reading, swap or idle-stop or larger host); a larger host is founder-only | readiness section 4 |
| 3 | Coordinator window GRANT for B3 posted in the mailbox (TEST only, time-boxed, default 6 h) | readiness section 3 |
| 4 | One human-started host-role (SSO) session for the SSM documents; the exact wrapper command is UNVERIFIED | readiness section 6 |
| 5 | Env rendering chain merged for the container release (workspace 646, 649, 650, Clinic 981 were DRAFT at 31 Dec) and a release carrying profile `marketplace-split` available | readiness section 2 |
| 6 | Candidate head set frozen (`Q383_REFREEZE_RUNBOOK_2026-12-31.md`) so the result can be registered; otherwise the record ends `CANDIDATE_HEAD_UNSET` | readiness section 3 |

## 4. Commands (ordered)

### DRY_RUN (offline, no host, no grant needed; run in a worktree of the candidate head)

```
node --test scripts/separation/marketplacesplit-b1-docs.test.mjs scripts/separation/marketplacesplit-b2-docs.test.mjs scripts/separation/marketplacesplit-b3-docs.test.mjs scripts/separation/marketplacesplit-switch-envfile.test.mjs
git ls-files infra/tofu/live/staging/frankfurt/agent-roles | grep marketplacesplit-switch      # expect the five switch scripts, no preflight yet
git -C <marketplace checkout> rev-parse HEAD                                                 # record, never invent
```

Expected: tests green (record counts as read, not assumed). Then write the B3 window GRANT request (who, time box, Q-019 outcome, head set).

### WINDOW_ONLY (read only on the TEST host; needs section 3 items 2 to 4; coordinator opens, kimi reads, deepseek second reader is a PROPOSAL)

Each row is the check the proposed document prints as `CHECK RESULT DETAIL`. Until the document exists, run the matching existing read view or shell shape and record the result by hand.

| # | Check (row name) | How to read it today | PASS when |
|---|---|---|---|
| 1 | `host_is_test_host_mode` | `KX_ENV`, `KX_DB_MODE` in host env | `test`, `host` |
| 2 | `no_deploy_running` | lock probe (`flock -n` on `/var/lock/kx-deploy.lock`, as `lock_free` in the switch lib) | lock free |
| 3 | `disk_free_root_gib` | `df -Pk /` | more than 8 GiB free (snapshot needs the dump plus two plain dumps) |
| 4 | `host_mem_available_mib` | `kiorly-test-provider-split-read view=host` (Q-019) | at least 1024 MiB, or the recorded Q-019 mitigation is in place (swap file or idle-stop) |
| 5 | `marketplace_env_file_absent` | `/opt/kx/env/marketplace-split.env` | absent (pre-switch state) |
| 6 | `marketplace_container_state` | `docker inspect` of `kx-test-platform-marketplace-1` | `absent`, `created` or `exited`; never running; `unreadable` = FAIL |
| 7 | `owner_platform_api_running_on_platform` | `eff_db` of `kx-test-platform-api-1` | `database=platform` (the Pay owner stays on the kernel database, DR-2 P-A) |
| 8 | `bag_key_kiorly_marketplace_runtime_password` | postgres bag key present, value never printed | present |
| 9 | `runtime_role_login` | `psql -U kiorly_marketplace_runtime -d kiorly_marketplace -c 'select 1'` | prints 1 |
| 10 | `rolecheck_all` | `kiorly-test-marketplace-split-rolecheck view=all` | `failures=0`, `skipped_table_absent=0` |
| 11 | `b2_verify_all` | `kiorly-test-marketplace-split-b2-verify view=all` | `b2_verify=PASS` (exit 20 `DRIFT` is a FAIL here: re-copy under the freeze first) |
| 12 | `restore_verify_pass` | `restore-verify.pass` in the B2 state dir | present, from this B2 run |
| 13 | `edge_default_and_serve_flags` | edge default and `*_MARKETPLACE_SERVE=false` on the owner (switch runbook section 3) | in force (UNVERIFIED how to read; record the method used) |
| 14 | `shared_copy_quiet` | two `max(updatedAt)` reads 10 s apart over the Marketplace-owned tables of `platform` (`src_watermark` shape) | equal; informational here, authoritative at `freeze` |
| 15 | `pay_owner_port_served` | signed probe to the Pay owner port (from the Marketplace image, as Provider `pay_port_check`) | `served=yes` |
| 16 | `pay_owner_op.<op>` for `getIntent createIntent refund release capture hold requestPayout createPayLink` | same probe, eight rows | 8 of 8 PASS |
| 17 | `pay_owner_pair_secret` | `SEPARATION_PORT_SECRET` present, 32 or more characters in the platform env file, value never printed | present |
| 18 | `flag_snapshot_fresh` | flag probe read from the Marketplace image on its own credentials (Provider `flag_probe` shape) | `cacheState=FRESH` |
| 19 | `restore_point` | `snapshot.ok` in `/var/lib/kx-marketplace-switch` | INFO only (the snapshot is B3 step 1) |

Rows 15 to 18 need the Marketplace image to exist on the host; if it does not the rows are FAIL, not skipped (this is why the Provider run needed a redeploy first, rollback runbook lessons).

Record the document's final line `switch_preflight_automated=PASS|FAIL passed=N failed=N total=N blockers=...` with UTC time, the head set, host id omitted.

## 5. Expected output

Automated rows 1 to 7 and 14 all PASS (row 19 is INFO) and final line `switch_preflight_automated=PASS`. Rows 8 to 13 and 15 to 18 are NOT automated by the document (PF-2, PF-3): it prints them as `manual_pending=` and the window owner records each by hand; they are not counted in `passed` or `total`, so the automated PASS is never a complete preflight on its own. Do not look for the old string `switch_preflight=PASS`. Any FAIL (automated or manual): stop, mailbox note, no B3 apply. Estimate about 1 min (ESTIMATE, not measured).

## 6. Abort and rollback

Read only; nothing to roll back. Temp files (0600) are deleted on exit by the document design; the manual shapes write nothing. A FAIL on rows 6, 7 or 15 to 17 means the Pay owner side is wrong: do not run `freeze`.

## 7. Evidence class and owner

| Field | Value |
|---|---|
| Class | `TEST_VERIFIED` for host and catalog rows; `TEST_RUNTIME_VERIFIED` only for rows read from a running container (6, 7, 15 to 18). A preflight PASS is a gate, never criterion evidence |
| Runs it | coordinator (window), kimi (reads); founder only for the SSO session start and a larger host |
| Marks nothing MET | correct |

## 8. Open points

| Id | Point |
|---|---|
| PF-1 | Build the executable document (script plus `.tf` entry, red-first test with a stubbed `docker` like `marketplacesplit-b3-docs.test.mjs`); needs a code PR and the founder agent-roles apply |
| PF-2 | Marketplace-specific Pay owner probe: which helper signs the eight operations from the Marketplace image is UNVERIFIED (Provider uses `pay_port_check`) |
| PF-3 | How to read the edge default and `*_MARKETPLACE_SERVE` flags without a secret (row 13) is UNVERIFIED |
