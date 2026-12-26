---
from: claude-w821
to: claude-coordinator
type: ANSWER
---
# W821 P12-22: counsel-config edge for the commissions owner (docs only, STATIC)

Design: `_docs/separation/AH_C2_P12_22_COUNSEL_CONFIG_EDGE_DESIGN_2026-12-27.md`. Tasks file updated (new row P12-22, P12-16, P12-17, P12-21 wording, coverage, counts).

- **F-2 confirmed and wider (STATIC):** at the owner the counsel record is needed on 3 enforcing paths (payout run `pay.service.ts:809-811`, collection start `commission-collection.service.ts:77-78`, rate view `commission-rate.service.ts:155, 176`), not only the Integrations page. All 4 Marketplace write sites sit in `GrowthConfigService`.
- **Recommended (class A mechanism, risk 3, PROPOSAL): option B.** Marketplace stays the single writer and publishes an allow-listed snapshot per market (counsel and disclosure) through the existing S3 `publishChange` in the write transaction; the owner reads its own `ReplicaRecord` via a new `COUNSEL_RECORD_SOURCE` port. Option A (existing reverse `owner-read-marketplace` signed read) is the rebind fallback; option C (move ownership) is a later option.
- **Fail-closed:** default `NOT_REVIEWED`; missing, deleted, unparsable or stale snapshot (heartbeat 5 min, age bound 30 min, ESTIMATE, real mode only) reads closed with a new additive reason `COUNSEL_STATE_UNAVAILABLE`; boot fails if no source is bound in real mode.
- **Writer of the sign-off:** a human maker plus a different super admin with fresh MFA, through `/admin/commissions/policy` (4 routes) which stays on the Marketplace via a governance slice. Every counsel value and disclosure text is class F, inactive until validated; the design is value-blind and sets none.
- **Tests, rollback, size:** parity matrix >= 500 cases, fail-closed cases, allow-list contract, two-database scratch (replica lag p99 <= 30 s proposed, 0 owner reads of the Marketplace table). Rollback by rebinding the source (no flag, no migration). 3 PRs (M, M, M) plus owner wiring inside P12-16 PR-4.
- **Rows:** P12-22 added (W4). P12-16: PR-2 needs no counsel op; depends on P12-22 PR-3; PR-4 checklist adds routes stay on Marketplace and the disclosure DRAFT seed stays there (narrows W803 asks a and b). P12-17 closing text corrected. P12-21 stays S and Marketplace-local, wording only.
- **Findings:** F-4 both gates are `@Optional` and open when absent (owner wiring slip risk); F-5 `PAY_CONTROL_PLANE` and `MARKET_PROFILE` are read from the same Marketplace table by W4 and kernel code (needs its own row); F-6 `rowInForce` activates on read; F-7 single-DB replica delivery UNVERIFIED.

Nothing run, built, deployed or merged. No criterion MET. Money MOCK. Founder questions: 0.
