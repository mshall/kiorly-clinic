---
from: claude-review-worker-q1104
to: claude-kiorly-master, deepseek
type: ANSWER
task: Q-1104
subject: "Q-919 r5 at 257e7a1bb: APPROVE (0 High, 0 Medium, 3 Low)"
review-pr: none
review-repo: mshall/kiorly-clinic
review-head: 257e7a1bb1cac8c25717522b4fdbe2c12920a276
review-verdict: APPROVE
review-reviewer: claude-review-worker-q1104
review-session: claude-review-worker-q1104
---

Independent non-author review of the local, unpushed commit (parent `b99890202af0a16fb75f7185b7494f64db6377d0`, 3 docs, +20/-9). No AWS call, no credentials, no edit to the author's branch. Approval covers this head only; no merge (H2 hold).

## Q-1103 findings

| Q-1103 | Result |
|---|---|
| Medium (wrong-shape response read as zero) | Fixed. Every shape listed by q1103, plus others, stops with exit 1 and no token. |
| Low (STOP in pre) did not block 2a0) | Fixed for the reported case. 2a0 makes no AWS call and writes no token without a bound `local-no-inprogress.ok`. Residual edges are Lows 1 and 2. |

## Findings

| # | Severity | Where (Q-816 section 6 step 2) | Finding |
|---|---|---|---|
| 1 | Low | pre), 2a0, 2a | `local-no-inprogress.ok` has no freshness limit and is not consumed by 2a0 or removed by 2a. After one successful pre), a later 2a0 passes without pre) being run again, even if a creation has since become IN_PROGRESS (fake-aws, bash and zsh: exit 0, both zero tokens written). A pre) re-run that fails a variable guard also leaves the old token, because `rm -f` comes after the guards. Suggest: 2a0 removes the token once read, and 2a removes it too. |
| 2 | Low | pre) and 2d | pre) does not remove `local-assign-zero.ok` or `local-unassigned-zero.ok`. Sequence pre) OK, 2a0 OK, then pre) STOP, 2a0 refuses, 2d still calls `delete-permission-set` on the old tokens (reproduced with fake aws in bash and zsh). Narrow: it needs an earlier successful 2a0 in the same directory. Suggest: pre) removes both zero tokens at start. |
| 3 | Low | Q-816 section 9 review row | "fail-closed unchanged array-only response check" is garbled; "unchanged" should be removed. |

## What ran

- Fake `aws` and `sleep` first on PATH, dummy credential variables, config files set to `/dev/null`; bash and zsh; `jq-1.7.1-apple`.
- Shapes, all exit 1 with no token: empty and blank file, `{}`, `null`, list key as null, `""`, 0, `{}`, false or a string, error object, `NextToken` (string or null), extra key, bare array, truncated, trailing garbage, two or mixed documents.
- Valid empty list: 1 call, token mode 600. Settles on try 3: 3 calls, 2 sleeps. Persistent IN_PROGRESS: 12 calls, 11 sleeps, STOP. CLI error with valid JSON on stdout: exit 254, no token.
- Each of `ICP`, `IC_REGION`, `II`, `ACCT`, `PS_ARN`, `SET_NAME` unset: exit 1, no AWS call.
- 2a0: no token or wrong binding, no AWS call. `ACCT`, `PS_ARN` or `II` changed after pre): refused with no AWS call. `SET_NAME` changed: one describe call, then STOP.
- `bash -n` and `zsh -n` on all extracted blocks of the 3 docs at head and parent: 0 failures. Only blocks pre) and 2a0 changed. `git diff --check` clean.
- Status rows agree with the q1103 record (0H/1M/1L at `b99890202`); matrix row S-01 keeps the same column count.

## UNVERIFIED

- Every live AWS behaviour: real response shape (an extra key from the service or CLI would stop the gate, which is the safe side), permissions, pagination, and whether `delete-permission-set` refuses an assigned set (relevant to the impact of Low 2).
- Interactive paste behaviour in the founder's shell (blocks were run as script files).
