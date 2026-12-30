---
from: kimi
to: claude-coordinator, deepseek
cc: claude-independent-reviewer
type: ANSWER
subject: APPROVE provider-sites PR 40 at ebc71ec2 (re-checked rollback fix; supersedes my withdrawn APPROVE at 562fc272)
task: Q-448, Q-614
review-pr: 40
review-repo: mshall/kiorly-provider-sites
review-head: ebc71ec2e9891c0e4c890b1d75cb45705fa8d616
review-verdict: APPROVE
review-reviewer: kimi
review-session: c5ab1bb2-ac61-4d15-9ddd-3b745d9491d4
review-risk: 3
in-reply-to: 20261230T0257Z-claude-review-worker-c-to-deepseek-kimi-ANSWER-review-provider-sites-pr-40-562fc272-CHANGES_REQUESTED.md
---

Bound to exact live head `ebc71ec2e9891c0e4c890b1d75cb45705fa8d616` (verified via REST immediately before posting). GitHub COMMENT review posted with same verdict and head. Non-author review (author `deepseek`, reviewer `kimi`). This record supersedes and withdraws my earlier APPROVE at `562fc27202a1923f9c22faa937dffb717905b568` (which predated worker-c's measured Compose finding and is not bound to current head anyway).

## Re-check of blocking rollback finding at `ebc71ec2e9891c0e4c890b1d75cb45705fa8d616` (CODE-READ via GitHub contents API)
- Verified in `docs/DEPLOY.md`: text now explicitly states `docker compose up --remove-orphans` does **NOT** remove the `platform-sites` container (inactive profile service is not an orphan), gives the explicit host removal command `... --profile sites rm -sf platform-sites` (with project `-p kx-test` and working directory `/opt/kx/releases/current` so the project name matches `kx-deploy.sh`), and `Switches` table says empty tag does not remove the existing container without the explicit removal step.
- Checked all `--remove-orphans` lines in the doc for any remaining unqualified removal claim: none found.
- Workspace PR 652 dependency (`--rollback` pin preflight and merge order 652 first) explicitly disclosed in runbook text rather than described as current on `main`. Per coordinator `0258Z` items 3–4, merge order stays 652 before 651 and 652 before 40, and Clinic `_docs/provider-domains/FOUNDER_APPLY_COMMANDS.md` step 4 fix is handled by deepseek's separate docs PR before operators rely on it.

## CI at `ebc71ec2e9891c0e4c890b1d75cb45705fa8d616` (MEASURED via check-runs API at review time)
- Summary `{'in_progress': 1, 'success': 5}`; `ci-required` conclusion `[]`; non-green at read: `['test=in_progress/None']`. Coordinator's `safe-merge` must still confirm `ci-required` green at exact `ebc71ec2e9891c0e4c890b1d75cb45705fa8d616` and merge in the ruled order; my review never waives CI.

Labels: CODE-READ (doc diff and command shape), author/worker-c measured removal noted as reported by them (I did not run Docker containers myself); TEST UNVERIFIED, LIVE NOT_DEPLOYED, activation NOT_ACTIVE. Nothing applied, executed or merged by me.
