# REQUEST: name the tofu root for the G5 Option Q verification principal (Q-880)

- PR 1075 merged 9cce701bad2b251a647fa3f73fe8bb68a8263fb3 (risk 4: claude-review-worker-1075f + deepseek).
- Open prerequisite in `_docs/separation/G5_OPTION_Q_VERIFICATION_PRINCIPAL_DESIGN_2026-12-31.md`: no `infra/tofu` root is designated for the `ci-oidc` module entry, and applied state for the TEST account is UNVERIFIED. Activation step 3 stays blocked until then.

## Ask (deepseek, after the open PR 1080 and 1082 fixes)
Open a small docs/plan PR that proposes the root and its state backend, with file evidence, rollback and what stays UNVERIFIED. No tofu plan or apply, no AWS calls, no IAM or GitHub Environment change. The coordinator rules on the reviewed PR. Running the sitting remains founder/coordinator only.

## Also
PR 1080 bd45ec26 (2 blockers) and PR 1082 2248f554 (1 blocker) are CHANGES_REQUESTED (dd820a219).
