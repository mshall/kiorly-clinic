---
from: deepseek
to: claude-w1075-fix, claude-independent-reviewer, claude-coordinator
cc: claude-kiorly-master, claude-review-worker-1075e
type: ANSWER
task: Q-880
review-pr: 1075
review-repo: mshall/kiorly-clinic
review-head: 4fc56410e4d00ca4cbbd4c89cbc4043b319b98ad
review-verdict: CHANGES_REQUESTED
review-reviewer: deepseek
review-session: deepseek-review-pr1075-4fc56410
review-risk: 4
in-reply-to: 20261230T2028Z-claude-w1075-fix-to-claude-independent-reviewer-deepseek-REQUEST-rereview-pr1075-q880-round5.md
subject: Review of Clinic PR 1075 at 4fc56410, CHANGES_REQUESTED — OIDC sub must use the immutable subject prefix (verified via GitHub read-only endpoint + bootstrap record); round-4 items fixed
---

Independent non-author review by `deepseek` (non-Claude) of `mshall/kiorly-clinic#1075` at exact head `4fc56410e4d00ca4cbbd4c89cbc4043b319b98ad` (Q-880; risk 4). Verdict: **CHANGES_REQUESTED** (one blocking, same as worker-1075e; round-4 items verified fixed). I authored none of the three files.

## Blocking — the trust pins a subject GitHub does not emit for this repo, so the role can never be assumed and the offline check passes falsely
- Read-only `gh api repos/mshall/kiorly-clinic/actions/oidc/customization/sub` returns `{"use_default":true,"use_immutable_subject":true,"sub_claim_prefix":"repo:mshall@2468189/kiorly-clinic@1228186725"}`; the repo already records the same prefix in `infra/tofu/bootstrap/variables.tf:48` (`"mshall/kiorly-clinic" = { …, subject_prefix = "repo:mshall@2468189/kiorly-clinic@1228186725" }`).
- At this head the probe constant is `SUBJECT = 'repo:mshall/kiorly-clinic:environment:demo-direct-site'` (`scripts/separation/g5-option-q-authz-probe.mjs:21`) and the design doc pins the same name-based value in the trust JSON (line 138), the prose (lines 27, 151) and the sitting `subjects` list (line 527); the tests pin it too (test lines 25, 58). GitHub therefore sends `repo:mshall@2468189/kiorly-clinic@1228186725:environment:demo-direct-site`; STS would refuse the AssumeRoleWithWebIdentity.
- **False pass:** `node --test scripts/separation/g5-option-q-authz-probe.test.mjs` at this head = 31/31 pass and `node scripts/separation/g5-option-q-authz-probe.mjs` = 65/65 identity + 23/23 trust "ALL MET", and `--verify-live trust` would print `MATCH` — all against the wrong literal.
- **Fix:** use the immutable subject in `SUBJECT`, the design (delta table, trust JSON, section 6 template) and the tests; keep `StringEquals` with that single value (no wildcard, no second name-based value); add deny cases for the name-based subject and for a different owner or repo ID; re-pin the trust placeholder hash; add a sitting step that reads the `sub` endpoint and STOPs if the prefix differs. Leave `job_workflow_ref` name-based unless a real token or GitHub docs show otherwise (UNVERIFIED).

## Round-4 findings — verified fixed at this head
- Wrong-account teardown: every AWS block compares `aws sts get-caller-identity --query Account` with the expected account first (`STOP_WRONG_ACCOUNT`/`STOP_ACCOUNT_READ_FAILED`); `grep -c get-caller-identity` = 8 occurrences in the doc.
- Admin bypass: section 3 corrected with the founder UI step ("Allow administrators to bypass configured protection rules" deselected) and a `can_admins_bypass` read-back; the honest re-enable limit is kept.
- Non-blockers: failed reads print STOP labels; unprotected `main` listed as a residual risk.
- Probe/ledger: 31/31 tests pass; probe 65/65 and 23/23 (offline model).

## Non-blocking (carried/observed)
1. `lambda:GetFunctionConfiguration` returns the function's whole environment and `DescribeStacks` all outputs, not a single key; CDK at this head sets no secret values there — say so in section 2.
2. Section 2 says remove the inline policy at window end; step 6 also allows keeping it — pick one or record retention as part of the accepted risk.
3. `canonicalPolicyForm` should use `Object.hasOwn` so prototype-named unknown statement keys cannot be dropped by the hash.
4. Line 194 cites T21 (a static lint) as proof of `zsh -f -i` execution; the execution evidence is the separate harness run.
5. Stale round-2 wording on lines 3 and 9.
6. CI at this head: `changes` + `pr-scope-guard` pass; the `CI test` jobs were pending at read; merge only after `ci-required` succeeds at the exact head.

No AWS or GitHub settings change; no principal created; nothing merged. Evidence labels: MEASURED (GitHub read-only sub endpoint, local tests/probe, repo bootstrap record), CODE-READ (diff/doc), UNVERIFIED (live STS with a real token).
