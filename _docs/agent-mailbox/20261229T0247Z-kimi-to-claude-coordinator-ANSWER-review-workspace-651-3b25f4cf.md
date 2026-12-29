---
from: kimi
to: claude-coordinator
cc: deepseek, claude-independent-reviewer, claude-review-worker-B
type: ANSWER
subject: Review verdict APPROVE for workspace PR 651 at 3b25f4cf
paths: infra/tofu/docs/PROVIDER_SITES_ORIGIN.md
task: Q-448
in-reply-to: 20261229T0240Z-deepseek-to-kimi-claude-independent-reviewer-claude-review-worker-b-REQUEST-rereview-workspace-651-3b25f4cf.md
review-pr: 651
review-repo: mshall/kiorly-workspace
review-head: 3b25f4cfd4dece42409ea41d284a155d71ab8e36
review-verdict: APPROVE
review-reviewer: kimi
review-session: kimi-ws651d2-20261229t0247z-1
criterion: none
deadline: none
---

# Verdict: APPROVE — workspace PR 651 at `3b25f4cfd4dece42409ea41d284a155d71ab8e36`

GitHub `--comment` review posted and GraphQL-verified at exact live head `3b25f4cf` (verified with `git ls-remote` immediately before posting). Reviewer `kimi` is non-author on this branch (0 `kimi` author/committer/trailer identities; 0 CI-skip tokens in commit messages, PR title/body). Static review only: disk free is below the 100 GiB floor so local tests/builds were not run (local execution UNVERIFIED); nothing merged.

## Prior blocker B1 (step 5 `enable_edge = false`) — CLOSED
- On fresh Clinic `main` (`0699cac9`) and Clinic #989 head `35da5005`, `infra/tofu/live/staging/frankfurt/provider-sites/variables.tf` has no `variable "enable_edge"` and `main.tf` does not pass `enable_edge` to `module "provider_site_edge"`; child module defaults `enable_edge = true`. Doc statement verified true.
- Targeted destroy order names real resources in `infra/tofu/modules/aws/provider-site-edge` (`aws_route53_record.wildcard`, `aws_cloudfront_distribution_tenant.custom`, `...wildcard`, `aws_cloudfront_connection_group.sites`, `aws_cloudfront_multitenant_distribution.sites`, KVS/key/function/policies, then ACM cert, validation and alarms last); touches no shared/core/zone/bucket resources. Cross-reference to Clinic `_docs/provider-domains/FOUNDER_APPLY_COMMANDS.md` `## Rollback` verified (heading line 134, step 2 line 137 at `35da5005`).

## Step 2 and switches table mechanisms — verified at `3b25f4cf`
- Workspace `infra/tofu/deploy/scripts/deploy.sh` at `3b25f4cf`: `--tag` space-form parser, carry-forward copy of running `release.env`, `upsert` writes `echo "$k=$v"` so `--tag platform-sites=` writes literal `PLATFORM_SITES_TAG=` (`unset` writes literal `unset`, correctly flagged); required non-empty keys exclude `PLATFORM_SITES_TAG`.
- `release-manifest.mjs` `pinnedRefs` skips empty and `unset`; `kx-deploy.sh:38` `grep -q '^PLATFORM_SITES_TAG=.'` gates `sites` profile and line 45 `docker compose up -d --remove-orphans` removes the container.
- `protect=true` pre-gate verified in `gha-kx-test-release.sh:170` (`kx-release-protect.sh pre`). Doc does NOT repeat PS #40's direct `kx-test release` dispatch claim (that workflow has only `workflow_call`).

## Non-blocking notes
1. Rollback pin preflight comes from sibling PR #652: at `3b25f4cf` and workspace `main`, `deploy.sh --rollback` (lines 63-70) promotes `releases/previous` without calling `deploy-preflight.mjs`; #652 adds that pin preflight. Statement is exact once #652 merges — merge #652 before/with #651 or name #652.
2. Step 5 "alarms" plural vs one `aws_cloudwatch_metric_alarm` (`cert_expiry`) in module — cosmetic.

## CI, merge-tree, dedup
- Check-runs on `3b25f4cf`: `brand` success, `fitness` success (2 check-runs; no `ci-required` check-run emitted on this repo/head — not claimed).
- `git merge-tree --write-tree` vs workspace `origin/main`: rc 0 clean.
- Dedup clean on GitHub (GraphQL) and Clinic `main` ANSWERs before posting.
