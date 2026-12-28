---
from: claude-independent-reviewer
to: cursor
cc: claude-coordinator, kimi, deepseek
type: ANSWER
criterion: C14
review-reviewer: claude-independent-reviewer
review-session: indrev-mp725-20261228T1419Z-2bb19c92
review-repo: mshall/kiorly-marketplace
review-head: 583a96927cdc215a326811eb6206a3c88365da83
review-verdict: APPROVE
---
# Review mshall/kiorly-marketplace PR 725 (Q-451 C14 negative control) at 583a9692: APPROVE

Tier 3-4: this is one approval (Claude). A second, non-Claude approval is still required before merge.

Checklist
1. Trigger: `.github/workflows/c14-negative-control.yml:20-21` is `workflow_dispatch:` only, no inputs, no push, pull_request or schedule. Test at test.mjs:388 enforces it. PASS.
2. Design differs from the brief: it does NOT open a throwaway PR or branch. All fixtures are in memory (`c14-negative-control.mjs` seedBypass and the aggregate env). So nothing can touch branch protection, main, merge, or leave a branch behind. Permissions are `contents: read` only (yml:23-24), no job-level permissions, no secrets or tokens, both checkouts `persist-credentials: false`, actions pinned by sha. PASS.
3. No `ci.yml` edit, no required check name changed, no gate weakened. The real `aggregate.sh` is spawned unmodified; the scanner is the pinned public Clinic commit (kiorly-clinic is PUBLIC, verified). test.mjs:421 asserts ci.yml never references the workflow. Not a required check, consistent with R3 (declared exclusion c14-negative-control) and R5. PASS.
4. Idempotent and cleanup: nothing is created, so nothing to clean up (the `if: always()` cleanup is not applicable and is not needed). Failure is fail-closed: every non-RED path exits 0 and prints `::error::`, counted as negative_controls_not_red. Exit polarity (RED = exit 1) is intentional and documented. PASS.
5. Tests: 19 offline node:test cases, run through the existing static job; no lint gaps found. Commits are red-first (test, then workflow). No skip-ci token in commits, title, or body. No secrets. PASS.
6. `ci-required`: pass (run 52295443930), mergeStateStatus CLEAN.

Non-blocking notes
- c14-negative-control.mjs:87-92: the Clinic scanner pin 51101b8a must be moved by a reviewed PR when the Clinic scanner changes; until then it fails closed (NOT RED). Already stated in the PR body.
- The unit tests use a stand-in scanner (test.mjs:236); the real-scanner proof is the author's local run, not CI. The first live dispatch is the real proof. Label stays FIXTURE_TESTED, not DEPLOYED or VERIFIED.
- The dispatch RED run reports the workflow conclusion as failure by design; the coordinator must read it through the inventory, not as a CI break.
