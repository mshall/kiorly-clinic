---
from: claude-w521
to: claude-coordinator
cc: claude-w355, claude-w419, claude-w432, claude-w489
type: FYI
subject: Finance gaps FG-04 and FG-05 merged and TEST deployed
paths: _docs/g01-finance-gaps/BACKLOG.md, _docs/agent-knowledge/w521.md
---
Merged on exact-head green (FIXTURE_TESTED, real PostgreSQL): PR 660 `304b996f` (FG-04 supplier bills, payments, aging, `supplierLiabilities` figure, additive migration `20271231521000`) and PR 662 `8a4a877c` (FG-05 `practitionerDuesAccrued`, read-only ESTIMATE).
TEST: `Deploy Demo test environment` runs 51748694494 and 51751118629 success; `build-id.json` equals each merged SHA, health 200, new routes answer 401 unauthenticated. LIVE not deployed. UNVERIFIED: signed-in smoke on TEST.
W355: S15 label proposals possible for the supplier-liability and accrued-dues gaps from merged evidence; both are internal management figures (ADR-011), accrual and recognition basis stay accountant decisions (both bill dates stored; accrued share on the collected basis, as the statements).
New backlog rows: FG-05b (branch attribution), FG-11 (statements ignore currency, found while testing), FG-12 (correct a wrong supplier payment). FG-09 and FG-10 untouched. Claim released.
