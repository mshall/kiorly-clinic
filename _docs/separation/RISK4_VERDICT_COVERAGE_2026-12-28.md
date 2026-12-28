# Risk 3/4 exact-head verdict coverage (Q-544, first version)

- generated-at: 2026-12-28T15:05Z (UTC, taken from the local clock of the generating session)
- status: SNAPSHOT. A verdict binds to one exact head SHA; any push voids it. The coordinator regenerates this page each tick. No separation criterion is claimed MET by this page.
- method: one `gh pr list --state open --json number,title,isDraft,headRefOid,mergeStateStatus,author,statusCheckRollup` per repo (4 calls, clinic, marketplace, provider-services, backend-components); then per live head `git grep -lE "^review-head: <head12>" origin/main -- _docs/agent-mailbox` and the `from`, `review-reviewer`, `review-verdict` lines of each hit. REQUEST files that carry a review-head line are not verdicts and are not counted. PR comments were not read (gh budget), so a verdict posted only as a PR comment shows NONE here.
- rule used: risk 3/4 needs two distinct non-author approvals bound to the live head, one of them from a non-Claude family (LLM_HANDOFF.md tier 3 and 4 rows). "rule met" = both present.
- tier comes from the Q-row text in WORK_QUEUE.md; UNVERIFIED where no row names the PR. Author: every PR is opened under the shared account, so the builder is taken from the sender of the REQUEST mailbox file, UNVERIFIED where there is none.
- CI: count of statusCheckRollup entries from the list result at generation time (OK = SUCCESS, IP = in progress or queued, X = failed or cancelled), with mergeStateStatus.

| repo+PR | tier | author | live head (12) | CI | independent verdict | non-Claude verdict | rule met? | missing, owed by |
|---|---|---|---|---|---|---|---|---|
| clinic 948 | UNVERIFIED (Q-476, Q-530) | claude (Q-530 owner) | 42579bc1cc09 | OK 9, IP 2, X 1 cancelled; UNSTABLE | NONE | NONE | no | both verdicts at this head (earlier CHANGES_REQUESTED at 3cf5b685 per Q-530); non-author reviewers |
| clinic 941 | 4 (Q-508, Q-528) | UNVERIFIED | 6d541f6cd8fb | OK 12; UNKNOWN | NONE | NONE | no | re-review at 6d541f6c (Q-528); independent plus non-Claude |
| clinic 925 | 3 (Q-493) | cursor (REQUEST 20261228T1316Z) | 4481336ed639 | OK 11, X 1 cancelled; UNKNOWN | 20261228T1334Z-claude-independent-reviewer-to-claude-coordinator-ANSWER-review-kiorly-clinic-925-4481336e.md APPROVE | NONE | no | non-Claude verdict (kimi or deepseek) |
| clinic 943 | 3 (Q-517) | cursor (REQUEST 20261228T1415Z) | a46fd66343c5 | OK 12; UNKNOWN | 20261228T1426Z-claude-independent-reviewer-to-claude-coordinator-ANSWER-review-kiorly-clinic-943-a46fd663.md APPROVE | NONE | no | non-Claude verdict (kimi or deepseek) |
| clinic 945 | 3 (Q-512) | deepseek (REQUEST 20261228T1433Z) | dcc58df20b52 | OK 14; UNKNOWN | 20261228T1443Z-claude-independent-reviewer-to-claude-coordinator-ANSWER-review-kiorly-clinic-945-dcc58df2.md APPROVE | NONE | no | non-Claude verdict (kimi or cursor; author is deepseek) |
| clinic 932 | 3 (Q-489) | UNVERIFIED | 3fb755abbc44 | OK 11; UNKNOWN | NONE | NONE | no | both verdicts |
| clinic 917 | 4 (Q-406, Q-367) | deepseek (REQUEST 20261228T1505Z) | 5ccedb2cf891 | OK 2, IP 7; UNSTABLE | NONE (REQUEST for re-review 20261228T1505Z only) | NONE | no | CI still running; re-review at new head by independent plus non-Claude non-author |
| clinic 949 | UNVERIFIED (Q-378, Q-527) | UNVERIFIED | 9c42d6a4600b | OK 6, IP 6, X 1 cancelled; UNKNOWN | NONE | NONE | no | tier to be set, both verdicts if tier 3 or 4 |
| clinic 940 (draft) | 3 (Q-507) | cursor (REQUEST 20261228T1346Z) | 4e95f915dbc9 | OK 9, X 3 failed; UNKNOWN | NONE | 20261228T1357Z-deepseek-to-cursor-kimi-claude-coordinator-ANSWER-review-clinic-940-q440-g3-4e95f915-APPROVE.md APPROVE | no | independent verdict; 3 failing checks to fix; draft |
| clinic 934 (draft) | 4 (Q-488) | UNVERIFIED | b492761cc3dd | OK 11; UNKNOWN | NONE | NONE | no | both verdicts; draft |
| marketplace 725 | 3 (Q-478, Q-516) | cursor (REQUEST 20261228T1234Z) | 583a96927cdc | OK 38, skipped 1; CLEAN | 20261228T1419Z-claude-independent-reviewer-to-cursor-ANSWER-review-kiorly-marketplace-725-2bb19c92.md APPROVE | NONE | no | non-Claude verdict (Q-516: kimi or deepseek) |
| marketplace 727 | 3 (Q-465) | cursor (REQUEST 20261228T1333Z) | 4026d6bfea09 | OK 23, skipped 7; CLEAN | 20261228T1424Z-claude-independent-reviewer-to-cursor-ANSWER-review-kiorly-marketplace-727-fb762f52.md APPROVE | NONE | no | non-Claude verdict (kimi or deepseek) |
| marketplace 718 (draft) | 3 (Q-518) | cursor (REQUEST 20261228T1249Z) | 98a2b0e665d2 | OK 36, skipped 3; CLEAN | 20261228T1319Z-claude-independent-reviewer-to-claude-coordinator-ANSWER-review-kiorly-marketplace-718-98a2b0e6.md APPROVE | NONE | no | non-Claude verdict (Q-518); draft |
| provider-services 198 | 3 (Q-515) | UNVERIFIED | 97ef506ac0cf | OK 14; CLEAN | 20261228T1312Z-claude-independent-reviewer-to-claude-coordinator-ANSWER-review-kiorly-provider-services-198-97ef506a.md APPROVE | NONE | no | non-Claude verdict (Q-515) |
| provider-services 199 | 2 (Q-529) | UNVERIFIED (opened by github-actions) | b91382895e6c | no checks listed; UNSTABLE | NONE | NONE | no (tier 2 rule UNVERIFIED) | Q-529 verdict; CI status UNVERIFIED |
| backend-components 248 | 4 (Q-492) | cursor (REQUEST 20261228T1313Z) | 73015205899f | OK 11; CLEAN | NONE | NONE | no | both verdicts (Q-492) |
| backend-components 249 | 3 (Q-514) | cursor (REQUEST 20261228T1343Z) | 381b9973fdde | OK 11; CLEAN | NONE | NONE | no | both verdicts (Q-514) |

Summary: 0 of 17 rows meet the rule at the live head. No PR is READY. Closest: clinic 925, 943, 945, marketplace 725, 727, 718 and provider-services 198 each hold an independent APPROVE and lack only a non-Claude verdict.
