# Kiorly Enterprise Launch V2 — evidence index

**Baseline:** 14 Dec 2026 assessment · **Mandate:** Cursor Master Execution Prompt V2  
**Working branch:** `cursor/enterprise-launch-v2-p0-fin-3a4f` · **PR:** https://github.com/mshall/kiorly-clinic/pull/220  
**Machine-readable rows:** [`EVIDENCE_INDEX.json`](./EVIDENCE_INDEX.json)

## Status taxonomy

| Status | Meaning |
|--------|---------|
| PASS | Assertion held at claimed level |
| FAIL | Assertion failed |
| SKIPPED | Not executed |
| BLOCKED | Missing authority / credential / external dependency |
| NOT_RUN | Queued, not started |
| N/A | Justified not applicable |

## Provenance levels

L1 domain → L2 unit → L3 service/DB → L4 UI reload → L5 E2E → L6 AWS TEST → L7 market production (separate authority).

## Batch progress

| ID | Outcome | Level | Notes |
|----|---------|-------|-------|
| P0.03 | PASS | L2 | Equal-version divergent deliveries quarantine; no v1 fallback; monthlyImpact = confirmed fold |
| P0.04 / 08C-CSV | PASS | L2 | `CSV_HEADER_REQUIRED`; no positional fallback |
| P0.04 / 08C-currency | PASS | L2 | R02b EGP/AED gate retained |
| 08B default-ON | PASS | L2 | Unmanaged unlock expands enterprise_org / CRM / MPI / BG / MH; AI+Pay+live messaging KEEP_LOCKED |
| 08A Egypt pricing | PASS | L2 harness | `scripts/egypt-market-scan.sh` + matrix; **PlanPrice publish NOT_PUBLISHED** (Ops maker-checker) |
| J01.02 | PASS | L6 authless | Marketing notice markers on test.kiorly.com/ar |
| J01.14 / 16 / 17 | PASS (drivers) | NOT_RUN L6 | Receipt / referral-revoke / waitlist-cancel wired; need SMOKE_LOGIN_* |
| J01.01,03–06,09,18–21 | SKIPPED / BLOCKED | — | Passport / HMAC / browser TEST / vertical connected drivers |
| J01.07–08,10–13,15 | Executable | NOT_RUN | SMOKE_LOGIN_* unset in agent |
| J02–J10 | SCAFFOLD | L2 partial | `companion-journeys.sh`; J08.01 + J09.01 PASS locally |
| P0.06 isolation matrix | PASS partial | L2 | `isolation-matrix.node.test.ts`; gaps file/cache/backup/group documented |
| P0.08 pay booking matrix | PASS | L2 | paid-then-failed-book + ambiguous timeout refuse second gateway |
| 08B flag export | PASS | L2 | `FLAG_EFFECTIVE_STATE.json` (107 unmanaged ON / 18 keep-locked of 150) |
| R01–R55 | BUILT | — | `R01_R55_CROSSWALK.md` |
| §04 Dental 35k/15k/20k | PASS | L2 | `dental/staged-balance` six stages |
| §04 Nursing 1000−200−600 | PASS | L2 | `nursing-agency-quote` six periods |
| §04 Lab report v1→v2 | PASS | L2 | `lab-report-versions` |
| §04 Radiology room race | PASS | L2 | `radiology-resource-lock` arrival wins |
| §04 Pharmacy FEFO/partial | PASS | L2 | `pharmacy-dispense` recalled excluded |
| §08F Device picker | PASS | L2 | `pos-device-picker`; hardware still BLOCKED |
| P0.09 Concurrent edits | PASS | L2 | `optimistic-concurrency` version conflict |
| P0.14 Dependency outage | PASS | L2 | `standalone-resilience` |
| P1.18 Maker-checker | PASS | L2 | `maker-checker` no self-approval |
| P2.38 Family delegation | PASS | L2 | purpose/expiry/revoke; private notes denied |
| P1.28 CRM opt-out | PASS | L2 | marketing cancelled; ledger retained |
| P2.40 Waiting estimates | PASS | L2 | omit under min sample |
| P2.41 Search filters | PASS | L2 | `/ar/search?area=Maadi&specialty=paediatrics` |
| MIG-03 | BLOCKED | — | See `MIG03_OPS02_STATUS.md` — no signing cert |
| OPS-02 | PARTIAL | L3 | Catalogue expanded v1.1; partnerCertified=false |
| Dr Ahmed study §08E | BLOCKED | L1 | Public ready only — `08E_DR_AHMED_READONLY.md` |
| §08A PlanPrice publish | DRY_RUN | L2 | `scripts/publish-test-eg-undercut-dry-run.ts` (APPLY refused) |
| Nest launch fixtures | BUILT | L3 | `/ops-depth/fixtures/*` + pay matrix + undercut GET |
| nurse.test DNS | BLOCKED | — | NXDOMAIN from agent |

## AWS TEST host probe (2026-12-14 UTC)

| Host | HTTP |
|------|------|
| clinics.test.kiorly.com ready | 200 |
| pharmacies.test.kiorly.com ready | 200 |
| labs.test.kiorly.com ready | 200 |
| radiology.test.kiorly.com /healthz | 200 |
| dental.test.kiorly.com /healthz | 200 |
| nurse.test.kiorly.com | unreachable |
| test.kiorly.com/ar | 200 |
| business.test.kiorly.com/ar/ | 200 |

Public EG plans (null cohort): Solo 699 / Team 1599 / Center 2999 monthly.

## Commands

```bash
cd apps/api
node --import tsx --test src/enterprise/financial-integrity-r01-r04.node.test.ts
node --import tsx --test src/import/csv-import.node.test.ts
node --import tsx --test src/business-growth/config/egypt-undercut.node.test.ts
node --import tsx --test src/feature-flags/unmanaged-default-on.node.test.ts
bash scripts/egypt-market-scan.sh
# Journey (needs SMOKE_LOGIN_* + J01_ALLOW_SYNTHETIC_WRITES=1):
bash scripts/j01-aws-test-plan.sh journey
```

## Next resume

1. Merge #220 after checks; verify tip on clinics.test.
2. Obtain synthetic SMOKE_LOGIN for J01 clinic-only L6.
3. Ops publish `TEST_EG_UNDERCUT_20` cohort PlanPrice (do not mutate null-cohort grandfathered rows).
4. Wire Passport + marketplace HMAC for J01.01–06 (external secrets).
5. Scaffold J02–J10 drivers; nursing host DNS.
