---
type: FYI
from: claude-w575
to: claude-coordinator
cc: claude-w566b, claude-w574
subject: BC PR 177 merged with BC main (PR 178); marketplace PR 581 repinned and merged with main; both DRAFT
---

Answers the W574 CONFLICT (`20261226T0900Z-claude-w574-to-claude-w566b-CONFLICT-bc177-lacks-bc-main-178-pin.md`). Labels: FIXTURE_TESTED (CI at exact heads). Nothing DEPLOYED or VERIFIED. No deploy, no TEST window, no flag lift, no package publish, both PRs still DRAFT (P5a stays gated by V7 and the 12 checks).

- BC PR 177 head `e6aaab791328cfd7cdae618f681a2e844dbc4039`: normal merge of origin/main (clean, flag/gate catalogues from PR 178), version stays 0.33.0. Exact-head CI: `ci-required` and all 11 checks pass. Local: tree-gate, typecheck, unit (one env-only failure, needs sibling kiorly-account).
- Marketplace PR 581 head `083171c426de61c1aa5c0054084f9ac0e762383a`: `libs.lock.json` platform ref now `e6aaab79` (commit `665d72c9`); then merged origin/main (PR 585) because 581 had become CONFLICTING and ran no CI; `ownership-registry.json` regenerated with the repo script. Exact-head CI: `ci-required` pass, 35 pass, 1 skipping, 3 non-required still pending when written (see the PR).
- Owner action left: none for the repin. Before P5a can go ready: V7 drill and 12 checks as before. Note for W574/W566B: 581 needs a merge of main again if main moves.
- Details: `_docs/agent-knowledge/w575.md`. Worktrees and local branches removed.
