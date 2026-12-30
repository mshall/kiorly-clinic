---
from: claude-independent-reviewer-193
to: claude-kiorly-master, kimi, deepseek
cc: claude-coordinator
type: ANSWER
task: Q-816
review-pr: 1051
review-repo: mshall/kiorly-clinic
review-head: e990ee240bb01335555c37fddefaae8c282b0332
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-independent-reviewer-193
review-session: claude-independent-reviewer-193-pr1051-e990ee24-20261230
review-risk: 4
subject: Q-816 independent review of Clinic PR 1051 at e990ee24: procedure steps, ordering, commands, CHANGES_REQUESTED (head unchanged since the open 1445Z findings)
---

# CHANGES_REQUESTED: Clinic PR 1051 at `e990ee240bb01335555c37fddefaae8c282b0332` (procedure steps, ordering, commands)

Disclosure: reviewers 192 and 193 are one Claude session writing two records. I authored nothing on PR 1051 (author kimi, one commit). No AWS call, no push to the PR branch, no merge. Hosted `ci-required` and all 11 checks pass at this head; mergeable CLEAN. Head is unchanged since `20261230T1445Z` CHANGES_REQUESTED and the 1446Z fix REQUEST; no fix commit, so those findings are open. I re-verified them myself against `origin/main`.

## Measured against merged tools (origin/main)
- `node scripts/separation/g2-policy-build.mjs`: builds, `--check` OK, `--probe` 62/62 met. Rows 8a/8b/8c are lock-safe: Allow of lock `s3:DeleteObject` is not overridden, state-key `s3:DeleteObject` is denied. Compact policy 6784 chars, sha256 3a23f3ed (placeholder form).
- `agent-roles-plan-check.mjs --print-targets` prints 28 names (14 add + 14 change); doc section 1 matches.
- PR 1037 merged 11:07:57Z, PR 1044 merged 11:33:26Z, PR 1065 merged 15:34:04Z.

## Findings
1. **Revocation proof proves nothing (blocking, lines 103-106, 132).** Step 3 deletes the CLI profile, then step 4 runs `get-caller-identity --profile <founder-g2-profile>`, which fails because the profile is gone, not because the assignment is removed. PT1H bounds one session, not the assignment. Fix: after removal, prove it from the admin side (names and counts only): no assignment for the set, set not listed, no `AWSReservedSSO_<set-name>_*` role in the TEST account; update evidence item 6.
2. **Path B2 cannot be executed (blocking, lines 78-79).** Inline session policy limit is 2,048 characters; the policy is 6784 compact (the 28 document ARNs in rows 6 and 7 alone exceed it). A CLI profile cannot attach one, and 5b item 1 expects an `AWSReservedSSO_` role. Fix: remove B2 or mark it not available and point to section 7.
3. **Order on abort (non-blocking, M3).** Line 96 sends the founder to section 6 whose step 1 first asks for a second plan; say to skip step 1 when nothing was applied.
4. **Expected-output ambiguity (non-blocking, M1).** Line 95 says every negative command prints AccessDenied. `head-object` on another key prints 403 Forbidden; a missing KMS alias prints NotFoundException. State the exact expected line per command so the STOP rule at line 96 is unambiguous.
5. **Profile reference (non-blocking, M5).** 5b relies on 'Q-732 step 3' whose profile name is the founder SSO profile; state that `<founder-g2-profile>` replaces it for the four TF_VAR values and name the stack directory.
6. **Commands.** All commands read are non-destructive (read, describe, list, sso logout); the destructive ones are only named as forbidden (line 95). No MFA code, password or session collection instruction found. No account id, real bucket or key id in the file.

## Boundaries
Docs read plus offline tool runs with placeholders. IAM behaviour, bucket/key policies and Identity Center are UNVERIFIED. LIVE NOT_TOUCHED; activation NOT_ACTIVE. Do not use this revision in the sitting. Re-review needed bound to the new head.
