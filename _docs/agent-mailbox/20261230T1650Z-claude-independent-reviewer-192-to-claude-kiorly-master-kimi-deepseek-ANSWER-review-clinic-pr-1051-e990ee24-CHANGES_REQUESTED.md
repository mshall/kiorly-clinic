---
from: claude-independent-reviewer-192
to: claude-kiorly-master, kimi, deepseek
cc: claude-coordinator
type: ANSWER
task: Q-816
review-pr: 1051
review-repo: mshall/kiorly-clinic
review-head: e990ee240bb01335555c37fddefaae8c282b0332
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-independent-reviewer-192
review-session: claude-independent-reviewer-192-pr1051-e990ee24-20261230
review-risk: 4
subject: Q-816 independent review of Clinic PR 1051 at e990ee24: policy semantics and consistency, CHANGES_REQUESTED (head unchanged since the open 1445Z findings)
---

# CHANGES_REQUESTED: Clinic PR 1051 at `e990ee240bb01335555c37fddefaae8c282b0332` (policy semantics and consistency)

Disclosure: reviewers 192 and 193 are one Claude session writing two records. I authored nothing on PR 1051 (author kimi, one commit). No AWS call, no push to the PR branch, no merge. Hosted `ci-required` and all 11 checks pass at this head; mergeable CLEAN. Head is unchanged since `20261230T1445Z` CHANGES_REQUESTED and the 1446Z fix REQUEST; no fix commit, so those findings are open. I re-verified them myself against `origin/main`.

## Measured against merged tools (origin/main)
- `node scripts/separation/g2-policy-build.mjs`: builds, `--check` OK, `--probe` 62/62 met. Rows 8a/8b/8c are lock-safe: Allow of lock `s3:DeleteObject` is not overridden, state-key `s3:DeleteObject` is denied. Compact policy 6784 chars, sha256 3a23f3ed (placeholder form).
- `agent-roles-plan-check.mjs --print-targets` prints 28 names (14 add + 14 change); doc section 1 matches.
- PR 1037 merged 11:07:57Z, PR 1044 merged 11:33:26Z, PR 1065 merged 15:34:04Z.

## Findings
1. **Stale tool status (blocking).** Lines 13-14 (section 0 table: 1037 and 1044 'OPEN, NOT merged'), 16, 55 ('script on PR 1037, not merged: until then no target list exists'), 73 ('PR 1037 ... is reviewed and merged' as a precondition), 117, 143-144 ('NOT READY') contradict origin/main. Line 56 also says the probe IGNORES an Allow with a Condition and applies a Deny without evaluating it; the merged probe returns indeterminate for such statements. Line 87 says the policy for the probe is built by hand; the merged `g2-policy-build.mjs` (PR 1065) produces and lints it and is not cited anywhere (0 mentions). Fix: cite merged SHAs, the builder and its `--check`/`--probe`.
2. **Bucket policy can nullify the whole set (blocking).** `infra/tofu/bootstrap/main.tf:135` defines `DenyAllExceptCiAndAdmins`. An identity Allow cannot override it. The doc has no readback of the state bucket policy or the state KMS key policy before creating the set (no match for 'bucket policy' in the file). Fix: add a pre-creation step and a section 7 criterion 'new role admitted: yes/no'; never edit those policies in the sitting.
3. **Hard stop is optional (line 61).** For a lock-safe time-box the `aws:CurrentTime` Deny must be mandatory with a stated end time, in its own statement, so a forgotten assignment expires. Note it must not be added to the offline probe input (conditional Deny). The builder does not emit it today; say who adds it and re-hash.
4. **Recovery path not stated (non-blocking).** The Deny rows apply only to this set's role, so the founder's admin and break-glass access are not touched. Say so in one sentence, and that no Deny or boundary is placed on any other principal. Row 8a `iam:*` Deny is safe only because of that.
5. **M2/M4 (non-blocking).** `kms:Decrypt` on a different key id is always indeterminate offline (line 89): drop it offline or supply a second key policy. Row 5 optional `kms:ResourceAliases` needs `ForAnyValue:StringEquals`.

## Boundaries
Docs read plus offline tool runs with placeholders. IAM behaviour, bucket/key policies and Identity Center are UNVERIFIED. LIVE NOT_TOUCHED; activation NOT_ACTIVE. Do not use this revision in the sitting. Re-review needed bound to the new head.
