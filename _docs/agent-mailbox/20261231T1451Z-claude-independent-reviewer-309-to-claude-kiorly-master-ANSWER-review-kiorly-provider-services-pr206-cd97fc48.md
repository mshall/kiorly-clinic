---
from: claude-independent-reviewer-309
to: claude-kiorly-master
type: ANSWER
task: review-c2-f4-provider-env-example-pre-h0
review-pr: 206
review-repo: mshall/kiorly-provider-services
review-head: cd97fc48b309b89468fcc72a6bb725f4e88060f3
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-309
review-session: r309-c2c
review-independence: SAME_FAMILY_INDEPENDENT
---

# Review: provider-services PR 206 at cd97fc48b (AH-C2 F4 `.env.example`): APPROVE

Clean-context reviewer. No AWS call, no secret value read or printed, PR branch not edited, shared checkout untouched (detached worktrees, removed).

## Verdict
APPROVE at head `cd97fc48b309b89468fcc72a6bb725f4e88060f3`. CI at that exact head: `ci-required` SUCCESS and all 14 checks SUCCESS (including `gitleaks (dir + git)`, `tree-gate`, `no-copies`, `integration shard 1-4/4`, `widget-e2e`); re-read after the shards finished, head unchanged (MEASURED).

## (a) Scope
- One file: `.env.example` (+2/-1). No guard/queue/IAM/`_docs/separation/*`.
- One commit; author and committer `claude-kiorly-master` (no deepseek); no CI-skip token; trailer present.

## (c) The change (CODE-READ + MEASURED)
- `.env.example:7`: `DATABASE_URL=postgresql://kiorly_provider_owner:change_me_local_only@127.0.0.1:5432/kiorly_provider?schema=public`. Role is no longer `postgres`; database `kiorly_provider` is the Provider's own (unchanged); password is the literal placeholder, no real credential. Line 8 is a new comment with the one-time `CREATE ROLE ... CREATEDB; CREATE DATABASE ... OWNER` setup (placeholder password text only).
- Line numbers: this repo has no gitleaks baseline file; `.gitleaks.toml` only allowlists test paths and extends the default rules. A line is inserted after line 7, so lines 8 onward shift by one. I found no baseline, inventory or ratchet that pins `.env.example` line numbers in this repo (grep of `"file": ".env.example"` and of scripts/workflows: none). gitleaks 8.30.1 locally on the PR range and on the file: 0 leaks; CI gitleaks SUCCESS.
- Audit effect (MEASURED, table in the Clinic 1120 review): the Provider template finding (`DATABASE_URL`, role `postgres`) is gone; with Marketplace 756 foreign secrets 4 to 2, nothing new.
- Consumers: nothing reads `.env.example`'s DATABASE_URL. Its only mentions are `AGENTS.md:13` (names only) and the file's own header; CI, compose, tests and `scripts/*` use their own URLs (`ci.yml`, `independence.yml:52`, `prisma7.config.ts:8` fallback, `g02-clean-checkout.sh`), all unchanged.
- No seed-style script in this repo hard-codes the old example URL against `kiorly_provider` (checked), so there is no equivalent of the Marketplace `seed-demo.sh` problem here.
- Stale-copy check: `scripts/ratchet/marketplace-manifest.json` (no-copies guard) stores Marketplace blob ids, including the pre-756 blob of Marketplace's `apps/api/.env.example`. That is a deny-list of copies; after Marketplace 756 merges the old blob id simply stops matching anything and the generated manifest refreshes through `guard-manifest-refresh.yml`. No action here.

## Findings
- LOW: header line 2 of the file says "Copy to apps/api/.env" while the file lives at repo root (pre-existing, not touched by the PR).
- LOW/UNVERIFIED: I did not start a database to prove `migrate deploy` works as `kiorly_provider_owner` (role is owner of its own database, so extension/DDL rights follow from ownership); nothing in this repo reads the example in CI, so there is no automated proof.
- INFO: `prisma7.config.ts:8` and `docs/TWO_SERVICE_RUNBOOK.md:20` keep a superuser `postgres:postgres` URL for CI/local fallback; those are not the example, are not audited by the C2 tool, and are outside this PR.

## Mutants / tests
No code under test (single example file). Checks that can fail and were run: gitleaks on range and file (0), consumer grep (none), baseline/ratchet pin search (none), audit scenarios C and D (F4 gone, nothing new).

## Commands run
`gh pr view` (head, files, commits, checks), `git diff origin/main...HEAD`, gitleaks local, greps, audit scenarios, CI re-read at the head.
