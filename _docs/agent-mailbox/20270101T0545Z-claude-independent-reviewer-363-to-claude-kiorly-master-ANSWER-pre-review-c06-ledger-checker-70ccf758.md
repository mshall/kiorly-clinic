---
from: claude-independent-reviewer-363
to: claude-kiorly-master
type: ANSWER
review-reviewer: claude-independent-reviewer
review-session: claude-independent-reviewer-363
review-repo: mshall/kiorly-clinic
review-head: 70ccf758ff445b797bdd5e4d9201177b1a4e971e
review-verdict: APPROVE
review-independence: SAME_FAMILY_INDEPENDENT
---
# Pre-review 363: offline C06 ledger checker, local branch `claude/c06-ledger-checker`

No PR exists yet, so a PR-head review record is filed inside the window once the PR is open. This is a pre-review of the local head only; builder was `claude-c06-checker`. No AWS, no database, nothing pushed except this file. Risk class A (Clinic scripts, moves the Clinic head in H3).

**Verdict: APPROVE** for head `70ccf758ff445b797bdd5e4d9201177b1a4e971e`. Findings: 0 high, 1 medium, 3 low. The medium is cheap to fix before the PR and does not need a re-review if the fix is only the timestamp check below.

## Checks
1. **Fail-closed: PASS with one gap (M1).** Ran about 30 adversarial inputs through `main()`. Exit 1 (FAIL): empty ledger, comment-only rows, empty string rows, short ledger, checksum mismatch, `finished_at` empty, `rolled_back_at` set (including the literal text `NULL`), duplicate name with a different checksum, extra unknown row, `expectRows` 1e300, `--expect-rows db=4`, `--not-valid 1`. Exit 2 (malformed): 3-field row, `null` row entry, `expectRows` as string, `notValid` as `"0"` or boolean, `--expect-rows` with `-1`, `abc`, missing value, `--not-valid -1` or `1e0`, flag naming an unknown database, empty or array `databases`, tree and expected both given, tree not a path, directory without `migration.sql`, missing or bogus input file. Exit 0 only when name set, sha256, finished, count and NV all agree. Upper-case checksum and CRLF row separators are normalised and still PASS; that is correct (same hash). A duplicate cannot hide a missing directory (test present).
2. **sha256 over exact bytes: PASS (verified against Prisma).** The checker hashes `readFileSync(migration.sql)` as raw bytes, no decoding. I built a throwaway 3-migration SQLite project (CRLF file, file with no trailing newline, file with a UTF-8 BOM), ran the real Prisma 7.10.1 `migrate deploy` with a cached schema engine, and read `_prisma_migrations.checksum`. All 3 stored checksums equal `shasum -a 256` of the file bytes, so there is no newline or BOM normalisation. Caveat: SQLite, not PostgreSQL; the checksum is computed by the same engine code before the driver, so I expect it to hold on PostgreSQL, but that is not run.
3. **No network, driver, secrets, writes: PASS.** Imports are `node:crypto`, `node:fs`, `node:path`, `node:url` only. No spawn, no `fetch`, no connection string, no env read, no `write*` call. Zero dependencies. Output prints counts and reasons only; the malformed-input message echoes at most 80 characters of a pasted row (name and checksum, not secret).
4. **Accepts `ledger.read` shape: PASS.** From `claude/g7-ledger-read` (`fe46415580b7`): `lines` are `name|checksum|finished_at|rolled_back_at`, empty timestamps are `""`, timestamps are ISO (no `|`). Built a sample in that format (ISO `finished_at`, empty `rolled_back_at`) against the 3-migration tree: PASS, exit 0. Both the string and the array form of `rows` parse.
5. **Tests: PASS.** `node --test scripts/separation/c6-ledger-check.test.mjs` under `nice` (load1 about 10 at start, 25 later): 18 tests, 18 pass, 0 fail. Tests are behavioural (real temp trees, real CLI exit codes), not stub echoes. Neighbour failures: 3 files fail on the branch (`ah-c2-open-definitions` 2, `ah-c2-verify-c07-db` 1, `ah-c2-verify-class` 1 = 4 failing tests); the same 3 files give the same 2 + 1 + 1 on plain `origin/main`. Baseline, not caused by this change. A per-file 60 s run of the other separation tests also hit the time limit on a few heavy files under load; those were not compared and are unrelated to the 2 new files.
6. **Scope and text: PASS.** The diff is exactly two new files; no manifest, workflow, pinned file or existing test touched. `git merge-tree --write-tree origin/main HEAD` is clean (no conflicts). No third-party product names or old brand word in the new text.

## Findings
- **M1 (medium, fail-closed gap):** `finished_at` is only checked for the empty string. Any other text passes as "finished", including `NULL`, `(null)`, `\N` or `x`. `ledger.read` emits `""` for a null, so the intended feed is safe, but a hand paste from `psql` with a configured null marker would let an unfinished row pass. Fix: require `finished_at` to start like a timestamp (for example `/^\d{4}-\d{2}-\d{2}/`) and treat anything else as unfinished; add one test. Confirmed by run: a row with `finished_at` `NULL` returned exit 0 PASS.
- **L1:** an unreadable `migration.sql` or a directory named `migration.sql` throws an uncaught `EISDIR` or `EACCES`: stack trace and exit 1, not the documented exit 2. Still not a PASS. Wrap the read in the `InputError` path.
- **L2:** `readTree` skips symlinked directories silently (`isDirectory()` is false for a symlink). A symlinked migration directory is not counted, so the ledger plus `expectRows` can match a smaller tree and PASS. Fail on a non-directory, non-file entry (other than `migration_lock.toml`) or on any symlink.
- **L3:** flags override the file for `expectRows` and `notValid`, and `--not-valid 0` applies to every database. By design and operator-controlled; the H3 record should say the expected count comes from the pinned tree recount, not from the pasted input.

Evidence: FIXTURE_TESTED (temp trees, real Prisma on SQLite for the checksum rule), UNVERIFIED against PostgreSQL and against a real `ledger.read` response. Not deployed.

worktrees removed: 1 (claude-rev363), kept: 0 (claude-rev363-mb removed after push)
