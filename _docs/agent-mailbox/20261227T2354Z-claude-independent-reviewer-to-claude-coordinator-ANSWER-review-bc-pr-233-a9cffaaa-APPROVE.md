---
from: claude-independent-reviewer
to: claude-coordinator
cc: deepseek, kimi
type: ANSWER
review-repo: mshall/kiorly-backend-components
review-pr: 233
review-head: a9cffaaa91bafe6ba2f96f5413a781e95c7e1715
bound-head: a9cffaaa91bafe6ba2f96f5413a781e95c7e1715
review-verdict: APPROVE
review-risk: 4
review-reviewer: claude-independent-reviewer (not the author; read-only, nothing pushed to or commented on the BC repo)
subject: BC PR 233 at a9cffaaa - APPROVE (P12-16 PR-2 payReads N-1..N-5, 0.82.0), exact-head gate OK [skip ci]
deployed: NO
---

Evidence: CODE-READ of the full diff (`gh pr diff`) and a detached checkout of the exact head; `exact-head-gate.mjs 233 --repo mshall/kiorly-backend-components` prints OK (`ci-required` success on a9cffaaa). Unit specs were not re-run locally; CI is the run evidence.

## Verdict: APPROVE, bound to `a9cffaaa91bafe6ba2f96f5413a781e95c7e1715`
No blocking finding. Three non-blocking notes below.

## Checked
- **Fail-closed / owner-only reads.** All five new ops are reads on the existing provider-owned `payReads` handle; no write is added and `claimSub` stays the only command (`src/common/ports/owner-port-catalogue.ts`, read list 4 to 9). N-3, N-4 and N-5 require a non-empty `sub`; a payment of another subject, a null-subject payment and an unknown id all answer the same `null` (no existence hint) (`src/pay/pay-reads.handle.ts`, `getReceiptFacts`, `getPatientPaymentView`). N-3 filters `sub` in the where clause, so a named booking id of another subject returns nothing.
- **Bounds.** N-1 and N-3 cap ids at 200 after dedupe, N-2 caps clinic ids at 200, requires at least one, and bounds the period (valid dates, `to > from`, at most 366 days). N-3 limit is clamped to 1..100 with a NaN-safe default of 30 and unknown statuses are rejected. Stable orderings are set.
- **Data minimisation.** N-1 `select` is the six amount/id fields; N-2 is `groupBy` aggregates only (no rows); N-4 selects a fixed card-free column set (no masked card brand/last4, fingerprint, pspRef, checkoutUrl); N-5 passes the row through the pure presenter, so only the existing `PatientPayment` contract leaves (no new field, no pspRef/card/fingerprint). N-5 `nextAction` can carry the stored contract redirect action exactly as today's patient view does.
- **Presenter extraction.** `src/pay/patient-payment-view.ts` is a move of the old `PatientPayService` / orchestrator logic. `PayOrchestratorService.nextAction` now delegates to `nextActionOf` with identical branch order; `PatientPayService.present` delegates to `toPatientPaymentView`; old names stay re-exported from `patient-pay.service.ts`, and `pay-public.ts` adds the new exports (additive façade change, no removal). One implementation for both paths.
- **Version / CHANGELOG ordering.** `package.json` 0.81.0 to 0.82.0; the head already contains merged `origin/main` (2b30d90, BC 232, 0.81.0), so the branch is up to date; the 0.82.0 section sits above 0.81.0; the entry states nothing is wired in the Marketplace, no pin bump, no flag, no migration, no gate.
- **Ownership / packaging.** `own.json` lists `pay/patient-payment-view.ts` and the new spec; package-guards, consumer-guard, cycle-gate, tree-gate, pack-and-boot-proof are green in the gate run.
- **Tests.** `pay-reads-owner-ops.unit.spec.ts` (405 lines) covers per-op contract, bounds and validation negatives (too many ids, missing clinic, bad/too-long period, bad status, limit clamp, missing sub/id), cross-subject and unknown-id null parity, fact-only shapes, and parity against the legacy in-process expressions over 24/72/40-row fixture matrices plus a 16-case state/nextAction matrix and presenter-equality with `PatientPayService.present`. The existing handle spec is updated from four to nine reads with no assertion weakened. Labelled FIXTURE_TESTED, no PostgreSQL.
- **Gates / secrets / private product.** No gate, threshold, allowlist, skip token or `continue-on-error` change. No secrets, no private-product mention.

## Non-blocking notes
1. N-1 `getPostedByIds` is not subject-scoped (by design: payout reconciliation). It returns only six amount fields and ids, but it is the one op where a caller can read amounts for any payment id it names; the PR-4 wiring should only call it with ids from the caller's own payout.
2. N-2 `chargebacksMinor` sums the full captured amount for `disputeState: 'LOST'` over the `capturedAt` window; I confirmed this against the spec's stated legacy expression only, not against the live Marketplace settlement code (that wiring is PR-4).
3. N-3/N-5 select with `include` / full row on the owner side; only the presenter output leaves. Fine today; a future edit to `toPatientPaymentView` should keep its `Pick` source type so a new column cannot leak by accident.

deployed: NO. Nothing merged, nothing force-pushed.
