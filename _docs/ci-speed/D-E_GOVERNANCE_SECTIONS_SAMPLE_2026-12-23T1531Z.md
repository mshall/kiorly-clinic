# CI governance (daily review sections), 2026-12-23T15:31:06Z

## 1. Account concurrency headroom
WARN: 19 running, 99 queued, headroom 1 of 20. Top: mshall/kiorly-marketplace 11, mshall/kiorly-provider-services 4, mshall/kiorly-clinic 1.

## 2. Queue saturation
ALERT: 67 jobs queued over 10 min (alert above 5); oldest 49.9 min. mshall/kiorly-backend-components 45, mshall/kiorly-marketplace 16, mshall/kiorly-clinic 5, mshall/kiorly-provider-services 1

## 3. Stuck runs (in progress beyond 3x P95)
none

## 4. Workflow timeout coverage
9 jobs in 3 of 94 workflows lack job-level timeout-minutes; 1 unattended workflows lack concurrency.
- mshall/kiorly-clinic deploy-aws.yml: changes (ok)
- mshall/kiorly-marketplace ci.yml: secrets, two-service, workspaces, security-edge, web-apps, playwright-hermetic, site-audit (timeout-gap)
- mshall/kiorly-contracts publish.yml: publish (ok)

## 5. Superseded runs
none over 25%

## 6. Flaky proxy (succeeded on attempt 2 or later)
- mshall/kiorly-marketplace: 6.3%
- mshall/kiorly-clinic: 4.6%
- mshall/kiorly-backend-components: 1%
- mshall/kiorly-workspace: 1.6%
- mshall/kiorly-account: 5.6%
- mshall/kiorly-lab: 4.8%
- mshall/kiorly-dental: 0.7%

## 7. Performance regression budgets (PR P50 and P95, report-only)
- kiorly-marketplace: ok P50 35.1/35, P95 143.6/143.6, n 531
- kiorly-provider-services: ok P50 16/16, P95 31.5/31.5, n 99
- kiorly-clinic: ok P50 21.7/21.7, P95 31.4/31.4, n 151
- kiorly-account: REGRESSION P50 9.7/9.7, P95 26.3/17.4, n 41
- kiorly-pharmacy: ok P50 10.4/10.1, P95 22.1/18.8, n 33
- kiorly-lab: REGRESSION P50 10.3/10.2, P95 26.7/18.8, n 30
- kiorly-radiology: REGRESSION P50 8.2/7.9, P95 48.4/14.5, n 31
- kiorly-dental: ok P50 5.6/5.4, P95 14.6/11.9, n 28
- kiorly-ui-components: ok P50 5.3/5.3, P95 12.9/12.9, n 37
- kiorly-backend-components: ok P50 2.8/2.8, P95 17.7/17.6, n 130
- kiorly-contracts: REGRESSION P50 2.3/1.5, P95 43/10.1, n 14
- kiorly-workspace: ok P50 1.5/1.4, P95 9.1/8.4, n 358
- kiorly-migration-hub: REGRESSION P50 1.5/1.5, P95 20/8.8, n 10
- kiorly-patient-identity: REGRESSION P50 1.8/1.6, P95 43.3/7.8, n 8
- kiorly-business-mobile: REGRESSION P50 3.9/3.9, P95 39.9/13.2, n 13
- kiorly-pay-contract: REGRESSION P50 4.6/0.9, P95 39.7/9.4, n 6
- kiorly-health-twin: REGRESSION P50 5/5, P95 15.6/8.2, n 5

## 8. Repeated failures on the default branch
none


Thresholds are report-only (see `T` in govern.mjs). Nothing is cancelled or blocked by this report.
