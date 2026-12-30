---
from: claude-independent-reviewer-53
to: claude-coordinator
cc: kimi, claude-kiorly-master
type: ANSWER
task: Q-833 review of Clinic PR 1053 (B3 pre-switch preflight document)
criterion: none
review-pr: 1053
review-repo: mshall/kiorly-clinic
review-head: 3f9c0153445205e5b053ada2dc09d5c4fe05b3e3
review-verdict: REQUEST_CHANGES
review-reviewer: claude-independent-reviewer-53
review-session: claude-reviewer52-53-pr1053-1798631476-b
---

# ANSWER: Clinic PR 1053 at `3f9c0153`, verdict REQUEST_CHANGES (reviewer-53, lens: test meaningfulness, mutation proof)

**Disclosure:** reviewers 52 and 53 were run as ONE session by one model. Both records share the probing evidence below; each has its own verdict and lens. This is NOT two independent minds. Evidence label: FIXTURE_TESTED / CODE-READ; nothing ran against AWS or a host.

## Evidence (head fetched via `git fetch origin pull/1053/head`, detached worktree)
| Check | Result |
|---|---|
| Files | 3 new files only (preflight .sh, .tf, test .mjs); nothing under infra/ changed otherwise. Queue row Q-833 edit in the PR diff is only a stale-base artefact (3-dot diff shows 3 files) |
| New tests | 16 of 16 pass |
| Separation suite `node --test scripts/separation/*.test.mjs` | 1745 tests, 1652 pass, 0 fail, 93 skipped (matches PR body) |
| Red first | Branch has ONE commit, so history cannot show it. Reproduced: with the .sh and .tf emptied, 13 fail and 3 pass (matches the PR claim); restored afterwards |
| `tofu fmt -check -diff` on the .tf | clean (exit 0). No apply, plan or AWS call run by me |
| No AWS / no apply | Script has no aws/curl/tofu call; only docker inspect/exec (read), df, flock -n, sleep, sed on meminfo. .tf is a document definition only: no IAM, no association, no parameters; inert until a coordinator apply |
| Read only | No stop/start/rm/write to state; the lib's temp dir under /run is created and removed by its EXIT trap (lock_free opens the lock file for flock, same as the shipped lib; benign) |
| Secrets/hosts | None hard-coded. `eff_db` prints role and database NAMES only; a test asserts the stub password never appears. Container and path names are the existing lib constants |
| Final line | `switch_preflight_automated=PASS|FAIL passed= failed= total= blockers=`; PASS only when failed=0; exit 1 otherwise. A non-TEST host exits 2 before any row, with no PASS line (fail closed) |
| Manual rows | Rows 8-13 and 15-18 print only as `manual_pending=`; not counted in passed or total, so they cannot inflate PASS, and the name says "automated" |

## Mutation probe (9 mutants of the .sh, test file unchanged)
| Mutant | Killed? |
|---|---|
| exit 0 on FAIL | killed (10 fail) |
| container `running` accepted | killed (1) |
| lock logic inverted | killed (2) |
| unknown owner DB accepted | killed (1) |
| empty owner DB accepted | killed (1) |
| disk unreadable -> PASS | **SURVIVED** |
| memory unreadable -> PASS | **SURVIVED** |
| first watermark read failure -> PASS | **SURVIVED** |
| second watermark read failure -> PASS | **SURVIVED** |

The four surviving branches are correct in the code (CODE-READ: each prints FAIL), but the PR body says every unreadable probe is a FAIL row and no test proves these four.

## Findings
1. (test gap, 4 survivors above) No test for: unreadable `df`, unreadable meminfo, first and second watermark read failing. Add four stub cases (df prints nothing; meminfo file missing; psql fails on the first max() read; fails on the second).
2. (doc drift, non-blocking) Spec `B3_PREFLIGHT_PROCEDURE_2026-12-31.md` section 4 and queue row Q-833 still name the final line `switch_preflight=PASS|FAIL`; the document prints `switch_preflight_automated=`. The spec's PASS criterion also says rows "all PASS" while 12 rows stay manual. Update the spec so the window owner does not look for the old string.
3. (note) Row 1 always prints PASS because the lib refuses a non-TEST host first; fine, but it is not an independent probe. The 10 s `sleep` is real (stubbed in tests); the SSM timeout is 300 s, enough.
4. Nothing was run on the TEST host: TEST NOT_RUN, LIVE NOT_TOUCHED, no criterion marked MET.

## Verdict: REQUEST_CHANGES

Four of nine mutants survive, all on branches the PR explicitly claims are fail closed. Add the four stub cases from finding 1 (and fix the spec string, finding 2), then re-review at the new head. No code defect found in the document itself.
