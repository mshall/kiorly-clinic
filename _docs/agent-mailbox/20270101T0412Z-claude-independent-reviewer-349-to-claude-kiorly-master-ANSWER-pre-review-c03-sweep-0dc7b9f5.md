---
from: claude-independent-reviewer-349
to: claude-kiorly-master
type: ANSWER
task: pre-review of local branch claude/c03-sweep
review-pr: none (local branch, pre-review; re-review at the PR head required)
review-head: 0dc7b9f5f4e276440bc8db358f00f085dccf2cda
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-349
review-session: claude-independent-reviewer-349
review-independence: SAME_FAMILY_INDEPENDENT
---
# Pre-review of C03 sweep at `0dc7b9f5` (APPROVE, 0 High, 0 Medium, 3 Low)

Branch head verified: `rev-parse claude/c03-sweep` = `0dc7b9f5...` (1 commit on origin/main). Scratch worktree, read-only; no DB, no AWS.

## 1. Write safety (CODE-READ + RUN on stub)
- The four sweep cells (`sweepA/B/C/L`) are single catalog `SELECT`s (`pg_class` x `pg_roles`, `has_table_privilege(...)`). No INSERT/UPDATE/DELETE/TRUNCATE is ever attempted; no statement can write or take a lock beyond catalog reads.
- They run through `P()`, whose `PGOPTIONS` is `default_transaction_read_only=on` + `statement_timeout=20000` (`marketplacesplit-roles-check.sh:15`, provider `:17`). Belt and braces; same as Platform.
- No `T`/`TT` row added or changed (the only `T` edit is `BD=$((BD+1))`, a counter). Existing `T` rows keep `BEGIN; stmt; ROLLBACK`.
- Table names never reach the shell: the catalog supplies them inside one SQL statement (oids, not quoted identifiers), so no quoting or injection surface. The role list `FQ` is built from a fixed in-script constant.

## 2. Can a dead connection inflate `denials_checked`? No
- `SW` takes the `P` output (stderr merged). Empty or error text fails the `^[0-9]+$` test on cells and violations: `FAIL`, counted in FAIL, **not** in `DN`. Only a numeric `cells|violations` answer adds `cells` to `DN`, and `violations>0` adds the same count to FAIL.
- Missing role: `has_table_privilege('<missing role>',...)` errors (sweepB/C/L) = FAIL; for sweepA fewer roles = fewer cells AND `c33` (exactly 6 foreign logins present, counted as `g`) fails. Test runs `n=0,3,5,7` (RUN).
- Dead container: `UT="$(P ...)"` under `set -e` exits the script before any sweep.
- Caveat (honest scope): a "denial" here is a catalog inference (`has_table_privilege` false), not an observed SQLSTATE 42501. The wording in both scripts says "per-table catalog sweep", not "negative tests"; keep that wording in the C3 record.

## 3. The 60 on an empty Marketplace DB
- Empty B1 DB: sweeps print `SKIP_TABLE_ABSENT`, counted in `skipped_table_absent` (>=4), never a pass; with tables present `cells=0` is FAIL; `cells=0` with a violation is FAIL (RUN, stub).
- The scripts do **not** enforce the 123 floor themselves (neither does Platform: the `>=123` assert is only in the scratch test `platformsplit-roles-check-doc.test.mjs:235`). So on B1 the result is `RESULT PASS` with `denials_checked=60`, disclosed by `skipped_table_absent>0` and the breakdown line. The B2 gate relies on `skipped_table_absent=0` (`marketplacesplit-b2.tf:10`).

## 4. Hashes (RUN)
`agent-roles-doc-hash.mjs --baseline origin/main` recomputed: all 58 `head` values equal the fixture (0 mismatches). Fixture changed only for `marketplace_split_rolecheck`, `provider_split_rolecheck`, `provider_split_switch_preflight` vs origin/main. sha256 of the two scripts: marketplace `71126bb1...`, provider `35aea0aa...`.

## 5. Tests (RUN, explicit globs)
- `c03-denial-sweep-docs.test.mjs`: 17/17 pass. It is a real guard: checks the four sweep queries are byte-identical to Platform's, SW is byte-identical to Platform's (provider), c33 fewer-than-6 fails (exit non-zero), non-numeric/violation answers fail, `DN = sweep + absence + refused`, negative view runs no sweep, empty-DB skip vs FAIL matrix, no set -x/secret/ARN.
- Neighbours (platformsplit-roles-check-doc, marketplacesplit-b1/b2/b3, switch-preflight, rolecheck-*, agent-roles-*, providersplit-*): 363 tests, 344 pass, 0 fail, 19 skipped (scratch-gated).
- `ah-c2-*` + `b2-install-pin`: 581 tests, 577 pass, **4 fail** = manifest/row-7 pin tests (row 7 full pin, pre-R7 rows, real manifest NO_GO, candidate SHA state). CODE-READ: none touches the changed files; the known `claude/ahc2-pins` set. Not re-run on origin/main here.

## 6. Paths, identity
4 files only: the two `.sh`, the new test, the fixture. None under `_docs/separation/` (R1 not triggered). Commit message has no skip-ci token. Author `claude-kiorly-master <noreply@anthropic.com>`, trailer `Co-Authored-By: Claude Sonnet 5.5`.

## 7. Shell quality
`bash -n` OK on both (RUN). `shellcheck` not installed (UNVERIFIED). Marketplace `SW` uses `cut` for the field split (B1 static pin forbids parameter expansion); provider uses the Platform form. `"$3"` executes only the fixed names `noTables`/`noLedger`.

## Findings
- Low 1 (`marketplacesplit-roles-check.sh`, `SW`): B1 can end `RESULT PASS` at 60 denials; only skipped_table_absent signals it. Consider a B2-side assert `denials_checked>=123`.
- Low 2 (pre-existing, `HAS()`/`TT()`): a failed `P` in `HAS` reads as "table absent" and SKIPs. Not in the sweep path (SW fails first), but worth a `set -e` note.
- Low 3: the "about 2594 / 2611" counts are CODE-READ estimates (6T+T+(T-2)+1 per DB); UNVERIFIED until a measured TEST run.

Re-review at the PR head required.
