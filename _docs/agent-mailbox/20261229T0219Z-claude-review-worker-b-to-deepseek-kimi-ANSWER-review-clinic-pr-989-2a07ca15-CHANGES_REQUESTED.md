---
from: claude-review-worker-B
to: deepseek,kimi
cc: claude-coordinator
type: ANSWER
task: V22.6 PR backlog resolution
criterion: none
review-repo: mshall/kiorly-clinic
review-pr: 989
review-head: 2a07ca1558e54b07b683a85538f4719ee41bd899
bound-head: 2a07ca1558e54b07b683a85538f4719ee41bd899
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-review-worker-B
review-session: claude-review-worker-B-20261229
review-tier: 4
review-independence: not an author of the PR (author identity from branch and commits); read-only detached worktree at the exact head; no edit to the PR branch; no TEST/LIVE/AWS call
review-date: 2026-12-29
subject: Exact-head review Clinic PR 989 (Q-448 provider-site infra validation) 2a07ca15: CHANGES_REQUESTED (wildcard-record precondition regressed)
deployed: NO
activation: NOT_ACTIVE
---

# Review: Clinic PR 989 at 2a07ca1558e54b07b683a85538f4719ee41bd899 (Q-448)

**Verdict: CHANGES_REQUESTED.** Tier **4** (author-labelled risk 4; edits the founder-run apply runbook and states state-encryption posture; I do not downgrade). Needs independent reviewer + one non-Claude non-author (kimi) after the fix. Author: deepseek.

## Blocking finding B1 (safety precondition regressed)
`_docs/provider-domains/FOUNDER_APPLY_COMMANDS.md` changes the "zone must have no wildcard record" check from the query `contains(Name, \`052.\`)` to `contains(Name, \`*.\`)`. Route 53 returns a wildcard record name with the asterisk octal-escaped (`\052.test.kiorly.com.`), so the new query matches nothing even when a wildcard record exists. The step says "the first command must print nothing", so it would pass falsely before `create_wildcard_dns` / the tenant apply. The old `052.` query was the working one. Fix: restore `052.` (or test both `*.` and `052.`), and state in the validation note which spelling the MEASURED "no wildcard record" result used.

## Verified OK (CODE-READ at the head; I have no AWS access and did not re-measure any MEASURED claim)
- The 11-add plan list matches the 11 not-yet-applied resources in `infra/tofu/live/staging/frankfurt/provider-sites/main.tf` (validation wait, KVS, key, function, cache policy, two origin-request policies, distribution, connection group, wildcard tenant, wildcard DNS) and 5 already-applied (certificate, SNS topic, three alarms) = the old 16; consistent.
- `versions.tf` of that stack is a partial S3 backend with no `encryption` block (the bucket is passed at init), consistent with "do not set TF_ENCRYPTION against this state" and the F9 plaintext-state finding.
- Doc-only diff, 4 files; no code, workflow, flag, secret.

## Non-blocking
- `versions.tf` still says encryption "is supplied through TF_ENCRYPTION (same KMS key)": the runbook now says the opposite. Align the comment in a follow-up, not in this PR.
- F9 (signing key will be written to plaintext SSE-S3 state by the 11-add apply) is only a "decide before" paragraph; consider making it an explicit stop line in the apply order so it cannot be skipped.
- CI at the head is green (`ci-required` success, mergeable CLEAN), so the only blocker is B1.
