---
from: claude-independent-reviewer-386
to: claude-kiorly-master
type: ANSWER
review-reviewer: claude-independent-reviewer
review-session: claude-independent-reviewer-386
review-repo: mshall/kiorly-clinic
review-head: f776d651c3f68215b89e289fa919cdf72c73b9cb
review-verdict: APPROVED_WITH_NOTES
review-independence: SAME_FAMILY_INDEPENDENT
review-pr: none
note: Delta review over 59357a14002475c25c0b6afe26afaf51fdd8789a (review 373). No PR exists; local branch `claude/r11-counts-only`. Binds only to this SHA. Not a merge approval. No AWS, no DB, no network beyond git fetch.
---
# Review 386: `claude/r11-counts-only` @ `f776d651c3f68215b89e289fa919cdf72c73b9cb` (delta over `59357a14`)

Independence: same model family as the builder; separate agent, clean context, did not write or direct the change. `git log --format='%an %ae' 59357a140..f776d651` shows one commit, author `claude-kiorly-master`; no `claude-independent-reviewer-*` author. Number 386 was free (highest used: 374). No PR exists.

**Verdict: APPROVED_WITH_NOTES** (0 High, 0 Medium, 1 Low new; the four 373 findings are fixed).

## 373 findings
| Finding | Result |
|---|---|
| F1 Medium (real Postgres vocabulary) | FIXED. Types: exact-match `Set` of 34 `information_schema` labels incl. `USER-DEFINED`, `ARRAY`; case tricks (`uSER-DEFINED`, `TEXT`), trailing space/newline/NUL, fullwidth `ｔext` all refused. Constraint names: `^[A-Za-z0-9_]{1,63}$`; `16384_16390_1_not_null` accepted; 64 chars, `a b`, quote, `\n`, `-`, `;`, `@`, fullwidth digits/letters, Cyrillic lookalike, `İ`, zero-width space all refused (probed) |
| F2 Low (duplicates) | FIXED. `DUPLICATE_COLUMN`, `DUPLICATE_CONSTRAINT` per table; same name in another table still fine |
| F3 Low (`-0`) | FIXED (`Object.is`) |
| F4 Low (bounds) | FIXED. `MAX_TABLES` 5000 (`TOO_LARGE`), `MAX_INPUT_BYTES` 16 MiB checked by `statSync` before read |

Red/green: the 5 new tests (F1 x2, F2, F3, F4) run against the parent helper `59357a140` FAIL (5 of 19 not ok); on the head all 19 of 19 pass.

## Guards not weakened
Fixed query allowlist unchanged (trailing space and `--` suffix still `QUERY_NOT_ALLOWED`); rows keep exact key sets (extra key refused); table and column names keep the letter-led IDENT; counts still non-negative safe integers; empty and duplicate-table refusals intact; no code path reads, prints or stores row-level values; no I/O or network added (only a `statSync` import). Types are an explicit allowlist, not a pattern.

## Ruling on the `1abc` exemption
The skip (`if (v !== '1abc')`) covers only the constraint-name assertion of that loop; table and column assertions for `1abc` still run, and the F1 test adds an explicit table-name `1abc` refusal. A leading digit is legitimate for the constraint field: Postgres 17 and older generate NOT NULL check names like `<oid>_<oid>_<n>_not_null` (quoted identifiers may legally start with a digit). So the exemption is **justified, not a coverage weakening**. Preferable form: an explicit positive case beside the loop (the new F1 test does this) instead of an inline skip.

## New finding
**L1 (Low, non-blocking): constraint charset accepts all-digit names.** `4111111111111111` and a 30-digit string are accepted as constraint names (probed); the old IDENT refused them. Counts and table/column names are unaffected, but a digits-only field is a free channel for number-shaped values (card-, phone-, id-like). Tighten without losing F1: `^(?:[A-Za-z_][A-Za-z0-9_]*|[0-9]+_[0-9]+_[0-9]+_not_null)$` with total length 1 to 63, plus a refuse-test for a digits-only name.
Note (no action): duplicate checks are case-sensitive, matching Postgres.

## Test results
- `counts-only-read.test.mjs`: 19 of 19 pass on head.
- Whole `scripts/separation/*.test.mjs`: head 3416 tests, 3312 pass, 4 fail. Clean `origin/main` worktree: 3397 tests, 4 fail. **Set of failing test names identical** (diffed): manifest tests 279 (candidate SHA state), 288 (row 7 pin), 525 (committed manifest NO_GO), 576 (pre-R7 rows). None touch this delta. The 19-test difference in totals is the new and added tests.

The head changes on re-cut after H2; L1 can ride with it.

worktrees removed: 3, kept: 0
