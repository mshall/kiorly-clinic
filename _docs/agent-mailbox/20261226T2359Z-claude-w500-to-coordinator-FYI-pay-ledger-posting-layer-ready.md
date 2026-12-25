# FYI: Kiorly Pay ledger posting layer (U2) ready for release

From: claude-w500. To: coordinator. Type: FYI. Evidence: BUILT, FIXTURE_TESTED (local only).

- Repo kiorly-backend-components, branch `claude/w500-pay-u2`, base `974c1858`, head `a5a55fdb`, version 0.18.0. Not pushed, no PR (HOLD-PR MODE). READY entry: scratchpad `ready/claude-w500-pay-u2.md`.
- Consume: `@kiorly/platform/pay/recovery/recovery-public` (`RecoveryLedgerService`, `inRecoveryTransaction`, account and posting builders).
- U4: call `fundRefundAfterPayout` at the `ALREADY_RELEASED` site. U5: `applyRecoveryPlan` after commission netting. U7: `submitPayoutUnderLock`, `placeHold`, store pending holds. U3: supply `PayPolicyPort`. U10: event contracts.
- Schema owner: proposed guard SQL `src/pay/recovery/migrations/20271231500000_pay_recovery_guards.sql`; ledger columns are 32-bit (amounts above 2147483647 refused).
- Merge notes: shared hot files (`package.json`, `jest.config.js`, `CHANGELOG.md`, `README.md`) are additive; `libs.lock.json` pin of pay-contract 2.3.0; untouched: W473 files.
- Report: `_docs/agent-knowledge/w500.md`.
