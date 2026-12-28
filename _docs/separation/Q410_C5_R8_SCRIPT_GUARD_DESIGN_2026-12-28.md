# Q-410: script-side guard row for C5 precondition R8 (design, proposal only)

Date: 28 Dec 2026. Author: cursor. Criterion: SEPARATION-CRITERION C5. Queue row: Q-410 (risk 3, proposal only).
Source of the question: cursor FYI `_docs/agent-mailbox/20261228T1113Z-cursor-to-claude-coordinator-FYI-q365-q366-q371-built-rulings-needed.md`, item 2; coordinator ORDER wave 20 (`20261228T1126Z`).

Status: **PROPOSAL. The script change described here is NOT made.** `providersplit-p5a.sh`, its sha256 pin in `providersplit-p5a.tf` and the SSM document are unchanged; no gate is weakened. What this PR adds is a pure checker for the plan output (`scripts/separation/p5a-marketplace-target-check.mjs`) and its fixture tests. Implementation of the script row waits for the coordinator ruling (section 9).

Evidence labels: checker BUILT, FIXTURE_TESTED (red-first: 17 of 18 red against the stub, 18 of 18 green; 16 of 16 local mutants killed; review fix Q-418: 4 of 22 red against the old entrypoint guard, 22 of 22 green, see section 8). Script row: proposal, UNVERIFIED. Nothing DEPLOYED; no TEST or AWS contact.

## 1. Problem

C5 window runbook precondition R8 (branch `cursor/q365-q366-c5-c8-wording`, `_docs/separation/C5_WINDOW_RUNBOOK_2026-12-28.md`, section 4 and step 1) stops the window unless the P5a plan row `marketplace_on_target_database` reads `PASS platform`. Today that check is done by a person reading the output. The script itself cannot enforce it, for two reasons:

1. The row exists but is **always true**. `DBM` is assigned from `market_db` (line 96) and the row compares `market_db` with `DBM` (line 107), so it can only print `PASS <derived name>`. After B3 it prints `PASS kiorly_marketplace`, which R8 must treat as a stop, but the script counts as a pass. (Clinic PR 914 review finding 3 said the same: the row is not an independent check.)
2. `confirmTarget=platform` is a **fixed typed word** (`allowedPattern ^(platform|none)$`, `providersplit-p5a.tf` line 26; script lines 3 and 5). It is required for writing modes but never compared with the database the script derived.

So after Clinic PR 914 (`c3538733`, Q-322) an `apply confirmTarget=platform` would rename the table in `kiorly_marketplace` if the dedicated Marketplace container already runs there, while the operator typed `platform`.

## 2. Current derivation (origin/main `98bc56de7`, script sha256 `594a8096…c08c9`)

Re-read on 28 Dec 2026 against `98bc56de7c3f163d219aa5b3a22291481971732f`: `providersplit-p5a.sh`, `providersplit-switch2-lib.sh` and `providersplit-p5a.tf` have no diff since `5a060524e` (first citation); the sha256 and every line number below are unchanged.

| Where | What |
|---|---|
| `providersplit-p5a.sh:1` | `C="{{confirmTarget}}"` |
| `providersplit-p5a.sh:3` | `confirmTarget` must be `platform` or `none` |
| `providersplit-p5a.sh:5` | `apply`, `reverse`, `seed`, `unseed` need `confirmTarget=platform`; it is not compared with anything else |
| `providersplit-p5a.sh:23-24` | `MKT_API=kx-test-platform-api-1`, `MKT_NEW=kx-test-platform-marketplace-1` |
| `providersplit-p5a.sh:89-90` | if the dedicated container exists (any state), `MKT=$MKT_NEW`, else `MKT=$MKT_API` |
| `providersplit-p5a.sh:91` | `market_db` = database name from `eff_db "$MKT"` |
| `providersplit-switch2-lib.sh:52-53` | `eff_db`: `docker exec <container> printenv DATABASE_URL`, keep only the last path segment without the query string; prints `role=… database=…`, never the URL |
| `providersplit-p5a.sh:92` | empty name: `p5a_<mode>=REFUSED marketplace_database=unknown`, exit 3 |
| `providersplit-p5a.sh:93` | allowlist `platform\|kiorly_marketplace`, otherwise REFUSED, exit 3 |
| `providersplit-p5a.sh:94-95` | container and database must agree (dedicated container on `kiorly_marketplace`, shared API container on `platform`), otherwise REFUSED, exit 3 |
| `providersplit-p5a.sh:96` | `DBM="$market_db"` (every `q`, `snap`, `catfp`, rename and seed runs against `DBM`) |
| `providersplit-p5a.sh:107` | `[ "${market_db:-$DBM}" = "$DBM" ] && row marketplace_on_target_database PASS "${market_db:-unknown}" \|\| row … FAIL …` (always PASS) |
| `providersplit-p5a.sh:126` | `reverse` and `verify` reset `NF=0`: rows above are information only there |
| `providersplit-p5a.sh:168` | plan prints `p5a_plan=READY` only when no row failed, otherwise `NOT_READY … blockers=…` |
| `providersplit-p5a.sh:180` | apply refuses (`p5a_apply=REFUSED … (nothing changed)`, exit 3) when any row failed |
| `providersplit-p5a.sh:203` | seed and unseed refuse the same way |
| `providersplit-switch2-lib.sh:30-33` | `row name verdict detail` prints `printf '%-36s %-5s %s\n'`; FAIL increments `NF` and appends the name to `BLOCK`; INFO is never counted |

## 3. Proposed row `marketplace_on_target_database`

Replace line 107 with a comparison against the operator's typed target, so the row is an independent check (the typed word is the only input that does not come from the container environment).

Output, in the existing `row()` format (name padded to 36, verdict padded to 5):

| Condition | Verdict | Detail | Counts as failure |
|---|---|---|---|
| derived name equals `confirmTarget` and the session check agrees | `PASS` | `platform` (the derived name, nothing else) | no |
| derived name differs from `confirmTarget` | `FAIL` | `<derived> want=<confirmTarget>`, e.g. `kiorly_marketplace want=platform` | yes |
| derived name empty, session check empty, errored or different | `FAIL` | `unknown want=<confirmTarget>` | yes |
| `confirmTarget=none` (only possible in `plan` and `verify`, line 5) | `INFO` | `unconfirmed <derived>` | no (but it is not a PASS, see section 6) |

Proposed text (for the reviewed implementation PR, not applied here):

```bash
# C5 R8 (Q-410): the derived Marketplace database must equal the typed confirmTarget; unknown, empty or a session error is a FAIL, never a PASS
seen="$(pgq "$DBM" "select current_database()" 2>/dev/null || true)"
if [ -z "$market_db" ] || [ -z "$seen" ] || [ "$seen" != "$market_db" ]; then row marketplace_on_target_database FAIL "unknown want=$C"
elif [ "$C" = none ]; then row marketplace_on_target_database INFO "unconfirmed $market_db"
elif [ "$market_db" = "$C" ]; then row marketplace_on_target_database PASS "$market_db"
else row marketplace_on_target_database FAIL "$market_db want=$C"; fi
```

### Where it is computed

- **Derived name:** unchanged source, `eff_db "$MKT"` (line 91): the `DATABASE_URL` of the running Marketplace container, database name only. No SQL.
- **Session check:** one read-only query `select current_database()` through `pgq "$DBM"` (the same `docker exec <postgres> psql -U postgres -d "$DBM"` path the rename uses), against the Marketplace target database. It is not an independent source of the name; it makes the row fail closed when the target database cannot be reached or the session lands elsewhere.
- **Expected name:** `$C`, the typed `confirmTarget`.
- **Position:** where line 107 is now, after the exit-3 refusals of lines 92 to 95 and before any write; the row stays fail-closed on its own even if those refusals are later reordered or relaxed.

## 4. Fail closed

Unknown, empty, error, duplicate or malformed never reads as PASS:

- Script side: the `unknown` branch above (empty derived name, empty or failed session query, mismatch); `INFO` for `none` is not a PASS; any FAIL is counted by `row()` and blocks.
- Evidence side (this PR, `p5a-marketplace-target-check.mjs`): PASS only for exactly one well-formed row `marketplace_on_target_database PASS <expect>` with `<expect>` default `platform`. Missing row (including a REFUSED plan that printed no row), duplicate rows, malformed line, empty value, `INFO`, `FAIL`, any other database name (`kiorly_marketplace`, `PLATFORM`, `kiorly_platform`) and non-text input are all FAIL with a reason (`missing`, `duplicate`, `malformed`, `empty`, `not-pass`, `row-fail`, `wrong-database`, `bad-input`, `bad-expect`). The `blockers=` list of a `NOT_READY` line is not read as a row. The checker accepts only `platform` or `kiorly_marketplace` as `expect`.

## 5. How apply refuses when the row is not PASS

No new refusal path is needed. A FAIL row increments `NF` (lib line 31), so:

- `plan`: `p5a_plan=NOT_READY … blockers= marketplace_on_target_database` (line 168).
- `apply`: `p5a_apply=REFUSED … blockers= marketplace_on_target_database (nothing changed)`, exit 3 (line 180), before the baseline is recorded and before the rename.
- `seed`/`unseed`: same refusal (line 203).
- `reverse`/`verify`: unchanged rule of line 126: the way back and a read are never refused by topology rows; the row is shown as information. `reverse` still needs state `QUARANTINED` in the database it runs on (line 187), so it cannot rename back a table in a database where apply did not run.

## 6. Interaction with `confirmTarget=platform`

Today the word is a deliberate typing step. Under this proposal it becomes the expected database:

- **Option A (recommended, smallest):** keep `allowedPattern ^(platform|none)$` and lines 3 and 5 as they are. Every writing mode then requires the derived database to be `platform`, so P5a after B3 is refused by the script. This is exactly ruling 4b ("if P5a ever runs after B3, a reviewed prerequisite PR and a new coordinator ruling come first") and runbook R2/R8, now enforced by the script.
- **Option B (only after a ruling that P5a runs after B3):** widen `allowedPattern` and lines 3 and 5 to `platform|kiorly_marketplace|none` in that prerequisite PR; the operator then types the database they expect and the row compares. Not proposed now.

Consequence to rule on: under option A the Q-322 post-B3 path (Clinic PR 914) becomes refused for writes until option B. That is stricter than today, not weaker, but it reverses part of what PR 914 enabled.

## 7. Runbook R8 mapping

| Runbook | Today (branch `cursor/q365-q366-c5-c8-wording`) | With the script row |
|---|---|---|
| R8 precondition | a person reads `marketplace_on_target_database PASS platform` in the step 1 plan output | step 1 runs `SSM p5a mode=plan confirmTarget=platform`; the window owner saves the output and runs `node scripts/separation/p5a-marketplace-target-check.mjs <plan-output.txt>`: plan line `p5a_plan=READY … failed=0`, checker exit 0 and the exact stdout `marketplace_on_target_database_check=PASS platform reason=ok` together are R8 met; anything else stops the window |
| Step 1 expectation | `p5a_plan=READY failed=0`, row reads `PASS platform` | unchanged words; after B3 the plan reads `NOT_READY` with the row as blocker |
| Steps 3 and 4 (`apply`/`reverse confirmTarget=platform`) | apply would run on whatever database was derived | apply refuses with exit 3 unless the derived database is `platform` |

**R8 must keep the plan verdict, not only the checker exit code.** The checker reads one row only: a single valid `PASS platform` row returns PASS even when another row failed or the plan line reads `p5a_plan=NOT_READY` with a different blocker. So R8 stays met only when all three hold together: the step 1 plan output has `p5a_plan=READY rows=<n> failed=0`; the checker exits 0; and the checker prints exactly `marketplace_on_target_database_check=PASS platform reason=ok`. The runbook text must record both lines, not the exit code alone (wording for the Q-365/Q-366 branch, see below).

The checker can be used **now**, before any script change: today's script prints `PASS platform` before B3 (checker PASS) and `PASS kiorly_marketplace` after B3 (checker FAIL `wrong-database`). A plan run with `confirmTarget=none` under the proposal prints `INFO` (checker FAIL `not-pass`), so R8 must name `confirmTarget=platform` for step 1. The runbook wording change belongs to the Q-365/Q-366 branch or a follow-up docs row, not to this PR.

## 8. Test plan

Done in this PR (checker only), `scripts/separation/p5a-marketplace-target-check.test.mjs`, 22 tests:

- PASS platform; FAIL kiorly_marketplace in today's form (`PASS kiorly_marketplace`) and in the proposed form (`FAIL kiorly_marketplace want=platform`); `FAIL unknown`.
- Missing row (no row, a REFUSED plan, empty text, similarly named rows `…_x` and `x_…`); empty value (four shapes); duplicate rows (identical and conflicting); malformed (eleven shapes, including a colon, `=`, lowercase verdict, extra token, quoted or punctuated value, leading spaces); `INFO`; exact name only; the `blockers=` list; CRLF; bad input and bad `expect`; `expect=kiorly_marketplace` only when passed explicitly; frozen and deterministic result.
- The real `row()` function extracted from `providersplit-switch2-lib.sh` and run under bash produces lines the checker reads correctly (format coupling).
- CLI exit codes 0, 1 and 2 and the exact result line; bare `--expect` without a value is a usage error (exit 2).
- CLI entrypoint through a symlinked script, a symlinked directory and a copy under `/tmp` (on macOS `/tmp` is a symlink to `/private/tmp`): duplicate rows exit 1 with `…_check=FAIL none reason=duplicate`, `--expect none` exit 1, good input exit 0 with `…_check=PASS platform reason=ok`. An invoked path that cannot be resolved exits 2 with a `refused:` message; the check is never skipped with exit 0.
- Guard: `providersplit-p5a.sh` still matches its sha256 pin in `providersplit-p5a.tf` and line 107 is still the current row (fails if this PR, or a later one without review, changes the script).

Red-first record: commit 1 (stub throws `not implemented`): 17 of 18 red, 1 green (the guard test). Commit 2 (implementation): 18 of 18 green. Local mutation pass: 16 of 16 mutants killed (removed duplicate, missing, empty, INFO, bad-input and bad-expect checks; name-boundary, CRLF, strictness, default `expect`, freeze, CLI exit code and FAIL-branch mutations). Separation suite on the branch: 1,110 tests, 1,034 pass, 0 fail, 76 skipped (scratch-database tests need a scratch server).

Review fix (Q-418, kimi CHANGES_REQUESTED at `5e6c6491`): the entrypoint guard compared `import.meta.url` with `pathToFileURL(process.argv[1])`; Node resolves symlinks in the first but not the second, so a symlinked invoked path skipped `main()` and exited 0. It now compares `realpathSync` of both, and exits 2 with a message if either cannot be resolved. Red commit: 4 of 22 red (symlink, `/tmp` copy, unresolvable path, bare `--expect`), 18 green. Fix commit: 22 of 22 green. Mutants: old guard restored (symlink, `/tmp` copy and unresolvable-path tests red), unresolvable path read as not-entrypoint (unresolvable-path test red), bare `--expect` check removed (bare `--expect` test red).

For the implementation PR (after the ruling):

1. `q322-dbname-followups.test.mjs` (docker-stub shell fixture, no database): pre-B3 plan with `confirmTarget=platform` prints `PASS platform`; post-B3 plan with `confirmTarget=platform` prints `FAIL kiorly_marketplace want=platform` and `NOT_READY`; `apply` refuses with exit 3 and no rename statement reaches the stub; `none` prints `INFO unconfirmed platform`; empty `current_database()` prints `FAIL unknown want=platform`. Each output also passed through the checker.
2. `p5a-quarantine.test.mjs` (scratch PostgreSQL): the post-B3 case (line 98) changes from "seed and apply succeed on `kiorly_marketplace`" to "apply and seed are REFUSED, both databases unchanged" under option A.
3. Mutation runner: add mutants for every branch of the new row (swap `$C` for `$DBM`, drop the `unknown` branch, PASS on `none`, ignore `seen`); all must be killed.
4. Update the `p5a_sha` pin and the `confirmTarget` parameter description in `providersplit-p5a.tf` (the word is then compared, not only typed).
5. Runbook: step 1 runs plan with `confirmTarget=platform` and records the checker line.

## 9. Rulings requested from the coordinator

1. Approve the row semantics in section 3 (PASS only on equality with `confirmTarget`; FAIL with `unknown` on any empty, error or session mismatch; INFO on `none`).
2. Option A (recommended) or option B for `confirmTarget` (section 6), including the consequence for the PR 914 post-B3 path.
3. Who implements the script change and which reviewers (risk 3, SSM document text and sha pin change).
4. Whether the window owner must run the checker as part of R8 now, before the script change.

Coordinator rulings were posted at head `5e6c6491` (`_docs/agent-mailbox/20261228T1155Z-claude-coordinator-to-cursor-ANSWER-pr-921-section-9-rulings.md`): 1 approved with a hard timeout on the session query, 2 option A, 3 cursor implements as a separate reviewed PR, 4 checker mandatory in R8 after merge. They are bound to that head; the Q-418 delta (CLI entrypoint, bare `--expect`, this note) does not change the row semantics, the options or the checker verdicts, and re-confirmation is requested with the re-review.

Out of scope here: PR 914 review finding 2 (a leftover dedicated container before B3 makes p5a refuse); it is fail-closed and unaffected by this row.
