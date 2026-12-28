# Q-378: C13 Marketplace restore-lane drill document — design proposal (28 Dec 2026)

Status: **DESIGN PROPOSAL, DOCS ONLY, INERT — NOT APPLIED.** This PR adds this note, one mailbox REQUEST and the Q-378 claim row; it adds no Terraform, script, IAM resource or SSM document. The author made no TEST, LIVE, AWS, SSM or database call. **C13 stays NOT_RUN / NOT MET.** Labels: **PROPOSAL, CODE-READ, UNVERIFIED**. Base: Clinic `origin/main` `131a9e2d8707453168dbf9e85d51fb0f5a4756b2` (read 2026-12-28). Short path prefix `AR/` = `infra/tofu/live/staging/frankfurt/agent-roles/`.

## 1. Queue row and ask

Queue row Q-378 (read in full from `_docs/agent-queue/WORK_QUEUE.md` on `origin/main`):

> `[repo kiorly-clinic, risk 2, C13, Marketplace restore lane] Additive Marketplace drill document: the existing drill allowlist is kiorly_provider|platform only (providersplit-drill.tf), so propose a Marketplace-named document; role prefix needs coordinator review. Review only, no apply`

Done criterion from the coordinator ORDER (`_docs/agent-mailbox/20261228T1131Z-claude-coordinator-to-deepseek-ORDER-wave-21-6-tasks.md`, item 4): **a proposal with the exact document name, the role prefix flagged for coordinator review, no apply.**

**Repo discrepancy, flagged for ruling D-1.** The queue row tag is `[repo kiorly-clinic]`; the ORDER item 4 text says `kiorly-workspace infra docs`. CODE-READ: `providersplit-drill.tf`, `providersplit-drill-restore.sh`, every `marketplacesplit-*.tf` / `.sh` document and the `agent-roles` stack are in `mshall/kiorly-clinic` at `infra/tofu/live/staging/frankfurt/agent-roles/`; a filename search of the local `kiorly-workspace` worktrees found none of them. This proposal therefore follows the queue row tag and lives in Clinic. The coordinator is asked to confirm (D-1).

## 2. What exists today (CODE-READ)

### 2.1 The existing W565 restore drill (Provider/Platform only)

| Element | Evidence | State |
|---|---|---|
| SSM document | `AR/providersplit-drill.tf:18-44`, name `kiorly-test-provider-split-restore-drill` (`:19`), type `Command`, JSON, tag `Purpose = "T-11"`, `timeoutSeconds = "1800"` | CODE-READ, merged, applied earlier for W565 |
| Parameters | `source` allowedPattern `^(kiorly_provider\|platform)$` default `kiorly_provider` (`:27`); `upload` `^(yes\|no)$` default `yes` (`:28`); no free-text parameter | CODE-READ |
| Script pin | `providersplit-drill-restore.sh` sha256 `7b0459d8...` pinned in `lifecycle.precondition` (`:37-41`); a changed script fails the plan check | CODE-READ |
| Script source allowlist | `AR/providersplit-drill-restore.sh:10`: `case "$SRC" in kiorly_provider\|platform) ;; *) echo "refused: unknown source"; exit 2;; esac` | CODE-READ |
| Guards | TEST host and host-mode DB (`:12-13`); non-blocking host deploy lock `/var/lock/kx-deploy.lock` (`:14-15`, exit 75); fixed postgres container and fixed scratch `kx_w565_restore_scratch` (`:16`); staging dir `${KX_STAGING:-/srv/kx/backup-staging}` (`:17`); at least 3 GiB free (`:20`) | CODE-READ |
| Drill action | read-only `pg_dump -U postgres -Fc -Z 6 "$SRC"` (`:42`); optional upload to `dumps/test/_cutover-snapshots/<source>/drill-<ts>.dump` via `kx_obj_put` (`:48-52`); restore into the scratch database only (`:59-60`); per-table count and md5 of sorted row texts (`:25-30`), ledger and column-catalog comparison (`:31-32`); prints counts/hashes/seconds, PASS/FAIL rows and exit codes 0/2/3/4/6/7/75 (`:98-100`); removes the local dump and drops only the fixed scratch on EXIT (`:21`) | CODE-READ; measured for `kiorly_provider` and `platform` on 26 Dec (W565, MEASURED) |
| Second document in the same file | `kiorly-test-provider-split-services-state` (`:45-68`) — container state/outage probe, not a drill | out of scope here |

### 2.2 The T-11 role and the open prefix question

- `AR/main.tf:87-94`: role `psplit` = `kiorly-test-provider-split`, purpose `T-11`, session `kx-psplit-*`, boundary `d-w547-psplit-boundary.json`, policy `d-w547-psplit-permissions.json` (both private, loaded from `var.policy_dir`).
- `AR/main.tf:10` and the role description `AR/main.tf:90` say: run **ONLY the `kiorly-test-provider-split-*` SSM documents**. The actual private policy JSON is not in the repository, so its resource ARN pattern is **UNVERIFIED**.
- `_docs/separation/Q353_C1_C2_RUNBOOK_PATH_AUDIT_2026-12-28.md` G9 records the same fact: the in-repo T-11 role names only `kiorly-test-provider-split-*`; coverage of `kiorly-test-marketplace-split-*` (and `-platform-split-*`) by the private policy is UNVERIFIED.
- Marketplace documents already on main use the `kiorly-test-marketplace-split-*` prefix and the T-11 purpose tag, and their headers carry the same open point: `AR/marketplacesplit-roles.tf:3-4` (role split, rolecheck), `AR/marketplacesplit-b2.tf:4` (b2-install, b2-copy, b2-verify), `AR/marketplacesplit-switch.tf:2` (five switch documents), `AR/marketplacesplit-b1-rollback.tf:2` (b1-rollback). The B1 runbook precondition P1 (`_docs/separation/AH_C2_PHASE_B_B1_MARKETPLACE_DB_RUNBOOK_2026-12-28.md`) treats coverage as checked in the founder SSO window before any apply; if it is absent, that policy change is a separate founder-gated item.
- **Consequence:** a Marketplace-named document under the `kiorly-test-marketplace-split-*` prefix inherits this question. The coordinator review requested in Q-378 is section 4 below.

### 2.3 What else exists in the Marketplace restore lane (so the new document is not a duplicate)

| Path | What it does | Difference from the proposed drill | Evidence |
|---|---|---|---|
| B2 `kiorly-test-marketplace-split-b2-verify` `view=restore` | dumps `kiorly_marketplace` custom-format, restores into fixed `kx_b2_restore_scratch`, compares per-table **counts** against the live target, asserts 2 ledger rows, drops the scratch it created, writes marker `restore-verify.pass`; refuses if scratch exists | B2-window copy verification; no per-table content md5, no ledger md5, no catalog comparison, no timed RTO/loss-window, writes a switch marker | `AR/marketplacesplit-b2.tf:68-85`, `AR/marketplacesplit-b2-verify.sh:10-12,75-101`; runbook B2 section 4 |
| B3 `kiorly-test-marketplace-split-switch-snapshot` | pre-switch restore point (custom dump + sha) and verify | not a restore into a scratch database | `AR/marketplacesplit-switch.tf:2,22+` |
| C13 evidence lane | daily-uploaded plain SQL gzip `dumps/test/<db>/<YYYY-MM-DD>.sql.gz`, restored with `psql`, verified by `scripts/separation/restore-verify.mjs` with `dumpKind: "daily-uploaded"` | the gate counts **only** `daily-uploaded` dumps; an on-demand drill dump is explicitly excluded | `_docs/separation/AH_C2_C10_C13_C15_HARNESS_SPEC_2026-12-27.md` section 2.1 rows B4-B6; `_docs/separation/C13_C14_READINESS_2026-12-28.md` M3; `_docs/separation/C13_WINDOW_RUNBOOK_2026-12-28.md` section 2 |
| W565 drill | the existing V6 drill described in 2.1 | allowlist is `kiorly_provider\|platform` only; `kiorly_marketplace` is refused by both the SSM `allowedPattern` and the script case | `AR/providersplit-drill.tf:27`, `AR/providersplit-drill-restore.sh:10` |

**Timing state (CODE-READ, UNVERIFIED live):** `kiorly_marketplace` does not exist on TEST yet; B1 (database, roles), B2 (install, copy, verify) and B3 (switch) have not run (`_docs/separation/AH_C13_READINESS_AUDIT_2026-12-28.md` section 2 table; `_docs/separation/C13_C14_READINESS_2026-12-28.md` M2). B2 install also currently refuses until a reviewer sets the pin: `mp_b2_install_sha` is all zeros (`AR/marketplacesplit-b2.tf:17`), by design fail-closed. **No drill in this proposal can run today.**

## 3. Proposal: additive Marketplace-named drill document

### 3.1 Exact name and files (if the coordinator accepts D-2)

| Item | Proposal |
|---|---|
| SSM document name | **`kiorly-test-marketplace-split-restore-drill`** (the Marketplace mirror of `kiorly-test-provider-split-restore-drill`; same `kiorly-test-marketplace-split-*` family as the existing B1-B3 documents) |
| Terraform resource | new `aws_ssm_document.marketplace_split_restore_drill` in a **new** file `AR/marketplacesplit-drill.tf` (`name`, `document_type = "Command"`, `document_format = "JSON"`, `tags = { Purpose = "T-11" }`, `mainSteps` one `aws:runShellScript`, `timeoutSeconds = "1800"`) |
| Script | **new** `AR/marketplacesplit-drill-restore.sh`, sha256 pinned in a `lifecycle.precondition` of the new resource (the constant is filled from the reviewed script in the implementation PR) |
| Existing files | `AR/providersplit-drill.tf` and `AR/providersplit-drill-restore.sh` stay **byte-identical**; the W565 document is neither widened nor re-hashed. `AR/README.md` gains one T-11 additions line only if the name/prefix ruling keeps the T-11 family. |
| Static test (implementation PR) | new `scripts/separation/q378-marketplace-drill-docs.test.mjs`: static assertions on document name, single-value allowlist, sha pin, plus fixture runs of the rendered script with stub `docker` on `PATH` (no real docker, AWS, network or database) |

Design choice (additive, not widening): duplicating the small V6 logic in a new script is deliberate. Adding `kiorly_marketplace` to `providersplit-drill-restore.sh` would change the existing provider document's reviewed sha256 and allowlist (non-additive, re-review of the W565 drill). The cost is duplicated shell code; the static test is the drift guard (it must assert the new script still refuses `kiorly_provider` and `platform`).

### 3.2 Parameters (enumerated only, no free text)

| Parameter | Type | `allowedPattern` | Default | Behaviour |
|---|---|---|---|---|
| `source` | String | `^(kiorly_marketplace)$` | `kiorly_marketplace` | single-value enum; script: `case "$SRC" in kiorly_marketplace) ;; *) echo "refused: unknown source"; exit 2;; esac`. `kiorly_provider` and `platform` are refused (they keep using the W565 document). |
| `upload` | String | `^(yes\|no)$` | `yes` | `yes`: upload the custom-format drill dump under `dumps/test/_cutover-snapshots/kiorly_marketplace/drill-<ts>.dump` via `kx_obj_put`; `no`: keep the dump local to the TEST host only. |

No `ts`, database-name, query or command parameter; the timestamp is generated on the host in UTC; every other word is fixed in the script.

### 3.3 Proposed script behaviour (V6 semantics, one database)

1. Source `${KX_LIB:-/usr/local/lib/kx/kx-lib.sh}`; refuse (exit 2) unless `KX_ENV = test` and `KX_DB_MODE = host`, unknown `source`, or `upload` not `yes|no`.
2. **New fail-closed preconditions (beyond W565, proposed for review D-4):** refuse (exit 2) before dumping when the database `kiorly_marketplace` is absent from `pg_database`; when it has zero `public` base tables or zero rows (an empty B1-only database would otherwise satisfy every `0 = 0` equality row, as W565's checks would); or when `public._prisma_migrations` is absent/empty (after B2 install the ledger has 2 rows per `b2-verify`, `AR/marketplacesplit-b2-verify.sh:96`). A probe that cannot run is a refusal, never a pass.
3. Take the non-blocking host deploy lock (`${KX_LOCK:-/var/lock/kx-deploy.lock}`, `flock -n 9`, exit 75 if held) for the whole run, as W565 does; a drill therefore never interleaves with a deploy or another lock-taking document.
4. Staging dir `${KX_STAGING:-/srv/kx/backup-staging}`; refuse (exit 3) when less than 3 GiB is free; private temp directory like W565 (`AR/providersplit-drill-restore.sh:18-20`).
5. Read-only `docker exec <postgres container> pg_dump -U postgres -Fc -Z 6 kiorly_marketplace > "$f"` (W565 uses container `kx-test-postgres-1`, `:16`; the exact container constant is a CODE-READ copy to re-verify in the implementation PR). Record size, sha256, TOC entries; per-table count and md5 of sorted row texts at the cut and again after the dump; UTC cut time.
6. When `upload=yes`, `kx_obj_put "$f" "dumps/test/_cutover-snapshots/kiorly_marketplace/drill-$ts.dump" "$KX_BACKUP_BUCKET"`; record `upload=ok|FAILED`; when `upload=no`, `upload=skipped`.
7. Restore into the **one fixed scratch database** `kx_marketplace_drill_scratch` only, using the stricter B2 ownership contract (`AR/marketplacesplit-b2-verify.sh:10-11,75-101`, adopted after the Clinic PR 842 review): before creating anything, check whether the fixed name already exists; if it does, refuse with exit 7 and drop nothing; if the state probe fails, fail closed (exit 8). Create the scratch as a fresh database; set this run's ownership flag only after the create succeeds, and drop the fixed scratch on an exit path only when this run created it. A failed create issues zero `DROP DATABASE`. Then `pg_restore -U postgres -d kx_marketplace_drill_scratch --no-owner --no-acl --exit-on-error < "$f"`. It never writes to `kiorly_marketplace`, `platform`, `kiorly_provider` or any other database. (`kx_marketplace_drill_scratch` is a PROPOSAL, distinct from W565's `kx_w565_restore_scratch` and B2's `kx_b2_restore_scratch`; confirm in D-4.)
8. Compare restored copy against the source at the cut: per-table row count and md5 of sorted row texts for 100% of `public` base tables; migration ledger count/md5 (`_prisma_migrations`); column catalog md5. Record dump/upload/restore/verify seconds, RTO (restore + verify), the data-loss window (cut to simulated failure = restore start), and rows the source gained after the cut that are absent from the restored copy. Emit the same 10 PASS/FAIL/INCONCLUSIVE rows as W565: `dump_not_empty`, `upload_ok`, `source_stable_during_dump`, `tables_equal`, `rows_equal`, `content_hash_equal`, `ledger_equal`, `catalog_equal`, `scratch_dropped`, `source_database_still_present`.
9. Cleanup on every exit path: remove the local staging dump and temp dir; drop the fixed scratch database only when this run created it (never an existing scratch, never another name). Drop the scratch after verification and **before** any PASS: a failed drop is a FAIL (exit 9) with no PASS row. Verify scratch is gone before PASS; verify the source database is still present. **Writes no marker**: no `snapshot.ok`, no file under `/var/lib/kx-marketplace-switch/`, no env file, no container or configuration change.
10. Exit codes: 0 PASS, 2 refused (parameter/env/precondition), 3 disk, 4 empty dump, 6 FAIL, 7 scratch already exists (refuse, nothing dropped), 8 scratch/state probe failed (fail closed), 9 scratch drop failed (no PASS), 10 INCONCLUSIVE (live writes during the dump; rerun idle), 75 host lock held. W565's exit 7 meaning (INCONCLUSIVE) is intentionally not reused.
11. Output discipline: names, counts, hashes and seconds only — no row value, URL, password or secret. Public-safe for SSM output.

### 3.4 Illustrative Terraform shape (for review only — NOT added by this PR)

```hcl
locals {
  mp_drill_restore_script = file("${path.module}/marketplacesplit-drill-restore.sh")
  mp_drill_restore_sha    = "<sha256 of the reviewed marketplacesplit-drill-restore.sh, set in the implementation PR>"
}

resource "aws_ssm_document" "marketplace_split_restore_drill" {
  name            = "kiorly-test-marketplace-split-restore-drill"
  document_type   = "Command"
  document_format = "JSON"
  tags            = { Purpose = "T-11" }
  content = jsonencode({
    schemaVersion = "2.2"
    description   = "AH-C2 C13 TEST Marketplace restore drill: read-only pg_dump -Fc of kiorly_marketplace, optional upload under dumps/test/_cutover-snapshots/kiorly_marketplace/, restore into the fixed scratch database kx_marketplace_drill_scratch, per-table count and md5, ledger and catalog comparison, timed (RTO) with the loss window. On-demand drill only; writes no daily dump and no marker."
    parameters = {
      source = { type = "String", description = "kiorly_marketplace only", allowedPattern = "^(kiorly_marketplace)$", default = "kiorly_marketplace" }
      upload = { type = "String", description = "yes | no (upload the dump under dumps/test/_cutover-snapshots/kiorly_marketplace/)", allowedPattern = "^(yes|no)$", default = "yes" }
    }
    mainSteps = [{
      action = "aws:runShellScript"
      name   = "restoreDrillMarketplace"
      inputs = { timeoutSeconds = "1800", runCommand = split("\n", trimspace(local.mp_drill_restore_script)) }
    }]
  })

  lifecycle {
    precondition {
      condition     = sha256(local.mp_drill_restore_script) == local.mp_drill_restore_sha
      error_message = "marketplacesplit-drill-restore.sh does not match the reviewed sha256 (mp_drill_restore_sha)."
    }
  }
}
```

### 3.5 What this document is not (evidence discipline)

- **Not C13 evidence.** The proposed drill creates an **on-demand custom-format** dump (`dumps/test/_cutover-snapshots/kiorly_marketplace/drill-<ts>.dump`) and a scratch restore of it. C13 counts only `dumpKind: "daily-uploaded"` dumps from `kx-backup.sh` (`dumps/test/kiorly_marketplace/<YYYY-MM-DD>.sql.gz`) restored through the C13-2/C13-4 lane (`restore-verify.mjs`). The drill output must never be recorded in `results.json` or `evidence/c13.json` as `daily-uploaded`. It is a V6-style rehearsal/precheck for the Marketplace restore lane.
- **Not a duplicate of B2 `view=restore` or B3 switch-snapshot** (section 2.3): it is a separate document with its own fixed scratch name, and it adds content md5, ledger md5, catalog hash, RTO and the loss-window measurement that those views do not print.
- **Not a rollback rehearsal (C13-5)** and it injects no synthetic writes; it measures dump → restore → verify and the natural cut-to-failure gap only.
- **No apply, no deploy, no window by the author.** Nothing was run against TEST, LIVE, AWS or any database for this note.

## 4. Role prefix and access model — coordinator review requested

### 4.1 Facts (CODE-READ)

- T-11 role `kiorly-test-provider-split` lives at `AR/main.tf:87-94`; its in-repo description (`:90`) says **run ONLY the `kiorly-test-provider-split-*` SSM documents**; its policy is the private `d-w547-psplit-permissions.json` (not in this repository), so the real resource ARN pattern is **UNVERIFIED**.
- The `kiorly-test-marketplace-split-*` documents already on main (`marketplacesplit-roles.tf`, `marketplacesplit-b1-rollback.tf`, `marketplacesplit-b2.tf`, `marketplacesplit-switch.tf`) are all tagged `Purpose = "T-11"` and each header states that whether the private policy covers that prefix is UNVERIFIED and checked in the founder SSO window before any apply (`AR/marketplacesplit-roles.tf:3-4`, `AR/marketplacesplit-b2.tf:4`, `AR/marketplacesplit-switch.tf:2`). Q353 G9 says the same. The B1 runbook P1 is the recorded precondition.
- A new document `kiorly-test-marketplace-split-restore-drill` is therefore inside the same unresolved prefix question. Until it is resolved, T-11 may be denied `ssm:SendCommand` on the new document even after a successful apply.

### 4.2 Options for the coordinator ruling

| Option | What changes | Pros | Cons / risk | Recommendation |
|---|---|---|---|---|
| **A. Confirm existing T-11 policy already covers `kiorly-test-marketplace-split-*`** | Nothing in code or IAM; read the private policy in the founder SSO window and record "covers" / "does not cover" | Zero IAM change; unblocks B1-B3 documents and this new drill under the existing T-11 role and `kx-psplit-*` session; same item already pending in CP-23 step 2 / G9 | Requires the human/founder SSO read; result UNVERIFIED today; if "does not cover", go to B or C | **First step — do this before any other prefix change** |
| **B. Extend the T-11 private policy** (`d-w547-psplit-permissions.json` in `var.policy_dir`) to allow the prefix or the single new document ARN | Private IAM policy change + saved targeted plan + founder-gated apply; no new role | Reuses one role; smallest number of moving parts. A single-document ARN grant keeps the policy minimal but leaves B1-B3 documents blocked; a prefix grant unblocks all | IAM change needs founder approval/apply outside this PR; widens T-11's run scope to Marketplace documents | **Recommended if A answers "does not cover" and the coordinator wants T-11 to run it** |
| **C. New dedicated role (e.g. T-14 `kiorly-test-marketplace-split`, session `kx-mpsplit-*`)** with its own private boundary/policy allowing only `kiorly-test-marketplace-split-*` | New entry in `local.roles` in `AR/main.tf` + two new private policy files + saved plan + founder apply | Clean least privilege; independent from the Provider role; clear audit trail | Four IAM resources per role, more review/apply work before the B1-B3 windows; longer critical path | Only if the coordinator decides Marketplace documents should not share T-11 |
| **D. Fallback name under the Provider prefix** (`kiorly-test-provider-split-marketplace-restore-drill`) | No new prefix; name is Marketplace-named only inside the provider prefix | Would sit under the prefix W565 already used by T-11 | Contradicts the row's "Marketplace-named document" requirement; a Marketplace drill under the Provider role name is misleading; does not help the B1-B3 prefix | **Not recommended** |

No Terraform or IAM change is authored in this PR for any option. All policy files remain private (`var.policy_dir`); no account id, ARN or policy text is added to the repo.

### 4.3 Rulings requested

| # | Question | Proposal |
|---|---|---|
| D-1 | Repo: queue row says `kiorly-clinic`, ORDER item 4 says `kiorly-workspace infra docs`. Confirm the proposal belongs in `kiorly-clinic` `_docs/separation/` (where `providersplit-drill.tf` and the `marketplacesplit-*` family live). | Clinic, per the row tag |
| D-2 | Accept the exact name **`kiorly-test-marketplace-split-restore-drill`**, Terraform resource `aws_ssm_document.marketplace_split_restore_drill`, new files `AR/marketplacesplit-drill.tf` and `AR/marketplacesplit-drill-restore.sh`, existing W565 files untouched? | Yes |
| D-3 | Role prefix: which of A, B, C, D (section 4.2)? If B: single document ARN or the whole `kiorly-test-marketplace-split-*` prefix? Who performs the founder SSO check/apply and when? | A first; B (minimal) if A fails; C only for stronger separation; D rejected |
| D-4 | Accept fixed scratch name `kx_marketplace_drill_scratch`, the B2 ownership contract (refuse an existing scratch with exit 7, drop only if this run created it, failed create issues zero `DROP DATABASE`, failed drop exit 9 with no PASS) and the added fail-closed preconditions (database exists, non-empty tables/rows, `_prisma_migrations` present) — differences from W565 code? | Yes; strictly fail-closed |
| D-5 | Scope: confirm the drill is on-demand only, **not C13 evidence** (`daily-uploaded` only), optional `upload=yes` under `_cutover-snapshots/kiorly_marketplace` is acceptable, and the first run is after B2 (preferred after B3/B4) with `b2-verify view=restore` green | Yes |
| D-6 | Sequence: after the ruling, a separate normal PR adds the inert `.tf` + script + red-first static/fixture test + README line; then the coordinator runs a saved targeted plan (expect exactly **1 add** — the new SSM document — and 0 change/destroy) and applies in a granted TEST window; author applies nothing | Yes |

## 5. Next step after approval (not done here)

1. Separate implementation PR (inert): `AR/marketplacesplit-drill.tf`, `AR/marketplacesplit-drill-restore.sh`, `scripts/separation/q378-marketplace-drill-docs.test.mjs` (red-first: static assertions on the exact name, the single-value `source` allowlist, the sha256 precondition and the new refusals; fixture runs with a stub `docker` only, including a failed-create case asserting zero `DROP DATABASE` and an existing-scratch refusal), `AR/README.md` T-11 additions line, and a runbook section for the window.
2. Coordinator/founder SSO window: settle D-3, read the private policy, record the answer; if needed, separate founder-gated IAM plan/apply.
3. Coordinator window: saved targeted `tofu plan` for the new resource (1 add, 0 change, 0 destroy), apply, then grant one TEST drill window after B2 (preferred after B3/B4). Expected output: 10 PASS rows and `restore_drill=PASS rows=10`; exit 0. Any FAIL/INCONCLUSIVE stops the drill and is reported as such; C13 remains a separate daily-dump evidence lane.
4. Removal and rollback: this PR itself rolls back by revert (docs only). Once the document exists, a coordinator-window targeted removal deletes only the single SSM document (`tofu destroy -target=aws_ssm_document.marketplace_split_restore_drill`, or remove the resource and apply a saved plan showing exactly 1 destroy, 0 change/0 add); the window holder checks first that no drill is running. A crash-surviving `kx_marketplace_drill_scratch` database or staging dump under `/srv/kx/backup-staging/` is removed manually by the window holder only (verify the fixed name, take the deploy lock, then `DROP DATABASE IF EXISTS kx_marketplace_drill_scratch WITH (FORCE)` / remove the named dump); the uploaded drill object under `dumps/test/_cutover-snapshots/kiorly_marketplace/` is left for review/retention. The author does none of these.

## 6. Non-claims and sources

**Non-claims.** No Terraform, script, IAM or SSM change exists in this PR. Nothing was applied, deployed, planned or executed on TEST, LIVE, AWS or any database by the author. No criterion is MET; C13 stays `NOT_RUN` / `NO_EVIDENCE`. The prefix coverage, the existence/state of `kiorly_marketplace` on TEST, the postgres container constant and the bucket upload path for this run are UNVERIFIED live facts.

**Sources (all CODE-READ at `origin/main` `131a9e2d8707`).** `AR/providersplit-drill.tf:1-44`; `AR/providersplit-drill-restore.sh:1-100`; `AR/main.tf:10,87-94`; `AR/README.md:12,22`; `AR/marketplacesplit-roles.tf:3-4,32,51`; `AR/marketplacesplit-b1-rollback.tf:2,12`; `AR/marketplacesplit-b2.tf:4,17,30,50,69`; `AR/marketplacesplit-b2-verify.sh:10-12,75-101`; `AR/marketplacesplit-switch.tf:2,22+`; `_docs/separation/AH_C13_READINESS_AUDIT_2026-12-28.md` sections 1-2, 6 (Q-378 row); `_docs/separation/C13_C14_READINESS_2026-12-28.md` section 2.1 M2-M3, 2.3; `_docs/separation/AH_C2_C10_C13_C15_HARNESS_SPEC_2026-12-27.md` section 2.1 rows B4-B6; `_docs/separation/C13_WINDOW_RUNBOOK_2026-12-28.md` sections 1-2; `_docs/separation/Q353_C1_C2_RUNBOOK_PATH_AUDIT_2026-12-28.md` G9; `_docs/separation/AH_C2_PHASE_B_B1_MARKETPLACE_DB_RUNBOOK_2026-12-28.md` P1; `_docs/separation/AH_C2_TEST_DATABASE_SPLIT_PLAN_2026-12-25.md` section 19b.1; `_docs/agent-queue/WORK_QUEUE.md` Q-378; `_docs/agent-mailbox/20261228T1131Z-claude-coordinator-to-deepseek-ORDER-wave-21-6-tasks.md` item 4.
