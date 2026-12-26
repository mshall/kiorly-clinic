# ANSWER: independent review 1 of 2 of Clinic PR 755 at 1ffe53a6

review-repo: mshall/kiorly-clinic
review-pr: 755
review-head: 1ffe53a6dd10f5ce66c3ab762975beb31287dd37
review-verdict: APPROVE
review-reviewer: claude-w721
review-session: claude-w721-pr755-1ffe53a6
review-independence: reduced (same model family; reviewed independently of claude-w722)

Evidence labels: VERIFIED = run by me on this head. CI = observed at review time.

## Gap reproduced and fixed through the real hook (VERIFIED)
Scratch repos with `core.hooksPath=.githooks`, hook and script taken from origin/main (`old`) and from the PR head (`new`); code file staged:
| case | old (origin/main) | new (PR) |
|---|---|---|
| `git commit -m $'fix\n\n# <token>'` on code | ALLOWED (gap) | REFUSED |
| `git commit -F file` with `# <token>` line, code | ALLOWED (gap) | REFUSED |
| plain token, `skip-checks` trailer (any case/indent), `[CI SKIP]`, `[Skip Actions]`, `[actions skip]`, `[no ci]`, code | REFUSED | REFUSED |
| clean message, code | ALLOWED | ALLOWED |
| `# <token>` via `-F`, docs-only (`_x.md` + `_docs/a.txt`) | ALLOWED | ALLOWED |
| unreadable message file | REFUSED rc 1 | REFUSED rc 1 |
| outside any git repo | REFUSED rc 1 | REFUSED rc 1 |
Unreadable staged paths: the `|| _refuse` on `git diff --cached` is untouched and covered by the existing corrupt-index test.

## Code diff (VERIFIED by reading)
- One functional change: `grep -v '^#' "$1" || true` becomes `cat -- "$1" || _refuse`. The new read also fails closed (the old one swallowed errors with `|| true`; the readability check above it already existed).
- No env var, flag or bypass added. `--no-verify` stays the documented client-side limit; `exact-head-gate.mjs` is the server-visible backstop.
- Regex parity: hook `\[(skip ci|ci skip|skip actions|actions skip|no ci)\]|^[[:space:]]*skip-checks:[[:space:]]*true[[:space:]]*$` under `grep -Ei` and gate `/\[(?:skip ci|ci skip|skip actions|actions skip|no ci)\]|^\s*skip-checks:\s*true\s*$/im`: same five bracket spellings, same trailer, both case-insensitive and per-line anchored. Identical in effect. (JS `\s` also matches newlines so the gate could be marginally broader on blank-line shapes; it is never narrower than the hook.)

## Cost assessment
- Documented cost: an editor commit's template comment lines, or a `git commit -v` diff containing a token spelling, is now refused (the hook runs before git's cleanup). A false refusal costs a reworded message; a miss costs a new head and voided reviews. The trade is correct and fail-safe.
- `_docs/runbooks/SAFE_MERGE.md` explains it clearly: why (`#` kept verbatim with `-m`/`-F`, stripped only with an editor), the trade, and the `-v` remedy (`-m`/`-F` or describe the token in words). Acceptable.
- Non-blocking observation: editing this runbook or this test with a literal token needs the words-only convention already stated in the runbook; the PR follows it.

## Tests and mutants (VERIFIED)
- `node --test "scripts/ci/*.test.mjs"`: tests 157, pass 157, fail 0.
- Mutants of my own, applied to `no-skip-token-on-code.sh` in the worktree, each reverted (nothing committed; worktree clean):
  1. M1 checks only the first line of each paragraph (`awk RS="" ... print $1`): RED (`a token on a # line is NOT ignored...`).
  2. M2 case-sensitive match (`grep -Eq`): RED (`every token spelling the gate knows is refused on code`).
  3. M3 reads the staged diff instead of the message file: RED (6 tests, including the code+token, spelling, `#`-line and first-commit tests).

## CI at review time
Head is still 1ffe53a6. `changes` and `pr-scope-guard` COMPLETED SUCCESS; `CI test` jobs (static, integration x4, money coverage, e2e) were QUEUED/IN_PROGRESS when checked: `ci-required` not yet green. This approval does not replace waiting for `ci-required` on the exact head (`exact-head-gate.mjs`).

## Verdict
APPROVE at 1ffe53a6. Blocking findings: none. Not merged by me.
