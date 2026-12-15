# V4 E01–E20 acceptance matrix (executable mapping)

**Status:** scaffold — drivers land incrementally. Hosted credentialed steps remain BLOCKED without SMOKE_LOGIN / Passport / synthetic live market.

| ID | Journey | Maps to | Local fixture | Hosted |
|----|---------|---------|---------------|--------|
| E01 | Patient books → reception sees | J01.04–07 | SKIPPED (market) | BLOCKED_EXTERNAL |
| E02 | Reschedule + patient notify | J01.08 | SKIPPED | BLOCKED_EXTERNAL |
| E03 | Cancel prepaid + refund | J01.09–10 | SKIPPED | BLOCKED_EXTERNAL |
| E04 | eRx → pharmacy fulfill | J01.11–12 | L2 pharmacy FEFO | BLOCKED |
| E05 | Partial dispense race | J07.02 | PASS L2 | BLOCKED |
| E06 | Lab order → correction | J04.04 | PASS L2 | BLOCKED |
| E07 | Imaging + amend + revoke | J04.05 / J01.20 | PASS L2 | BLOCKED |
| E08 | Dental staged plan money | J02.04 | PASS L2 | BLOCKED |
| E09 | Home visit reassign offline | J02.01–02 | PASS L2 | nurse DNS BLOCKED |
| E10 | Provider onboarding FSM | J05.* | PASS L2 | BLOCKED |
| E11 | Trial → paid → renew | J05.03 | PASS L2 | BLOCKED |
| E12 | Price publish | J09.* | dry-run LOCALLY_PROVEN | PlanPrice BLOCKED |
| E13 | Staff invite/role/revoke | — | NOT_STARTED | BLOCKED |
| E14 | Guardian grant revoke | J02.02 family | PASS L2 | BLOCKED |
| E15 | Notification fail/retry | — | NOT_STARTED | sink BLOCKED |
| E16 | Terminal ambiguous charge | J07.03 | L2 picker only | hardware BLOCKED |
| E17 | Concurrent slot barrier | — | NOT_STARTED | BLOCKED |
| E18 | Partial cancel finance | FIN-01..04 | PASS local | BLOCKED |
| E19 | Standalone ↔ marketplace | J04.06 | PASS L2 | BLOCKED |
| E20 | Branch day close | J04.01 | PASS L2 | BLOCKED |

Rerun companions: `bash scripts/j01/companion-journeys.sh`  
Rerun finance: `cd apps/api && node --import tsx --test src/enterprise/financial-integrity*.node.test.ts`