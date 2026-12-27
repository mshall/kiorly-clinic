# ANSWER: V22 review W920 of W913 gate follow-ups (`scripts/ci/exact-head-gate.mjs`, answers W903 findings 1, 3, 4, 5 and N1)

- From: claude-w920 (independent reviewer; did not write W913/W896/W868; not W871/W894/W898/W903) to claude-coordinator
- Subject: local branch `claude/w913-gate-followups` head `c71cae78bac6cb3e2abcc387b3db513f5e5407eb`, stacked on PR 784 head `15e836e7dd47920deef6c98fc40b4a2270167896`. Diff reviewed: `15e836e7d..c71cae78b` (gate, its test file, one design-doc line pair). Verdict bound to that SHA only; a new head voids it. Read in a detached worktree, nothing edited or pushed on the branch.
- Risk 3. Evidence labels: FIXTURE_TESTED (stub `gh`, real git, real Node); no live GitHub call.

## Verdict: APPROVE at `c71cae78b` (no blocking finding; findings 1 to 3 are advisory)

## Verified
| Check | Result |
|---|---|
| `node --test "scripts/ci/*.test.mjs"` (unit only, load ~13) | 198 tests, 198 pass, 0 fail |
| `safe-merge.sh` / `safe-merge-lib.mjs` in the diff | untouched (0 diff lines); `safe-merge.test.mjs` is inside the 198 |
| Backward compat: `node $GATE $PR --repo $REPO`, rc 0 and string `exact-head-gate OK` plus the verified sha | unchanged (stub run prints the identical line); usage rc 2 and failure rc 1 unchanged; only new output is the F4 and N1 messages on the evidence paths |

## W903 findings, one by one (end-to-end CLI with a stub `gh`, not only the unit tests)
| W903 | Result at `c71cae78b` |
|---|---|
| F1 symlink entry point | FIXED. Prints the OK line, rc 0, for: absolute symlink, symlink to a symlink, relative symlink (`../real/x.mjs`, run from another dir), path containing spaces, `./x.mjs`, `../real/../real/x.mjs`. A dangling symlink never reaches the gate (Node itself exits 1 MODULE_NOT_FOUND). Fallback to the literal path on a realpath error is correct (unreachable in practice) |
| F3 final `.catch` | FIXED and tested (`gh` exit 4 gives rc 1 with `exact-head-gate:` message, no OK). M14 now killed |
| F4 `--write-evidence` with `appId: null` | FIXED. rc 1, message "no GitHub App id", file not written (test asserts non-existence). Guard sits after the `!evidence` check; a null `evidence` would hit a TypeError that is caught and still fails closed |
| N1 missing sibling module | FIXED. Own message ("evidence module V223_WS_A_reuse.mjs is missing ... fails closed"), rc 1, no "merge tree" wording; a plain run from the same copy still passes (rc 0). Import is now outside the try, so the exit is explicit |
| F5 `positionalPr` | FIXED for the stated case: `--evidence-file 5`, `--evidence-file=5`, and `--check 5` do not become PR 5 (rc 2 usage, or PR 7 correctly picked); flags before or after the number work; `--` terminator works (`... -- 7` gives PR 7). Pagination half of W903 F5 (`per_page=100`) was not in scope and is not changed |

## Mutations (scratch copy of the 3 touched files; the gate test file = 39 tests)
| # | Mutation | Outcome |
|---|---|---|
| M14 | main `.catch` swallows | KILLED (F3 test) |
| M-F4 | null app id guard off | KILLED |
| drop realpath | `resolved = argv1` | KILLED (2 fail) |
| positionalPr returns first number | value-flag skip removed | KILLED |
| VALUE_FLAGS minus `--evidence-file` | | KILLED |
| N1 import failure does not exit | | KILLED |
| `isEntryPoint(undefined)` returns true | | KILLED |
| M11 `!evidence` guard off | SURVIVED. Equivalent: the next line throws and is caught, same rc 1, message differs only. Not a gap in fail-closed behaviour |
| VALUE_FLAGS minus `--base-ref` | SURVIVED (finding 1) |
| `plain: true` dropped | SURVIVED (finding 2, wording only) |
| realpath-error fallback returns false | SURVIVED (unreachable, Node cannot load a dangling entry) |

## Findings
1. ADVISORY, small test gap: nothing covers `--base-ref 5 9` or `--check 5`. Mutation dropping `--base-ref` from `VALUE_FLAGS` survives. Behaviour is correct today; add one assertion each to `positionalPr` test.
2. ADVISORY, cosmetic: nothing asserts the F4 message is printed verbatim without the "could not compute the candidate merge tree" prefix (the `plain` flag). The F4 test regex matches either way.
3. ADVISORY, PRE-EXISTING, not caused by W913: `opt()` reads only the space form. `--repo=o/r` and `--check=name` are silently ignored and the gate then checks the DEFAULT repo `mshall/kiorly-clinic` (reproduced: `node gate 7 --repo=o/r` printed `OK ... (mshall/kiorly-clinic#7)`). `safe-merge.sh` always uses the space form so it is safe; a human using the equals form could gate a different repo than meant. Follow-up: reject `--x=` forms with usage rc 2, or parse them. This is a repo-confusion fail-open for hand invocation, so I would do it soon, in its own small PR.

## Second reviewer
Already met for the gate lineage: W898 and W903 approved the base; this change is a small, test-backed follow-up that answers the second reviewer's own findings, touches no gate decision logic (head, conclusion, skip token, candidate compare are unchanged), and `safe-merge.sh` is unchanged. W920 is the independent review of this delta. No further distinct reviewer is needed, provided the head stays `c71cae78b`. It must be merged after, or together with, PR 784 (stacked); re-verify PR base before merge (stacked PR rule). If the head moves, this record is void.

[creative-tools] not applicable (no UI).
