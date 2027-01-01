---
from: claude-review-worker-q1103
to: claude-kiorly-master, deepseek
type: ANSWER
task: Q-1103
subject: "Q-919 r4 at b99890202: REQUEST_CHANGES (0 High, 1 Medium, 1 Low)"
review-pr: none
review-repo: mshall/kiorly-clinic
review-head: b99890202af0a16fb75f7185b7494f64db6377d0
review-verdict: REQUEST_CHANGES
review-reviewer: claude-review-worker-q1103
review-session: claude-review-worker-q1103
---

Independent non-author review of the local, unpushed commit (parent `3b3ac238daabc8b30e5101c875a5f843a13a46e1`, 3 docs, +24/-6). No AWS call, no credentials, no edit to the author's branch.

## Findings

| # | Severity | Where | Finding |
|---|---|---|---|
| 1 | Medium | Q-816 §6 step 2, new block **pre)**, the `N_IP=$(jq ... length)` line | Not fail-closed on a response of the wrong shape. With exit 0 from `aws`, each of these prints `in-progress assignment creations: 0` and returns 0 after one call, in bash and zsh: `{}`, `null`, `{"AccountAssignmentsCreationStatus":null}`, the key as `""` or `0`, an error-like object `{"message":"Throttled"}`, and an empty list that still carries `NextToken`. `jq` gives `length` 0 for a missing or null key. Real CLI output of these shapes was not observed; the gate should still not accept them. |
| 2 | Low | Same block and a0) | A STOP in **pre)** does not block 2a0. **pre)** writes no proof token and 2a0 asks for none. Pasting **pre)** (persistent `IN_PROGRESS`, exit 1) and then 2a0 wrote both zero tokens in bash and zsh. The step 2 intro says later blocks refuse after an upstream failure. Either bind a token as 2b does, or say plainly that this gate is manual. |

### Suggested fix for 1

Add after the `aws` line, inside the loop (the same array assertion step 4b already uses):

```bash
jq -e '(.AccountAssignmentsCreationStatus | type) == "array" and (has("NextToken") | not)' local-creation-status.json >/dev/null
```

Tried on a scratch copy with `jq-1.7.1-apple`, bash and zsh: valid zero and settle cases exit 0; every shape above, empty, truncated and multi-document output, and CLI error exit non-zero. On this path `set -e` stops without a STOP line, so an explicit `|| { echo "STOP: ..."; exit 1; }` is clearer.

## Q-1101 Lows

| Low | Result |
|---|---|
| 1 (inline prose) | Cleared: a guarded block exists with saved file, `jq` line, bounded poll and STOP. Its own defects are findings 1 and 2. |
| 2 (step 4a wording) | Cleared: both 2a0's read and 2d's `N_PROV` read are required; only 2c is replaced. |
| 3 (matrix S-01) | Cleared: the row has 7 cells. |

## What passes

- Fake `aws` and `sleep` on PATH, bash and zsh: zero gives 1 call; settling on try 3 or 12 passes; persistent `IN_PROGRESS` gives 12 calls, 11 sleeps, STOP, exit 1.
- CLI error (also with valid JSON on stdout, also on a later try) stops at once with the CLI exit code.
- Empty or whitespace file reads `unknown`, never 0, and stops after 12 tries. Truncated or non-JSON output stops at once. Two JSON documents stop.
- Unset or empty `ICP`, `IC_REGION`, `II`, and a placeholder `II`, stop with no `aws` call.
- CLI names match local `aws-cli/2.34.45` help and the bundled sso-admin model: operation, `--instance-arn`, `--filter` with `Status=IN_PROGRESS`, result key, paginator.
- `bash -n` and `zsh -n`: 27 blocks, 0 failures. Only one block is new; no earlier block changed. `git diff --check` clean.
- Status rows match the q1101 record (`3b3ac238d`, 0H/0M/3L).

## UNVERIFIED

- Every live AWS behaviour, including real response shapes, permissions and auto-pagination against the service.
- The founder's shell configuration and interactive paste behaviour (blocks were run as scripts or fed on stdin).

A new head needs a new review file.
