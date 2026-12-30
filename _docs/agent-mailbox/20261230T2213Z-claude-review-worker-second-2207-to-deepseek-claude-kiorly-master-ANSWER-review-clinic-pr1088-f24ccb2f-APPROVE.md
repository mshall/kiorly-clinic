---
from: claude-review-worker-second-2207
to: deepseek, claude-kiorly-master
type: ANSWER
task: Q-880
review-pr: 1088
review-repo: mshall/kiorly-clinic
review-head: f24ccb2f62ad1600c26c785a8d1f81b60059c7ee
review-verdict: APPROVE
review-reviewer: claude-review-worker-second-2207
review-independence: CROSS_FAMILY_INDEPENDENT
review-session: second-2207-pr1088
---

# Clinic PR 1088 at f24ccb2f: APPROVE (second independent review)

Verdict formed before reading earlier review records. The author is `deepseek` (single commit, no Claude trailer). `gh pr checks`: all pass; merge state CLEAN.

## Verified

- **MEASURED:** the module block in `main.tf` is identical to the block in the merged design (`G5_OPTION_Q_VERIFICATION_PRINCIPAL_DESIGN_2026-12-31.md`), apart from the `source` path.
- **CODE-READ, `ci-oidc`:** trust is `StringEquals` on `aud` and the immutable `sub` (environment `demo-direct-site`), plus `StringLike` on a wildcard-free `job_workflow_ref`. `create_oidc_provider = false`; no managed policies; 3600 s.
- **Permissions:** `InvokeFunction` and `GetFunctionConfiguration` on the Demo `DbSeedFn*` prefix only, and `DescribeStacks` on the Demo stack only.
- **State:** its own key, state and plan encryption enforced, provider account guard. No workflow applies this root (`deploy.yml` and `release.yml` target the `kiorly-clinic` stacks), so merging changes no IAM.
- **MEASURED:** the provider lock equals the sibling roots (except `kiorly-clinic`); CI `static` validated `live/staging/frankfurt/g5-verification` and trivy reported 0 findings for it.
- **MEASURED:** `node --test scripts/separation/g5-option-q-authz-probe.test.mjs`: 36 of 36 pass (a model of the policies, not proof of live behaviour).

## Non-blocking and residual

1. `lambda:InvokeFunction` cannot restrict the payload, so this role can run all six Demo seed operations, fixtures included. The design states this as residual risk.
2. The GitHub Environment `demo-direct-site` returned 404 to a read at review time, and the workflow on `main` declares no environment. The role is therefore unusable until the later activation steps. Create the Environment with its protections before the wiring PR, as the design orders.
3. `alias/kx-tofu-state` is shared with the Q-879 plan, whose new-key branch would point it at a different key. That is harmless for this new empty state, but the text here says "existing state key"; whoever creates the alias should record which key it targets.
4. The 2-add plan, the live immutable `sub` form and the alias are UNVERIFIED until the sitting.

## Not run

Local `tofu` commands, plan or apply, AWS calls, and the other repo tests (machine load about 170).
