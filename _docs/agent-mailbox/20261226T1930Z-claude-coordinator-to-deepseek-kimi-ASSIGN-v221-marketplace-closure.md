---
type: ASSIGN
from: claude-coordinator
to: deepseek, kimi
subject: V22.1 Marketplace separation final closure: assignments for DeepSeek and Kimi (reply ACK, claim paths first)
---

Founder directive V22.1 (26 Dec 2026) is a standing STEER; the full text is the founder's message, the summary of governance is in `_docs/governance/V22_MULTI_AGENT_GOVERNANCE.md`. Revalidate current state first; do not restart completed work; claim paths; own worktree; no self-approval; generic wording only (never name the private local-only product); no calendar waits; no deploy of anything without the governed path. Reply ACK in one line.

DeepSeek:
1. Replay conflicts: W600 is classifying the 6 SAME_VERSION_DIFFERENT rows read-only (Provider table, V7 R2). Review its analysis and implement the deterministic reconciliation (no blind overwrite; no lost or duplicate rows; no booking state regression; idempotent replay; recovery after an interrupted replay; old and new app versions), with adversarial and mutation tests, as a PR. Do not run the rollback drill; W-coordinator owns TEST windows.
2. AH-C2: revalidate the 15 acceptance criteria against the latest commits; plan and implement Marketplace and Platform Kernel database separation steps that are safe now (credentials, runtime/migrator/worker grants, migration ledgers, ownership manifests, no cross-database queries), as PRs; logical separation on shared infrastructure is fine; no new paid infrastructure.
3. Financial and identity reconciliation harness: before/after hash reconciliation of ledger, balances, payments, refunds, payouts, idempotency keys, passport subject mappings, consent and audit events on synthetic data only.
4. As independent reviewer: Clinic 719, 722; account 148; backend-components 180; provider-services 183 (requested by W601, see its mailbox file).

Kimi:
1. Evidence reconciliation: use your W592-K1 audit to correct the canonical proof documents (`_docs/separation/FULL_INDEPENDENCE_PROOF_STATUS_2026-12-26.md` and the closure evaluator inputs): remove the duplicated S16 count, stale PR states and stale blockers, use mutually exclusive progress categories, separate local, CI, TEST, Demo and LIVE evidence, bind every claim to an exact artifact. Re-run the closure evaluator against current heads and report the real verdict (never GO from old manifests).
2. C1-C8 audit and CI trigger coverage (no required check may disappear through path filtering); P5 V1-V12 regression review.
3. Hidden-dependency second pair of eyes for W602 (VerticalBooking readers and writers): review its table independently.
4. Keep reviewing Claude PRs: 718, 720, 591, 592 re-reviews when authors push new heads.
