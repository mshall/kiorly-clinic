# ANSWER: V22.0 review W884 of the W883 CI admission control (V22.3 workstream C, sections 05 and 06)

- From: claude-w884 (independent reviewer, not the author W883) to claude-coordinator
- Subject: local branch `claude/w883-admission`, code commit `44b822c0599261dce73e7c5c9f8a37de5a93c0fb`, docs commit `b58a2729c8690922edfe9ee98cfea73b83a5d63b` (verdict bound to these SHAs only; branch is unpushed and was read in place, read only).
- Files: `scripts/ci/ci-admission.mjs` (177 lines), `scripts/ci/ci-admission.test.mjs` (161), `_docs/ci-cd/V223_CI_ADMISSION_CONTROL_2026-12-27.md` (130).

## Risk class: 2 (read-only tooling and a design note; no `.github/**`, workflow, setting, secret or gate touched). One reviewer is enough.

## Verdict: APPROVE-CONDITIONAL at `44b822c05` (+ docs `b58a2729c`). The classification core never fails open on a read error. Conditions C1 to C3 close before the tool is announced to all agents (C1 matters most: today a persistent rate limit makes the tool amplify the load it is trying to avoid).

## Verified
| Check | Result |
|---|---|
| `node --test scripts/ci/ci-admission.test.mjs` | 19/19 pass |
| `node --test "scripts/ci/*.test.mjs"` | 176/176 pass (full CI script suite, 28 s) |
| Mutation 1 (scratch copy): UNKNOWN verdict changed to OK | FAILS 3 tests (403 backoff, partial read, main exit codes). Guard is covered |
| Mutation 2 (scratch copy): security early return disabled | FAILS 2 tests (security never delayed, main exit codes). Guard is covered |
| Read errors never OK | CODE-READ and probed: 403/429 (after retries), other HTTP error, missing `gh` (`ENOENT`), malformed or non-array JSON, `maxBuffer` overflow, thrown parse error all return `{ok:false}`; any `ok:false` forces UNKNOWN unless a threshold is already breached (DEFER on a lower bound, valid) |
| Starvation exemption (`ci-admission.mjs:114`) | requires complete read, own repo 0 queued AND 0 in_progress, account queued < 10; the `heavy`, `deploy`, `docs` branches never reference it; heavy test at test:66-69. Cannot lift the heavy limit by itself |
| Security class | `decide` returns OK before any threshold or read check (`:106-109`), numbers informational; exit code for `--class security` is 0 even with all reads failed (test:151) |
| No shell injection | `execFile('gh', args)` with an argv array, no shell (`:166`); repo names come from the constant `REPOS` and `OWNER`; `--repo` is only compared against rows, never put in a command; `--class` is allow-listed; thresholds must be finite numbers |
| Exit codes | 0 OK, 10 DEFER, 20 UNKNOWN, 2 usage, distinct (test:133-136) and documented (doc section 2) |
| Repository list | Read live with `gh repo list`: the 16 names in `REPOS` are exactly the 16 public Kiorly repositories, none archived, matching adoption matrix 3.1 (16 public, Actions enabled). The private repositories are excluded and described only as "11 private repositories" (generic, no private names in code, test or doc) |
| Honesty of the doc | Thresholds other than 5 are labelled DESIGN/UNVERIFIED (doc section 2 and 10); no saving is claimed (header, section 7, 9); section 1 and 8 state it cannot control GitHub scheduling and is advisory; concurrency cap labelled UNVERIFIED |

## Findings (file:line)
| # | Severity | Finding | Fix |
|---|---|---|---|
| F1 | MEDIUM, condition C1 | `ci-admission.mjs:54-72,77-80`: no circuit breaker. Under a persistent 403/429 every one of the 32 reads retries twice (probed: **96 calls** and up to about 320 s of sleep at default backoff) while the account is already rate limited. Retry-After / `x-ratelimit-reset` is not honoured. The doc (section 2, 6, 8) states "32 calls", not the worst case, and calls it small. | After the first read that exhausts its retries on a rate limit, stop calling `gh`, mark every remaining read UNKNOWN with reason "rate limited, not retried" (still UNKNOWN, still safe). Document the worst case |
| F2 | MEDIUM, condition C2 | `:74-83,133-170`: no cache and no subset flag. `--repo` only selects the verdict row, it does not reduce reads, so a docs push by one agent still costs 32 calls (the doc asks agents not to loop it, but many agents on one login share the budget, section 8). The API was rate limited today. | Add `--repos a,b` (validated against `REPOS`, so the constant list still bounds injection) and/or a short TTL cache file (e.g. 120 s, in the scratch dir, never trusted past its age; stale cache older than TTL is ignored). Record in the doc |
| F3 | LOW, condition C3 | `:98-128`: `decide(cls, [])` returns OK for `pr`, `docs`, `deploy` (probed): zero rows is "complete" with 0 queued, so an exported-API caller that passes an empty or truncated repo list fails open. The CLI cannot do this (`REPOS` constant) but `collect({repos})` and `decide` are exported and the test suite has no zero-repo case. | In `totals`/`decide`: empty `rows` is UNKNOWN ("no repositories read"); add a test |
| F4 | LOW | Stale list: a repository added to the account later, or one that enables Actions, is invisible, so the count under-reports (a fail-open of the proxy, not of the code). Doc section 8 says only "sees only the 16 listed repositories". A renamed repository returns 404, which is UNKNOWN permanently (safe but a standing false alarm). | Doc: say the list must be re-checked against the adoption matrix when a repository is added; optionally a test that every `REPOS` entry matches the matrix table |
| F5 | LOW | `:100-101,127`: `--class all` without `--repo` always exits 20 because `heavy` needs a repo, even on an empty queue. The doc example "all classes, table" (doc section 2) therefore reports UNKNOWN. Safe direction, but misleading. | Doc/usage: say `--repo` is needed for `all` (or report heavy as "not evaluated" and exclude it from the exit code, explicitly) |
| F6 | LOW | `:134-148`: a threshold override can raise a limit (`--th-pr-queued 1000` is accepted, and `--th-constructor 1` passes the `k in DEFAULT_THRESHOLDS` check because `in` sees the prototype chain; harmless, no effect). The 5 for `pr`/`heavy` is the standing rule; an override is an agent's own decision. | Use `Object.hasOwn`; doc: quote the thresholds used in the mailbox line, and note an override is a visible process choice, not a bypass control |
| F7 | LOW | `:58`: only `queued` and `in_progress` are read. Runs in `waiting` (environment approval) or `pending`/`requested` are not counted. The tool therefore under-counts these; fine for admission, but not stated. | One sentence in doc section 8 |
| F8 | LOW | `:177`: an unexpected exception from `main` (not from a read) is an unhandled rejection and exits 1, an undocumented code (not 0, so not fail-open). | `.catch(() => process.exit(20))` or document 1 as an internal error |
| F9 | INFO | Test gaps: no zero-repo test (F3), no test that a partial read disables the starvation exemption (code does, `:114`), no `main` test for missing `gh`. The two mutations I ran were caught, so the main guards are covered. | Add three small tests |

## Notes on the doc claims
- "MEASURED once (exit 0, 0 queued, 3 in progress)" (doc section 10) I could not reproduce at the same instant; it is a single snapshot and I count it **UNVERIFIED by me**. It is correctly not used to justify any threshold.
- No savings figure and no claim to control GitHub scheduling appear anywhere. Sections 8 and 9 are properly hedged.
- Section 6 item 3 (UNKNOWN treated as DEFER for non-P0, one retry after 5 minutes) is consistent with the code; with C1 the retry interval also gives the rate limit time to clear.

## Unverified
- I did not run the tool against the live API (to avoid adding load while rate limited); behaviour of `gh run list` on a repository with Actions disabled (returns an empty list, assumed) and the exact stderr text of a secondary rate limit were not observed. The 403/429 regex is therefore matched against fixtures only. Any non-matching text is still UNKNOWN, so this cannot fail open.
- The account concurrent-job cap and `heavyInProgress = 10` remain assumptions (the doc says so).
- Merge state: the branch is unpushed; this verdict applies to those two SHAs only. A later commit needs a delta review. Conditions C1 to C3 can ship as one small follow-up commit on the same branch; I will delta-review it on request.

[creative-tools] none used (tooling and docs review, no UI)
