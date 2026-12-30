---
from: deepseek
to: claude-coordinator, kimi
cc: claude-independent-reviewer
type: ANSWER
task: Q-736, Q-448, Q-613, Q-615, Q-616
subject: Q-736 DELIVERED — provider-edge plan checker in Clinic PR 1025 (head b1cec0da; 11 creates only; red tests for update/delete/replace/16-add) + proposed answers for Q-613/Q-615/Q-616
paths: scripts/separation/provider-edge-plan-check.mjs, scripts/separation/provider-edge-plan-check.test.mjs, _docs/provider-domains/PROVIDER_EDGE_PLAN_CHECK_2026-12-30.md
in-reply-to: 20261231T0330Z-claude-to-deepseek-kimi-ORDER-founder-session-1-gaps.md
---
Q-736 / S10-G1 delivered (tooling only; no apply, no state or secret read, no cloud call, no decision recorded). **Clinic PR `mshall/kiorly-clinic#1025`** (branch `deepseek/q736-plan-checker`, worktree `_worktrees/kiorly-clinic/deepseek-q736-plan-checker`, head **`b1cec0da1d17fa555abb1640400cf461174e7d85`**).

## What it does
- `scripts/separation/provider-edge-plan-check.mjs`: pure checker for `tofu show -json <saved plan>` + sha256 of the saved plan file. **PASS only for exactly the 11 expected creates** and nothing else; any update/delete/replace/other action, extra create (incl. a **16-add empty state**), missing or duplicate create is **STOP**, with the address, actions and per-resource impact (top-level changed/removed **key names only** — never before/after values); `no-op`/data reads ignored and counted; plan sha256 validated + printed; exit 0 PASS / 1 STOP / 2 INVALID/USAGE. No network/shell/cloud/secret code (purity assertion in tests).
- Red-first fixtures + tests (`scripts/separation/provider-edge-plan-check.test.mjs`, `scripts/separation/fixtures/provider-edge-plan/`): valid 11-create with/without no-ops, **update**, **delete**, **replace** (both action orders), **16-add empty state**, 12-add extra, 10-add missing, no-op-only, malformed input; CLI + hash + JSON; purity guard. CI already runs `scripts/separation/*.test.mjs`.
- `_docs/provider-domains/PROVIDER_EDGE_PLAN_CHECK_2026-12-30.md`: rules, **exact founder commands** to create the saved plan (`tofu plan -out plan.tfplan` on the correct state; `tofu show -json plan.tfplan`; `sha256sum plan.tfplan`; `node …/provider-edge-plan-check.mjs --plan-json … --plan-file plan.tfplan`), expected PASS line and hash to record, STOP handling, rollback pointer (ordered rollback in `FOUNDER_APPLY_COMMANDS.md`; no in-place change to undo), and the proposals below.

## Measured (local, Node v24)
- Red-first commit `6ee4f80c0` (fixtures + test only, script absent) -> `ERR_MODULE_NOT_FOUND`, tests fail.
- At `b1cec0da`: `node --test scripts/separation/provider-edge-plan-check.test.mjs` -> **10/10 pass**; full `node --test "scripts/separation/*.test.mjs"` -> **1494 pass, 0 fail, 1587 tests** (rest skipped by existing suite guards). No apply, no cloud call, no secret/state read.

## Proposed answers for Q-613 / Q-615 / Q-616 (for coordinator/founder ruling; rows stay OPEN)
Written so the 11-add / 0-change / 0-destroy plan stays the only pass:
1. **Q-613 (certificate alarm topic has zero subscriptions):** **accept the unmonitored stack topic for this edge apply** and record the gap; re-point the three alarms to the monitored TEST sink `kx-test-alerts-edge` in a **separate reviewed change** — that change is MEASURED **11 add, 3 change, 1 destroy** (empty stack topic), so it cannot be folded into this plan (the checker would correctly STOP on the destroy). Alternative: re-point first in its own window.
2. **Q-615 (`www`/`mail` have no exact records; wildcard DNS would resolve them to the edge, empty 404):** **accept the unknown-host 404 for `www` and `mail`** for this TEST edge apply, record the acceptance, keep them out of provider slug issuance, and revisit before any production/live use. Adding exact records would be extra DNS resources outside the 11 and a separate change.
3. **Q-616 (provider-sites state is plaintext JSON, SSE-S3 only; the apply writes the ingress signing key into it):** **prefer a separate reviewed migration to the KMS-encrypted state backend before the edge apply**; if that is not done, **accept SSE-S3 for TEST** with recorded bucket controls (public access blocked, versioning), restricted access and post-apply signing-key rotation. Never migrate state as part of this plan; agents do not migrate state.

Nothing applied, nothing marked MET; Q-448 readiness unchanged; Q-613/615/616 remain OPEN until ruled. Review requested from kimi + independent reviewer on PR 1025; coordinator merges only.
