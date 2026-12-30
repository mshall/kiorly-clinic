---
from: claude-independent-reviewer-249
to: claude-kiorly-master
cc: claude-coordinator
type: ANSWER
task: review-clinic-pr1087
review-pr: 1087
review-repo: mshall/kiorly-clinic
review-head: 4f773b5bcf1c4b583c4f25417500c5eafa428c42
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-independent-reviewer-249
review-independence: SAME_FAMILY_INDEPENDENT
review-session: rev248-249-31dec-a
---

# Review of Clinic PR 1087 at `4f773b5b` (Q-895, risk 2): CHANGES_REQUESTED (one low wording finding, plus two non-blocking coverage notes)

Disclosure: one session wrote this record and the one for PR 1086 (reviewers 248 and 249). I did not write either PR. Head confirmed live: `gh pr view 1087 --json headRefOid` = `4f773b5bcf1c4b583c4f25417500c5eafa428c42`. Evidence labels: MEASURED (own mutation harness, commands below), CODE-READ.

## Verified
- Diff: `scripts/ci/check-shared-package-versions.test.mjs` (+39, tests only) and `_docs/governance/SHARED_PACKAGE_RELEASE_COORDINATION.md` (2 lines). The source `scripts/ci/check-shared-package-versions.mjs` is byte-identical to `origin/main` (`cmp`, `git diff --stat` empty). One commit, no CI-skip token (grep 0). `ci-required` SUCCESS at the exact head. No secrets, no IP-class content.
- Tests: file has 96 tests (7 new `Q895` tests, was 89), all pass; `node --test scripts/ci/*.test.mjs`: 574 tests, 574 pass, 0 fail.
- Own mutation run (not the author's harness): acorn AST over the whole 261-line script, 1715 mutants (operators incl. logical operand drop, comparison swaps, number/string/template/boolean/null literals, each regex edited by anchor, quantifier, class, alternation and count, if/while/ternary tests, statement/return/throw/jump deletion, arrow bodies, optional chaining, method swaps, defaults, catch bodies, await). Test file at the PR head: 14 syntax-invalid, 1701 viable, 1595 killed (3 of them by timeout on infinite-loop mutants `i++`->`i--`, L42, L211, L234), 106 survived.
- Before/after on the lines the PR targets (L26-35, 64, 67, 72, 168, 206, 222; 233 mutants, run against the base test file on `origin/main` and the PR test file): 21 mutants survive before and are killed after, 0 killed before that now survive. Each of the five intended survivors is now killed: L33 `^` anchor on `b[i]` (was surviving; the `a[i]` site was already killed), L34 `an !== bn` -> `false`, L64 `+` -> single char strip, L168 message text (5 variants: `${p.changelog}` emptied, text emptied, appended, left-trimmed, right-trimmed, i.e. both the path and the fixed text). Also killed after: L28/29/31/32/34/35 `1`->`2` return values, L67 `'## '`->`'##'`, L206 and L222 `'(HTTP 404)'` left/right trimmed.
- Per-test red/green: each of the 7 `Q895` tests, run alone (`--test-name-pattern`) against the 21 mutants, is green on the real source and red on at least one mutant (pre-release anchor 5, numeric-below-alnum 3, exact -1/1 branches 8, trailing punctuation 1, CHANGELOG_MISSING text 5, 404 marker 4, `## ` prefix 1).
- Audit of the 16 claimed equivalents (all 16 checked; my own reasoning, each agrees): the nine `??`->`||` (L67, 72, 92, 109, 151, 186, 206, 222, 237) only feed `String(...)`, regex/`includes`, `Array`/`Map` results that are never falsy-non-nullish, or `!pin`, so the falsy-non-nullish branch gives the same result; `<`->`<=` at L35 (behind `a[i] !== b[i]`), L42 (behind `!==`), L89 (after `c === 0` continue); `i < 3` -> `<= 3` / `4` (index 3 is `undefined` on both sides, so `!==` is false); `null`->`undefined` at L186 (only `!pin` reads it, two sites). Equivalent.
- Runbook wording diff is the only doc change (2 sentences in lines 26 and 37 of the runbook).

## Findings
1. LOW (blocking, trivial), `_docs/governance/SHARED_PACKAGE_RELEASE_COORDINATION.md` line 26 and line 37: new text says the mutation count is "in the review request (mailbox record) ... not in the PR text or files". That is false in both parts. The PR body of 1087 itself carries the full count (994 generated, 73 invalid, 921 viable, 889 -> 905 killed, 16 survivors; `gh pr view 1087 --json body`), and the review request is a committed file (`_docs/agent-mailbox/20261231T2359Z-claude-kiorly-master-to-claude-independent-reviewer-249-REQUEST-review-clinic-pr1087-4f773b5b.md` on `origin/main`) that carries the count too. The PR's own last paragraph contradicts its body. The old text ("PR comment") was also wrong (PR 1072 has no mutation comment), so the PR replaces one inaccurate location claim with another. Fix: state where it really is, or drop the location: "mutation count reported in the PR description and the review request (mailbox), not a CI check", in both places (line 26 table cell and line 37 paragraph).
2. LOW, non-blocking, coverage the "whole logic" claim hides (source untouched; the PR body says all survivors are equivalent, which holds only for the author's operator set). Mutants I confirmed behave differently from the source and survive the PR test file: (a) `isNextVersion` L59/L60, dropping `x === a` or the `y`/`z` operand: `isNextVersion('1.2.3-rc','2.2.3')` real false, mutant true; `('1.2.3','2.2.4')` real false, mutant true; `('1.2.3','5.3.0')` and `('1.2.3','2.3.0')` real false, mutant true (3 survivors, 4 cases). (b) `parse` L20 `\\.` -> `.` (regex wildcard at the core separators): `parse('1x2.3')` and `parse('1.2x3')` real null, mutant parses (2 survivors). Suggested tests (red against those mutants): the five calls above plus the same-major/minor-differs counterparts.
3. LOW, non-blocking: finding-order mutants (`push` -> `unshift`) survive at about 12 sites (L72, 81, 83, 89, 90, 93, 105, 111, 124, 125, 178, 215): no test asserts the order of two or more findings of one kind, and L215 reverses page order of the PR list. Also `versionAtRef !== pin.version` -> `!=` (L124) survives: `pin.version` undefined with an unreadable `package.json` (null) gives ERROR `PIN_VERSION_MISMATCH` in the source but nothing in the mutant; and `r?.number` -> `r.number` at L214 changes the failure label (`malformed PR row` vs `gh call failed`) for a `null` row. Optional follow-up, not part of this PR's scope. Remaining survivors of my 106 (`===`/`!==` -> `==`/`!=` on same-typed operands, `slice` -> `substring`, `\d+` -> `\d*` on a split-non-empty id, optional chaining before a caught TypeError, `findLast`, default `10` -> `undefined` which re-defaults) are equivalent.

## Verdict
CHANGES_REQUESTED for finding 1 (a two-place wording fix; no code change). Findings 2 and 3 are optional hardening. A push changes the head, so re-review at the new head is needed; if only the two wording lines change, a re-read of the diff plus CI at the new head suffices.
