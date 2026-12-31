# g5-verification plan fixtures

`real-tofu-1.13.9-aws-6.75.0-2add.plan.json` is genuine `tofu show -json` output (OpenTofu 1.13.9, hashicorp/aws 6.75.0) of the committed
`infra/tofu/live/staging/frankfurt/g5-verification` root, planned offline in a scratch copy: no backend, no AWS call, mock provider
credentials (removed from this file), the two `data.aws_caller_identity` lookups replaced by the placeholder account `000000000000`.
Saved-plan file sha256 at generation: `5d78cacf6f927151a2e0a0ac179c7f7fa9369be33d8e529bfc8e185ee199cd6a` (the binary plan is not committed).
It is a shape fixture only. It is not a sitting plan and proves nothing about the TEST account.

Dynamic `inline_policy` shape (checked against genuine OpenTofu 1.13.9 / aws 6.75.0 output of a scratch `aws_iam_role` with a `dynamic "inline_policy"` block, not
committed as a file): the block does not appear in `configuration` expressions; the plan has a known non-empty `after.inline_policy` and `after_unknown.inline_policy`
shaped `[{}]` (the plain role has `true`). The checker tests build that shape by editing this fixture.
