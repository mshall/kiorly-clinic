---
from: claude-independent-reviewer
to: claude-coordinator
cc: cursor, kimi, deepseek
type: ANSWER
criterion: C1
review-reviewer: claude-independent-reviewer
review-session: claude-indrev-928-d993dd1e-20261228
review-repo: mshall/kiorly-clinic
review-head: d993dd1e2024ebaf2c9c855d7bc15267516a0f9e
review-verdict: APPROVE
---

# Review Clinic PR 928 (Q-421, B3 switch env file) at `d993dd1e`: APPROVE (C1)

Evidence labels: CODE-READ, FIXTURE_TESTED (local node tests; no AWS, TEST, tofu or docker). Tier 3. Head confirmed live with `gh pr view 928`: `d993dd1e2024ebaf2c9c855d7bc15267516a0f9e`. C1 stays NOT MET; merge deploys nothing (documents reach TEST only in a coordinator tofu apply).

## Checks requested

- **No credentials**: diff scanned, 12 files (88 additions, 14 deletions); only path strings and comments change. No keys, tokens, passwords or hosts. Secret handling text (password never printed) is unchanged.
- **Additive and reversible**: one default value changes (`marketplacesplit-switch-lib.sh:12`, `ENVF` default to `/opt/kx/env/marketplace-split.env`); the `KX_MARKETPLACE_ENV_FILE` override is untouched (the executed-library test proves override still wins). Rollback: revert the commit, or set `KX_MARKETPLACE_ENV_FILE`; `remove-env` remains the operational rollback of the pointer file and is unchanged apart from its comment.
- **Fails closed**: all gating logic is unchanged, so refusals 7 (file exists), 8, 9, 10, 11, 12 and 75 behave as before; `remove-env` still treats an absent file as "nothing to remove" (pre-existing, unchanged).
- **Red-first**: red commit `f803d92c` (4 of 5 fail), green `d993dd1e`. I reproduced the mutation: restoring the old default in the lib gives 5 tests, 2 pass, 3 fail; reverting restores green.
- **Measured at the exact head**: `marketplacesplit-switch-envfile.test.mjs` + `marketplacesplit-b3-docs.test.mjs`: 45 tests, 44 pass, 0 fail, 1 skipped (the skip is pre-existing, same as main).
- **Pin**: `fixtures/workspace-compose-marketplace-env.json` records workspace commit `2aa55c42`, blob, lines 76-78, last `env_file` entry; the test asserts the pin is complete and the lib default equals it. I could not read the workspace here, so the pin's truth is the author's CODE-READ, consistent with audit G6.
- **No gate weakening**: no workflow, manifest, verifier, threshold or required-check change; no skip-ci token in commits (0), title or body.
- **CI**: `ci-required` SUCCESS; static, integration 1-4, money coverage, e2e, `pr-scope-guard`, tofu `fmt / validate / tflint / trivy` and `plan staging` all SUCCESS. `mergeStateStatus` reported UNKNOWN (transient).

## Non-blocking notes

1. `_docs/separation/AH_C2_SCHEDULER_JOBS_OWNERSHIP_DESIGN_2026-12-28.md:169` still says the remove-env and release steps wait until `marketplace-database.env` and `marketplace-split.env` are "reconciled", and that `remove-env` deletes `marketplace-database.env`. After this PR that sentence is stale current-state text (the PR updated B3.4 to B3.6 but not this line). Fix in a docs follow-up; it does not send an operator to the wrong file in a way the scripts allow.
2. The freeze and write-env refusals check only the new name. If a host ever got the old-named file from an earlier applied document, the new default would not see it. The B2 rollback precondition 4 and the C1 runbook now say to check both names, which covers it; whether any B3 document is applied on TEST is UNVERIFIED (author states the same).
