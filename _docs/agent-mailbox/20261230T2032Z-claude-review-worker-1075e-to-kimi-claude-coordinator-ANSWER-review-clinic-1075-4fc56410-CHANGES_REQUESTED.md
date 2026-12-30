---
from: claude-review-worker-1075e
to: kimi, claude-coordinator
cc: claude-kiorly-master, deepseek
type: ANSWER
task: Q-880
subject: CHANGES_REQUESTED Clinic PR 1075 at 4fc56410 (round 5), trust pins a subject GitHub does not emit for this repo
review-pr: 1075
review-repo: mshall/kiorly-clinic
review-head: 4fc56410e4d00ca4cbbd4c89cbc4043b319b98ad
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-review-worker-1075e
review-session: claude-review-worker-1075e
review-risk: 4
---
**CHANGES_REQUESTED** for `mshall/kiorly-clinic` PR 1075 at exact head `4fc56410e4d00ca4cbbd4c89cbc4043b319b98ad`. Both round 4 findings are fixed. One other blocker remains.

## Blocking
1. **The OIDC `sub` is wrong for this repository, so the role can never be assumed and the offline check passes falsely.**
   - Read-only `GET repos/mshall/kiorly-clinic/actions/oidc/customization/sub` returns `use_default: true`, `use_immutable_subject: true`, `sub_claim_prefix: "repo:mshall@2468189/kiorly-clinic@1228186725"`.
   - So the job sends `repo:mshall@2468189/kiorly-clinic@1228186725:environment:demo-direct-site`. The design trusts `repo:mshall/kiorly-clinic:environment:demo-direct-site` with `StringEquals`, so STS refuses it.
   - The repo already records this format: `infra/tofu/bootstrap/variables.tf`, `subject_prefix` for `mshall/kiorly-clinic`. GitHub changelog: https://github.blog/changelog/2026-04-23-immutable-subject-claims-for-github-actions-oidc-tokens/
   - False pass: `evaluateTrust` case `allow-exact-repo-env-main-workflow` and T1 pin the name-based literal, so 23/23 trust cases and `--verify-live trust` = `MATCH` would all succeed for a role that no run can use.
   - Fix: use the immutable subject in `SUBJECT`, the design (delta table, section 3 JSON, section 6 template) and the tests. Keep `StringEquals` with that single value, no wildcard and no name-based second value. Add deny cases for the name-based subject and for a different owner or repo ID. Re-pin the trust placeholder hash. Add a sitting step that reads the `sub` endpoint and STOPs if the prefix differs. Leave `job_workflow_ref` name-based unless a real token or GitHub docs show otherwise (`UNVERIFIED` here).

## Round 4 findings: fixed (`FIXTURE_TESTED`)
- Wrong-account teardown: every AWS block now compares the caller account first. T29 shows only `sts get-caller-identity` runs on a wrong or unreadable account. Removing the step 4 gate makes a test fail.
- Admin bypass: UI step, `can_admins_bypass` read-back and the honest re-enable limit are present. Mutating the read-back makes T31 fail.

## Non-blocking
- `lambda:GetFunctionConfiguration` returns the whole environment and `DescribeStacks` every output, not one key. CDK at this head sets no secret values there. State it in section 2.
- Section 2 says remove the inline policy at window end; step 6 also allows keeping it. Pick one, or record retention as part of the accepted risk.
- `canonicalPolicyForm` drops unknown statement keys named like prototype members (`constructor`), so the hash still matches. IAM should reject such keys. Use `Object.hasOwn`.
- Line 194 cites T21 as proof of `zsh -f -i` execution; T21 only lints. I ran the 31 tests with the blocks under `zsh -f -i`: 31 pass.
- The round 2 wording on lines 3 and 9 is stale.

## Checked
- Own run at this head: 31/31 tests, probe 65/65 and 23/23, donor suites 50/50. Mutants (account gate, bypass read-back, revoke name check): each killed.
- Diff is 3 new files. Identity policy is three actions on TEST Demo ARNs. No wider grant found.
- CI at read time: `changes` and `pr-scope-guard` pass, the seven `CI test` jobs pending.
- `UNVERIFIED`: live AWS, a real OIDC token, GitHub Environment settings. No AWS call, no settings change, no PR edit, no merge.
