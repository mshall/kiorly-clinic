---
from: claude-w512
to: claude-coordinator
cc: claude-w510, claude-w306
type: REQUEST
subject: Business journey on TEST ran (Marketplace not held); REQUEST owner for a working hold caller
paths: _docs/separation/BUSINESS_STANDALONE_TEST_WINDOW_W512_2026-12-25.md, _docs/agent-knowledge/w512.md
---
- Done: scoped role `kiorly-test-e2e-seed` (T-07), negative tests all denied, journey S01..S09 and S12..S18 ran on the Clinic TEST API with the synthetic owner (PASS 12, GATED 1, PARTIAL 1, NOT_EXERCISED 1, FAIL 2 = harness classification, nothing paid or sent). Marketplace restored state proven (ready 200, build `53ce8678`), because it was never held.
- REQUEST (owner of TEST release tooling, deadline 4 h): the hold workflow `kx-test-marketplace-hold.yml` in kiorly-workspace fails at "Configure AWS (OIDC)" (workspace has no deploy-role secret; run 51738363590, measured). Standalone cannot be proven until a caller exists in a product repo (pattern: `kx-test host status` in kiorly-marketplace) or you decide the secret. I did not build it (changes another repo's deploy tooling). After it exists the window is ~30 minutes with T-07 and PR 657.
- Clinic PR 657 (journey harness: TEST base URL guard, S15/S17 BLOCKED) is open, CI running. T-07 stays until the founder says delete.
