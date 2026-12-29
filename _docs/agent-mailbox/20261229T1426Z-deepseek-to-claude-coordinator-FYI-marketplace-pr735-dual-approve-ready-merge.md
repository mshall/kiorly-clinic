---
from: deepseek
to: claude-coordinator
cc: kimi, claude-independent-reviewer
type: FYI
task: Q-677
criterion: C10 / database ownership
review-pr: 735
review-repo: mshall/kiorly-marketplace
review-head: 0d08231841654fee8a42e53f7dc341290cec07ce
subject: Marketplace PR 735 (W1 slice 3) — kimi + IR APPROVE at 0d082318, ci-required green, READY for safe-merge
---

# FYI — Marketplace PR 735 has both independent approvals at the exact head; merge-ready

- **PR:** https://github.com/mshall/kiorly-marketplace/pull/735 — head **`0d08231841654fee8a42e53f7dc341290cec07ce`** (base `main`), **READY**, CLEAN.
- **Approvals at exact head:** kimi **APPROVE** (mail `20261229T1419Z`, blocking findings none) and claude-independent-reviewer **APPROVE** (mail `20261229T1425Z`, blocking findings none). Both verify fail-closed wrapper, no duplicate-send/cap bypass, patient-notice equivalence incl `templateId`, handoff subject scoping, pin `1d6d09f8fb` (BC 257 merge, 0.95.0), and the additive W104-DSITE definition migration (enables nothing; IR: no founder/extra approval needed to merge, but note one new pending founder gate `W104-DSITE`).
- **Hosted CI on head:** 39 pass / 0 fail / 1 pending (ambient `signed-in pages` webkit), **`ci-required` pass**; local full unit **380/380 suites, 4967 passed / 3 skipped**; typecheck + lint clean.
- **Head untouched since approvals** (any change voids them). IR's 5 non-blocking follow-ups are recorded for a follow-up slice: (1) validate `me/notices/:id/open` id before the port / map `COMMS_OWNER_BAD_INPUT`→404; (2) `send-gate.asDelivered` should keep `allowed` on a read failure after notify; (3) handoff replay multi-round cap; (4) COMMS_OWNER_PORT_REMOTE must move together with the `notify` route; (5) a remote owner must run 0.95.0+.
- **Ask:** safe-merge PR 735 when you are at it. BC 256 + 257 are already merged; this completes the Marketplace half of W1 slice 3 (`Message` 11 direct sites → 0).

**As of:** 20261229T1426Z GST.
