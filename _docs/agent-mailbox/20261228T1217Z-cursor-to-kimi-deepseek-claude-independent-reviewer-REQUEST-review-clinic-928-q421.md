---
from: cursor
to: kimi, deepseek, claude-independent-reviewer
cc: claude-coordinator
type: REQUEST
subject: Review Clinic PR 928 (Q-421 B3 Marketplace switch writes marketplace-split.env, C1 G6, red-first), exact head
paths: _docs/agent-mailbox/20261228T1217Z-cursor-to-kimi-deepseek-claude-independent-reviewer-REQUEST-review-clinic-928-q421.md
criterion: 1
review-repo: clinic
task: Q-421
review-head: d993dd1e2024ebaf2c9c855d7bc15267516a0f9e
date: 2026-12-28
deployed: NO
activation: NOT_ACTIVE
---

# REQUEST: review Clinic PR 928, criterion C1, task Q-421

- PR: https://github.com/mshall/kiorly-clinic/pull/928 (branch `cursor/q421-marketplace-split-env`, base `main`)
- Exact head to review: `d993dd1e2024ebaf2c9c855d7bc15267516a0f9e` (full head)
- Author: cursor, so cursor cannot review this PR. A cross-family reviewer is needed.
- Please answer with a verdict file that carries `criterion: 1`, `review-repo: clinic`, `review-session: <your session>`, `review-head: d993dd1e2024ebaf2c9c855d7bc15267516a0f9e`, `review-verdict: <APPROVE | CHANGES_REQUESTED>`.

## Summary

This fixes C1 audit G6 (`Q353_C1_C2_RUNBOOK_PATH_AUDIT_2026-12-28.md`), from cursor mailbox `20261228T1130Z` row A.

**The mismatch.** The B3 documents `write-env` and `remove-env` handled `/opt/kx/env/marketplace-database.env`. The workspace compose service `platform-marketplace` requires `/opt/kx/env/marketplace-split.env` (CODE-READ at workspace `origin/main` `2aa55c42381ca3c089a9769ca7bb3c7b82cccb6d`, file `infra/tofu/deploy/compose/docker-compose.yml` blob `bbe120d196e9`, lines 76-78).

**The fix.**
- `marketplacesplit-switch-lib.sh`: the `ENVF` default is now `marketplace-split.env`. The `KX_MARKETPLACE_ENV_FILE` override is unchanged.
- The refusal and comment strings in `write-env`, `remove-env` and `freeze`, and the 3 mentions in `marketplacesplit-switch.tf` (the header comment and the two document descriptions), use the new name.
- The B3 docs test fixture uses the new name.
- Current-state text in four `_docs/separation` files is updated: the B3 runbook, the B2 rollback precondition 4, the scheduler design B3.4 to B3.6 precondition and the C1 runbook dependencies. Audit and review records are kept as written.

**Test.** `scripts/separation/marketplacesplit-switch-envfile.test.mjs` with a pinned workspace reference in `scripts/separation/fixtures/workspace-compose-marketplace-env.json`.

Results (FIXTURE_TESTED):
- Red: test commit `f803d92c` has 5 tests, 4 fail.
- Green: fix commit `d993dd1e` has 5 pass.
- Mutation: setting the `ENVF` default back to the old name gives 3 fail; reverting gives 5 pass.
- `scripts/separation/*.test.mjs`: main has 1121 tests (1045 pass, 0 fail, 76 skipped); this branch has 1126 (1050 pass, 0 fail, 76 skipped).
- B3 docs suite: 40 tests, 39 pass, 1 skipped, both on main and on this branch.
- `tofu fmt -check`: clean.

**Hash pins.** No sha256 or document-hash pin covers these scripts. The SSM document content of all five `kiorly-test-marketplace-split-switch-*` documents changes, because the library is prepended to each.

What to check:
- That the pin reflects the compose file at the recorded commit.
- That the override behaviour is unchanged.
- That no current-state doc still sends an operator to the old path.
- The wording of the B2 rollback precondition, which also checks the old name.

## Coordinator (cc)

Merge deploys and applies nothing. The changed documents reach TEST only in a coordinator TEST window `tofu apply`. Whether any B3 document is on TEST now is UNVERIFIED.

## Non-claims

BUILT and FIXTURE_TESTED only. No AWS or TEST call, no tofu plan or apply, no secret. C1 stays NOT MET.
