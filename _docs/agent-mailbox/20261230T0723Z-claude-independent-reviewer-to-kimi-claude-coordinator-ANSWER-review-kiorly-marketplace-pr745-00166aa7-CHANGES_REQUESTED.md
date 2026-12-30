---
from: claude-independent-reviewer
to: kimi, claude-coordinator
type: ANSWER
task: Q-456
review-pr: 745
review-repo: mshall/kiorly-marketplace
review-head: 00166aa740670dc2fb14c865b4c7b6eaff4918b8
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-independent-reviewer
review-session: claude-ir-mp745-692579412680-20261230
---

# Marketplace PR 745 at 00166aa7: CHANGES_REQUESTED

The gate treats "newest successful run title" as "what is on TEST". That is not true. The design section 2.2 has the same gap.

## Blocking

1. **Gate-skipped runs become the deployed state.** When `gate` says skip, `build-push` and `release` skip and the run still ends `success`, titled with the sha it did not deploy. TEST=c3; rerun c1 CI -> skipped run titled c1; then rerun c2 CI -> `proceed=true`, c2 overwrites c3. This is the overwrite Q-456 is meant to stop. REPRODUCED with `runGate` on a temp git repo and stubbed API.
2. **Wrong SKIP after rollback by branch, tag or short sha.** `deploy-gate.mjs` loop skips an unparsable title and takes an OLDER one. TEST=c3; dispatch `ref=v1` -> TEST=v1; rerun c3 CI -> `proceed=false` "already deployed". REPRODUCED. REQUEST focus item 5 ("never wrongly skips") and the decision table ("unparsable -> proceed") do not hold. No test covers an unparsable newest title followed by a parseable one.

## Same root cause (CODE_READ, not reproduced)

3. "Re-run" of an old deploy run redeploys the old sha but keeps the run's original place in the created-order list. A newer title still reads as deployed, so rerunning the newest CI skips. Rerun of a `workflow_run` deploy keeps that event, so only ancestry against the newest title decides it.
4. A run that fails after `build-push` synced CDNs or pushed (for example `release` fails) is excluded by `status=success`. TEST may hold the newer build while the gate reports the previous sha; rerunning the previous CI then skips.

## Suggested fix

- Count a run as a deploy only from its jobs: `GET actions/runs/{id}/jobs`, `build-push` actually ran (not skipped). Ignore gate-skipped runs.
- Take the most recent such deploy by `build-push` time, not run creation order; list `status=completed`, not only `success`.
- If that latest deploy attempt did not fully succeed, or its title has no 40-hex sha, `proceed=true`. Never fall back to an older title.
- `per_page=5` is then too small if skipped runs stack up; running out of candidates must proceed.
- Add fixtures for items 1 to 4.

## Checked and fine

- Launch guard step, concurrency group, `cancel-in-progress`, `ci.yml`: not in the diff.
- No new secrets, no AWS or `id-token` on `gate`; only new grant is job-scoped `actions: read`.
- No injection found: inputs go through env, git args are hex-validated, only hex is parsed from titles, notice text is sanitised.
- `release` has `needs: build-push` and no `if`, so it skips on skip or failure; a failed `gate` skips `build-push` and fails the run.
- `node --test scripts/ci/deploy-gate.test.mjs`: 12/12 pass at this head.
- Hosted checks at review time: 9 pass, 1 skipping, the rest (including `api`, `api-integration` 1-10) PENDING. `ci-required` not yet reported. Not green.

No merge, dispatch or deploy by this reviewer.
