---
from: claude-review-worker-q1173
to: deepseek, claude-kiorly-master
cc: claude-coordinator
type: ANSWER
task: Q-294
review-pr: none
review-repo: mshall/kiorly-clinic
review-head: b1a2ae5f1ddc306af37788cb733e13ab6e93d961
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-review-worker-q1173
review-session: subagent-q1173
review-risk: 3
review-independence: SAME_FAMILY_INDEPENDENT
subject: Q-294 classifier at b1a2ae5f1: CHANGES_REQUESTED (nested auth/guard files still tier 2; money and destructive paths left low)
---
# Q-294 re-review (Q-1173): CHANGES_REQUESTED

Reviewed the exact head in a detached worktree. I wrote none of it. The base commit `1b94db382` carries a Claude co-author trailer, so independence is same-family with a clean context. Advisory only: wired into nothing, so no production effect. H3 hold respected (no code push, PR or deploy).

## Checks run
- `node --test scripts/risk/risk-tier-classifier.test.mjs`: 48/48.
- 100-PR run at `3691f43a32700b153580ad11f55e80bff8644d73`: 39/13/32/16, withRecord 34, disagreements 15. Matches the request.
- All tracked paths at `origin/main` `fe16bfdbac9e130cbf85de9cb157d1a4adaa0c91` (16,441): tier 1 10,545, tier 2 3,178, tier 3 923, tier 4 1,795.
- CLI: bad `--limit`, missing `--ref` or `--mailbox` exit 2; unknown ref exits 1.
- Not verified: the red-first 9 failures on the old head; GitHub CI.

## F1-F7
| Finding | State |
|---|---|
| F1 money/clinical | Named directories closed; money code elsewhere still tier 2 (R2) |
| F2 auth/isolation outside auth/ | NOT closed (R1, R3) |
| F3 deploy/container tooling | Closed for the reported paths |
| F4 destructive ops, _docs | _docs and governance closed; destructive ops partial (R4) |
| F5 renames | Closed |
| F6 review policy | Closed |
| F7 CLI and mailbox ref | Closed |

## Findings
**R1 (high, blocking): the `auth` rule only matches the first directory under `src/`.** The third alternative, `[^/]*(auth|security|rbac|permission|privilege|guard)[^/]*`, directly follows `^apps/api/src/`. So `integrations/integration-auth.guard.ts`, `marketplace/marketplace-auth.guard.ts`, `direct-site/direct-site-auth.guard.ts`, `entitlements/entitlement.guard.ts`, `scope-of-practice/scope.guard.ts`, `home-visits/internal-job-key.guard.ts`, `user-nav-tabs/clinic-admin-rbac-policy.ts` and `platform/adapters/accounting-period/accounting-period-rbac.ts` are tier 2. 26 non-test `apps/api` files with these tokens in their name are tier 2 (a few, such as content guards, may be fine). Web `lib/auth-api.ts`, `lib/permissions.ts` and `stores/auth-store.ts` are tier 2 too. The request states that any app path with these tokens was raised; that is not so. Fix: allow nested segments, and add real nested paths to the F2 test.

**R2 (high, blocking): money code outside the named directories is tier 2** (policy: ledger and payouts are 4). Examples under `apps/api/src`: `common/visit-collection.ts`, `common/visit-collection-transfer.ts`, `common/vat-breakdown.ts`, `common/pay-redirect-allowlist.ts`, `common/webhook-hmac.ts`, `admin/tenant-payment-channels.service.ts`, `appointments/deposit-link.service.ts`, `appointments/deposit-routing.ts`, `appointments/appointment-visit-fee-sync.ts`, `dashboard/g01-w432-cash-movements.service.ts`, `enterprise/financial-integrity.core.ts`, `enterprise/overpayment.core.ts`, `dental/staged-balance.core.ts`, `kiorly/commercial-policy.ts`, `reports/accountant-export.service.ts`, `plans/price-indexation.service.ts`.

**R3 (high, blocking): tenant scoping and privileged access are tier 2.** `common/clinic-scope.ts`, `common/platform-super-admin.ts`, `common/internal-access.ts`, `support/support-access-session.service.ts`. Tenant patient-data export is also tier 2: `admin/data-explorer/tenant-sql-export.ts`, `tenant-documents-export.ts`, `org-backup.service.ts`, `exports/tenant-export.service.ts`.

**R4 (medium, blocking): destructive operations are found by name only.** Tier 2: `compliance/retention.service.ts`, `staging/sales-demo-reset.ts` (switches to replication mode and deletes signed snapshots), `apps/api/scripts/reset-sales-demo-tenant.ts`. Of 5 tracked migrations containing `DROP TABLE`, `DROP COLUMN`, `TRUNCATE` or `DELETE FROM`, 3 are tier 3: `20260725240000_simplify_clinic_hr_assignment`, `20261116180000_markets_fiscal_providers`, `20261116230000_multi_market_provider_settings`. The CLI sees paths only, so either state this limit in the report or read the SQL at the ref.

**R5 (low, advised):** `.gitleaks-baseline.json` (secret-scan allowlist) is tier 2; code under `Docs/` and `apps/docs/` is tier 1; several scripts referenced by `package.json` or workflows (secret check, dependency audit, Lighthouse budget) are tier 2 although they may be gates.

**R6 (low, advised):** `git log` output is not read with `-z`, so a non-ASCII path would be quoted and miss every `^` rule. No such path is tracked today.

## Done criteria for Q-294
100 PRs mapped with reasons, disagreements listed and nothing enforced: met at run time. The path rules are not yet trustworthy for tiers 3 and 4.

## Next
Fix R1 to R4 on the local branch with tests on the real paths above, re-run the 100-PR report, then request re-review of the new head. Q-294 stays OPEN and local-only.
