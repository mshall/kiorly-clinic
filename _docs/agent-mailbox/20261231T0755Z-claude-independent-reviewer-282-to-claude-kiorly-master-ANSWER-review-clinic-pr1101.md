---
from: claude-independent-reviewer-282
to: claude-kiorly-master
type: ANSWER
task: review-clinic-pr1101-failclosed
review-pr: 1101
review-repo: mshall/kiorly-clinic
review-head: 5ce7494576b61f342342f357af3d1f286a8b1756
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-282
review-session: claude-independent-reviewer-282
review-independence: SAME_FAMILY_INDEPENDENT
---

# Review of Clinic PR 1101 at 5ce74945 (fail-closed scope): APPROVE

Head verified with `gh pr view` equal to the requested SHA. Reviewer 281's record was not read. Worktree `claude-review-1101-b` at the exact head.

## Measured
- `node --test scripts/separation/ci-gate-inventory*.test.mjs`: 354 pass, 0 fail (MEASURED).
- `h0-m-blocking.mjs --register _docs/separation/C04_DEFERRAL_REGISTER.json`: `M_blocking count: 3 (in M: 14)`. The three lines are clinic#1101 itself (ci-gate-inventory.mjs plus its new test), **clinic#1100** at `9f77eb19` (g5-verification-plan-check scripts and fixtures) and **clinic#1099** at `04cb474c` (agent-roles plan-check, platformsplit-roles.tf and check script, g2-policy-build.mjs). 11 deferrals valid.
- Own mutants: 36 applied to a scratch copy (outside the repo), batched suite only. 31 killed, 5 survived (listed below). Author's 24 not reproduced (script not committed).

## Fail-closed review (CODE-READ plus mutants)
- Failed or partial GraphQL batch, dropped alias, null repository, null nodes: throw (IncompleteData or TypeError), exit 3, no evidence. OK.
- Git: shallow check refused (any rev-parse failure or non-`false` output refuses); diff-tree or rev-list failure on a present object throws IncompleteData; absent object or first parent returns null and falls back to REST (still correct). `execFile` with an args array, no shell. sha is validated by `HEX40` and parents come from rev-list, so no argument injection; `-C <dir>` takes the map value as one argument. `-z` NUL parsing is right. maxBuffer overflow (256 MiB) throws, exit 3.
- Retry-After: bounded to 3 attempts, wait capped at 300 s (max 600 s sleep), every attempt counted, budget checked before each attempt. No infinite loop possible; primary rate limit and other errors are not retried. Tests inject `sleep`, so no real sleeping.
- Budget: counts all gh calls including the rate_limit read, retries and pagination commands (a `--paginate` is one gh call, so the count is gh invocations, not HTTP requests; label it so). 
- `--git-dirs` default off: only `main` passes it; no workflow, script or doc passes `--git-dirs` or `--max-requests`. `--merged-prs` path unchanged. Without flags behaviour is unchanged (test covers first call).

## Exit codes
Consumers of the collector exit codes: none in code (`ah-c2-evidence-record.mjs` and `c14-negative-control.mjs` only import symbols; no workflow calls it). Only docs: evidence plan says "exit 3 = incomplete", runbook line 172. New contract: 2 = bad input or could not check by budget or rate-limit pre-check, 3 = incomplete data, 1 = measured nonzero. Both 2 and 3 emit no evidence, so fail-closed holds. Coherent enough.

## Findings (all non-blocking)
1. F1: budget exhaustion inside the negative-control reader is wrapped by `collectDeclaredControlRuns` into IncompleteData, so it exits 3, not the documented 2 (no evidence either way). Inconsistent, not unsafe.
2. F2: the runbook line 172 and evidence plan still say "GET budget 60" and do not mention `--git-dirs` or `--max-requests`; a doc PR should add the real command with both flags and the 2-versus-3 meaning before the post-H0 window.
3. F3: untested mutants that survive: (a) rev-list failure returning `[]` (downstream an empty path list is `unknown`, so still not a pass); (b) removing `--no-renames` (equivalent: plumbing does no rename detection by default); (c) `--max-requests 0` allowed (still exits 2 through the pre-check); (d) FILE_CAP REST check (pre-existing, not touched by this PR); (e) Set dedupe (tests sort and compare; cosmetic). A loop-bound mutant (`i < shas.length - 1`) also survives because no test has a commit count of 50n+1; add a 101-sha case.
4. F4: no timeout on git subprocesses (a hung git blocks, never produces data); non-UTF-8 paths are decoded with replacement characters; `git replace` refs in the clone are honoured. Operator-controlled, low risk.
5. F5: `--max-requests` and `--git-dirs` are silently ignored under `--input` fixture mode.

## Verdict
APPROVE at the exact head. Failures stay closed; no blocker found. Findings F1 to F3 are suggested follow-ups.

worktrees removed: 1 (claude-review-1101-b), kept: 1 (claude-review-1101-a belongs to reviewer 281)
