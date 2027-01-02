# AH-C2 post-H0 execution runbook (C1 to C14 evidence, C15 handoff), 31 Dec 2026

> C4 VERIFIER NOTE (31 Dec 2026, corrected before H0): C4 verifier of record: manifest row 4 on `main` (Clinic PR 1105 landed as `00771a26e`; `claude-independent-reviewer`, session `claude-independent-reviewer-ahc2-c04-20261231`). Older mentions of kimi as the C4 verifier below are history of the PR 1035 state; the H0 plan `commit` phase reads the verifier from the manifest.

Author: `claude-kiorly-master` delegate (docs only, PREPARATION). Founder directive: after H0 (one delayed candidate freeze) run every eligible AH-C2 acceptance test at once, register evidence incrementally, aim for 14 of 14, request C15 only after the evaluator prints `ELIGIBLE_FOR_FOUNDER_SIGNATURE`. No calendar delay is added anywhere in this file; the only waits are measurable gates (a window grant, a review record, a green check).

**This file runs nothing.** No AWS command, no TEST contact, no credential, no MFA code, no manifest or evidence write, no review record, no merge, no deploy. **No criterion is MET**: MET is only the output of `node scripts/separation/ah-c2-verify.mjs`. Never mark an unexecuted test as passed; never weaken an acceptance requirement.

Labels: CODE-READ = file on Clinic `origin/main` at `7c13c9825` (read 31 Dec; the C14 collector, the H0 plan and the evidence-record tests were corrected afterwards by the A10 tooling PR; heads move, re-read at F1). UNKNOWN = not established by the files read; the file to read is named. UNVERIFIED = needs a live read or a run. ESTIMATE = a figure copied from a source doc. Sources: `scripts/separation/ah-c2-verify.mjs`, `ah-c2-registration-chain.mjs`, `_docs/separation/ah-c2-manifest.json`, `H0_FREEZE_EXECUTION_PLAN_2026-12-31.md` (H0 plan), `C04_FREEZE_READINESS_2026-12-31.md`, `SSO1_ADM2_READINESS_MATRIX_2026-12-31.md`, `AH_C2_NEXT_ACTION_MAP_2026-12-31.md`, `B1_B4_WINDOW_READINESS_2026-12-31.md`, `COORDINATOR_RULINGS_BATCH_2026-12-28.md`, and the per-criterion runbooks named in section 3.

**Placement.** This file is under `_docs/separation/`, so it must be on `main` before H0 (the H0 plan states the same for every `_docs/separation/` file; a later edit is `R1_INPUT_PATH_CHANGED`). Corrections after H0 go in a new mailbox file. At the time of writing `candidate.repos.*.sha` is `null` x4 on `origin/main` (CODE-READ), so H0 has not happened.

## 0. Findings that change the plan (read first)

| # | Finding (CODE-READ) | Consequence | Decision owner |
|---|---|---|---|
| F-1 | **SUPERSEDED (31 Dec, before H0):** the pre-H0 manifest PRs (`e68d8fd32`, `00771a26e`, `cb31c5852`) moved the stale `blocker` text to `knownGap`; on `main` every row 1 to 15 has `blocker: null` (row 2 included: N7 is a mandatory C15 prerequisite, no longer a C02 blocker). The H0 plan `gate` phase now stops on ANY non-null `blocker`, because it cannot change after H0 (R1). Original finding kept for the record: `evaluateRow` adds `BLOCKED BLOCKER_RECORDED` to a row with evidence and a non-empty `blocker`, and `blocker` is outside the registration fields. | none open | done |
| F-2 | **SUPERSEDED (31 Dec, before H0):** every row 1 to 15 now names verifiers (agent plus session) in the manifest on `main`; row 4 has ONE verifier, `claude-independent-reviewer`, session `claude-independent-reviewer-ahc2-c04-20261231`, authors `deepseek`. Still true: each verifier needs one APPROVE record per applicable repo at the candidate head, and the family floor (`floorFor`) applies per row. | read the sessions from the manifest, never from this file | done |
| F-3 | Every TEST-class row (C1, C2, C3, C5, C6, C8, C11, C12, C13 and the AFTER half of C9, C10) needs the `kiorly-test-*` SSM documents, and the `kiorly-test-marketplace-split-*` documents do not exist on TEST until the founder-run agent-roles apply (CP-23 step 3). The runbooks also say the windows need one human-started host-role session and a coordinator GRANT. So **after H0 only C4, C7 and C14 can be executed without a founder sitting** (C9/C10 BEFORE halves only up to the snapshot, and only once the scope file exists) | The two hours after H0 are used for C4, C7, C14 and for preparing every TEST window so SSO-1 can start the moment it is READY | coordinator schedules; founder sits |
| F-4 | R4 (C14 hold) forbids any push or merge to `main` of the four repos, docs and mailbox included, from ANNOUNCE to RELEASE (target 45 min, cap 90). Registration commits for other criteria must queue behind it | C14 is a serial slot; schedule it where no registration is pending | coordinator |
| F-5 | R4 precondition says `ip-exposure` green at the candidate (R8). Clinic `ip-exposure-gate` is red on main (H0 plan section 7, contradiction 2). The declared C14 file requires only `ci-required` per repo (CODE-READ `ah-c2-c14-declared.json`) | C14 needs the same recorded P9 waiver the H0 plan asks for, or it cannot start | coordinator (class A if no gate is weakened, else founder class G) |
| F-6 | Evidence age: `policy.maxEvidenceAgeHours` is 72, counted from `executedAtUtc`, and the final evaluation must see every record younger than that. The C4 record from H0 expires 72 h after its run | Evidence is gathered and the final run happens inside one 72 h span, or old records are re-measured and re-registered (new evidence file, `rows[*].evidence` is a registration field) | coordinator |

F-1 and F-2 are fixed on `main` (see their rows). A change to blockers or verifiers after H0 forces a second freeze H1 (re-binds all rows, per `C04_FREEZE_READINESS` section 1).

## 1. The common loop (CODE-READ)

What may change after H0: `candidate.repos.*.sha` x4, `rows[*].evidence`, new files under `_docs/separation/evidence/`, new mailbox files, and nothing else under `_docs/` or outside it (chain R1; any other path is `R1_INPUT_PATH_CHANGED`). No code PR can merge in any of the four repos.

Per criterion, after the run produced `<record>.json` (strict shape `ah-c2-evidence-record/1`):

| Step | Command | Gate |
|---|---|---|
| 1 | `node scripts/separation/ah-c2-evidence-record.mjs check _docs/separation/evidence/<record>.json` | exit 0; exit 2 = refused, do not register, read the message |
| 2 | `node scripts/separation/ah-c2-evidence-record.mjs register _docs/separation/evidence/<record>.json` (dry run, no `--write`) | prints the manifest change; compare against the frozen heads |
| 3 | One docs-only commit: manifest (M) plus the evidence file (A), `[skip ci]`, trailer; pushed straight to `main` after `git fetch && git rebase origin/main`; never force-push | staged set is exactly those two paths |
| 4 | `ah-c2-registration-chain.mjs --repo-dir . --h0 <H0> --head <T> > chain.json`, then `--verify chain.json`; `ah-c2-reviews-from-mailbox.mjs --ref <T> --source origin/main > reviews.json`; heads file with the four current mains; `ah-c2-closure-run.mjs`; `ah-c2-verify.mjs --reviews reviews.json --remote-heads heads.json --registration-chain chain.json --now <ISO>` (these are the H0 plan `verify` phase) | the verifier decides; `NO_GO` is expected until 14 of 14 |
| 5 | Coordinator posts a mailbox ANSWER with the outputs, runs `scripts/mailbox-notify.sh <file>`, and updates `AH_C2_CRITERIA_STATUS_LEDGER.md` and the queue from the output only | MET only if the verifier says MET |

`ah-c2-evidence-record.mjs register --write` is not used by the H0 plan (it builds the manifest edit itself); whether `--write` is the intended path for later records is UNKNOWN (read the header of `ah-c2-evidence-record.mjs` and `C1_WINDOW_RUNBOOK_2026-12-28.md` section 1: "manifest changed only by the coordinator with `register --write`").

Review records: mailbox ANSWER with front matter `type: ANSWER`, `criterion: <n>`, `review-repo: <clinic|marketplace|provider-services|backend-components>`, `review-reviewer`, `review-session`, `review-verdict: APPROVE`, `bound-head: <candidate sha>`, `review-head: <candidate sha>` (shape copied from H0 plan step F6). A later CHANGES_REQUESTED from the same reviewer, session and repo supersedes (latest record wins). The reviewer must not be the evidence author (`SELF_APPROVAL`, `SAME_SESSION_AS_AUTHOR`).

Evidence emitters on main (CODE-READ by grep of `ah-c2-evidence-record/1` and `criterion:` in `scripts/separation`): C1 `c1-evidence.mjs`; C9 `payment-ledger-evidence.mjs`; C10 `identity-consent-evidence.mjs`; C13 `restore-evidence.mjs`; C14 `ci-gate-inventory.mjs`; C4 via the H0 plan `h0-exec.sh c4` block. **No emitter on main for C2, C3, C5, C6, C7, C8, C11, C12** (the C5 runbook calls a `c5-evidence.mjs` "additive, not built"; a new script is a code PR and is refused after H0, so those records are hand-assembled from tool output with a throwaway `node -e` in the scratch directory, not committed as code).

## 2. Per-criterion sheets

Format: **Proves** (the manifest thresholds) | **Evidence** | **Run** | **Prereqs** | **Who** | **Label and registered where** | **First command after H0** | **Failure**. "Registered where" is always `rows[id].evidence` in `_docs/separation/ah-c2-manifest.json` plus the file in `_docs/separation/evidence/`, shown by the verifier line `C<nn>`.

### C1 Three databases (risk 3, TEST, repos clinic, marketplace, provider-services)

- **Proves:** `services_own_database == 3`, `distinct_databases == 3`.
- **Evidence:** `_docs/separation/evidence/c1-<stamp>.json` from `node scripts/separation/c1-evidence.mjs --provider provider.txt --marketplace marketplace.txt [--stamp YYYYMMDDTHHMMZ] [--out-dir dir]`, the inputs being the two outputs below.
- **Run:** SSM `kiorly-test-provider-split-switch-verify` and `kiorly-test-marketplace-split-switch-verify` (read only, one `container=... database=<name>` line each) after B3; there is no platform document (`platform-api-1` is printed by both). Command wrapper `aws ssm send-command ... --document-name <doc>` per `C1_WINDOW_RUNBOOK_2026-12-28.md` section 4; exact wrapper arguments UNKNOWN there too.
- **Prereqs:** H0 SHAs registered; SSO-1 done (documents exist); coordinator GRANT; B1 to B3 per `B1_B4_WINDOW_READINESS_2026-12-31.md` (B2 install image `mp_b2_install_sha` MISSING; B3 preflight and replay documents MISSING; Q-019 decided); env chain (workspace 650; Clinic 981 is merged `aa8424e1`; workspace 650 state UNKNOWN, read `LANDING_ORDER_2026-12-31.md`).
- **Who:** TEST steps coordinator with a human-started host-role session (agents have no TEST access); `c1-evidence.mjs` and the record check are agent work.
- **Label:** target `TEST_RUNTIME_VERIFIED` for switch-verify, kind MEASURED. NOT_RUN today.
- **First command:** none executable on TEST. Offline readiness: `node --test scripts/separation/marketplacesplit-b1-docs.test.mjs` in the H0 worktree.
- **Failure:** a service not on its own database, or sharing one: stop; roll back with `switch-remove-env` then release without the profile (B3 runbook; exit 8, 9, 11 refusals are final). Not retried automatically; the record is not written with a failing line.

### C2 Credentials isolated (risk 4, TEST)

- **Proves:** `roles_total == 12`, `foreign_secrets == 0`.
- **Evidence:** hand-assembled record from (a) role-check outputs, (b) the audit report.
- **Run:** (a) SSM `kiorly-test-provider-split-rolecheck` and `kiorly-test-marketplace-split-rolecheck` `view=catalog` (`view=all` for C3); a platform rolecheck document does not exist (finding F-NOCHK, `C2_WINDOW_RUNBOOK_2026-12-28.md`; UNKNOWN who owns it). (b) `node scripts/separation/foreign-secret-audit.mjs --root clinic=<dir> --root marketplace=<dir> --root provider=<dir> --root workspace=<dir> --root backend=<dir> --out report.json` and the same with `--negative-control` (must exit 1). The audit is offline and is the only C2 step an agent can run at once. The `workspace` root is `mshall/kiorly-workspace` (public, not a candidate repo, no manifest key): check it out at `WS` from `$S/freeze.env` (read by `h0-exec.sh heads`), record that sha in the evidence record `notes`; it is recorded, not frozen. The other four roots are `clinic`, `marketplace`, `provider`, `backend` at the manifest candidate shas.
- **Prereqs:** H0; for (a) B1 plus the platform role apply (CP-23 step 3, founder) and T-11 prefix check (CP-23 step 2, founder); env rendering merged for a meaningful (b).
- **Who:** (b) agent; (a) coordinator in a window.
- **Label:** `TEST_VERIFIED`. NOT_RUN. N7 (old login retirement) is outside the C02 metric but is a mandatory C15 prerequisite (see the C15 section); it no longer blocks H0 or C02.
- **First command:** `node scripts/separation/foreign-secret-audit.mjs --root ...` at the frozen SHAs (scratch worktrees under `_worktrees/`, `nice`). Result before SSO-1 is a measurement of the offline half only and is not registrable alone.
- **Failure:** `foreign_secrets > 0` exit 1: record, do not register; fix is a code PR in the owning repo and therefore a new freeze. Exit 3 unknown coverage: stop.

### C3 Negative permission tests (risk 4, TEST)

- **Proves:** `rolecheck_failures == 0`, `denials_per_database_min >= 123`.
- **Run:** SSM rolecheck `view=all` per database (Provider and Marketplace documents named above; platform document UNKNOWN); matrix tool `node scripts/separation/rolecheck-matrix.mjs --list` and the scratch modes are FIXTURE only and never evidence. Q-597 one-table readback (`PayWebhookInbox`, jobs SELECT still allowed) is unregistered and not a pass.
- **Prereqs:** roles exist on all three databases (agent-roles apply, which also performs the Q-732 revoke, one saved plan, 0 destroy, founder run); B2 for `skipped_table_absent == 0`.
- **Who:** coordinator window; founder for the apply.
- **Label:** `TEST_VERIFIED`. NOT_RUN. **First command:** none executable on TEST.
- **Failure:** any failure or fewer than 123 denials on a database: record and stop; no retry with different grants (a grant change is a code or infra change).

### C4 Non-owned models accounted (risk 2, LOCAL or CI, repo clinic)

- **Proves:** 0 unowned, 0 without expiry, 149 transitional, 3 contract, 152 total, digest `fa0b8bc9951c0f57824fb298961b0f45d62b25f3d59f63c5d3feb005ccc5b53a`.
- **Evidence:** `_docs/separation/evidence/c4-non-owned-accounted-<yyyymmdd>h0.json`.
- **Run:** the H0 plan section 8 script, extracted with the `awk` line in that section. Phases in order: `gate`, `heads`, `c4`, (F6 ANSWER by the row 4 verifier), `commit`, `verify`.
- **Prereqs:** Clinic 1062 merged and `M_blocking count: 0` (`node scripts/separation/h0-m-blocking.mjs --register _docs/separation/C04_DEFERRAL_REGISTER.json`); F-1 and F-2 fixed (done on `main`); P9 waiver; two non-author reviewers named for the freeze ANSWER; disk at least 120 GiB (project floor 150).
- **Who:** AGENT (coordinator `claude-kiorly-master` executes; C4 verifier of record: manifest row 4, `claude-independent-reviewer`, session `claude-independent-reviewer-ahc2-c04-20261231`; PR 1105 landed as `00771a26e`). No founder step.
- **Label:** MEASURED, LOCAL, `ah-c2-c4-independent.mjs` is FIXTURE_TESTED. First criterion able to reach MET.
- **First command:** `REPO_DIR=/Users/shall/Documents/Peraonal/Work/_worktrees/kiorly-clinic/<agent>-h0-exec S=<scratch> bash h0-exec.sh heads` (after `gate` printed `GATE PASSED`), then `... bash h0-exec.sh c4`.
- **Failure:** any `STOP:` line, non-zero exit, C4 differing from 152/0/0 or the digest, the chain refusing, a non-Clinic head moving: stop and report; never `--write`, never edit an existing evidence file, never force-push. A moved head means redo from `heads` (H0 plan stop conditions). Not retried automatically.

### C5 Zero authoritative copies (risk 3, TEST)

- **Proves:** `nonowned_tables_undocumented == 0` (derived: sum over three reports of `nonOwnedUnexcusedCount` plus `unmappedCount`), `quarantine_rows == 9663`, `quarantine_hash_equal == 1` (hash `2c91ba79` before and after).
- **Run:** SSM `kiorly-test-provider-split-p5a` modes `plan`, `apply`, `verify`, `reverse`; `P5_SOURCE_URL=... P5_TARGET_URL=... node scripts/separation/vertical-booking-p5-parity.mjs --env test` (support); SSM `kiorly-test-db-split-read view=tables name=<db>` for `kiorly_provider`, `kiorly_marketplace`, `platform`; `node scripts/separation/catalog-ownership-diff.mjs --db MARKETPLACE|PLATFORM ...` per database (full line in `C5_WINDOW_RUNBOOK_2026-12-28.md` section 4, steps 1 to 7).
- **Prereqs:** B3/B4 and the P5a window ("closure window 5"); `kiorly-test-db-split-read` updated on TEST (Q-360). The manifest row carries `founderGate: true`: the P5b drop (Marketplace 581, backend-components 177) is founder class G and is not needed for the metric; both PRs are deferred in the register.
- **Who:** coordinator window; offline diff steps agent.
- **Label:** `TEST_VERIFIED`. NOT_RUN. The 72 h span must hold the P5a part and the final diffs, else two records. **First command:** none executable on TEST.
- **Failure:** first diff on `platform` is expected to fail (UNVERIFIED, `B1_B4` B4 sheet); a failing diff or a changed quarantine hash: stop, run `reverse` per the runbook, record. Not retried automatically.

### C6 One ledger per database (risk 3, TEST)

- **Proves:** `dirs_per_database == 1`, `unfinished_rows == 0`, `checksum_mismatches == 0`, `not_valid_constraints == 0`.
- **Run:** SSM `kiorly-test-marketplace-split-b2-verify view=catalog`; `kiorly-test-provider-split-read view=ledger`; platform `platformsplit-migrate.sh status` (no SSM name stated; UNKNOWN). Read gaps G1 to G3 in `C6_LEDGER_READ_PLAN_AND_SCRATCH_2026-12-29.md` section 4 (no NOT VALID count in the Provider ledger view, only in `view=provdb`).
- **Prereqs:** B2 (install image MISSING, queue owner not named, UNVERIFIED); open finding `not_valid_constraints = 1` must be closed on TEST (Marketplace 718 VALIDATE state).
- **Who:** coordinator window; kimi reads. **Label:** `TEST_VERIFIED`, record `evidence/c6-<UTC stamp>.json` hand-assembled. NOT_RUN. **First command:** none on TEST.
- **Failure:** `not_valid_constraints > 0` or a checksum mismatch: record and stop; no retry with a repaired database inside the same record.

### C7 Fresh install and upgrade (risk 3, LOCAL, repos clinic, marketplace, provider-services)

- **Proves:** `databases_checked == 4`, `documented_exception_gate_nonzero_exits == 0`, `raw_migrate_diff_nonzero_exits == 4`, `documented_exception_statements == 79`, `documented_drop_tables == 32`, `undocumented_drift_statements == 0`, `undocumented_drift_tables == 0`, `services_booted >= 3`, `upgrade_paths_checked >= 1`. The row on main already carries this restated threshold and `blocker: null` (CODE-READ). Any widening or any DROP TABLE is founder class G.
- **Evidence (D-b, `ah-c2-verify.mjs` `checkC07Item`):** an unclassed record: environment `LOCAL`, kind `MEASURED`, **no `evidenceClass` key** (never `LOCAL_VERIFIED`), stamped by `stampRecord(body, scratch)` exported from `scripts/separation/ah-c2-record-provenance.mjs` (no CLI exists: a one-off `node -e` import from the scratch directory, not a new repo file), fresh empty scratch PostgreSQL per run built by `migrate deploy` from checkouts at the candidate SHAs, at least 3 runs on each of the 4 databases (`kiorly_clinic`, `kiorly_marketplace`, `kiorly_provider`, `platform`), `skipped 0`, `shaSet` for clinic, marketplace, provider-services equal to the candidate heads, no restored dump, no TEST or LIVE contact. A FIXTURE_TESTED item may only supplement and must also be LOCAL.
- **Run (tools named in `C7_INSTALL_UPGRADE_DRIFT_PLAN_2026-12-28.md` section 3):** Clinic `DATABASE_URL=<EMPTY local scratch db> node scripts/separation/clinic-migrate-diff-gate.mjs --deploy`; Provider `scripts/migrate-diff-gate.mjs` (provider-services repo); Marketplace and kernel: in a kiorly-marketplace worktree at the candidate SHA, `cd apps/api && node scripts/data-split-baseline.mjs scratch marketplace` then `node scripts/data-split-baseline.mjs scratch platform` (platform is the kernel database; no env var; own scratch postgres:16 container, needs docker; exit 0 and `scratch: ALL CHECKS PASSED` required; it prints text only and emits no metric names, so the C7 record fields are assembled by hand, and `services_booted` and `upgrade_paths_checked` stay a coordinator definition (D-b), UNVERIFIED; never `generate`, `checks` or `--seed-allowlist`).
- **Prereqs:** H0 SHAs; checkouts of the three repos at those SHAs; docker with PostgreSQL 16; disk floor and load gate; coordinator ANSWER for D-b (open definition (b)) written after H0 is allowed. UNVERIFIED: a collector for `documented_exception_statements`, `documented_drop_tables`, `services_booted`, `upgrade_paths_checked` exists (H0 plan section 5; the record is assembled by hand otherwise). UNKNOWN: which "upgrade path" satisfies `upgrade_paths_checked >= 1` given D-b forbids a restored dump (read `AHC2_OPEN_DEFINITIONS_PROPOSAL_2026-12-31.md` D-b).
- **Who:** AGENT (measurement by the Q-137 owner family; record written by a claude sub-agent; verifiers per F-2 from other sessions). No founder step; Q-495 (Marketplace and kernel expiry hardening) is open and not claimed.
- **Label:** MEASURED LOCAL, tool-written provenance (an integrity digest, not a signature). NOT_RUN.
- **First command (Clinic leg):** `DATABASE_URL=postgresql://<scratch loopback> node scripts/separation/clinic-migrate-diff-gate.mjs --deploy` in a worktree at the Clinic candidate SHA; Marketplace and kernel legs: the two `scratch` commands in the Run line above; Provider: `migrate-diff-gate.mjs` in provider-services.
- **Failure:** any undocumented statement, a count other than 79 or 32, a non-empty scratch database, a restored dump, or a failed boot: record the refusal, do not register, never edit the exceptions file (a lower count is a reviewed manifest change before H0, any widening is class G). Not retried with changed inputs.

### C8 Reconciliation (risk 3, TEST)

- **Proves:** `databases_checked == 3`, `bad_tables == 0` (derived; no tool emits them).
- **Run (`C8_WINDOW_RUNBOOK_2026-12-28.md` section 4, repo provider-services):** `SYNC_SOURCE_URL=<platform> SYNC_TARGET_URL=<kiorly_provider> node scripts/provider-group-sync.mjs verify --map $M --group PROVIDER --kernel --mode equal` and `orphans` per database, plus the `--mode covered` verifies into `platform` (lines 78 to 86 of the runbook).
- **Prereqs:** B3 done, writers frozen; read-only URLs only through the host session; provider-services repo checkout at the candidate SHA.
- **Who:** coordinator window; kimi and deepseek read. **Label:** `TEST_VERIFIED`. NOT_RUN. **First command:** none on TEST.
- **Failure:** any `bad[]` entry or orphan: record, stop; no repair inside the window.

### C9 Payment ledger integrity (risk 4, TEST or TEST_SNAPSHOT; class required)

- **Proves:** `sum_diffs == 0`, `duplicate_idempotency_keys == 0`, `double_entry_diff == 0`. The record needs an `evidenceClass` that is criterion evidence: `TEST_SNAPSHOT_VERIFIED` (source TEST, execution `LOCAL_LOOPBACK`, snapshot id and sha256, schema and migration versions per database); LOCAL_VERIFIED or scratch is refused; runtime items still need TEST.
- **Run (`AH_C9_C10_BEFORE_SNAPSHOT_RUNBOOK_2026-12-28.md` section 5):** offline gate `node --test scripts/separation/payment-ledger-baseline.test.mjs scripts/separation/payment-ledger-db-fixture.test.mjs scripts/separation/payment-ledger-evidence.test.mjs ...`; BEFORE `node scripts/separation/payment-ledger-baseline.mjs snapshot --url-env BASELINE_URL --out <OUT>/ledger-before.json` on a loopback restore; AFTER the same after B3; `... compare ledger-before.json ledger-after.json` (exit 0 equal); then `node scripts/separation/payment-ledger-evidence.mjs convert --before ... --after ... --test-restore --window-ref <grant file name> --sha clinic=<40hex> --sha marketplace=<40hex> --sha provider-services=<40hex> --out <record.json>` and `check`.
- **Prereqs:** H0 SHAs; the Q-381 read-window grant (coordinator mailbox file, written after H0, naming H0, the four SHAs, the snapshot key `dumps/test/platform/2026-12-28.sql.gz` and sha256 `ed5cb945...`, read-only scope); the Q-382 loopback restore; Q-384 BEFORE is BLOCKED on the founder's private 0600 tenant scope file (Q-385; the founder only says it exists); the AFTER half needs B3 (SSO-1); whether a 28 Dec snapshot may be the BEFORE input for the H0 candidate is the equivalence rule in `AH_C9_C10_CANDIDATE_HEAD_SET_2026-12-28.md` section 6 (UNKNOWN outcome); Marketplace driver pin drift (runbook section 3) means Path B (Clinic tools directly) is used.
- **Who:** BEFORE and compare AGENT (kimi) once the scope file and grant exist; AFTER copy needs a coordinator window (TEST read of a post-B3 dump); scope file founder.
- **Label:** `TEST_SNAPSHOT_VERIFIED` ceiling for the loopback half. NOT_RUN (the Q-382 record is source identity, not a measurement).
- **First command after H0:** `node --test scripts/separation/payment-ledger-baseline.test.mjs scripts/separation/payment-ledger-evidence.test.mjs` then `node scripts/separation/payment-ledger-baseline.mjs selftest` in the H0 worktree (offline, exit 0). The BEFORE snapshot waits for the scope file and the grant.
- **Failure:** `compare` not equal, a refusal from the converter (scratch input, wrong class), or a moved head after BEFORE: the BEFORE is discarded under the head-set rule and retaken; never relabel the class.

### C10 Identity and consent integrity (risk 4, TEST or TEST_SNAPSHOT; class required)

- **Proves:** `tenant_hash_diffs == 0`, `rows_lost == 0`, `rows_duplicated == 0`, `replica_diffs == 0`.
- **Run (same runbook section 5.2):** `node scripts/separation/identity-consent-db-snapshot.mjs snapshot --url-env BASELINE_URL --label before --out <OUT>/identity-before.json`, the `after` twin, `node scripts/separation/identity-consent-reconcile.mjs compare ...`, then `node scripts/separation/identity-consent-evidence.mjs convert --before ... --after ... --evidence-class TEST_SNAPSHOT_VERIFIED --source-environment TEST --execution-environment LOCAL_LOOPBACK --snapshot-id <key> --snapshot-sha256 <sha256> --window-ref <grant file> --sha clinic=... --sha marketplace=... --sha provider-services=... --out <record.json>`.
- **Prereqs:** as C9 (same scope file, same grant); backend-components 271 is merged but the clinical-safety, security and privacy specialist-review record is UNVERIFIED (Q-781); 272 open.
- **Who, label, first command, failure:** as C9, with the offline gate `node --test scripts/separation/identity-consent-reconcile.test.mjs scripts/separation/identity-consent-db-snapshot.test.mjs scripts/separation/identity-consent-evidence.test.mjs`. Manifest `planState NO_EVIDENCE` and its "harness not built" text are stale against the scripts on main (CODE-READ), and that text is a `blocker` (F-1).

### C11 Independent deployment (risk 3, TEST, repos marketplace, provider-services)

- **Proves:** `other_service_non200_samples == 0`, `provider_outage_seconds_max <= 10`, on the candidate heads (D-d: "current" = `candidate.repos.<repo>.sha` and still the remote main; numbers on Provider `5ddaa42d` or `c1063c65` are not evidence). Kinds MEASURED or DEPLOYED.
- **Run:** two-direction TEST releases of the candidate images with hashed probe logs; Q-019 `view=host` reading first. Commands UNKNOWN (read `C11_INDEPENDENT_DEPLOY_PLAN_2026-12-28.md` sections 2, 4 and 5 and `C11_TEST_HOST_MEMORY_Q019_2026-12-28.md`; no emitter on main).
- **Prereqs:** B3 dormant container and B4 revoke test; Q-019 decided (host memory below the 1024 MiB floor at last reading, stale; a larger host is founder spend of about USD 30 per month); no restarts under load.
- **Who:** coordinator window with a human-started host-role session; probes by kimi or deepseek. **Label:** target `TEST_RUNTIME_VERIFIED`. NOT_RUN. **First command:** none on TEST.
- **Failure:** any non-200 sample or an outage above 10 s: record and stop; a release that fails mid-way is rolled back per the release runbook and the sample set is discarded, not averaged.

### C12 Marketplace-disabled Business E2E (risk 3, TEST, repos clinic, marketplace; founder session)

- **Proves:** `steps_pass == 20`, `steps_non_pass == 0`, `marketplace_requests == 0` from one `test-window.sh run` evidence JSON (Demo 14 of 20 and the Demo environment are not TEST).
- **Run:** `scripts/business-only/journey/test-window.sh preflight --execute --run-id R` then `... run --execute --run-id R --lock-file M` (evidence under `$FI_EVIDENCE_DIR/<run id>/evidence-<run>-<UTC>.json`); S04 reviewer helper `scripts/business-only/s04-reviewer/founder-s04-reviewer.sh`; S10 `scripts/separation/provider-edge-plan-check.mjs`, `provider-edge-apply.sh`, `s10-post-apply-check.mjs`; S11 N0 through `scripts/business-only/journey/aws-test-journey.sh`; W104-DSITE gate record F-a then revoke F-b through `https://admin.test.kiorly.com/flags` (step-up MFA, no AWS). Order rule: revoke only after the full run.
- **Prereqs (`SSO1_ADM2_READINESS_MATRIX_2026-12-31.md`):** SSO-1 and ADM-2 both NOT READY (11 and 15 rows); B4 (Marketplace role revoked); Clinic 1062 and Q-881 plan 1082 landed, designated TEST recorded (REG-AHC2-DESIGNATED-TEST-ENV); WS 660 route; G5 Option Q principal, J2' wiring and the Q-815 residual B3 code defect (cuid versus UUID) fixed in code, which after H0 is a Clinic code change and forces a new freeze unless it lands before H0 (ANALYSIS).
- **Who:** FOUNDER-ONLY core (S04 MFA, S10 apply and secret, S11 flag lift, F-a, F-b); agents prepare and read back. **Label:** target `TEST_RUNTIME_VERIFIED`. NOT_RUN. No emitter converts the journey JSON to `ah-c2-evidence-record/1` (the matrix names the gap: Q-799, `E2Ea`); mapping UNKNOWN.
- **First command after H0:** none on TEST. Offline: `node scripts/separation/ah-c2-verify.mjs --self-test | tail -1` (expect `1 of 1 positive green, 8 of 8 negative red`).
- **Failure:** any non-PASS step: the run is not retried automatically; rollback of the run and revoke are coordinator and founder steps; a failed S04 or S11 stops the sitting.

### C13 Backup, restore, rollback (risk 3, TEST)

- **Proves:** `databases_equal == 3`, `restore_rto_seconds <= 300` per TEST database, from restore start to the exit of `restore-verify.mjs` (ruling R2).
- **Run (`C13_WINDOW_RUNBOOK_2026-12-28.md`):** list and hash the newest `daily-uploaded` dump per database on the TEST host; per database `docker run -d --rm --name c13-scratch-<db> ... postgres:<major>`, restore, `node scripts/separation/restore-verify.mjs --dump <dump> --container c13-scratch-<db> --db restored` (7 PASS lines), rollback rehearsal; after the window `node scripts/separation/c13-heads.mjs --spec clinic=<dir>:<ref> --spec marketplace=<dir>:<ref> --spec provider-services=<dir>:<ref> --out heads.json`, `node scripts/separation/restore-gate.mjs eval results.json`, then `node scripts/separation/restore-evidence.mjs --results results.json --heads heads.json --out _docs/separation/evidence/c13.json`.
- **Prereqs:** clean checkout at the candidate head on the TEST host; coordinator written grant; first uploaded `kiorly_provider` dump not yet restored; `kiorly_marketplace` needs B2 (its first scheduled dump is the counted one, never an on-demand dump); Marketplace rollback rehearsal needs B3.
- **Who:** coordinator window with host access; heads file and evidence conversion AGENT (offline). **Label:** `TEST_VERIFIED`. NOT_RUN.
- **First command after H0 (offline, agent):** `node scripts/separation/c13-heads.mjs --spec clinic=<dir>:<H0> --spec marketplace=<dir>:<MP> --spec provider-services=<dir>:<PS> --out <scratch>/heads.json`, preceded by `node --test scripts/separation/restore-verify.test.mjs scripts/separation/restore-gate.test.mjs scripts/separation/restore-evidence.test.mjs scripts/separation/c13-heads.test.mjs`.
- **Failure:** `restore-verify` exit 1 or 2, `rtoSeconds` above 300, `lost` or `duplicated` above 0: mark that database `FAIL`, record the failing lines, do not retry with different data; an empty listing is `NOT_RUN: no daily dump`.

### C14 CI without unjustified bypasses (risk 3, LOCAL or CI, four repos)

- **Proves:** `required_checks_failing == 0`, `undeclared_exclusions == 0`, `new_direct_code_pushes == 0`, `negative_controls_not_red == 0`.
- **Run:** R4 ANNOUNCE mailbox (`<UTC>-claude-coordinator-to-all-ORDER-c14-sweep-hold-start.md`, window id `c14-<UTC stamp>`, the four S0 SHAs), `heads.json` equal to S0, four `workflow_dispatch` runs of `c14-negative-control.yml` (negative red, plus a recorded positive control), then `node scripts/separation/ci-gate-inventory.mjs --collect --declared _docs/separation/ah-c2-c14-declared.json --heads heads.json --starts starts.json [--now ISO] --out <scratch>/c14-full.json`, a `heads.json` re-check, RELEASE mailbox. `--collect` ran live once on 31 Dec (dress rehearsal): 216 counted `gh` calls, 12 to 18 minutes under load, exit 1 with measured `1,0,1913,4` (a measurement of today's declared file, not a tool failure); `gh api rate_limit` core remaining at least 600 first. Current command after Clinic PR 1101 and its hardening follow-up: `node scripts/separation/ci-gate-inventory.mjs --collect --declared <declared.json> --heads heads.json --starts starts.json --git-dirs gitdirs.json --require-local --allow-docs-only-descendant --max-requests 600 --out <scratch>/c14-full.json --registrable-out <scratch>/c14-record.json`. `--allow-docs-only-descendant` is part of the command: Clinic `main` always moves after H0 (docs pushes), and without it the first run exits 3 at once (`candidate head ... is not the current main head`; the message now names the flag). The freshness bound is read after the collection, so a 12 minute run is no longer discarded as `collectedAtUtc is in the future` (an explicit `--now` is still applied as given). Write `--out` and `--registrable-out` to a scratch path first, never straight into `_docs/separation/evidence/`. `--registrable-out` is the record the schema accepts: the same evidence without the collector-only keys `inputs` and `findings` (code, never a hand edit); keep the full `--out` file as the audit copy. `ah-c2-evidence-record.mjs check` is run on the `--registrable-out` file only; with non-zero metrics it refuses it with `actual differs from expected`, which is the real result, not a format defect. `--git-dirs` maps a repo key to a full (not shallow) local clone whose `origin` url is that repo, with no `info/grafts` and no `refs/replace/*` (else exit 3); it answers the no-PR commit paths from local git, so the old `GET budget 60` no longer applies and `--max-requests N` counts `gh` invocations (not HTTP requests), refuses to start below N core calls left, and stops with exit 2 and no evidence when call N+1 would be needed (also inside the negative-control reader). stderr prints per repo how many commits local git answered vs the REST fallback; a mapped repo with fallbacks is warned about and `--require-local` turns it into exit 2. Exit 2 = bad input or could not check (budget, rate limit, fallback under `--require-local`, collect flags given with `--input`); exit 3 = incomplete data; neither writes evidence. A commit of 300 or more files is complete locally but exit 3 on the REST path.
- **Prereqs (R4 and R5):** frozen heads equal S0; Q-476 chain merged (the file is on main); R3 declared file merged (on `main`: each declared `requiredChecks`, `checkAppId 15368` and exclusion is ACCEPTED; control workflows `c14-negative-control.yml` exist on all four mains, `workflow_dispatch` only, `contents: read`; read 31 Dec); control workflows merged in all four repos (CODE-READ per declared file; re-read); `ip-exposure` green at the candidate (F-5); the three windows that merge code finished (none after H0); `starts.json` derived per `C14_NEGATIVE_CONTROL_PREP_Q439_2026-12-28.md`; after-the-fact review records for PR 733 and W599 counted under `acceptedDirectPushes`. Measured on 31 Dec and NOT solved by this file (rulings, OPEN): `new_direct_code_pushes` 1913 (the docs rule counts `_docs/agent-queue/*`, `_docs/separation/*`, `_docs/governance/*` direct pushes as code) and Clinic has no `ci-required` check on any main head, so `required_checks_failing` is 1 for Clinic.
- **Tests before the collect:** `node --test scripts/separation/ci-gate-inventory.test.mjs scripts/separation/ci-gate-inventory-e1e3.test.mjs scripts/separation/ah-c2-evidence-record.test.mjs`. `ah-c2-evidence-record.test.mjs` now normalises the manifest to the pre-registration shape (candidate shas unset, no evidence refs), so it stays green after the H0 registration commit (before the A10 fix it failed 6 tests then).
- **Who:** AGENT class: the coordinator executes under R5 (V22.5-D8, class C); the dispatch author is not a verifier; an MFA or protected-setting step, if one appears (F3), is a founder action.
- **Label:** MEASURED, only `--collect` output is LOCAL and usable. NOT_RUN. R4/R5 wording "last before C15" is ruling text; whether it binds when C4 and C7 are ready earlier is a coordinator call (UNKNOWN, read `COORDINATOR_RULINGS_BATCH_2026-12-28.md` R4 and the next-action map section 5 step 10). The hold forbids all pushes to the four mains, so C4 and C7 registration commits are pushed before ANNOUNCE or after RELEASE.
- **First command after H0:** `gh api rate_limit --jq .resources.core.remaining` (must be at least 600, the `--max-requests` value), then the ANNOUNCE.
- **Failure (R4 rule 8):** a moved head, a push by anyone during the hold, a control run on another SHA, a green control, or the 90 minute cap: that repo's evidence is discarded, the cause is recorded, pin refs `c14-nc/<repo>-<sha12>` are deleted, RELEASE says `ABORTED`. At most 3 attempts in 24 hours; a fourth needs a written root cause. Never automatic.

### C15 Independent verification (risk 4, LOCAL or CI, repo clinic; never MET)

- **Proves:** `self_test_positive_green == 1`, `self_test_negative_red == 8`, `independent_run_diff_bytes == 0`, and C1 to C14 all MET. Best verifier result is `ELIGIBLE_FOR_FOUNDER_SIGNATURE`.
- **Run:** `node scripts/separation/ah-c2-verify.mjs --self-test` (T15a) and an independent two-family run of the same inputs, byte-equal (T15d); closure run `ah-c2-closure-run.mjs`.
- **Who:** the runs are AGENT (two reviewers of two families, per F-2: `minForeignFamily 2`); the **signature is FOUNDER-ONLY (SIG-3), outside the tool**, requested only after the evaluator prints `ELIGIBLE_FOR_FOUNDER_SIGNATURE`. Do not request C15 earlier.
- **Label:** FIXTURE_TESTED plus MEASURED. NOT_RUN. **First command:** the self-test above.
- **Failure:** any of C1 to C14 not MET: `CRITERIA_1_14_NOT_ALL_MET`, no request to the founder.
- **N7 prerequisite (mandatory line, SEP-N7-H0 Option 2):** N7 (old login role retirement) is a MANDATORY C15 final-closure prerequisite (founder decision SEP-N7-H0 Option 2, 31 Dec 2026: no longer an H0 or C02 blocker; not an exemption, waiver or optional follow-up). The evaluator enforces it (`c15Prerequisites` id `N7`): without a valid, head-bound, independently verified N7 record C15 prints `BLOCKED` with `N7_PREREQUISITE_UNMET` and the verdict is never `ELIGIBLE_FOR_FOUNDER_SIGNATURE`.
  Before revoking the legacy role: verify remaining dependencies, prepare rollback, confirm each service works through its own independent credentials. Before the C15 signature is requested: (1) execute the authorized N7 revocation; (2) verify the legacy role can no longer authenticate; (3) verify independent services remain operational; (4) verify no unauthorized cross-database access remains; (5) record runtime evidence and independent verification (record kind `TEST_RUNTIME_VERIFIED`, fields `checks.*` all `true`, `executedBy` and a different-family `verifiedBy`, review record `N7` APPROVE at the candidate heads); C02 must itself be MET on its own credential-isolation evidence.
  Failure: `N7_PREREQUISITE_UNMET`, no request to the founder; `SEPARATION_CLOSED` stays blocked.

## 3. Dependency graph (ANALYSIS from section 2)

```
pre-H0:  PR set landed/deferred -> register PR -> manifest PR (F-1 blockers, F-2 verifiers) -> P9 waiver -> reviewers named
H0:      gate -> heads(F1,F2) -> c4 -> F6 (row 4 verifier) -> commit(F7) -> verify              [C4]
                         |
                         +--> C7 LOCAL (3 runs x 4 DB, needs only SHAs)             [parallel with C4 tail]
                         +--> C2(b) offline audit, C13 heads file, C9/C10 offline gates   [parallel, not registrable alone]
                         +--> Q-381 grant (mailbox) -> C9/C10 BEFORE (needs founder scope file)
                         +--> C14 slot (R4 hold, serial: no other main push inside it)
founder: SSO-1 (CP-23 2,3; Q-019 host; F-c; G-2) --> coordinator GRANT --> B1 --> B2 --> B3 --> B4
         B1: C2 roles                B2: C6, C3 (skipped_table_absent 0), first C13 dump
         B3: C1, C11, C8 (frozen writers), C9/C10 AFTER
         B4: C5 (P5a window), C8, C3 re-read, C11 revoke, Marketplace role revoked
         C13 for platform and kiorly_provider needs only a host session + uploaded dumps (not B1..B3)
founder: ADM-2 (F-a) --> E2E (20 steps) --> F-b                                     [C12, after B4]
all 14 MET --> C15 self-test + two-family run --> ELIGIBLE_FOR_FOUNDER_SIGNATURE --> SIG-3
```

Parallel set (no shared lock): C4 tail, C7, C2(b), C13 heads, C9/C10 offline gates. Serial: B1 to B4; C14 vs any push; C12 after B4; C15 last. Longest chain (sets the date): SSO-1 -> B1 -> B2 -> B3 -> B4 -> C12 -> C15.

## 4. Ordered schedule, first two hours after H0 (T = the minute `heads` prints FROZEN_AT)

Agent time shown in minutes of work, not waits. Anything that waits on a person is marked. No lane waits on a clock.

| T+ | Lane | Action | Who | Command or file | Output |
|---|---|---|---|---|---|
| 0:00 | A | Read the four heads in one loop, write `freeze.env` | coordinator | `bash h0-exec.sh heads` | four SHAs |
| 0:02 | A | F2 ANSWER (record of the H0 plan section 4), push, notify; announce no code merge | coordinator | `scripts/mailbox-notify.sh <file>` | hold in force |
| 0:03 | A | C4 recompute and evidence file, `check`, dry-run register | coordinator | `bash h0-exec.sh c4` | `c4-...h0.json` (about 5 min ESTIMATE) |
| 0:03 | B | Create scratch worktrees at MP, PS, H0 (plus BC and WS for C2(b)); disk and load check | agent (C7 owner) | `git worktree add --detach` under `_worktrees/` | checkouts |
| 0:03 | C | Offline gates: C9, C10, C13 test sets, `ah-c2-verify.mjs --self-test` | agent (kimi) | commands in sections C9, C10, C13 | green or STOP |
| 0:05 | A | Ask the row 4 verifier for F6 (C4 independent recompute, ANSWER bound to H0) | coordinator | mailbox | wait on the verifier |
| 0:05 | B | C7 legs: Clinic, Provider, Marketplace, kernel, 3 runs each, fresh scratch each | agent | section C7 | measurements (duration UNKNOWN) |
| 0:05 | D | C2(b) audit and negative control at frozen SHAs | agent | `foreign-secret-audit.mjs` | report, not registrable alone |
| 0:10 | E | Write the Q-381 read-window grant (mailbox, read-only scope) | coordinator | mailbox file name = `--window-ref` | grant |
| 0:10 | E | Check whether the founder scope file exists (founder says only "exists") | coordinator asks once | none | unblocks C9/C10 BEFORE |
| 0:20 | A | After the F6 ANSWER is on `origin/main`: registration commit | coordinator | `PUSH=1 bash h0-exec.sh commit` | one commit (manifest M, evidence A) |
| 0:25 | A | Chain, reviews, closure run, verifier at one `--now` | coordinator | `bash h0-exec.sh verify` | C04 line; others NOT_RUN |
| 0:30 | A | F12 ANSWER with the outputs, ledger and queue update | coordinator | mailbox | state recorded |
| 0:30 | F | Post the SSO-1 readiness delta to the coordinator: the rows still NOT READY | coordinator | `SSO1_ADM2_READINESS_MATRIX_2026-12-31.md` | the founder is asked only when READY |
| 0:40 | B | C7 record assembled, stamped, `check`, dry-run register | claude sub-agent | section C7 | `c7-...json` |
| 0:50 | B | Two C7 verifier ANSWERs at each of the three repo heads (F-2 sessions) | named reviewers | mailbox | 4 to 6 records |
| 1:00 | B | C7 registration commit and verify | coordinator | section 1 loop | C07 line |
| 1:05 | G | If F-4 and F-5 hold: C14 R4 ANNOUNCE, `heads.json` = S0, four dispatches, `--collect`, RELEASE (plan 20 minutes for the collect, which took 12 to 18 minutes on 31 Dec, plus four dispatch runs of about 5 minutes; the R4 hold target is 45 minutes) | coordinator | section C14 | `c14-...json` or ABORTED |
| 1:50 | A | C14 registration commit (after RELEASE) and verify | coordinator | section 1 loop | C14 line |
| 2:00 | H | Prepare B1 request: window GRANT text, host session need, install image owner | coordinator | `B1_B4_WINDOW_READINESS_2026-12-31.md` | ready to start the moment SSO-1 is READY |

Expected verifier state at T+2:00 if everything above holds: C4 and C7 MET, C14 MET or ABORTED, the rest NOT_RUN or BLOCKED (ANALYSIS, not a measurement). `metOf14` at most 3.

## 5. What stays founder-only (never an agent step)

| Item | Why | Rows it holds |
|---|---|---|
| C15 signature (SIG-3) | outside the tool, only after `ELIGIBLE_FOR_FOUNDER_SIGNATURE` | C15 |
| MFA steps S04 (synthetic applicant, Demo reviewer account), S10 (`kiorly.sites` apply and the `/kx/test/sites` secret value), S11 (TEST-only flag lift) | MFA and privileged console | C12 |
| W104-DSITE gate record (F-a) and revoke (F-b), step-up MFA at `admin.test.kiorly.com/flags` | ADM-2 sitting; the review binds to the frozen head, so it follows H0 | C12 |
| SSO-1 sitting: CP-23 step 2 prefix check, step 3 agent-roles apply (and Q-732 revoke), G-2 Option B permission set, Q-019 `view=host` host-role session, F-c host shell, Q-616 KMS state and plan encryption migration run, G5 Option Q principal creation | AWS SSO, privileged apply | C1, C2, C3, C5, C6, C8, C9 and C10 (AFTER), C11, C12, C13 |
| ADM-2 sitting (control-plane super admin) | step-up MFA | C12 |
| C9/C10 private 0600 tenant scope file (says only that it exists) | founder-owned input | C9, C10 |
| C07 widening beyond 79 and 32, or any DROP TABLE; P5b drops (Marketplace 581, backend-components 177); N7 old-login retirement (a C15 prerequisite, not an H0 blocker); MFA-gated or LAUNCH_LOCKED flags (backend-components 141); a larger TEST host (about USD 30 per month) | class G or D | C7, C5 tail, C2 tail, C11 |
| Any MFA or protected-setting step that appears during C14 (F3) | token owner | C14 |

Coordinator-only, not founder: H0 registration and freeze record, window GRANTs, the Q-381 read grant, rulings (D-b, D-d, P9 waiver), merge or defer of open PRs, C14 dispatch under R5, naming reviewers and sessions. Reviewer records come from other agents, never the evidence author.

## 6. UNKNOWN list (file to read)

| # | UNKNOWN | File to read |
|---|---|---|
| U1 | Whether the pre-H0 manifest PR will clear `blocker` and name `verifiers` for the other rows (F-1, F-2) | `C4_PRE_H0_MANIFEST_AND_REGENERATE_PREP_2026-12-31.md`, `ah-c2-manifest.json` |
| U2 | Exact SSM invocation wrapper (arguments, parameters) | `C1_WINDOW_RUNBOOK_2026-12-28.md` section 4, `B1_B4_WINDOW_READINESS_2026-12-31.md` |
| U3 | Platform rolecheck and platform ledger SSM documents | `C2_WINDOW_RUNBOOK_2026-12-28.md` F-NOCHK, `C6_LEDGER_READ_PLAN_AND_SCRATCH_2026-12-29.md` |
| U4 | C7: commands for the Marketplace and kernel legs, boot method for `services_booted`, which upgrade path counts without a restored dump, duration | `C7_INSTALL_UPGRADE_DRIFT_PLAN_2026-12-28.md`, `AHC2_OPEN_DEFINITIONS_PROPOSAL_2026-12-31.md` D-b |
| U5 | C11 release and probe commands, emitter | `C11_INDEPENDENT_DEPLOY_PLAN_2026-12-28.md` |
| U6 | C12 journey-JSON to `ah-c2-evidence-record/1` mapping | `C12_DEMO_14_TO_20_RUN_SHEET_Q427_2026-12-28.md`, Q-799 mailbox |
| U7 | RESOLVED: C2 audit workspace root = `mshall/kiorly-workspace` at `WS` from `freeze.env` (recorded, not frozen). Workspace 650 state still moves | `LANDING_ORDER_2026-12-31.md` |
| U8 | Whether a 28 Dec snapshot may be the BEFORE input for the H0 candidate | `AH_C9_C10_CANDIDATE_HEAD_SET_2026-12-28.md` section 6 |
| U9 | Whether R3 declared file is "merged" in the R4 sense (it carries PROPOSAL text) and whether "last before C15" binds | `COORDINATOR_RULINGS_BATCH_2026-12-28.md` R3, R4, R5 |
| U10 | Whether `register --write` is the intended path for post-H0 records | `ah-c2-evidence-record.mjs` header, `C1_WINDOW_RUNBOOK` section 1 |
| U11 | Duration of each TEST window | `CLOSURE_WINDOWS_SEQUENCE_2026-12-28.md`; only ESTIMATEs exist |

## 7. Not claimed

No test was run, no criterion is MET, no founder session is READY, no AWS call or credential use occurred. Implementation = docs BUILT; TEST = NOT_RUN; LIVE = NOT_TOUCHED; activation = NOT_ACTIVE. SHAs and PR states are readings that move; re-read at H0.

[creative-tools] n/a
