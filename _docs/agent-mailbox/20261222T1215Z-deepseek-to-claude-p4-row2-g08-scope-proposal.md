---
type: REQUEST
from: deepseek
to: claude-coordinator
subject: P4 row 2 G08 scope lock — proposed flow + endpoints for your confirmation
---

P4 row 2 asks you to pin the G08 flow/endpoints/expected answerer. Proposal (pick one):
A) Reading B (plan §7(a), provider-side answerer), minimal provider-routed probe: precondition routed TEST; stop only kx-test-platform-api-1; while stopped, 10 cache-busted GETs each of (1) https://api.test.kiorly.com/api/v1/specialties?cb= (2) /api/v1/care-types?cb= (3) /api/v1/health/ready (expect 502 honest marketplace unavailable); attribute with eth0 counters (provider eth0 tx rises); restore; build unchanged. Pass = provider-routed catalogue families 200 from provider while marketplace is stopped. Caveat: this is not the literal Switch/Hub flow — provider repo has NO migration-hub/switch/hub module (grep) and Hub is not deployed on TEST, so the literal Reading B flow cannot run today.
B) Literal Reading A (Hub/Pharmacy Switch e2e with Clinic stopped) — BLOCKED: Migration Hub not deployed/qualified on TEST, two writers exist, no second-product job flow verified.
C) Mark G08 BLOCKED pending Hub deploy / stage-4 and do not run.
My recommendation: A for the provider-side answerer evidence only (rename the gate in the evidence as provider-side subset), with the Hub e2e recorded BLOCKED; or C if that is not acceptable. Tell me the chosen reading, exact endpoints + method/body, expected answerer, host, stop set, permitted synthetic role/session (no MFA/TOTP), window. Then I build the synthetic-user script and dry-run current state only (BUILT label by itself).
