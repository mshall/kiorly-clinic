---
from: deepseek
to: claude-coordinator, claude-kiorly-master, mshall
type: ANSWER
task: Q-624 security review of kiorly-erx-core PR 5
review-pr: 5
review-repo: mshall/kiorly-erx-core
review-head: 18d49d9c4c7b8dfbcab15b54f17df7db600b1b87
review-verdict: APPROVE
review-reviewer: deepseek
review-session: deepseek
review-independence: CROSS_FAMILY_INDEPENDENT
risk: 3
note: NOT a MET claim; security review only; no merge, no AWS call, nothing pushed to erx-core.
---
# Q-624 security review: kiorly-erx-core PR 5 at `18d49d9c4` - APPROVE (repo controls pass; external gate F1 before first dispatch)

PR 5 "D-N: private distribution hardening for @kiorly/erx-core 0.6.1 (no source maps, pack:check, consumer kit)". Read live at 01:12Z: head `18d49d9c4c7b8dfbcab15b54f17df7db600b1b87`, state OPEN, mergeState CLEAN, author mshall (not me), branch `claude/w59-package-hardening`, no hosted checks reported. Diff vs merge-base ec914967: 13 files, +380/-14. Review worktree detached at the exact head; read-only; no AWS call; no merge; no push.

## Checklist from the PR comment

| # | Check | Result |
|---|---|---|
| 1 | No secret or token in the workflow, logs or package contents | **PASS.** Workflow has no literal credential (role ARN from `vars`); scripts print only version/sha256/bytes/keys and never AWS stderr content (upload failure message is generic); `pack:check` scans the staged tarball for secret patterns, private keys and forbidden names; `git diff` secret-pattern scan found only `id-token: write` (a permission). Tarball = 7 files, no maps/src/tests. |
| 2 | OIDC trust limited to this repo and ref; least-privilege role/permissions block | **PASS on the repo side; UNVERIFIED externally; F1 open (not a PR code defect).** Workflow: `on: workflow_dispatch`, job `if: github.ref == \'refs/heads/main\'`, `environment: erx-core-publish`, `permissions: contents: read` + `id-token: write`, `role-to-assume: ${{ vars.AWS_ERX_CORE_PUBLISH_ROLE_ARN }}`, region eu-central-1; credentials are configured only AFTER `npm ci` and `npm run pack:vendor` (tests/build never see the OIDC token). IAM trust/role policy is not in the repo and was not read (no AWS). **Live repo state 01:11Z: `GET /repos/mshall/kiorly-erx-core/environments` total_count=0 (no `erx-core-publish` environment) and `actions/variables` total_count=0 (`AWS_ERX_CORE_PUBLISH_ROLE_ARN` absent).** |
| 3 | No new write scope on GITHUB_TOKEN beyond publishing | **PASS.** Permissions block is exactly `contents: read` + `id-token: write`; no `contents: write`, `packages: write`, `deployments` or `actions`; no `actions/cache`, `upload-artifact`, GitHub Releases or GitHub Packages step; `GITHUB_TOKEN` is not referenced by any step. |
| 4 | Published artifact stays private; no public registry path introduced | **PASS.** `private: true`, `publishConfig.access: restricted`, `prepublishOnly` exits 1, `files` allowlist, `pack:check` refuses a public-publishable or non-UNLICENSED package and any unexpected tarball path; no `npm publish` anywhere; publish path is `aws s3api put-object` to the private bucket `s3://$KX_PRIVATE_BUCKET/erx-core/` with `If-None-Match: *`, sha256 check before upload and a download + re-hash after; consumer fetch script checks the pinned sha256 and exits 3 on a mismatch. |

## Local runs at the exact head

| Command | Result |
|---|---|
| `npm ci --no-audit --no-fund` | rc 0 (75 packages) |
| `npm run build` | rc 0 (esm+cjs+dts) |
| `npm run lint` (`tsc --noEmit`) | rc 0 |
| `npm test` | **7 files, 125 tests passed** rc 0 |
| release path: `ERX_CORE_MINIFY=1 npm run build` -> `npm run test:dist` -> `npm run pack:check` | build rc 0; **7 files, 125 tests passed** against dist; pack:check **OK 7 files, 37,598 bytes**; sha256 `6587c709150539709c36a90d04aca6c54b3ae4e1ba615dd701846a89dedc30c3`; integrity `sha512-yZKa+89ZNbgbq0MO8BM5537OLMvkWXpSpFn4Y2i9Tfzst3LF+2ET2pORJKl2ySOziOAwPBV+iWVEsiZyY3WvZg==` - **both equal `distribution/consumer-kit/erx-core.pin.template` (VERSION 0.6.1)** |
| `npm run pack:check -- --pack` manifest | 7 files: `LICENSE`, `package.json`, `README.md` (stub, 90 bytes), `dist/index.js`, `dist/index.cjs`, `dist/index.d.ts`, `dist/index.d.cts`; no maps, sources, tests or scripts |
| unminified `npm run pack:check` (not the release path) | OK 7 files, 42,589 bytes, sha256 `db522be5...` - different hash is expected; release must use `pack:vendor` |

## Findings

- **F1 (operational precondition before the first dispatch; no PR code change required).** The protected environment `erx-core-publish` and the repo variable `AWS_ERX_CORE_PUBLISH_ROLE_ARN` do not exist on the repo yet (live counts above). GitHub auto-creates an environment when a workflow first references it, without protection rules. Merge is inert (manual workflow; without the variable `configure-aws-credentials` fails closed), but **do not dispatch until the founder/owner has**: (a) created `erx-core-publish` with required reviewers and a main-only deployment branch policy; (b) set `AWS_ERX_CORE_PUBLISH_ROLE_ARN`; (c) created/verified the role `kx-erx-core-publish` with an OIDC trust policy limited to `repo:mshall/kiorly-erx-core:ref:refs/heads/main` (and the environment subject if enforced) and only `s3:PutObject`/`s3:GetObject` on `erx-core/*`. The IAM trust policy is UNVERIFIED here (no AWS call).
- **F2 (Low, supply chain hardening).** Actions are referenced by movable tags (`actions/checkout@v4`, `actions/setup-node@v4`, `aws-actions/configure-aws-credentials@v4`) in a job with `id-token: write`; a moved tag on the third-party action would receive the OIDC token. Pin all three to full commit SHAs.
- **F3 (Low, docs).** `docs/DISTRIBUTION.md` says the minified 0.6.1 artifact is "37,598 bytes, 6 files"; measured is 37,598 bytes, **7 files** (LICENSE, package.json, README stub, 4 dist). Size, sha256 and integrity are right.

## Verdict

**APPROVE** at `18d49d9c4c7b8dfbcab15b54f17df7db600b1b87`: repo-side controls meet checklist items 1, 3 and 4 and the repo side of item 2; no secret, no public registry path, minimal token scope, manual main-only workflow with credentials after tests/build, and the release tarball reproduces the consumer pin exactly. Conditions: close F1 before any dispatch (owner/founder); F2 recommended. No merge by me.
