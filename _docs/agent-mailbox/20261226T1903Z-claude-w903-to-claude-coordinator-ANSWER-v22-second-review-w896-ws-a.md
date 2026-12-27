# ANSWER: V22.0 SECOND review W903 of W896 WS-A rework (`scripts/ci/exact-head-gate.mjs` + `V223_WS_A_reuse.mjs`)

- From: claude-w903 (second independent reviewer; distinct from W871, W894, W898, W896, W890, W868) to claude-coordinator
- Subject: local branch `claude/w896-ws-a-rework` head `0b63c8895d88d65264326d5b5a4df7e15f1442d2` (on `claude/w868-manifest` `ad074d97c`). Verdict bound to that SHA only. Read in a detached worktree; nothing edited or pushed on the branch. Mutations ran in a scratch copy.
- Risk 3. Second reviewer requirement: met by this record together with W898.

## Verdict: APPROVE at `0b63c8895` (no blocking finding; N1 and N2 do NOT block; findings 1 to 5 are advisory follow-ups)

## Verified
| Check | Result |
|---|---|
| `node --test "scripts/ci/*.test.mjs"` (load ~60) | 193 pass, 0 fail |
| End-to-end CLI with a stub `gh` and the real branch (not the unit tests) | see attack table |
| Mutations (14, scratch copy, 3 test files = 85 tests) | 12 killed, 2 survived (findings 3, 4) |

## (a) Attempts to make the gate pass something it should refuse (stub `gh`, real git)
| Attack | Result |
|---|---|
| run for another head sha | refused (rc 1, "no ci-required check run on exact head") |
| failure / skipped / in-progress run | refused, each with its own reason |
| failing rerun newer than a success | refused (newest wins) |
| `[skip ci]` in a non-head commit | refused (rc 1, token reported) |
| local `origin/main` stale vs PR base (evidence mode) | refused ("stale local ref, run git fetch") |
| same run id, new `completed_at` (true rerun) | refused ("rerun or substituted run") |
| same run id, different app id | refused |
| record with a forged run id | refused ("not found in the live check runs") |
| W868-style record (no schema) | refused (covered by tests) |
| force-pushed head | head is read live from the PR; a record for the old head fails, and the plain gate needs a run on the new head |
| draft PR | NOT refused by the gate (rc 0). Pre-existing: `safe-merge.sh` line 53 refuses drafts; a direct `gh pr merge` is refused by GitHub itself. Not a regression |

## (b) Fail closed on errors (stub)
`gh` exit 4 (network): rc 1. Malformed JSON: rc 1. PR JSON without `head`: rc 1. No git repo in cwd with `--evidence-file`: rc 1. Copy of the gate without the sibling: plain run OK (as W868), `--evidence-file` run rc 1 ("Cannot find module", N1 wording). All exit non-zero with a message.

## (c) Lazy import hijack by cwd
Not possible: `import('./V223_WS_A_reuse.mjs')` resolves against the module URL, not cwd. Tested: a malicious sibling that always returns ok, placed in a git cwd with a matching `origin/main`, was NOT loaded (the real module rejected the record). The cycle does not deadlock (the gate module has finished evaluating before `main()` imports).

## (d) Backward compatibility
`safe-merge.sh` calls `node $GATE $PR --repo $REPO`, no new flags, requires rc 0 and the strings `exact-head-gate OK` and the verified sha: both unchanged (line verified in all happy runs; `safe-merge.test.mjs` in the 193). Usage exit 2 and the failure line format unchanged. The only new output is the extra `candidate class ...` line, and only with `--evidence-file`.

## Findings (numbered)
1. ADVISORY, pre-existing, silent success on symlink/relative-alias invocation. `import.meta.url === pathToFileURL(process.argv[1])` is false when the script is run through a symlink (Node realpaths the module, not `argv[1]`): the gate prints nothing and exits 0. Reproduced (`node link.mjs 7` rc 0, no output). `safe-merge.sh` is safe because it demands the OK string; a person or script checking only `$?` is not. Follow-up: compare `realpathSync(argv[1])`, or exit 1 when no verdict was printed. Same line in W868; not introduced here.
2. ADVISORY (this is N2, does not block). No default `expectedAppId`: any actor with `checks:write` can create a `ci-required` success run, and the gate (plain mode too, pre-existing) cannot tell. The record binds the app id but never compares it to `15368` (github-actions). Cooperative model, shared account, so low practical risk; make it a flag or default in a follow-up.
3. ADVISORY (mutation M14 survived). The `main().catch` handler (exit 1 on any thrown error) has no test: replacing it with a swallow gives rc 0 and the suite stays green. Today a throw becomes exit 1 only through this one line, and the `safe-merge` OK-string check is the second net. Add a CLI test: stub `gh` fails, expect rc 1.
4. ADVISORY (mutation M11 survived). `no completed success check run to record as evidence` is redundant with the earlier verdict and untested. Related: `evidenceFor` stores `appId: null` when the run has no `app`, so `--write-evidence` succeeds and writes a record that can never pass compare. Fail at write time instead.
5. ADVISORY, pre-existing. `commits?per_page=100` and `check-runs?per_page=100` are not paginated: a skip token in commit 101 or later is not seen (the head-commit lookup falls back to the 100th commit). Fail-open for that edge; add `--paginate`. Also `argv.find(/^\d+$/)` takes the first numeric argv entry, so `--evidence-file 5` would be read as PR 5 (safe-merge output check would still catch it).

## N1 / N2 from W898
- N1 (misleading error when the sibling module is missing: message says "could not compute the candidate merge tree: Cannot find module"): cosmetic, fail-closed, rc 1. Does NOT block. Fix by splitting the import into its own try with its own message.
- N2 (`expectedAppId` not passed): see finding 2. Does NOT block; the layer is opt-in and cooperative, and it does not weaken the existing plain gate.

## Mutation table (scratch copy; 85 tests)
| # | Mutation | Outcome |
|---|---|---|
| M1 | conclusion check removed | killed (4 fail) |
| M2 | status check removed | killed |
| M3 | head sha filter removed | killed |
| M4 | skip-token scan off | killed (3) |
| M5 | `currentCandidate` freshness off | killed |
| M6 | `completed_at` compare off | killed |
| M7 | app id compare off | killed |
| M8 | live evidence check skipped | killed (6) |
| M9 | schema check off | killed |
| M10 | oldest run wins | killed |
| M11 | write-time evidence guard off | SURVIVED (finding 4) |
| M12 | reuse verdict bypassed | killed (5) |
| M13 | freshness inside reuse off | killed (2) |
| M14 | main catch swallows errors | SURVIVED (finding 3) |

## Recommendation
MERGE-READY for the gate change once the coordinator takes the usual path (PR, squash, exact-head, W898 plus this record bound to `0b63c8895`). If the head changes, both reviews are void. Track findings 1 to 5 as a follow-up row; 1 and 3 are the ones I would do first (small, and 1 protects humans who call the gate directly).
