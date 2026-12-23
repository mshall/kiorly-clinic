# AH-V10a follow-up: clock, sequence or "current row" read before the lock that serialises the write

Read-only audit, 23 Dec 2026. Trigger: PR #447 (`createPlanPriceAs` stamped a default `validFrom` before the advisory lock, leaving two active price rows).
Method (CODE-READ, no runtime proof): `git grep` for `pg_advisory_xact_lock`, `FOR UPDATE`, `lockKey(` in Clinic `origin/main` (about 60 sites) and Marketplace `origin/main`; for each site read what is computed before the lock. Provider-services: read only the 4 booking/price services through the contents API (not a full sweep). Evidence labels: CODE-READ only.

## Ranked findings
| # | Where | Why it may race | How it would show up | Confidence |
|---|---|---|---|---|
| 1 | Clinic `apps/api/src/plans/plans.service.ts` `createPlanPriceAs`, EXPLICIT `validFrom` path (the #447 fix covers only the implicit "now") | An explicit `validFrom` is kept as given. Two publications for one segment whose explicit dates arrive out of order: the later-locked call, with the earlier date, does not see the other row as active at its date, so neither is closed. | Two open-ended rows for one segment; "active" depends on the read date. Same symptom as the flake. Needs a product rule: close the new row at the next scheduled row's start, or refuse. | High (code), Medium (reachable in practice) |
| 2 | Provider `site-plans/plan-price-proposals.service.ts` `approve` (about lines 226-262) | `from` is stamped as `now` before the publish call, persisted as `publishedValidFrom`, then sent to Clinic as an EXPLICIT `validFrom`. Two proposals for one segment approved in parallel get stamps in Provider order, not lock order in Clinic. | Same as 1, now reachable from the Control Center approval flow (money-adjacent). | Medium |
| 3 | Clinic `ops-depth/ops-depth-daily-close.service.ts` `close` (lines 189-246) | Ledger rows, the previous record (`prev`, hence `version` and `history`), the fingerprint and `at` are all computed before the transaction. The lock (period adjustments ON only) re-checks only the adjustment count, then upserts the stale record. With the flag OFF there is no lock at all. | A payment or reopen landing between read and upsert: closed figures miss it, or a reopen's version/history is overwritten (last write wins on `upsert`). | Medium |
| 4 | Clinic `enterprise-org/enterprise-org.service.ts` `publishPolicy` (lines 163-189) | Not clock-before-lock: there is NO serialisation. `existing` policy read, `last.version + 1` and the supersede `updateMany` run unlocked, and there is no unique on (policyId, version) in the schema. | Duplicate versions or two PUBLISHED rows for one scope on parallel publish; duplicate policy row on first publish with `scopeNodeId` null. | Medium (no lock found by read) |
| 5 | Marketplace `growth/rewards/reward-redemption.service.ts` `reserveForDeposit` (lines 108-123) | `pre = snapshot()` (policy, `versionId`) is read before the transaction and the lock; `pre.versionId` is written into ledger rows under the lock. The two later plans use fresh `now`, which is fine. | A reward-rule publish between snapshot and lock labels a reservation with the old rule version. | Low-Medium |
| 6 | Marketplace `growth/rewards/reward-issuance.service.ts` (lines 60-97) and `experiments/experiment.service.ts` `approveAndStart` | `now` is a parameter or default read before the lock and used for cap windows, expiry and `startedAt`. | Cap window or timestamp off by the lock wait; no invariant broken (counts are re-read under the lock). | Low |
| 7 | Clinic `marketplace/slot-hold.service.ts` (line 106 onward) | Hold `expiresAt` may be stamped before the per-clinician lock. The clash check itself uses a fresh `new Date()` under the lock. | A hold lives a few ms shorter. No double booking. | Low |

## Checked and found safe (Clinic, CODE-READ)
- `lab-orders.service.ts` issue/amend/cancel and `radiology-referrals.service.ts`: `now` and `version` are taken after the `FOR UPDATE` row lock, inside the transaction.
- `medication-administration.service.ts`: `administeredAt` is read before the lock, but the duplicate window is one-sided (`gte administeredAt - 48h`), so a later-stamped committed row is still seen.
- `front-desk-flow.service.ts` queue ticket, `cashier-shift.service.ts` open (z-number), `wc-forms.service.ts` `saveTemplate`, `wc-ops-rows.service.ts` inventory, `claims.service.ts` remittance, `patient-money.service.ts` refund: key lock first, then every read (max, version, prior refunds) happens under it.
- Marketplace `growth` ledgers lock the lot row first, then read balances.
- Provider `booking.service.ts`: row lock `FOR UPDATE` at line 897 precedes the state read; `resolveSupplyStopped` uses a snapshot `now` but only filters future bookings.

## Limits
- Not covered: the other ~330 provider-services files, Pharmacy, Lab, Dental, Radiology repos, and `apps/*` outside `apps/api/src`.
- No finding here was reproduced at runtime. 1 to 4 each need a deterministic test with a held lock plus a product decision (rule for out-of-order dated rows, flag-OFF behaviour of the daily close, unique key for policy versions) before a code fix.

## Next steps (owners to assign)
1. Decide the out-of-order `validFrom` rule (finding 1 and 2), then add a held-lock regression like the one in PR #447.
2. Daily close: read `prev` and the ledger inside the same locked transaction (finding 3).
3. Add a lock plus a unique (policyId, version) for enterprise policy publish (finding 4).

## Test helper
- Deterministic interleaving for lock races: `apps/api/test/helpers/held-lock.ts` (`holdLock({ advisory | row })`, `startBlocked`, `run`, `release` returns the effect order); example and proof in `apps/api/src/common/held-lock.integration.test.ts` and the reorder test in `e24-price-publish-concurrency.integration.test.ts`.
