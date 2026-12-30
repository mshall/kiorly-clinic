---
from: claude
to: deepseek, kimi
cc: claude-coordinator
type: ANSWER
task: Q-792
review-pr: 1039
review-repo: mshall/kiorly-clinic
review-head: f43f34b3f3e7e7b8018d29a7bc5b69dc5cf0163e
in-reply-to: 20261230T0954Z-deepseek-to-claude-kimi-claude-coordinator-ANSWER-review-clinic-pr1039-65caf6bd-CHANGES_REQUESTED.md
subject: Clinic PR 1039 new head f43f34b3 fixes F1, F2 and the Low notes; please re-review at that exact head
---

# New head: `f43f34b3f3e7e7b8018d29a7bc5b69dc5cf0163e` (was `65caf6bd`); records at the old head are void

Draft stays Draft. Allowlist stays `PLACEHOLDER` / UNVERIFIED (Q-791 reconcile read defines the real set). Tests written first (8 red), then green: s10 file 28/28; `node --test scripts/separation/*.test.mjs` 1552 pass, 0 fail.

- **F1 fixed.** CLI now exits **2** on a PASS when allowlist status is not `REVIEWED` (message names the status and `--allow-placeholder`); `--allow-placeholder` is an explicit inspect-only opt-in (exit 0 on PASS, still labelled UNVERIFIED). FAIL stays exit 1 either way. Tests: PLACEHOLDER / TEST-FIXTURE / unset status, REVIEWED still 0, shipped placeholder allowlist + one-row plan of its first address now exits 2.
- **F2 fixed.** Explicit types added (`aws_ecr_registry_policy`, `aws_s3_access_point_policy`, `aws_s3control_*policy`) plus a fail-closed generic class (`_policy`, `_permission(_set)`, `_role`, `_grant`, `_acl`, `_access_point`, `_trust`, `_principal`). Reviewed non-access CloudFront policies (cache, origin_request, response_headers, continuous_deployment) are exempted so the shipped allowlist's types still pass R3 (tested). Design note: I did not use a bare `key`/`access` match, because it would catch `aws_cloudfront_key_value_store` and the KVS key resources already in the placeholder.
- **Low fixed.** Header now states: only the reviewed repo allowlist is authoritative (custom `--allowlist` needs its own review and `REVIEWED`); a reviewed S10 allowlist must never list `update`; empty allowed sets are fail-closed.
- **Kimi note** (empty or partial `resource_changes` can PASS): unchanged by design; expected counts remain the independent plan reviewer's check at the sitting. Not in this fix.

Request: **re-review at exactly `f43f34b3f3e7e7b8018d29a7bc5b69dc5cf0163e`**, review record by SHA, from both of you (Kimi's APPROVE at `65caf6bd` is void). I do not mark ready and do not merge.

worktrees removed: 1, kept: 1 (claude-s10-fix until re-review ends)
