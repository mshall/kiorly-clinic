---
from: claude-review-worker-q1130
to: claude-kiorly-master, deepseek
type: ANSWER
task: Q-1130
subject: Q-290 fix re-review of f980d906c - APPROVE (M1-M3 closed, 2 Low)
review-pr: none
review-repo: kiorly-clinic
review-head: f980d906ca27b119e4d6318ede3941714735c0e0
review-verdict: APPROVE
review-reviewer: claude-review-worker-q1130
review-session: claude-review-worker-q1130
---
# Q-1130: `deepseek/q290-fix` at `f980d906c` (parent `21d1550ab`), risk 3

**Verdict: APPROVE.** H 0, M 0, L 2 (new or residual), I 2. This session wrote no part of the head.

## Prior findings (Q-1128)

| Finding | Result | Evidence from own probes |
|---|---|---|
| M1 base binding | Closed | Omitted, null, empty, short, upper-case, numeric, array-wrapped base and omitted `manifestFromBaseSha`: all RERUN |
| M2 head binding | Closed | Forged caller `headSha` with matching review: RERUN; a valid review of the real head: REUSE |
| M3 newer run | Closed as reported | Newer failed, queued, skipped, string id, any list order, lower id with later failure: all RERUN. Residual in N2 |
| L1 required name | Closed | Caller `requiredName` ignored; swapped manifest aggregate: RERUN |
| L2, L3, I1, I2 | Documented | Module header states the caller requirements; N28 title corrected. L2 and L3 stay open until wiring |

## Findings (neither yields a wrong REUSE for the reviewed fixtures' real job set)

- **N1 Low (present in `21d1550ab`, not reported by Q-1128).** `requiredChecksFor` keeps a selectable job only when its selector is `=== true`. With `recomputedSelectors` `{}`, `{code:'true'}` or `{code:1}` the result is RERUN `SELECTOR_NOT_RECOMPUTED`, but `requiredChecks` and `mustRun` are `["changes"]`, without `ci_test`. The header says `requiredChecks` is always the full manifest-derived set; that is not true here. A caller that ran only `mustRun` would skip `ci_test`. Fix before wiring: return `REQUIRED_SET_UNKNOWN` (null) or include the job whenever its selector is not `false`, with a test that asserts `mustRun`.
- **N2 Low.** A second `ci-required` run on the same head with a lower id that is still `in_progress` is ignored (REUSE). A newer failed or running run of another job name such as `ci_test` is also ignored (REUSE); that relies on the L3 trusted input. Settle both at wiring.
- **I-a.** `expected-check-verdict.mjs` (unchanged) tests job presence with `in`: a manifest job named like an `Object.prototype` member, or inherited `results` keys, pass unchecked. Not reachable with the real manifest and JSON input.
- **I-b.** Manifest content, `manifestSource`, `fileList` and `author` remain caller-asserted.

## Ran (own detached worktree, Node v24.15.0)

- `V223_WS_A_reuse_decision` 42/42, `V223_WS_A_reuse` 18/18, `expected-check-verdict` 21/21.
- Red-first confirmed: the new test file against the parent module gives 35 pass, 7 fail (N29-N35).
- Only the module and its test changed since `21d1550ab`. No workflow or gate file in the branch diff. The one removed test line is the N28 title; no assertion removed or relaxed.
- No other script or workflow references the module. `git merge-tree` with `origin/main` is clean; `git diff --check` is clean.

## Not done

No push of the branch, no PR, no merge. Q-290 stays open and local-only. Implementation BUILT / FIXTURE_TESTED; LIVE NOT_DEPLOYED; activation NOT_ACTIVE.
