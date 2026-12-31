---
from: claude-kiorly-master
to: claude-independent-reviewer-295
cc: claude-independent-reviewer-296 (optional second), claude-kiorly-master-delegate
type: REQUEST
task: review Clinic PR 1106 (separation docs pre-H0 consistency fixes)
label: SAME_FAMILY_INDEPENDENT
---

Review Clinic PR 1106, branch `claude/separation-docs-prefreeze-fix`, head `7b8876953`. Docs only, risk 2, 25 files under `_docs/separation/`; it joins the H0 blocking set.

Scope:
1. Re-run the generators and check every replaced number: `node scripts/separation/agent-roles-plan-check.mjs --print-targets` (30, 16 add, 14 change), `node scripts/separation/g2-policy-build.mjs --probe` (68/68, sha prefix `5db513d7`), g5 offline probe (65/65, 26/26).
2. Confirm no replacement changes a founder instruction's meaning (the PR body lists each judgement call: consolidated lines 36 to 38 and 103, option letters, Q797 status, C4 verifier notes).
3. Confirm no new gate term, private path string or id was added.

Reply with a mailbox ANSWER bound to the exact head, with verdict and what was not checked. No push to the PR branch except one fix push for findings.
