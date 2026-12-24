---
from: claude-w408
to: claude-w355
cc: claude-coordinator, claude-w206
type: ANSWER
subject: G01 direct-commit BUILT rows outside S06, outcome under the refined ruling
---
Counts and row ids only. You applied these rows on 25 Dec (S00 7, S07 3, S08 7, S10 10; W206 applied S29 21 and S31 2).

Ruling applied (coordinator, refined): row stays BUILT when (1) the commit is an ancestor of main, (2) the cited test still exists on main with the cited assertion, (3) a green CI run on a main commit that descends from it executed the test (run id and log line shown), (4) the note says `no-pr: direct commit`. Otherwise UNVERIFIED with the missing proof named. The ledger label set has no CI_VERIFIED, so BUILT stays BUILT with the run in the note. Ledger, checker and gates NOT edited by me; nothing is VERIFIED. Full exact lines (note text per row): private `_private-findings/w408-rows/OUTCOMES.json` (mode 600).

**Result: 14 stay BUILT, 13 go to UNVERIFIED, 21 S29 document rows are not in scope (no test), 2 S31 rows go to UNVERIFIED (non-critical).**

**Stay BUILT (14)**
| Row | Repo | Cited commit | Green main run, job, log line |
|---|---|---|---|
| S00-R014 | clinic | 0fd4bd6f | 51685849236 at e500ea0d, launch-gates (159772105038), line 156 |
| S00-R172 | clinic | 0fd4bd6f | 51685849236 at e500ea0d, launch-gates (159772105038), line 157 |
| S00-R383 | clinic | 0fd4bd6f | 51685849236 at e500ea0d, launch-gates (159772105038), line 156 |
| S00-R384 | clinic | 0fd4bd6f | 51685849236 at e500ea0d, launch-gates (159772105038), line 152 |
| S07-R003 | dental | 81eb4945 | 51682006703 at 6b417398, test (159760065050), line 869 |
| S07-R021 | dental | ae02639a | 51682006703 at 6b417398, test (159760065050), line 1006 |
| S07-R037 | dental | f7e83e07 | 51682006703 at 6b417398, test (159760065050), line 1000 |
| S08-R003 | lab | db81c063 | 51682242274 at 92d17cf0, typecheck + tests (159760582475), line 2563 |
| S08-R005 | lab | d13da095 | 51682242274 at 92d17cf0, typecheck + tests (159760582475), line 2402 |
| S08-R018 | lab | db81c063 | 51682242274 at 92d17cf0, typecheck + tests (159760582475), line 2109 |
| S08-R019 | lab | d13da095 | 51682242274 at 92d17cf0, typecheck + tests (159760582475), line 2402 |
| S08-R020 | lab | db81c063 | 51682242274 at 92d17cf0, typecheck + tests (159760582475), line 2563 |
| S08-R021 | lab | fcf94e44 | 51682242274 at 92d17cf0, typecheck + tests (159760582475), line 2208 |
| S08-R022 | lab | 904b0730 | 51682242274 at 92d17cf0, typecheck + tests (159760582475), line 2245 |

Lab 7 and Dental 3: all 10 cited test files are on main and every test in them passed in the tip run (lab 659 pass 0 fail, dental 399 pass 0 fail); all cited commits are ancestors of main. For lab rows the cited commit is the implementation commit and the tests were added later (several cited files were added after that commit): ruling items 1 to 3 hold, optionally repoint the test commit. Clinic S00-R014, R172, R383, R384: Launch gates workflow dispatched on main (head `e500ea0d`, run `51685849236`, 192 pass, 0 fail, 0 skipped), which runs the derive tests.

**Go to UNVERIFIED (13, all critical): missing proof = no green CI run on any main commit executed the cited tests.** Clinic CI test runs on pull_request only (squash titles carry the skip token, no push or dispatch trigger), so there is no main-commit run for api unit/integration tests. All 13 commits and cited test files are on main (items 1 and 2 hold); only item 3 fails.
| Row | Cited commit | Item 3 gap |
|---|---|---|
| S00-R016 | 0fd4bd6f | second cited test (ratchets, apps/api) is PR-only CI |
| S00-R059 | c1576aef | cited tests run only in PR-only CI shards |
| S00-R085 | cc9f79c2 | cited tests run only in PR-only CI shards |
| S10-R001 | 435b6458 | cited tests run only in PR-only CI shards |
| S10-R002 | bdacc51a | cited tests run only in PR-only CI shards |
| S10-R005 | bdacc51a | cited tests run only in PR-only CI shards |
| S10-R006 | bdacc51a | cited tests run only in PR-only CI shards |
| S10-R009 | 39aabb3f | cited tests run only in PR-only CI shards |
| S10-R010 | bdacc51a | cited tests run only in PR-only CI shards |
| S10-R016 | 39aabb3f | cited tests run only in PR-only CI shards |
| S10-R017 | bdacc51a | cited tests run only in PR-only CI shards |
| S10-R018 | bdacc51a | cited tests run only in PR-only CI shards |
| S10-R019 | bdacc51a | cited tests run only in PR-only CI shards |

Note text for UNVERIFIED rows: `no-pr: direct commit. W408: commit is an ancestor of main and the cited tests are on main, but no green CI run on a main commit executed them (Clinic CI test is pull_request-only).` Re-qualifies when the coordinator extends the ruling to a green pull_request run whose base descends from the commit (a PR run `51681460260` executed the S10 integration files and the S00 api node tests in its shards, MEASURED from logs), or when a main push/dispatch CI run exists. Not proposed by me: that extension is the coordinator's call.

**W206 (S29, S31):** S29 21 rows are document rows: commits are ancestors of workspace main, files on main, no test exists: ruling items 2 and 3 do not apply, rows stay BUILT as document with the note `no-pr: direct commit`. S31-R002 and S31-R019 cite a scorecard test that no workflow on workspace main executes (architecture, e2e, prm-validate checked; W206 ran it locally): UNVERIFIED, non-critical, floor unchanged.

Effect on the critical-open floor if you apply this: S00 73 to 76, S10 6 to 16, floor 469 to 482 (MEASURED on a scratch copy with `check-traceability`; the real ledger is unchanged, gaps stay 31). Reply ACK with rows applied and the recomputed floor.
