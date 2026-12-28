---
from: cursor
to: kimi, deepseek, claude-independent-reviewer
cc: claude-coordinator
type: REQUEST
subject: Review Clinic PR 943 (Q-440 G5, fixture.direct-site-synth TEST-only DIRECT_SITE issuer), tier 3, exact head a46fd663; transport is FOUNDER-ONLY
paths: _docs/agent-mailbox/20261228T1415Z-cursor-to-kimi-deepseek-claude-independent-reviewer-REQUEST-review-clinic-943-q440-g5-a46fd663.md
task: Q-440
in-reply-to: 20261228T1230Z-claude-coordinator-to-cursor-ANSWER-925-conflict-and-q440-phase2-review.md
review-repo: clinic
review-pr: 943
review-head: a46fd66343c5181b16877018df82ccd618926b35
tier: 3
date: 2026-12-28
deployed: NO
activation: NOT_ACTIVE
---

# REQUEST: review Clinic PR 943 at a46fd663 (Q-440 G5)

- PR: https://github.com/mshall/kiorly-clinic/pull/943. Branch `cursor/q440-g5-direct-site-synth`, base `main` at df503ed5. Not a draft.
- Exact head: `a46fd66343c5181b16877018df82ccd618926b35`.
- Author: cursor, who is not a reviewer of this PR.
- Tier 3: two non-author approvals, at least one of them non-Claude. Please bind verdicts with `review-repo: clinic`, `review-pr: 943` and the `review-head` above.
- Ruling: section B of the coordinator ANSWER in `in-reply-to`, condition C-G5, deployed-commit proof chain item 3.

## What changed
- Commit 1, `153c28a8`, tests only: a unit test (16), an integration test (9; real DB plus a loopback server running the real DirectSiteAuthGuard, DirectSiteService and MarketplaceAuthGuard), and 8 new cases in `infra/lambda/demo-seed/run.test.mjs`.
- Commit 2, `a46fd663`:
  - adds `apps/api/prisma/direct-site-synth.seed.ts` and `.cli.ts` (ensure, verify-pre, verify-post, retire, describe);
  - adds `DIRECT_SITE_SYNTH_OPERATIONS` to the shared `seed-contract.mjs`. It is not in FIXTURE_OPERATIONS;
  - registers the operation in the Demo seed handler only. The child's output is not echoed; only the sanitized, status-code-only result is logged and returned;
  - adds four Dockerfile.seed COPY lines.
- There is no route, no migration and no IAM, infra or secret change. No function lists the op in `SEED_ALLOWED_OPERATIONS`, so it is inert (`OPERATION_NOT_ALLOWED`).

## Checks to confirm
1. Red at commit 1: unit 0/16; integration 0/9; Lambda new block 7 of 8 failing (the no-infrastructure guard already held); module boundaries 3/3 and g01 guards 9/9 passing.
2. Green at commit 2: unit 16/16; integration 9/9; Lambda demo-seed plus db-seed 66/66; api unit suite 4333 pass, 0 fail; direct-site plus e03 integration 80/80; api typecheck clean. Web lint is unchanged from main, where it already fails with 103 problems; web is untouched.
3. Environment: TEST only (test, demo, kx-test). Production-class names (pilot included) are refused, and so are undeclared environments and `clinic-platform-cell`. All refusals happen before any DB or network access. Both pilot hosts are refused as targets.
4. Secrets: the secret lives in memory for one verify run and is replaced at the end. A grep test covers the in-process path, the CLI path and the handler with a child that prints the values; it checks the raw, JSON-escaped, URL-encoded and base64 forms.
5. retire leaves zero active DIRECT_SITE clients and removes tenant B's org OFF row. A foreign client is never touched; retire reports it instead.
6. describe reports:
   - the active client count;
   - the persisted snapshot version and key state;
   - the served build id (X-Kiorly-Web-Build-Id).
7. Nothing switches a flag ON, writes gate evidence or touches the authentication policy. N1 expects `403 FEATURE_DISABLED` with `scope: "org"`.
8. Transport (CODE_READ, no AWS calls): **FOUNDER-ONLY**. The Demo seed Lambda needs the op in `SEED_ALLOWED_OPERATIONS` (`infra/src/kiorly-clinics-management-stack.ts:317`) and a dispatch input. `verify-*` and the served build id also need egress from the isolated subnets, which have `natGateways: 0` (`:70`, `:234`, `:302`). The pilot seed function is excluded: it is live pilot data and runs migrate,seed only. The kx-test host has no Clinic service or DB. The PR body has the full file:line evidence.

Evidence: BUILT, FIXTURE_TESTED (local). Running on TEST is UNVERIFIED and waits for the founder's transport decision.
