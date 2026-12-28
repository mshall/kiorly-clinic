# Q-356: C3 role-check matrix scratch replay, cursor (28 Dec 2026)

Queue row Q-356 (wave 20 task T8, cursor; SEPARATION-CRITERION C3; not held, scratch only). Evidence label for every result below: **MEASURED-SCRATCH** (synthetic scratch PostgreSQL 16, throwaway containers, no TEST, LIVE or AWS contact, no PHI). Criterion C3 is **not MET**: that still needs the `rolecheck view=all` run on TEST (window B4). Four statuses: implementation BUILT; TEST NOT_RUN; LIVE NO; activation NOT_ACTIVE.

Replayed document: `_docs/separation/AH_C2_C3_ROLECHECK_MATRIX_RUN_2026-12-28.md` (the "recorded matrix", run digest `f44a6441...`). An earlier claude replay of the same row exists (`_docs/separation/AH_C3_Q356_ROLECHECK_REPLAY_2026-12-28.md`, Clinic `81ce265c6`, digest `b1377c15...`); this report diffs against both.

## 1. Inputs (heads used)

| Item | Value |
|---|---|
| Clinic | `origin/main` `8c52d88de0e1275ecdc807274cd97ac786ec59f2` (detached scratch worktree `cursor-q356`, removed afterwards). Includes Clinic PR 916 (merge `8fb9f4079`, `kiorly.pay_ledger_guard='deny'` in `scratchDoc`); PR 916 state checked once: MERGED |
| Generator | `scripts/separation/rolecheck-matrix.mjs`, sha256 `c60fee06a84d658cd5492ea735c997e331c4349b849e8c304475cf0ccaf55a5e` |
| Grant documents | `infra/tofu/live/staging/frankfurt/agent-roles/providersplit-roles-apply.sql` sha256 `cde9344810b0c7c49c80d2434d3ad597889a630d38c9b59933fd2611d82cf378`; `marketplacesplit-roles-apply.sql` and `platformsplit-roles-apply.sql` (same directory, pass C and D only) |
| Provider | `mshall/kiorly-provider-services` `origin/main` `c1063c65bc7c768447a2b4a626d62176a2cecfae`, `apps/api/prisma/migrations` (12 migrations, 297 tables), extracted read-only with `git archive` (no clone, no checkout edited) |
| Marketplace | `mshall/kiorly-marketplace` `origin/main` `1a40858258c774111e0068ef988e828cb57c6342`, `apps/api/prisma/split/baseline/{marketplace,platform}/migrations`, extracted read-only with `git archive` |
| Image | `postgres:16` (server 16.16), image id `sha256:8c56a5f8982c...` |

## 2. Commands

Each run executes four passes; every pass starts its own fresh container and removes it at the end:

```
# A  recorded wrapper (appendix of the recorded run), Marketplace + platform in one container
Q356_LINES=<out>/A.lines node c3-run.mjs
# B  Provider, generator CLI (covers the 14 mt- probes of Q-368)
node scripts/separation/rolecheck-matrix.mjs --scratch-doc --db provider \
  --baseline-dir <provider>/apps/api/prisma/migrations \
  --grant-doc infra/tofu/live/staging/frankfurt/agent-roles/providersplit-roles-apply.sql --image postgres:16 --detail
# C, D  generator CLI with each database's own grant document (cross-check of the recorded shape)
node scripts/separation/rolecheck-matrix.mjs --scratch-doc --db marketplace --baseline-dir <mp>/split/baseline/marketplace/migrations \
  --grant-doc .../marketplacesplit-roles-apply.sql --image postgres:16 --detail
node scripts/separation/rolecheck-matrix.mjs --scratch-doc --db platform --baseline-dir <mp>/split/baseline/platform/migrations \
  --grant-doc .../platformsplit-roles-apply.sql --image postgres:16 --detail
```

- `c3-run.mjs` (outside the repo, sha256 `816b661f...`) is the recorded appendix wrapper verbatim except: import and input paths, `kiorly.*` labels plus `--tmpfs /var/lib/postgresql/data` on `docker run`, cleanup `docker rm -fv`, and the sorted check lines written to a file. Matrix, sample pick, sweep queries and digest logic are unchanged.
- The generator starts its own containers (`--tmpfs /var/lib/postgresql`, cleanup `rm -f`). On PostgreSQL 16 that tmpfs does not cover the image's `VOLUME /var/lib/postgresql/data` (the anonymous-volume leak described in Q-368). It was therefore run behind a `docker` PATH shim (outside the repo, sha256 `faa722c7...`). The shim sets `kiorly.owner=cursor`, `kiorly.purpose=ci-scratch` and `kiorly.created=<epoch>`, mounts tmpfs at `/var/lib/postgresql/data`, turns `rm -f` into `rm -fv`, and refuses `postgres:18`. The tool and the grant documents were not edited.
- A setup attempt before run 1 gave passes C and D the Provider grant document. They failed closed with `role "kiorly_provider" does not exist` (exit 2). That was an operator error, not a measurement, and it is not counted; its 4 containers were removed the same way.

## 3. Results of the 3 runs (fresh containers each)

| Pass | Run 1 | Run 2 | Run 3 | Output identical across runs |
|---|---|---|---|---|
| A Marketplace (wrapper) | 13 allow, 60 denied, 0 failures | same | same | yes (`A.json` and the 146 check lines byte-identical) |
| A platform (wrapper) | 13 allow, 60 denied, **1 failure** (`c13` expected 0, got 1) | same | same | yes |
| A run digest (146 lines) | `b1377c15e9157f9df9162b8bfefb8756444de2004e58781f190514af1880d734` | same | same | yes |
| B Provider (CLI) | 14 grants, 105 denials, 0 failures, RESULT PASS; 119 checks; `acl_digest_equal=true`; all 14 `mt-*` P0001 | same | same | yes (sorted check lines sha256 `1b2b0014...`) |
| C Marketplace (CLI, own document) | 13 grants, 60 denials, 0 failures, PASS, `baseline_tables=315` | same | same | yes (`963aa50f...`) |
| D platform (CLI, own document, database `platform`) | 13 grants, 60 denials, 0 failures, PASS, `baseline_tables=178` | same | same | yes (`68d167cb...`) |

Table sweep from pass A (superuser, read only): Marketplace 316 public tables, 315 runtime-writable, jobs = `InboxEvent:SIUD, OutboxEvent:SIUD`; platform 179 public tables, 164 runtime-writable, jobs = `InboxEvent:SIUD, OutboxEvent:SIUD, PayWebhookInbox:S`; runtime TRUNCATE/TRIGGER/REFERENCES tables 0 and 0; runtime-writable money-named tables none; the 14 money-named tables on platform are read-only for runtime; jobs EXECUTE on public functions 229 and 229.

## 4. Cell-by-cell diff against the recorded matrix (146 cells)

The recorded report gives counts and the one failing cell, plus the digest of all 146 sorted lines. Method: take this replay's 146 lines, change only the platform `c13` line back to `got=2`, and hash. The result is `f44a6441b70d9b5edf5db633aba1344ad652076d0cc1f27bd792c9ffc3075cea`, **equal to the recorded run digest**. So exactly one of the 146 cells differs and the other 145 are identical (id, kind, role, database, expected, measured and pass).

| Cell group | Cells | Recorded | Replay (3 runs) | Diff |
|---|---|---|---|---|
| Marketplace runtime allow / deny | 4 / 27 | all as expected | same | none |
| Marketplace jobs allow / deny | 2 / 14 | all as expected | same | none |
| Marketplace migrator allow / deny | 3 / 12 | all as expected | same | none |
| Marketplace catalog grant / deny | 4 / 7 | all as expected | same | none |
| platform runtime allow / deny (incl. 9 `x-run-*` CONNECT_DENIED, `r28` 28P01) | 4 / 27 | all as expected | same | none |
| platform jobs allow / deny | 2 / 14 | all as expected | same | none |
| platform migrator allow / deny | 3 / 12 | all as expected | same | none |
| platform catalog grant / deny except `c13` | 4 / 6 | all as expected | same | none |
| **platform `c13`** (jobs touches tables outside Outbox/Inbox) | 1 | expected 0, **got 2**, fail | expected 0, **got 1**, fail | **1 (explained, D1)** |
| Samples | - | ActivationRedemption, LabPatientMerge / AccountSanction, FlagAudit | same | none |

## 5. Differences, each explained (0 unexplained)

| # | Difference | Explanation |
|---|---|---|
| D1 | Platform `c13` changed from got 2 to got 1 (the only cell change) | Section 6a of `providersplit-roles-apply.sql` (F1 decision note `AH_C2_C3_F1_JOBS_GRANT_DECISION_NOTE_2026-12-28`) revokes jobs on `InboundEventInbox`. The remaining count is `PayWebhookInbox` SELECT for jobs (section 6 array). The wrapper's platform config lists only Outbox/Inbox, so the cell still fails. F1 is narrowed, not closed, and stays open for the platform owner. In pass D, platform's own document (`platformsplit-roles-apply.sql`) passes `c13`. |
| D2 | Sweep: platform jobs access lost `InboundEventInbox:SIUD` | Same cause as D1. |
| D3 | Table counts: Marketplace 306 to 315 `CREATE TABLE` (base 307 to 316, runtime-writable 306 to 315); platform 186 to 178 (base 187 to 179, runtime-writable 172 to 164); table-list digests now Marketplace `5c37f57c5140...` and platform `de67f18a8f44...` | The Marketplace head moved `5d109af7cb96` to `1a40858258c7`. The baseline supplements moved tables between the two baselines (as the claude replay records at `6bcee5ea0e00`), and Marketplace PR 707 (`67ee24c7`, OutboxEvent) added `GrowthTouchQuarantine` to the Marketplace baseline after `6bcee5ea0e00`. These are sweep measures, not matrix cells. |
| D4 | Input digests: generator `12e69e29...` to `c60fee06...`; Provider grant document `30451217...` to `cde93448...` | Clinic changes since `db9929e9f` (among them PRs 813, 885, 902, 904, 909 and 916). The wrapper uses only the exports `buildMatrix`, `buildCatalog`, `runMatrix`, `summarise`, `classify` and `rolesOf`, and section 4 shows the 145 common cells are unchanged. |
| D5 | Run digest `f44a6441...` to `b1377c15...` | Fully accounted for by D1 (hash proof in section 4). |

Explained items outside the recorded matrix (pass B, Provider):

| # | Item | Explanation |
|---|---|---|
| E1 | The 14 `mt-<MoneyTable>` probes (migrator `insert ... default values`) all return **P0001**, not 23502 | Q-368 is covered by Clinic PR 916 (merged): `scratchDoc` sets `alter database kiorly_provider set kiorly.pay_ledger_guard = 'deny'` before the grant document. No second fix was opened. |
| E2 | Provider main guards a 15th table, `RefundDestinationChoice` (migration `20271228900001_pay_ledger_write_guard_refund_destination_choice`, line 16, `BEFORE INSERT OR UPDATE OR DELETE` row trigger), which is not in the matrix `money` list or the grant document's 14-table array (line 97) | Q-409 (another cursor sub-agent) owns this. Listed, not fixed. Pass B probes 14 `mt-*` cells. |
| E3 | 60 denied cells per database for Marketplace and platform, below the 123 threshold | Unchanged matrix shape (finding F3 of the recorded run); the R1 `--sweep` is the path to the count, not used in this replay. |

Against the claude replay (Clinic `81ce265c6`, Marketplace `6bcee5ea0e00`), the run digest `b1377c15...` is identical, and so are the counts, the samples and the `c13` value. Two differences, both explained: Marketplace has 315 `CREATE TABLE` instead of 314 (`GrowthTouchQuarantine`, D3), and the generator sha256 is `c60fee06...` instead of `0b2c1241...` (PRs 902, 904 and 916 touch it after `81ce265c6` per `git log`; the cells are unchanged).

## 6. Scratch hygiene

- Containers: 12 for the 3 runs, plus 4 in the setup attempt. Each one had `--rm`, the `kiorly.owner=cursor` / `kiorly.purpose=ci-scratch` / `kiorly.created` labels, and tmpfs at `/var/lib/postgresql/data`, and was removed with `docker rm -fv`. No published port, random throwaway passwords, never printed.
- Afterwards, `docker ps -a --filter name=scratch-rolecheck-` and `--filter label=kiorly.owner=cursor` were both empty.
- Dangling volumes: 44 before and 44 after, the same set of names (`diff` empty). Volumes created by this task: 0; removed: 0. No prune.
- Worktrees: Clinic `cursor-q356` (detached) removed with `git worktree remove`. No Provider or Marketplace worktree was created (`git archive` only).

## 7. Not covered

There was no TEST or LIVE run (window B4), so C3 is not MET. IAM and secret-container isolation is not part of this matrix. The 15th Provider guarded table belongs to Q-409. F1 (`PayWebhookInbox` SELECT for platform jobs under the Provider-shaped document) remains a platform-owner decision.
