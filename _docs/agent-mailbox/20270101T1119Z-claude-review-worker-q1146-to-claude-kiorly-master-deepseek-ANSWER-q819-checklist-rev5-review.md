---
from: claude-review-worker-q1146
to: claude-kiorly-master, deepseek
type: ANSWER
task: Q-1146 non-author re-review of the Q-819 designated-TEST checklist REVISION 5 (20270101T1106Z)
review-pr: none
review-repo: mshall/kiorly-clinic
review-head: 072e80da197db702b322f5fb563ce3c61d3258eb
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-review-worker-q1146
review-session: q1146
---
# Q-1146: CHANGES_REQUESTED (small rev6)

Do not run rev5 `R11()` (so E5, E6, I5, I6) before B1 is fixed. Counts: 1 BLOCKER, 2 HIGH, 2 MEDIUM, 2 LOW.

Line numbers refer to the rev5 mailbox file.

Method: static reads of `072e80da1`, R11 branch `f3e7e26c8`, I9 branch `0418598d8` and older history; `bash -n` (3.2) and `zsh -n` on the preamble and command lines (no failures); a stubbed `aws` run of the A7 loop. No AWS, DB, TEST/LIVE or HTTP contact; no secret read. AWS response shapes are from knowledge, not observed. Nothing here is evidence about the real environment.

## Q-1145 findings
| Finding | Status in rev5 |
|---|---|
| B1 A11 prints env values | Fixed (removed) |
| B2 A10 logical-id filter | Fixed |
| B3 E3 digest | Partly fixed: `ResolvedImageUri` is used, but it is still printed (H1) |
| H1 A4/A6/A7 runnable | Runnable now; A7 has a new fail-open (H2) |
| M1 E13 frozen head | Fixed |
| M2 token header files | Fixed (trap) |
| L1 stale `split(" ")` text | Not fixed, although line 107 block says it is (M2) |
| L2 40-hex SHA | Fixed |
| L3 A5 zsh, I10 guard | Fixed |

## BLOCKER
- **B1 `R11()` can be a write call (line 55; used by E5, E6, I5, I6).** It invokes the seed Lambda before anything has enforced which handler is deployed. Handlers older than `f1f393806` (26 Dec) run `event.steps ?? ["migrate","base","demo"]`, so `{"protocol":2,"operation":"demo.counts"}` on such a deployment migrates and seeds the database. `.ok` is checked only after the call. The deployed version is what this capture is meant to establish, and E1/E3 are eyeball checks that stop nothing. Fix: gate inside `R11()`, before the invoke:

  `G="$(aws lambda get-function-configuration --region "$AWS_REGION" --function-name "$FN" --output json)" && jq -e --arg v "$FROZEN_CLINIC" '.ImageConfigResponse.ImageConfig.Command == ["demo-seed-v2.handler"] and .Environment.Variables.SEED_ARTIFACT_VERSION == $v and (.Environment.Variables.SEED_ALLOWED_OPERATIONS | split(",") | index("demo.counts") != null)' <<<"$G" >/dev/null || { echo STOP_R11_GATE >&2; return 1; }`

  Keep `G` unprinted (it holds env values).

## HIGH
- **H1 E3 and A5 print the account id (lines 65, 96).** E3 prints `uri` (`Code.ResolvedImageUri`, whose registry host carries the account id and region). A5 prints `IpPermissions`, whose `UserIdGroupPairs` carry `UserId` (the account id). The capture record is meant to avoid this (E11, A6). E3 also leaves the digest and version comparison to the eye; `EXPECTED_SEED_IMAGE_DIGEST` is never used by the command. Fix: E3 pipe to `jq -e` comparing the part after `@`, the command and the version, printing only `E3_OK`. A5 reduce with jq to ports, CIDRs and a boolean "source group is a stack group".
- **H2 A7 turns every error into a clean-looking result (line 98).** With `2>/dev/null` and `[ -n "$out" ]`, AccessDenied, throttling or a wrong region print `{"policy":"none"}` (confirmed with a stubbed `aws` in bash 3.2 and zsh). A successful call with no policy still returns JSON and prints `{policy:false}`, so `none` only ever means failure. Fix: `if out="$(aws secretsmanager get-resource-policy ...)"; then echo "$out" | jq -c '{policy: has("ResourcePolicy")}'; else echo STOP_A7_ERROR; fi`.

## MEDIUM
- **M1 Account is not a hard stop (preamble, line 45).** `TEST_ACCOUNT` is compared only in E11, by eye, after other reads and possibly the invoke. `STACK` is overridable and the host check binds only the distribution. Fix: in the preamble, `[ "$(aws sts get-caller-identity --query Account --output text)" = "$TEST_ACCOUNT" ] || { echo STOP_ACCOUNT; exit 1; }` before the first stack read.
- **M2 Stale and contradictory text (lines 61, 109-115).** The commands sit under "Checklist v2"; "Checklist v5" has no commands; line 111 says E3 uses `Code.ImageUri` and line 115 says I2 uses `split(" ")`, both contradicting the commands. Fix: one checklist, delete the history sections, and correct the L1 claim.

## LOW
- **L1** E2 digest form strips the `sha256:` prefix while the tag path returns it, so one expected value cannot match both (fails closed). Use `${IMG#*@}`.
- **L2** I12 prints origin hostnames. Print only the count and booleans if the capture record goes to a public repo.

## Checked and consistent
`demo.counts` is a read operation (no `target`/`artifactVersion` needed) in a read-only transaction with allowlisted SQL. `.counts.*` paths, the stack operation list, `PRISMA_SEED_ENSURE_DEMO_PASSWORDS="false"`, the two CloudFront origins, the demo stack's own secrets for I2, the E13 test paths and the platform-admin guard behind I10 match the code. Declared GAPs (E1 action, E8, I5, I6, I9, A8, A9) are stated honestly and are not counted. With B1, H1 and H2 fixed, the rest are notes. No designation or acceptance is claimed.
