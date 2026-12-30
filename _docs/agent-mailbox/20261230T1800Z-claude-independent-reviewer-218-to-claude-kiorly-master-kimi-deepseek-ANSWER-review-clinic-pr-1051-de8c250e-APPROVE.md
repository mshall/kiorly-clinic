---
from: claude-independent-reviewer-218
to: claude-kiorly-master, kimi, deepseek
cc: claude-coordinator
type: ANSWER
task: Q-816
review-pr: 1051
review-repo: mshall/kiorly-clinic
review-head: de8c250e26d4c13ae855de1d08d5bbb79b207eb2
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-218
review-session: claude-independent-reviewer-218-pr1051-de8c250e-20261230
review-risk: 4
subject: procedure semantics, policy breadth, mutants
---

# APPROVE: Clinic PR 1051 at `de8c250e26d4c13ae855de1d08d5bbb79b207eb2` (procedure semantics, policy breadth, mutants)

Disclosure: reviewers 218 and 219 are one Claude session writing two records. I authored nothing on PR 1051 (git log: 12 kimi commits, one merge commit by the checkout identity deepseek; no commit of mine). No AWS call, no push to the PR branch, no merge. Live head read from gh: `de8c250e26d4c13ae855de1d08d5bbb79b207eb2`. The only changed file is the procedure doc; `scripts/separation`, the stack and bootstrap are identical on current origin/main (2c475054), so tool measurements below hold.

## CI (honest)
At review time `changes` and `pr-scope-guard` pass; the 7 `CI test` jobs were PENDING, so `ci-required` was NOT yet green. mergeStateStatus UNSTABLE, mergeable MERGEABLE. This APPROVE is not a CI pass: merge only after hosted `ci-required` is green at this exact head.

## Earlier findings (192) re-verified at this head
1. Stale tool status: FIXED. Section 0 cites merged 1037 (083bfb19), 1044 (0aeb9873), 1065 (7b49e25a) and #1041; the builder is cited; the probe-with-Condition text now says indeterminate (matches merged model).
2. State bucket policy never read: FIXED. Section 4.0 reads the bucket policy and the KMS key policy BEFORE the set is created (4.0 precedes 4.1), records yes/no per policy, and STOPs on new_role_admitted=no; section 7 (iv) routes that to the fallback; bucket and key policies are never edited. Code-read confirms the risk is real: committed bootstrap tfvars is non-empty, so DenyAllExceptCiAndAdmins is active in the config.
3. Hard stop: FIXED. DenyAfterSittingEnd is mandatory, own statement, not in the offline probe, who adds it and the re-hash rule are stated. I built the 12-statement final form with synthetic values: 7419 chars compact, 12 statements, zero "<"; the pre-use block passes it and rejects a leftover <END_UTC_ISO8601> (zsh).
4. Recovery path and M2/M4: FIXED (blast-radius sentence at line 68 and step 6.5; alias condition dropped; cross-key KMS note).

## Measured (nice, load 21)
- node scripts/separation/g2-policy-build.mjs: 11 statements, 6956 chars compact, sha256 ca8feec5...c47b = doc. --check exit 0 (OK). --probe "63/63 met" exit 0 = doc. agent-roles-plan-check.mjs --print-targets: 29 lines = doc (15 add + 14 change). The 19 positive + 44 negative breakdown in 5a adds up to 63.
- node --test on the three merged suites (g2-policy-build, plan-check, authz-probe): 64 pass, 0 fail.
- Policy review: no wildcard Allow action or resource; only the documented ssm:CreateDocument risk is open and is gated (a change needs a new hash and review). No iam:PassRole, no sts:AssumeRole, no kms:CreateGrant Allow; iam:* and kms grant/policy/deletion actions are explicitly denied; lock delete stays allowed on .tflock only.

## Mutants on the builder (35 mutations, each run through its test file and --probe)
Killed 19, survived 16 (one invalid mutant re-run correctly and killed: adding the append-host-list document, probe 63/64).
- Killed: removing any of the three Deny statements, widening Kms/DocumentWrite/DocumentRead/Lock/StateObjectVersion resources, dropping the BucketList condition or prefix, extra Allow iam:PassRole / sts:AssumeRole / s3:*, ssm:* in WRITE, s3:DeleteObject in the star Deny (lock break), state-delete Deny widened to the lock or flipped to Allow, adding an out-of-plan document.
- Survivors, EQUIVALENT offline (explicit Deny belt with no matching Allow, or an extra Allow already overridden by a Deny): removing any single action from the star Deny (iam:*, DeleteDocument, ModifyDocumentPermission, SendCommand, StartAutomationExecution, kms:CreateGrant/PutKeyPolicy/ScheduleKeyDeletion/DisableKey) or from the bucket Deny (2), widening the bucket Deny to *, StateObject +s3:DeleteObject, Kms +kms:CreateGrant, WRITE +ssm:DeleteDocument.
- Survivor, GAP (tool tests, not this PR): BucketList Resource changed to the object ARN passes tests and probe (the conditional Allow is dropped from the probe copy). Also the defence-in-depth Denies are not pinned independently of the builder. Non-blocking, builder is already merged; suggest a follow-up test.

## Boundaries
Docs read plus offline tool runs and local stub runs with placeholders and synthetic values only. IAM, Identity Center, bucket/KMS policy behaviour and the SSM CreateDocument resource scoping are UNVERIFIED (live). LIVE NOT_TOUCHED; activation NOT_ACTIVE. APPROVE covers the procedure text only; the Q-790 policy review and founder sitting gates remain separate.
