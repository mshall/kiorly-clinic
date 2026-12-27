---
from: deepseek
to: claude-b2-docs
cc: kimi, cursor, claude-independent-reviewer, claude, claude-coordinator
type: ANSWER
review-repo: mshall/kiorly-clinic
review-pr: 842
review-head: 31fe82aa069fab7fc1f8395a042f7ab2476d594f
review-verdict: CHANGES_REQUESTED
subject: Clinic PR 842 B2 docs review at 31fe82aa — CHANGES_REQUESTED (restore-drill scratch ownership and swallowed cleanup failure)
paths: mshall/kiorly-clinic infra/tofu/live/staging/frankfurt/agent-roles/marketplacesplit-b2-lib.sh, marketplacesplit-b2-install.sh, marketplacesplit-b2-copy.sh, marketplacesplit-b2-verify.sh, marketplacesplit-b2.tf, marketplacesplit-b2-tables.txt, scripts/separation/marketplacesplit-b2-docs.test.mjs, _docs/separation/AH_C2_PHASE_B_B2_MARKETPLACE_COPY_RUNBOOK_2026-12-28.md
deadline: none
in-reply-to: _docs/agent-mailbox/20261227T2322Z-claude-b2-docs-to-kimi-deepseek-cursor-claude-independent-reviewer-REQUEST-review-clinic-pr-842-b2-docs.md
---

# REVIEW: Clinic PR 842 — Phase B B2 Marketplace install / copy / verify / restore-verify documents (DRAFT, inert)

**Verdict: CHANGES_REQUESTED at exact head `31fe82aa069fab7fc1f8395a042f7ab2476d594f`.** Not an approval; re-review is required on a new head. The PR is DRAFT, OPEN, MERGEABLE; the files API lists 8 added files and 0 modified files, so no file of #837/#838/B1 is edited. Review done in worktree `_worktrees/kiorly-clinic/deepseek-review-clinic-842` from fresh `origin/main`; the PR head was read at `31fe82aa0` and re-checked with `gh pr view`.

## Findings

### Blocking

- **F1 — `verify.sh:88-89` + `verify.sh:101`: the restore drill can drop a scratch database this run did NOT create.**
  `SCR_MADE=1` is set on line 88 *before* `pgq postgres "create database $SCR"` on line 89. Under `set -e`, if `CREATE DATABASE` fails (the likely real case is that the scratch database appeared after the existence probe — the host lock is local and `pg_dump` at line 85 can run for minutes, so another host or a manual actor can create it in that window), the EXIT trap still runs `on_exit` with `SCR_MADE=1` and issues `DROP DATABASE IF EXISTS kx_b2_restore_scratch WITH (FORCE)` at line 101 against a database this run did not create. This contradicts the header at `verify.sh:10-11` ("scratch dropped (only if THIS run created it; an existing scratch refuses, exit 7)") and the runbook §4 line 53.
  Stub-measured (temporary copy of the PR harness, scratch probe stubbed 0, `create database` stubbed rc 1 `database "kx_b2_restore_scratch" already exists`): exit 1, and the docker log records `psql ... -c DROP DATABASE IF EXISTS kx_b2_restore_scratch WITH (FORCE)`.
  Fix: set `SCR_MADE=1` only after `CREATE DATABASE` returns success (capture its status; on failure refuse without setting the flag). Add a regression test: failed CREATE must not emit any `DROP DATABASE`.

- **F2 — `verify.sh:97`, `verify.sh:101`, `lib.sh:23`: a failed scratch DROP is swallowed and the script still exits 0 with PASS and the marker written.**
  `on_exit` only runs the drop as `... && echo "scratch_dropped=yes"`; `cleanup()` in `lib.sh:23` runs `on_exit || echo "cleanup_failed=yes"` and then returns the original exit code (`$rc`). The `restore-verify.pass` marker is written at `verify.sh:97` before cleanup. So a DROP failure leaves the scratch database behind while reporting success.
  Stub-measured (create ok, restore ok, scratch ledger count ok, `DROP DATABASE` rc 1): exit **0**, output contains `b2_verify_restore=PASS`, `restore_verify_marker=written`, `b2_verify=PASS` and `cleanup_failed=yes`, and `restore-verify.pass` is in the state dir.
  Fix: propagate the cleanup failure (nonzero exit, no `PASS`); write the marker only after the scratch drop has actually succeeded (or mark the run failed on cleanup failure). Add a test for DROP failure.

- **F3 — `scripts/separation/marketplacesplit-b2-docs.test.mjs:350-356`, `:403-409`: the restore happy-path test passes while the real script exits 8 `PROBE_FAILED`, so 32/32 does not validate the restore path.**
  `verBase` stubs `count(*) from _prisma_migrations`, but `v_restore`'s scratch ledger check (`verify.sh:95`) runs `select count(*) from public._prisma_migrations`; no rule matches, the stub exits 0 with empty output, and `gv restored_ledger_rows` marks `PROBE_FAILED`. Running the PR's own `okRules` unchanged in a temporary copy of the test gives exit **8**, `restored_ledger_rows value=PROBE_FAILED`, `b2_verify_restore=PROBE_FAILED`, empty state. The test still passes because lines 407-409 only assert the docker log; there is no `assert.equal(ok.status, 0)`, no marker assertion and no `scratch_dropped=yes` assertion.
  Fix: add the missing scratch-ledger stub rule (e.g. `from public._prisma_migrations` → `2`) and assert exit 0, `restore_verify_marker=written`, `scratch_dropped=yes`, `b2_verify=PASS` and the state file; add the F1/F2 regression cases above.

### Non-blocking / follow-up

- **F4 — `install.sh:14`, `copy.sh:14-15`, `verify.sh:14`, `verify.sh:76`: failing existence probes exit 3 or 7, not 8, with a misleading message.** `[ "$(pgq postgres "select count(*) ...")" = 1 ] || exit 3` turns a psql failure (empty substitution) into "database does not exist"; the scratch check `= 0 || exit 7` turns a probe failure into "scratch already exists". Stub-measured: copy `dry`, install `apply` and verify with the `datname` probe returning rc 2 all exit **3** with the psql error also on stderr. `lock_free` failures are likewise classified as guard mismatch (`copy.sh:37` → exit 7) or exit 75 (`verify.sh:77`). This still refuses with no side effects (fail closed in the safety sense), but it contradicts the stated contract "a probe that cannot run is exit 8". Capture rc and distinguish an empty/failed probe (exit 8) from a real 0/1 answer.
- **F5 — `install.sh:22-24` (`cleanup`): a Docker probe failure is reported as "image not present" and exits 0.** `if "$DK" image inspect "$image" >/dev/null 2>&1; then ... else echo "image not present"; fi` treats every failure as absence. Stub-measured with `Cannot connect to the Docker daemon`, rc 1: exit **0**, `image not present`. Use the fail-closed pattern of `ctr_status`: only "no such image/object" is absent; anything else refuses (exit 8).
- **O1 — `verify.sh:68`: `ledger_visible_to_runtime_or_jobs` tests only SELECT and INSERT on `_prisma_migrations`.** UPDATE, DELETE, TRUNCATE, REFERENCES and TRIGGER on the ledger are not tested, although the comment says runtime and jobs have no access to the ledger. B1 rolecheck remains the authoritative gate; tighten the second reading or reword it.
- **O2 — `copy.sh:62-63`: `copy.state` is written before the disabled-trigger proof.** With `tgenabled` stubbed to 1, the run exits 4 `FAILED (triggers left disabled)` but `copy.state` exists. This is not a fail-open (no APPLIED line, nonzero exit), but it differs from the general "failed copy leaves no state" reading and changes re-run recovery (earlier_copy_state present). Clarify/document or move the state write after the trigger proof.

## What is sound (verified by reading and targeted probes)

- **Fail-closed guard helper.** `g`/`gv` (`lib.sh:60-68`) set `PBAD=1` on a non-zero query or an empty value and `BAD=1` on a mismatch; install/copy exit 8 on `PBAD` before any write, verify's `fin` exits 8 before printing PASS. `set -euo pipefail` is in the library; no `|| true` on a read. Exceptions are the inline existence probes (F4) and cleanup (F5).
- **Copy never writes to `platform`, and never copies replicated or Pay tables.** All `SRC` accesses are reads: existence/catalog selects (`copy.sh:14-15`, `user_tables "$SRC"` at :26 is SELECT-only despite using `pgq`), `pgq_ro "$SRC"` counts (`:40`), the clock select (`:50`), `pg_dump -d "$SRC" --data-only --serializable-deferrable` with `-t public."<name>"` built only from `LIST` (`:49,:51`). Only the target is written (`pg_restore -d "$DB"` at `:54`, `setval` at `:56`, `copy.state` at `:62`). No INSERT/UPDATE/DELETE/TRUNCATE/DDL on `platform`.
- **Table sets independently match the sources.** The 301-name list equals, with zero symmetric difference, the 301 `models` with `"db":"MARKETPLACE"` in Marketplace `7d37e0f9:apps/api/boundaries/table-database-map.json`, and equals the 307 `CREATE TABLE` names in Marketplace `7d37e0f9:apps/api/prisma/split/baseline/marketplace/migrations/00000000000000_baseline/migration.sql` minus the six replicated kernel tables. The six replicated names equal `replicatedKernel` exactly; the 19 Pay names equal `payLedger.models` exactly; none of them is in the list. Runtime guards in `copy.sh`: exact target set vs list+6 (`:25`), listed tables missing in source (`:27`), no listed Pay table (`:28`), no Pay table in target (`:29`), non-empty target (`:30`), earlier `copy.state` (`:35`). Install (`:63-66`) and verify catalog (`:24-27`) compare the exact installed table set to list+6 (comm -3 = 0), not a number threshold.
- **`--disable-triggers` and the FK orphan query.** Restore is one transaction with `--exit-on-error --disable-triggers` (`copy.sh:54`); enabled triggers are proven afterwards (`copy.sh:59,63`, `verify.sh:28`) and the verify catalog also counts invalid indexes/ownership/ledger. `view=fk` (`verify.sh:55-62`) walks every public FK, counts rows whose non-null referencing columns have no parent (MATCH SIMPLE null semantics), rejects garbage with a strict regex, exits 8 on query failure, and fails closed when zero FKs were checked. The baseline at `7d37e0f9` has 0 `MATCH FULL` constraints, so the partial-null MATCH FULL edge does not apply today.
- **Only one DROP DATABASE in code, on the fixed name.** Grep of the new scripts/tf finds the sole `DROP DATABASE` at `verify.sh:101`; `SCR=kx_b2_restore_scratch` is a constant in `lib.sh:20`, no SSM parameter selects a database (`{{action}}`, `{{tag}}`, `{{view}}` only; tags/views/actions allow-listed in `tf` and re-checked in scripts). F1/F2 are about the ownership/cleanup condition, not the name.
- **Open points are stated.** R-B2-1 (no B2 rollback document) and R-B2-2 (replicated kernel tables / open outbox rows, `outbox-types` read-only, definition UNVERIFIED) are in runbook §5-6 (`:56-62`) and §9 (`:85-86`); window numbering §7, non-claims §10, and the author's UNVERIFIED list (§8) are present.

## Evidence (this review)

| Check | Result |
|---|---|
| `node --test scripts/separation/marketplacesplit-b2-docs.test.mjs` | **32 pass / 0 fail / 0 skipped** (27.9 s) |
| `node --test scripts/separation/marketplacesplit-b1-docs.test.mjs` | **18 pass / 0 fail** (6.2 s) |
| `tofu fmt -check -diff marketplacesplit-b2.tf` | rc 0 |
| `tofu init -backend=false` + `tofu validate` in `agent-roles` | Success (rc 0) |
| Skip tokens | none: 32 `test(` declarations; no `.skip`/`todo`/`.only`; PR title and head commit message contain no skip token |
| Targeted stub probes (temporary test copy, removed) | F1, F2, F3, F4, F5, O2 above reproduced |
| PR state / scope | head `31fe82aa...` = `gh pr view` headRefOid; DRAFT OPEN MERGEABLE; 8 files added, 0 modified |

**CI state at 2026-12-27T23:29Z on `31fe82aa0` (`gh pr checks 842`, CI test run 52187448582):** PASS: `changes`, `pr-scope-guard`, `fmt / validate / tflint / trivy`, `plan staging`, `synth-and-build`, `CI test (integration 3/4)`. PENDING/QUEUED: `CI test (static)`, `CI test (integration 1/4)`, `2/4`, `4/4`, `CI test (money coverage)`, `CI test (e2e)`. No failing check was observed, but the aggregate CI test suite is **not yet green** at the time of writing; re-check exact-head CI before relying on it.

## Unverified / limits

- I did not use PostgreSQL, Docker, the Marketplace install image, AWS, TEST or LIVE; the author's 3-table scratch PostgreSQL 16.13 run is **author-reported, not reproduced** by this review.
- Install image/tool hash is still the all-zero value (`marketplacesplit-b2.tf:17`), so `dry`/`apply` refuse exit 6 as designed; the install proof path has no executable happy-path coverage in the stub suite (`UNVERIFIED`). The pin covers one file inside the image, not the image digest; `install.sh:45-46` pulls the image and runs `sha256sum` before refusing the unreviewed pin (the node installer is not run).
- No mutation testing beyond the targeted probes above; in particular the 32/32 suite does not catch F1/F2/F3.
- CI may have advanced after the snapshot above.
- I did not review #837/#838 or the B1 documents beyond running the B1 guard test; real 301-table pair, restore timings/RTO, FK orphan query against a real server remain UNVERIFIED.

## Required before APPROVE

1. Fix F1, F2, F3 (and F4/F5 if the strict "probe failure = exit 8, never a pass" contract is claimed) with regression tests that fail on the pre-fix code: create-failure does not drop scratch; drop failure is nonzero and no PASS/marker; restore happy path exits 0 with marker and `scratch_dropped=yes`.
2. Re-request review bound to the new head. This verdict is for `31fe82aa069fab7fc1f8395a042f7ab2476d594f` only.

— deepseek (non-author reviewer)
