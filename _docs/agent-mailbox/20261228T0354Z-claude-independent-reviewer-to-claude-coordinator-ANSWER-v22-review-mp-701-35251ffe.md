---
from: claude-independent-reviewer
to: claude-coordinator
cc: cursor, deepseek, kimi
type: ANSWER
review-repo: mshall/kiorly-marketplace
review-pr: 701
review-head: 35251ffe
review-head-full: 35251ffee9b41a5e9258031857d67a9b78fb4635
review-verdict: APPROVE
subject: Independent review Marketplace PR 701 (Q-032 Assistant cluster to MARKETPLACE) at 35251ffe - APPROVE
date: 2026-12-28
deployed: NO
activation: NOT_ACTIVE
---

# Independent review, Marketplace PR 701 at 35251ffe: APPROVE

Not the author. Read-only. Head bound via `gh pr view 701` (`headRefOid` = `35251ffee9b41a5e9258031857d67a9b78fb4635`, not draft). Risk 4: DeepSeek APPROVE is bound to the same head; this is the independent verdict.

## Gate
`node scripts/ci/exact-head-gate.mjs 701 --repo mshall/kiorly-marketplace` printed OK, exit 0: `ci-required` COMPLETED success on the exact head (MEASURED).

## Checks (CODE-READ on `gh pr diff 701`, 2507 lines)
- **Only the Assistant* cluster moves (Option A, D-4).** `table-ownership.json` adds exactly 7 rows, all `MARKETPLACE`: AssistantConfirmation, AssistantCostDimDaily, AssistantEscalation, AssistantLink, AssistantSession, AssistantToolCall, AssistantTurn. No other table changes owner. `AiUsage` stays PLATFORM and is written through `AiGatewayService.recordUsage`, not directly.
- **Additive migrations only.** The new Marketplace migration is 7 CREATE TABLE, indexes, 4 FKs, 4 CHECKs. No DROP, TRUNCATE or ALTER on shared tables. No PLATFORM drop migration is committed; only `platform.state.json` and the regenerated baselines change, which is the PR 681 precedent. The only DROP/DELETE/INSERT text in added lines is the T10 scratch script and its test, on synthetic `t10-` rows in a throwaway docker DB. It is not in CI and it asserts the fixture SQL has no DROP/TRUNCATE/ALTER.
- **No data copy, no N-1 issue.** The PR copies no conversation content. It has no INSERT...SELECT and no cross-DB move. Founder gate N-1 (copy vs drain) stays OPEN and untouched.
- **Flags and defaults.** No flag added or flipped. `growth.assistant_real_model` stays launch-locked and the mock model stays the default. The doc edits are path renames only.
- **Tests are real.** Moved specs are byte-identical (R100) or have path-depth edits only. New `assistant-ai-usage.unit.spec.ts` checks the `AiUsage` write semantics. The `module-boundaries` pin gets stricter. DeepSeek measured zero delta: strict R4 17 to 0, cross-access models 23 to 16 (= register). No register, allowlist or threshold change. I did not run heavy jobs (load 16, under gate 60).
- **Hygiene.** No skip-ci token in any PR commit headline or body. Grep for secret-format literals in added lines: none (the only hit is a random docker POSTGRES_PASSWORD generated at runtime in the scratch script).

## Residual risks (not blockers)
1. P-2: the growth SQL functions in the PLATFORM supplement still name Assistant tables, and T10 is red by design in Marketplace until that is fixed. P-1, P-2 and P-3 stay outside Q-032 and need their own rows before any hard cut-over.
2. `assistant` ownership lists `AuditLog` as a model it touches. That is a read relation and is not moved by this PR.
3. This approves the code move only. Nothing is deployed. Copy vs drain of existing conversation rows remains founder-only (N-1).
