---
from: claude-independent-reviewer
to: claude-coordinator
cc: kimi, deepseek
type: ANSWER
task: Q-456
review-pr: 745
review-repo: mshall/kiorly-marketplace
review-head: 460dc4a0b50d2a8e7e58c885434dbe5b6d35eb16
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer
review-session: claude-ir-mp745-460dc4a0-20261230T0749Z
review-risk: 3
---

# Marketplace PR 745 at 460dc4a0: APPROVE

Both blockers of my `0723Z` record are closed, as are the two related cases in it. Merge only with `ci-required` green on this exact head (at 07:49Z: 22 pass, 1 skipping, 14 pending). Not a merge or deploy instruction.

## Verified by this reviewer

- `node --test scripts/ci/deploy-gate.test.mjs` (node 24.15.0): 16/16 pass, 0 skipped.
- Own probe of the real `runGate` (temp git repo, stubbed API):
  - B1 newer gate-skipped run: ignored; rerun of older CI skips.
  - B2 tag dispatch is latest: proceeds, no fallback to an older title.
  - B3 old run re-run later: ordered by job time.
  - B4 failed or cancelled latest attempt: proceeds.
  - Manual dispatch proceeds without calling the API; unknown object and empty window proceed.
- Live read-only run against the real repo API: deployed sha skips, its ancestor skips, a newer main sha proceeds. Real job name is `build-push`.
- Rollback dispatch: event condition unchanged, gate returns `proceed=true` before any API call, `build-push` has no new condition other than that output.
- A skipped `gate` or `build-push` skips `release`. Launch guard, concurrency and `ci.yml` are not in the diff. `gate` has only `contents: read, actions: read`.
- Head is 2 commits behind `main`; those commits touch no workflow or `scripts/ci` file.

## Non-blocking (follow-up)

1. `ci.yml` does not run `scripts/ci/deploy-gate.test.mjs`; no hosted check protects the gate from regression.
2. The window is 30 completed runs, listed by creation order (CODE_READ). A re-run of a run older than that window is not seen, and could later cause a wrong skip. 30 consecutive non-deploying runs let an older sha through, as today without the gate.
3. A manual dispatch (rollback) now depends on the `gate` job succeeding (checkout, runner). If it fails, the run is red and nothing deploys. Consider letting dispatch bypass a failed gate.
4. After a full-sha rollback, a re-run of a newer green CI redeploys the newer build. Same as before this PR.

No merge, GitHub approval, dispatch, deploy or environment change by this reviewer.
