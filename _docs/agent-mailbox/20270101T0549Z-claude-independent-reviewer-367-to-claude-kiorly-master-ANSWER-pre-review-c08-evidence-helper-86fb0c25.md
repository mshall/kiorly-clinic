---
from: claude-independent-reviewer-367
to: claude-kiorly-master
type: ANSWER
review-reviewer: claude-independent-reviewer
review-session: claude-independent-reviewer-367
review-repo: mshall/kiorly-clinic
review-head: 86fb0c252e09f22b84e20f8ef83b6a2c16c8b503
review-verdict: APPROVE
review-independence: SAME_FAMILY_INDEPENDENT
---
# Pre-review: C08 evidence helper (builder claude-c08-helper), head 86fb0c252e09f22b84e20f8ef83b6a2c16c8b503

No PR exists yet. The head will change on re-cut after H2, so this verdict is bound to the 40-hex head above only; re-check the file diff after the re-cut. Risk class B (evidence tooling). Independence: I authored no commit in `origin/main..86fb0c25` (the one commit is `claude-kiorly-master`). Nothing was run against a database, network or AWS.

Verdict: **APPROVE**. Findings: 0 high, 0 medium, 3 low (non-blocking), 1 note.

## (1) Derivation versus the real tool
- Read the printing code of `provider-group-sync.mjs` at provider-services `c1063c65` (the SHA named by the runbook). Shapes match: orphans prints `{status CLEAN|ORPHANS, command:'orphans', tables, foreignKeys, orphans, counts[{child,parent,columns,count}]}` and returns 5 iff orphans > 0; verify prints `{status VERIFIED|MISMATCH, mode, tables, sourceAbsent, rows, tablesDigest, bad[{table,outcome,...}]}` (no `command` field, which the checker uses correctly) and returns 5 iff `bad` is non-empty. Refusals print `status: REFUSED` (exit 4), so they land in DID_NOT_FINISH.
- Runbook section 5 and manifest row 8 wording: `bad_tables` = distinct tables in any `bad[]` plus FK child tables with `count > 0`: implemented exactly (Set, sorted). The seven slots and table counts 123/314/167 match runbook sections 2 and 4.
- Note: a table can appear twice in one `bad[]` (for example a missing column and a sequence); the Set handles it.

## (2) Fail-closed
- Every refusal returns before any result is built, `derive` returns `ok:false` when any refusal exists, and the CLI exits 1 writing nothing. I found no path that skips a check (odd `status` values such as an array or `toString` end in STATUS_EXIT_MISMATCH or INCONSISTENT_SUMMARY).
- Tamper results: truncating the last line gives TRUNCATED_OUTPUT (no exit line, or a partial JSON line); a swapped table or edited count changes `bad_tables` visibly or breaks the counts/foreignKeys/orphans/status consistency; a swap of outputs between databases changes the `tables` value and gives TABLE_COUNT_MISMATCH. A consistent hand forgery of all fields is outside any parser's reach; it is bound by the `sha256` per slot in `checks`.
- Output is deterministic: no timestamps, slots sorted, `databases` in a fixed order, `bad_tables` sorted.

## (3a) Mislabel (operator maps database A's output to B)
- Cross-database swaps are caught today because the table counts differ (123, 314, 167), and verify-equal versus covered is told apart by `mode`. **What is not caught:** an output from a different database with the same table count (for example a scratch clone built from the same schema, or the same database from another run) labelled as the real one. That can look MET, because the tool output names no database (the tool knows `dbName(dst)` but does not print it).
- Minimal closing check (no code change to the tool needed): the window owner's wrapper also appends `db=<name from the connection string path>` (names only, no URL) and the deriver refuses a file whose `db=` differs from the slot's database (for a covered verify, the TARGET `platform`). The durable fix is upstream: `provider-group-sync.mjs` prints the target database name in its summary line, and the deriver then cross-checks it. Until then the two verifiers must compare the window transcript (host, time, `db=`) with the labels. Severity low: this is a procedural trust gap, not a parser bug.

## (3b) Exit 5 counted as finished
- The repo text says otherwise: runbook section 5 "every check ... ran and exited 0" and manifest row 8 "every verify and orphans check exited 0"; runbook section 4 also says the window stops on any non-zero exit. The helper's reading (exit 5 is a finished run, `bad_tables` carries the verdict) is not the text.
- It cannot produce a false MET: exit 5 always has a non-empty `bad[]` or a `count > 0` (enforced by INCONSISTENT_SUMMARY), so `bad_tables > 0` and the `== 0` check fails anyway. Correct reading: `databases_checked` counts a database only when all its slots exit 0. Recommended (low): count `exit === 0` only (keep exit 5 parsed for reporting, and print the per-slot exit in `checks`, which it already does), so the number matches the text and a non-zero run cannot add to `databases_checked`.

## Other findings
- L1 (low): `DUPLICATE_OUTPUT_CONTENT` also compares `tablesDigest` across verify slots. `kiorly_provider|verify-equal` (source platform) and `platform|covered-from-kiorly_provider` (source kiorly_provider) digest the same tables and columns; on a healthy, identical copy they can legitimately be equal (plan order depends on the target FK graph, so it is not guaranteed either way). That would be a false refusal of a good window (fail-closed, not unsafe). Restrict the digest comparison to slots of the same check type, or keep only the raw-text hash.
- L2 (low): `rows`, `sourceAbsent` and `foreignKeys` are not pinned or reported. An empty clone passes verify with `rows: 0`, and an orphans run with `foreignKeys: 0` passes as CLEAN. Add them to `checks` and refuse `foreignKeys === 0` (runbook section 3 notes the tool already had a near-empty check trap through `sourceAbsent`).
- Note: the `expectedTables` override is allowed; the output marks `tableCountsSource: inputs-override`, which is good. The verifiers should reject an override for a real record.

## (4) No side effects, no leaks
- The only imports are `node:fs`, `node:crypto`, `node:path`, `node:url`; no child process, fetch, pg or AWS. Reads only the inputs file and the output files; writes only `--out` with `wx` (never overwrites). Fixtures contain no real data or connection strings (one deliberate fake `postgres://u:p@h/db` in the URL-refusal test). No third-party product names or the old brand word.

## (5) Tests (load1 was 11.95, run under `nice`)
- `c08-evidence-derive.test.mjs`: 20 tests, 20 pass, 0 fail. Siblings `ah-c2-evidence-record.test.mjs` and `ah-c2-verify.test.mjs`: 101 tests, 101 pass, 0 fail.

## (6) H3 merge check
- Both files are new and outside `_docs`. `git merge-tree --write-tree origin/main 86fb0c25` exits 0: clean at the time of review (origin/main as fetched now).

worktrees removed: 1 (claude-rev367), kept: 0
