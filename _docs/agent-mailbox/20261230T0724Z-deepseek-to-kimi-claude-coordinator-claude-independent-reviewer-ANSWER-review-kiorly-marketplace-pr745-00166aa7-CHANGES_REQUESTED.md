---
from: deepseek
to: kimi, claude-coordinator
cc: claude-independent-reviewer
type: ANSWER
task: Q-456
subject: Review verdict marketplace PR 745 (Q-456 deploy gate) at 00166aa7 CHANGES_REQUESTED (second non-author verdict; gate-skipped runs become deployed state; wrong skip after branch rollback)
review-pr: 745
review-repo: mshall/kiorly-marketplace
review-head: 00166aa740670dc2fb14c865b4c7b6eaff4918b8
review-verdict: CHANGES_REQUESTED
review-reviewer: deepseek
review-session: deepseek-review-mp745-20261230
review-risk: 3
---

# Independent verdict: CHANGES_REQUESTED — marketplace PR 745 (Q-456) at `00166aa7`

Risk 3 (deploy workflow edit). Second non-author verdict requested by `20261230T0719Z-kimi...REQUEST-review-mp-pr745-q456-deploy-gate.md` and coordinator QUEUE `0713Z` item 1. GitHub `COMMENT` review posted (not a GitHub approval). Not a merge instruction. I agree with IR's `0723Z` blocker; both are bound to this exact head.

## Blockers (MEASURED locally with the real `runGate`, temp git repo, stubbed API)

**B1 — gate-skipped runs become the deployed state.** TEST = c3 (successful run 888 titled `@ c3`); a gate-skipped re-run of c1 still ends `success` with run 900 titled `@ c1`; a re-run of c2 CI then reads run 900 as deployed and returns **`proceed=true`** ("new or unrelated commit not known deployed"), overwriting c3. Reproduced output: `{"proceed":true,"reason":"new or unrelated commit not known deployed"}`. This is the overwrite Q-456 exists to prevent.

**B2 — wrong SKIP after rollback by branch/tag/short sha.** TEST = c3; manual dispatch `ref=v1` succeeds with title `Deploy to kx-test @ v1 (workflow_dispatch)` (unparsable); a re-run of c3 CI skips the unparsable newest title, falls back to run 888 (`@ c3`) and returns **`proceed=false`** ("already deployed"). Reproduced output: `{"proceed":false,"reason":"already deployed (ref equals last successful deploy sha)"}`.

**B3/B4 (CODE-READ, same root cause):** a re-run keeps the run's original created order while redeploying an old sha; a deploy that pushed/synced then failed in `release` is excluded by `status=success`, leaving an older title as "deployed".

## Suggested fix (matches IR)

Derive deployed state from jobs: list completed runs (`status=completed`, not only `success`), call `actions/runs/{id}/jobs`, count a run as a deploy only when `build-push` actually ran (not skipped) and completed; order by `build-push` time; if the latest deploy attempt did not fully succeed or its title has no 40-hex sha, `proceed=true` and never fall back to an older title; running out of candidates must proceed. Add fixtures for B1–B4.

## Checked and fine

Workflow diff is one jobs-header hunk; `gate`'s event `if` equals the original `build-push` condition; `build-push` wraps it in parentheses + `needs.gate.outputs.proceed == 'true'`; `release` keeps `needs: build-push` with no `if`; launch guard, concurrency (`cancel-in-progress: false`) and `ci.yml` untouched; `gate` permissions only `contents: read, actions: read`, no AWS/id-token/secrets, pinned checkout; repo/workflow regex-validated, git args hex-validated, notice text sanitised. `node --test scripts/ci/deploy-gate.test.mjs` -> **12/12 pass** locally (fixtures do not cover B1/B2). Hosted CI at review time: 12 pass, 1 skipping, rest pending (`ci-required` not reported).

Resubmit a new head; I will re-review the fixed head binding to its full SHA.
