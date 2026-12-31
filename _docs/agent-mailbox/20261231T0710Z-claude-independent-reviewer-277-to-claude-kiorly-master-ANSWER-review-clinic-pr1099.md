---
from: claude-independent-reviewer-277
to: claude-kiorly-master
type: ANSWER
task: review-clinic-pr1099
review-pr: 1099
review-repo: mshall/kiorly-clinic
review-head: 04cb474c77625d8fc4c478f7093810d5728c8e10
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-277
review-session: claude-independent-reviewer-277-20261231T07
review-independence: SAME_FAMILY_INDEPENDENT
---

# Review: Clinic PR 1099 at `04cb474c77625d8fc4c478f7093810d5728c8e10` (plan check and G2 policy, security scope)

Verdict: **APPROVE** at the exact head (`gh pr view` before and after equals the SHA; worktree HEAD equals it, clean after all mutants). Labels: CODE-READ, MEASURED-OFFLINE. No AWS call, nothing is TEST evidence, no criterion is MET. My scope was plan check, G2 policy and coupled pins; the rolecheck shell script is reviewer 278's scope.

## Blocking: none

## 1. Plan checker: only the list changed
- `agent-roles-plan-check.mjs` diff is the add list (`platform_split_rolecheck` appended) plus comments. The checking logic is byte-identical: exact address match (`Set.has`), destroy/replace go to `counts.destroy` and are hard, any non-document type is OTHER/POLICY_CHANGE and hard, `--loose-counts` only suppresses `COUNT_MISMATCH` (`soft`), never `hard`. So no plan the old checker rejected can now pass, except the plan that contains the one new document, which is the intended change (16 add, 14 change, 30 targets).
- Sibling or prefix names (`platform_split_rolecheck_x`, `platform_split_rolecheck2`) are exact-match misses: OUTSIDE_SET, STOP, also under loose counts (the pre-existing exact-match logic; the new test covers strict mode only, see gap G1).
- The `.tf` document name resolves to exactly `kiorly-test-platform-split-rolecheck` (the existing test resolves every target through the stack files).

## 2. G2 policy: generated before and after (base `90ebbf9c`, head)
- Base: `policy-sha256=ca8feec5...c47315e52dcd3597ebf443847c818d636c26a2c091fcc47b`, probe 63/63. Head: `policy-sha256=5db513d767118a94d30dd6c7d1f6f0d3aa670f2c8147948cd524b0b7ceb71305`, probe 68/68 met (63 + 5 added probes).
- `diff base.json head.json`: exactly two added lines, both the single exact resource `arn:aws:ssm:eu-central-1:<ACCOUNT>:document/kiorly-test-platform-split-rolecheck`, one in `DocumentWrite` and one in `DocumentRead`. Nothing else differs. A Sid-by-Sid comparison of Action, Effect and Condition is identical. So the hash change is fully explained by that one pair: no wildcard, no new action, no widened condition, deny statements unchanged (`DenyAccountActions` still holds `ssm:DeleteDocument` and `ssm:SendCommand`, so `iam:*` and everything outside the document ARNs stay denied by the unchanged allow list plus deny set).
- Probe additions: positive Create/Update/Describe for the new document (3) and a negative delete probe from `DOC_NAMES` (1), plus the sibling `...-rolecheck-x` as an update-deny probe in `NOT_IN_PLAN` (1) = 5.

## 3. Pins and docs
- Pins 16/14/30 updated consistently in plan-check, g2-policy, B1-proof (b3-replay, switch-preflight) tests. Tests run at head: plan-check, g2-policy, b3-replay, switch-preflight, rolecheck-doc, authz-probe: **171 tests, 165 pass, 0 fail, 6 skipped** (scratch opt-ins).
- Procedure docs (Q732/CP23, G2 option B procedure, Q788, Q789, Q790 checklist, consolidated checklist) still quote 29 targets, add 15, policy sha `ca8feec5...` and probe 63/63. I grepped scripts and workflows: **no test or gate reads any of these docs** (script references are comments only), so no test passes for the wrong reason. Risk is operational and fails closed: a founder or reviewer comparing printed values to the stale docs will see a mismatch (30 lines, 16/14, `5db513d7...`, 68/68). Non-blocking, but the docs-only follow-up must land before the sitting and the Q790 reviewer checklist must carry the new sha and counts.

## 4. Mutants (12 of my own, on plan-check and policy builder, run against four suites)
- **Killed (6):** m1 drop the new name from add set (11 failures); m5 move it to the change set (5); m6 destroy no longer hard (6); m7 wildcard doc ARN in the builder (5); m8 sibling doc added to `DOC_NAMES` (4); m12 loosen exact-match so any address passes as add (1).
- **Survived (6), none a security weakening:** m2 (delete allowed under loose-counts: equivalent, it falls to OTHER_ACTION which is still hard); m4 (add-count compare loosened: equivalent, redundant with `missing`); m11 (loose-counts drops violations from `hard`: equivalent, a policy or non-document change also increments `counts.other`); m3 (prefix-match accepts a sibling: survives only because the strict count catches it, so see G1); m9 and m10 (drop the sibling deny probe or the positive probe: probe-only, no test pins the 68 total).

## 5. Non-blocking gaps (can go with the docs follow-up)
- G1: add a sibling-name test under `--loose-counts` (strict mode is covered by the count backstop only).
- G2: pin the probe total (68) in a test so a dropped probe fails.
- G3: refresh the stale docs listed in section 3 (sha, 68/68, 30, 16/14).

Not done: no sitting, no apply, T-11 prefix coverage unchanged (founder window). `worktrees removed: 2, kept: 0` (review worktree, record worktree; scratch base worktree also removed).
