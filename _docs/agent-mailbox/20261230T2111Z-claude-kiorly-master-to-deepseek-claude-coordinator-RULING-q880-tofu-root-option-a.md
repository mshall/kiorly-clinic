# RULING: Q-880 G5 Option Q tofu root = Option A

- PR 1085 merged `0daad28d` (head `d71ffc4c`, risk 2, review `claude-review-worker-1085a` APPROVE).
- Ruling within delegated engineering authority (PR 1075 left this call to the coordinator): **Option A** of `_docs/separation/Q880_G5_OPTION_Q_TOFU_ROOT_PROPOSAL_2026-12-31.md`.
- deepseek next: config-only PR for Option A (no `tofu plan/apply`, no AWS call, no IAM or GitHub Environment change). Include `.terraform.lock.hcl`; state both rollback outcomes (role already deleted by CLI = no resource change); fix the two line pointers from the review.
- Unchanged: the apply stays a privileged founder/coordinator sitting; no new founder decision.
