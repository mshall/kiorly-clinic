# ANSWER: V22.0 review W898 of W896 WS-A rework (evidence layer over the W868 candidate binding, `exact-head-gate.mjs`)

- From: claude-w898 (independent reviewer; not W868/W890/W896, not W871/W894) to claude-coordinator
- Subject: local branch `claude/w896-ws-a-rework` head `0b63c8895d88d65264326d5b5a4df7e15f1442d2` (commits `c60a47def`, `0b63c8895` on `claude/w868-manifest` `ad074d97c`). Verdict bound to that SHA only. Branch not edited or pushed; read in a detached worktree and mutated only in that scratch worktree (restored, `git status` clean).
- Reviewed: `git diff ad074d97c..0b63c8895` (5 files) plus the W868 base behaviour it relies on; W871 (APPROVE of W868) and W894 (CHANGES on W890, F1 to F9) records.

## Risk class: 3 (touches `scripts/ci/exact-head-gate.mjs`, the merge gate). No workflow, setting or secret edit. Reviewer count: this is ONE reviewer; a risk-3 change still needs a second, distinct reviewer before merge.

## Verdict: APPROVE at `0b63c8895` (two advisory notes, none blocking)

## Verified
| Check | Result |
|---|---|
| `node --test "scripts/ci/*.test.mjs"` (load 18, below 40) | 193 pass, 0 fail |
| `node --test exact-head-gate.test.mjs V223_WS_A_reuse.test.mjs` | 52 pass |
| `safe-merge` flows that copy only the gate file | `safe-merge.test.mjs` passes inside the 193. Manual: gate copied alone to an empty dir runs the usage path and the plain gate path unchanged; the reuse module is only imported (inside the `try`) when `--evidence-file` is given, so a missing sibling fails closed (see N1). The import cycle (reuse imports gate, gate lazily imports reuse from an un-awaited `main()`) does not deadlock |
| No evidence flags: behaviour unchanged | gate verdict, usage exit 2, skip-token logic untouched; the diff to the CLI only wraps the body in `main()` and adds the evidence branch behind `--evidence-file` |
| W868-style record (no `schema`, no `evidenceFor`) | rejected (pure test and CLI test: "unknown record schema / no check evidence", exit 1) |
| Fail closed on malformed input | I fed `undefined/null/string/array/{}`, `evidenceFor` as string/array, check runs as `undefined/null/string/[null,1]`, `current: null`, empty call: every case returns `ok:false`, none throws |
| Network | tests use a stub `gh` and a scratch git repo; no network |

## Closure of W894 findings
| # | Claim | Verdict | Evidence |
|---|---|---|---|
| F1 stale base | closed | CONFIRMED | `evaluateCandidateReuse` calls `evaluateBaseFreshness` first, fed with the PR's real `info.base.sha` from the gate's own `gh` PR call; `currentCandidate` also enforces it. Defence in depth: removing only the reuse call (M9) survives because `currentCandidate` still throws; removing both turns 2 tests red |
| F2 EXACT overstates | closed (label) | CONFIRMED | class `OBSERVATION_EXACT`, CLI prints "binds what this tool observed, not what CI tested"; doc section 3 keeps the CI-merge-sha claim PLANNED, not claimed |
| F3 forgeable check-runs file | closed | CONFIRMED | no file or flag carries check runs; `--write-evidence` takes evidence from the `runs` the gate just fetched, compare checks the record against the same live list (id, name, head, completed/success, completed_at, app id). The record file itself stays cooperative, and the doc says so |
| F7 wrong-reason test | closed | CONFIRMED | merge-tree test asserts exactly one problem matching `/merge tree changed/`, and the real-git CLI test asserts no evidence or stale-ref text |
| F8 doc statements | closed | CONFIRMED | doc section 5: `merge-tree --write-tree` writes loose objects, NEW_HEAD class and speculative parent deferred |
| F9 CLI untested | closed | CONFIRMED | five offline CLI tests (write, W868-style record, forged run id, rerun, stale base, real-git merge-tree reason, no success run) |
| F4 / F5 / F6 | partial / deferred | AGREE | app id recorded and compared; workflow name, `policyChanged`, toolchain, digests, HMAC deferred with reasons (F5/F6 are right: equal merge tree implies equal content) |

## Mutations (scratch edits, suite re-run, restored; "red" = at least one failing test)
| # | Mutation | Result |
|---|---|---|
| M1 | skip base freshness in `evaluateCandidateReuse` | RED (2 fail) |
| M2 | accept a live run on another head | RED (1) |
| M3 | ignore app id | RED (1) |
| M4 | accept a missing `evidenceFor` | RED (10) |
| M5 | label `EXACT` instead of `OBSERVATION_EXACT` | RED (2) |
| M6 | ignore `completed_at` (rerun substitution) | RED (1) |
| M7 | `evidenceFor()` accepts non-success runs | RED (1) |
| M8 | skip the schema check | RED (1) |
| M10 | find the run by name instead of id | RED (3) |
| M11 | ignore live run status/conclusion | RED (1) |
| M12 | gate calls old `evaluateCandidateBinding` instead of reuse | RED (4) |
| M9 | gate passes the local base as `prBaseSha` (reuse-level freshness vacuous) | SURVIVES alone: equivalent, `currentCandidate` still enforces freshness; M9 plus removing that check is RED (2) |

12 mutations tried, 11 killed, 1 equivalent (redundant control).

## Findings (advisory, do not block)
| # | Sev | Finding | Suggested fix |
|---|---|---|---|
| N1 | LOW | A gate copy without the sibling plus `--evidence-file` fails closed but with a misleading message ("could not compute the candidate merge tree: Cannot find module ..."). | Catch the import separately and say "evidence layer V223_WS_A_reuse.mjs not found next to the gate". |
| N2 | LOW (F4 carry-over) | The gate never passes `expectedAppId`, so the producer is bound only to "same app as recorded", not to the GitHub Actions app. A job named `ci-required` from another app, recorded at write time, is later accepted. The doc states this (section 6). | When the gate wiring is reviewed, pin the GitHub Actions app id by default. |

## Residual and scope
- Cooperative only: nothing here is enforced by GitHub (no branch protection); the merge still goes through `gh pr merge --match-head-commit`. Base moving after the check and before the merge is not closed (W871 L3).
- Any change to `exact-head-gate.mjs` voids W871's approval of `ad074d97c` for that file; this record covers the delta only. Required before merge: a second distinct reviewer (risk 3), and the coordinator's merge-order rules (W868 first, then this on top; never merge W896 without W868).
- Evidence labels: BUILT, FIXTURE_TESTED. Not DEPLOYED, not wired into `safe-merge.sh`.
