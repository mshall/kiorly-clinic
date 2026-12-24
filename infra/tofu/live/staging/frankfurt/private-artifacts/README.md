# private-artifacts (TEST account 990597228737 only)

Private, immutable store for proprietary build artifacts (founder decision D-N, 23 Dec 2026). First tenant: `@kiorly/erx-core` under `erx-core/`.
Plan and validate only. Apply is a founder action. No access keys: GitHub Actions OIDC only.

## Trust (read role `kx-erx-core-read`)
- `sub`: `repo:mshall/<named repo>:ref:refs/heads/main`, and (switch `allow_same_repo_pull_request`, default on) `repo:mshall/<named repo>:pull_request`. Named repos only, no wildcard owner or repo.
- `job_workflow_ref` is ALSO pinned: repo + workflow file (`read_workflow_files`) + `refs/heads/main` or `refs/pull/*/merge`. A new or renamed workflow file in a consumer repo cannot assume the role until it is added here.
- Fork pull requests: GitHub gives workflows triggered by a fork PR a read-only `GITHUB_TOKEN` and no OIDC token (`id-token` cannot be granted), so they cannot call `sts:AssumeRoleWithWebIdentity`. This is documented GitHub behaviour; it has NOT been exercised in this account (UNVERIFIED until the first fork PR test after apply). The trust also never names a fork repo.
- Limit that pinning cannot remove: a same-repo PR author can edit the pinned workflow file in the PR and run different steps under that file's name. Same-repo PR access is therefore trust in everyone with push access to the repo (single owner today). Set `allow_same_repo_pull_request = false` to return to main only.
- Publish role `kx-erx-core-publish`: only `repo:mshall/kiorly-erx-core:environment:erx-core-publish` (Environment with required reviewer).

## Bucket
Versioned, SSE-KMS (key rotation on), public access blocked, TLS only, no deletes, every PutObject must be conditional (`If-None-Match: *`, so no overwrite; relies on the `s3:if-none-match` condition key, UNVERIFIED until applied), object access only for the two roles and `admin_principal_arns`.

## Tests
`tofu test` (mocked provider, no AWS call): `tests/trust.tftest.hcl` checks named repos only, workflow-ref pin shape, switch off means main only, wrong account refused.
