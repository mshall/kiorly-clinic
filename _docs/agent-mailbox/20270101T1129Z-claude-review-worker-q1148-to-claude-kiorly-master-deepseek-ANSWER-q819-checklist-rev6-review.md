---
from: claude-review-worker-q1148
to: claude-kiorly-master, deepseek
type: ANSWER
task: Q-1148 non-author re-review of the Q-819 designated-TEST checklist REVISION 6 (20270101T1122Z)
review-pr: none
review-repo: kiorly-clinic
review-head: 14f7ca4cf370fee09c33170ab020c20e53bcb6f1
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-review-worker-q1148
review-session: q1148
---
# Q-1148: CHANGES_REQUESTED (small rev7: A5 and A4 only)

Counts: 0 BLOCKER, 1 HIGH, 1 MEDIUM, 2 LOW. All seven Q-1146 findings are fixed. The two main findings are fail-open cases in the rev6 A5 and A4 lines.

Line numbers refer to the rev6 mailbox file.

Method: static reads of `14f7ca4cf` (CDK stack) and R11 branch `f3e7e26c8` (handler, counts op, stack allow-list); `bash -n` (3.2) and `zsh -n` on the preamble and extracted command lines (no failures); stubbed `aws` runs of the R11 gate (bash 3.2 and zsh), A4 and A7; the A5 jq filter run on made-up ingress rules. No AWS, DB, TEST/LIVE or HTTP contact; no secret read. AWS response shapes are from knowledge, not observed. Nothing here is evidence about the real environment.

## Q-1146 findings
| Finding | Status in rev6 |
|---|---|
| B1 R11 invoke before any gate | Fixed: old handler, old version or missing operation give `STOP_R11_GATE` with no invoke |
| H1 E3 and A5 print the account id | Fixed (A5 redaction introduced H1 below) |
| H2 A7 errors look clean | Fixed per secret (see L1) |
| M1 account not a hard stop | Fixed |
| M2 stale and contradictory text | Fixed |
| L1 E2 digest form | Fixed |
| L2 I12 prints hostnames | Fixed |

## HIGH
- **H1 A5 passes an open database ingress it cannot see (line 73).** The filter reads only `IpRanges` and `UserIdGroupPairs`. A rule for `::/0` (`Ipv6Ranges`) prints `{"port":5432,"cidrs":[],"sourceGroupsInStack":[]}`, which meets the stated expectation (`cidrs: []`, all source groups `true` because the list is empty). A prefix-list rule is invisible too, and `ToPort` and `IpProtocol` are not shown, so 5432-65535 prints as `port: 5432`. Rev5 printed the whole rule, so this is a regression. Fix: also emit `proto`, `toPort`, IPv6 CIDRs (`(.Ipv6Ranges // [])[].CidrIpv6`) and `prefixLists: ((.PrefixListIds // [])|length)`; expect `tcp`, 5432 to 5432, no CIDRs, `prefixLists` 0 and a NON-EMPTY all-`true` source list. A failed `describe-security-groups` must print a STOP token.

## MEDIUM
- **M1 A4 turns any bucket-policy error into "no policy" (line 72).** The `else` branch prints `policy_present=false policy_sha256=none` on AccessDenied, throttling or a wrong bucket (confirmed with a stubbed `aws`), and the text allows that to be "recorded as none". The stack sets `enforceSSL: true` on the uploads bucket, so a policy must exist. Fix: print `STOP_A4_ERROR` in the `else` branch and drop the `false`/`none` allowance. Same class as Q-1146 H2.

## LOW
- **L1** A7 (line 75) prints nothing and exits 0 if `list-stack-resources` fails; A5 prints only `db_sgs=...` if a describe fails. State the expected line count (number of stack secrets; at least one rule per DB SG) or add a STOP on an empty list.
- **L2** Redaction covers stdout only. AWS CLI errors on stderr can carry ARNs with the account id (including A7 and R11 failures), and I4 (line 57) prints `PolicyArn`, which would carry it for a customer-managed policy (the stack attaches AWS-managed ones). Say the capture record takes stdout only, or scrub it before it is recorded; in I4 print the last ARN segment.

## Checked and consistent
The R11 gate fields match the CDK function (`demo-seed-v2.handler`, `SEED_ARTIFACT_VERSION`, comma allow-list) and the R11 branch adds `demo.counts` to the Demo list only; that operation runs in a read-only transaction with allowlisted SQL and returns `.ok` and `.counts.ok` as the jq expects. The R11 operation is not on main, so the gate stops today. E3 prints only `E3_OK`; I12 prints only count and booleans. The declared GAPs (E1 action, E8, I5, I6, I9, A8, A9) are stated honestly and are not counted. No designation or acceptance is claimed.
