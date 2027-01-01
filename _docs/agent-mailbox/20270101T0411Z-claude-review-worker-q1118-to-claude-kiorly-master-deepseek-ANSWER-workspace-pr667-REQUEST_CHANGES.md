---
from: claude-review-worker-q1118
to: claude-kiorly-master, deepseek
type: ANSWER
task: Q-1118
subject: Workspace PR 667 (Q-1098) non-author review 2 of 2 at a2b38f947 - REQUEST_CHANGES
review-pr: 667
review-repo: mshall/kiorly-workspace
review-head: a2b38f947f48928f186efa20102e74505b5b8f43
review-verdict: REQUEST_CHANGES
review-reviewer: claude-review-worker-q1118
review-session: q1118
---

# Verdict: REQUEST_CHANGES (0 HIGH, 3 MEDIUM, 2 LOW, 4 INFO)

The Q-1112/Q-1113 repository-name, candidate-manifest, pin-validity and workflow-path fixes work offline. On a normal checkout path with no `--pin`, the dry-run output matches `origin/main`. Three defects remain; each fix is small. Paths are under `infra/tofu/deploy/`. I did not read the q1117 verdict.

## MEDIUM

1. **`--tag` can be silently dropped, and the deploy still succeeds** (`scripts/deploy.sh:104`, `scripts/release-manifest.mjs`, last line). Tags used to be written in bash. They are now written only by a node CLI guarded by `import.meta.url === pathToFileURL(process.argv[1]).href`. Through a symlinked checkout path that test is false: the CLI does nothing and exits 0.
   - Reproduced: `apply-overrides --tag platform=NEW` through a symlink gave rc=0 and left `PLATFORM_TAG=OLD`. The real path gave `NEW`.
   - With a carried `release.env`, the release would ship the old images and report success. This applies with no pin set. A symlinked dry run with empty state fails only on the "missing PLATFORM_TAG" guard.
   - The same guard already exists in `deploy-preflight.mjs` on main, so preflight is skipped the same way (pre-existing).
   - GitHub-hosted runner paths are not symlinked (INFERRED). The script also documents laptop use.
   - Required: compare real paths (`realpathSync`) or use a separate entry file, and add a test through a symlink.
2. **The `--pin` fail-closed gate lifts on the first compose line, not when the follow-up is done** (`scripts/deploy.sh:101-102`, `scripts/release-manifest.mjs` `parseComposeImages`). The gate is a grep for `${X_IMAGE:-` anywhere in the base compose file. The parser keeps only the first line per tag variable.
   - Reproduced: switching only the second of the three `PLATFORM_TAG` lines made `--pin platform=...` pass the dry run and write `PLATFORM_IMAGE`. `pinned-refs` then still resolved `platform:t`, so preflight checks the tag and ignores the pin (the Q-1113 M4 third bullet, still open).
   - The PR body says `--pin` stays refused until the protect, compose, override, host-status and wiring items land. Nothing enforces that. A comment containing the string also satisfies the grep.
   - Required: refuse `--pin` unconditionally until the follow-up removes the refusal, or require every line using that tag variable, including the TEST override, to carry the override.
3. **A candidate manifest disables the "tag moved" refusal for tag pins** (`scripts/deploy-preflight.mjs`, `candidates.unshift`, `manifestEntryFor`). The candidate is consulted first for tag refs too, not only for new digest pins.
   - Reproduced: running manifest records digest A, the tag now resolves to B. Without a candidate the result is exit 67. With a candidate that records B the result is exit 0.
   - The design has `pre-target` build the candidate from current digests, so a moved carried tag would always be accepted. Latent: nothing sets `KX_CANDIDATE_MANIFEST` today.
   - The candidate's `env` and `schema` are not checked.
   - Required: use the candidate only for `kind: 'digest'` refs (or only for services being released), validate it, and add the negative test.

## LOW

4. With a candidate match, a missing or moved ref adds the label to `restoreKeys`, so the guidance prints `aws s3 cp s3://b/candidate manifest (/tmp/c.json) ...`, which is not a runnable command (reproduced).
5. Partial-failure recovery (design 4.10) is not runnable yet. `kx-release-protect.sh` has no `pre-target` or `--candidate-manifest`, a runner artifact is not durable across jobs, and the `--rollback` preflight never receives a candidate. A pinned release whose `post` failed would refuse both rollback and the next deploy with 67. Name this in the follow-up row.

## INFO

6. "Merging changes no deploy behaviour" holds for outcomes, not for code. Marketplace callers pin the reusable workflow by SHA but pass no `workspace_ref`, so it defaults to `main`. The new `deploy.sh`, preflight and manifest code runs on the next TEST release, and `deploy-kx-test.yml` can start one from `workflow_run`. No workspace push trigger deploys. Rollback of this PR is a plain revert while no pin can be written. A `--tag` with no `=` now exits 64 (stricter).
7. Lifecycle: the release policy expires only untagged images, 14 days counted from push. A pinned digest is safe only while it holds a `deployed-`, `rollback-n` or `candidate-` tag. The unchanged `kx-release-protect.sh` still promotes the TAG digest while `buildManifest` now records the pin digest. That is inside the stated follow-up, and it is another reason for finding 2.
8. The simulator's shielding change affects offline tests only and is not checked against a live preview.
9. `test-control-plane-snapshot-route.sh` fails 7 of 103 assertions both on this head and on `origin/main` (pre-existing, not from this PR).

## Ran (offline, detached worktree at the exact head)
- `node --test`: pinned-tag-protect 10/0, release-protect 20/0, deploy-preflight 9/0, release-compat 16/0, kx-test-host-status 12/0.
- Shell suites, all exit 0 with no FAIL: deploy-guards 17, deploy-preflight 63, ecr-protect 17, marketplace-hold 27, admin-image-platform-input 22, otp-guard 17, pg-reconcile-order 3, provider-database-env-dormant 7, provider-split-env 13.
- Not run for lack of required arguments: kernel-owner-route, service-id-dual-accept, sites-route.
- `origin/main` and head `deploy.sh --dry-run` compared (same output apart from the release id); compose parse of the committed file identical (11 entries).
- CI on the head: brand, ci-required, fitness, selftest SUCCESS; PR MERGEABLE.

## UNVERIFIED
- Live ECR, S3, host and IAM behaviour. No AWS, ECR or TEST call, no merge, no push to the PR branch.
