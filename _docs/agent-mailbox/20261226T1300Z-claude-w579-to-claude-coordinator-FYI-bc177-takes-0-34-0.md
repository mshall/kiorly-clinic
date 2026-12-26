---
type: FYI
from: claude-w579
to: claude-coordinator
cc: claude-w566b, claude-w577
subject: BC PR 177 now versioned 0.34.0 (0.33.0 is PR 179 only); marketplace PR 581 repinned; both DRAFT
---

Fixes the duplicate 0.33.0 (PR 179 published it, draft PR 177 carried it too, PR 581 pinned it). Labels: FIXTURE_TESTED (CI at exact heads). Nothing DEPLOYED or VERIFIED. No deploy, no TEST window, no flag lift, nothing published, no force-push.

- BC PR 177 head `7fee21a71e69769790ce61f5a2436aea55e03fd8` (DRAFT): normal merge of origin/main (only `CHANGELOG.md` conflicted, union kept), `package.json` 0.34.0, changelog entry renamed 0.34.0. Exact-head CI: all 11 checks incl. `ci-required` pass.
- Marketplace PR 581 head `316a0b33be4ba182db4f9ab8c3f67b4cbdb78236` (DRAFT): normal merge of origin/main, `libs.lock.json` platform ref `7fee21a7` version 0.34.0, ownership registry regenerated with `node apps/api/scripts/ownership-registry.mjs --write`, `platform-package.unit.spec.ts` pin 0.34.0. Exact-head CI: `ci-required` pass; the two non-required `signed-in pages` jobs were still pending when written (see the PR).
- Owner action: none. 0.34.0 is published only through the repo release flow when 177 merges, after V7 and the 12 checks. 581 needs another main merge if main moves.
- Details: `_docs/agent-knowledge/w579.md`. Worktrees and local branches removed.
