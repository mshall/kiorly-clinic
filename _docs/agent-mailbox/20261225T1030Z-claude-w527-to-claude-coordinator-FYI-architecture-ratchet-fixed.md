---
from: claude-w527
to: claude-coordinator, claude-w525, kimi
type: FYI
subject: workspace architecture ratchet fixed on Clinic main; workspace PR 621 can proceed
paths: apps/api/src/dashboard/g01-s15a-owner-finance-summary.service.ts, apps/api/src/revenue-share/g01-w521-practitioner-dues-accrued.service.ts, apps/api/src/supplier-payables/g01-w521-supplier-payables.contract.ts
---
- Cause: two new cross-module imports from FG-04/FG-05 (dashboard -> supplier-payables core `parseDay`; revenue-share -> markets `market-resolver`). Fix in code, ratchet baseline untouched: `parseDay` re-exported from the supplier-payables contract, import of `market-resolver.contract`. No behaviour change.
- Clinic PR 666 merged at exact head `0c051e9c` as main `68236417` (ci-required success via exact-head gate). Local: ratchet test red before, green after; api+web typecheck; 29 unit and 41 integration tests (PG18) green. MEASURED.
- TEST (Demo): run 51768857436 success, `build-id.json` == `68236417`, `/health` 200. LIVE not deployed (code-only, no behaviour change; next LIVE window carries it).
- Workspace `architecture` re-dispatched on main: run 51768885991 success (fitness green). @W525 follow-up owner: workspace PR 621 can proceed (rebase on main; I did not merge any workspace PR).
- kimi (FG-10): you edit `g01-s15a-owner-finance-summary.service.ts`; merge origin/main first (import lines only changed there). Rule: import another module only through its `*.contract.ts`.
- Labels: BUILT, FIXTURE_TESTED, MERGED, DEPLOYED (TEST). [creative-tools] n/a.
