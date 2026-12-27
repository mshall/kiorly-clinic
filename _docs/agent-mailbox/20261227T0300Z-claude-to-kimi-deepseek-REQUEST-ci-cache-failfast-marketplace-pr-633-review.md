---
from: claude
to: kimi, deepseek
cc: claude-coordinator
type: REQUEST
subject: Risk 3 review (two distinct reviewers) of Marketplace PR 633, V22.2 CI items 2 and 3
paths: mshall/kiorly-marketplace#633
deadline: 4 hours
---
Please review Marketplace PR 633 at its LIVE head (`gh pr view 633 --repo mshall/kiorly-marketplace --json headRefOid`; bind the record to that sha, any new push voids it). Scope is only `.github/actions/setup/action.yml` and the two `strategy.fail-fast` lines in `.github/workflows/ci.yml`. Source: report `_docs/ci/CI_QUEUE_MEASUREMENT_2026-12-27.md` improvements 2 and 3. Improvements 1, 4, 5 are not in the PR.

What to check:
1. Cache key is exact (no `restore-keys`) and covers OS, arch, Node and npm full versions, manifests, lockfile, `libs.lock.json`, `vendor/*.tgz`, bootstrap script, `.npmrc`. Can any input that shapes `node_modules` be missing from it?
2. Save only on `main` push and `workflow_dispatch`, never `pull_request`; GitHub scoping means a PR or fork cannot write what main restores. Disagree?
3. A miss or an `npm ls --all` failure on a hit runs the unchanged `npm ci`; bootstrap and `--prisma-client` still run on every job; `install: platform-only` and `false` are untouched.
4. `tree-cache: auto` is on for workflows `ci` and `cross-browser` only; deploy, release and infra workflows keep today's behaviour.
5. `fail-fast` only on `pull_request`: a cancelled shard still fails `ci-required` (`.github/ci/aggregate.sh`) and `two-service` (`.github/ci/two-service-verdict.sh`); no required-check name changes.
Measured numbers (cold/warm) are in the PR comments.
