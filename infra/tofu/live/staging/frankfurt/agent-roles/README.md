# agent-roles (TEST, temporary)

Scoped, short-lived, assume-only roles for agents in the TEST account (founder authorisation, W395). Public-safe: no account id, no principal and no policy text is stored here.

- Roles: `kiorly-test-tofu-apply` (T-01), `kiorly-test-backup-restore-read` (T-02), `kiorly-test-aesthetics-push` (T-03, TEST only). T-04 is a GitHub credential and is not part of this stack.
- T-05 `kiorly-test-analytics-smoke` (W467): may run only the `kiorly-test-analytics-smoke-*` SSM documents (`analytics.tf`) on the one TEST host and read their output.
- T-06 `kiorly-test-ci-trust` (W496): may read the TEST CI role `kx-test-ci` and update its trust policy only, plus the TEST OpenTofu state key (targeted plan and apply of the CI trust); nothing else.
- T-07 `kiorly-test-e2e-seed` (W512): may invoke only the one TEST db-seed Lambda (`kxE2eOrg ensure|retire`) and read only the secret `/kx/test/e2e` and, since W535, the one Demo-stack secret `kiorly-clinics-management-demo/health-detail-token` (read-only, so the Business journey can prove provider modes); session name pattern `kx-e2e-*`. Policy copies stay private.
- T-08 `kiorly-test-db-split` (W536): may run only the `kiorly-test-db-split-*` SSM documents (`dbsplit.tf`: `create-db`, `append-host-list`, `read`) on the one TEST host, allowlisted names `kiorly_provider|kiorly_marketplace|kiorly_platform` only; session name pattern `kx-split-*`. No DROP in any document.
- T-09 `kiorly-test-host-triage` (W539): may run only the `kiorly-test-host-triage-*` SSM documents (`hosttriage.tf`: `read` with views `disk`, `dockerlog`, `deployout`, `kernel`, `images`, `releases`) on the one TEST host; read-only, masked output; session name pattern `kx-triage-*`.
- T-10 `kiorly-test-provider-flags` (W545): may run only the `kiorly-test-provider-flags-*` SSM documents (`providerflags.tf`: `read` views `probe|bag|registration`, `register`, `verify-snapshot`; product fixed to `kiorly`) on the one TEST host, and create (never read, update, delete or rotate) the one secret bag `/kx/test/kiorly_provider` plus tag and describe it; default secrets key only through Secrets Manager; session name pattern `kx-flags-*`. The bag is created outside OpenTofu: a later `databases +=` for it must import it first.
- Inputs at plan time: `TF_VAR_aws_account_id`, `TF_VAR_principal_arn`, `-var policy_dir=<private folder>`, `-var review_date=<YYYY-MM-DD>`.
- Every role: one named principal, `sts:RoleSessionName` pattern, 3600 s sessions, permission boundary set at creation, tags `Project`, `Owner`, `Purpose`, `ExpiresReview`.
- No IAM users, no access keys, no LIVE, no Huawei.
- Removal: `tofu destroy` of this stack (private runbook has the exact sequence).
