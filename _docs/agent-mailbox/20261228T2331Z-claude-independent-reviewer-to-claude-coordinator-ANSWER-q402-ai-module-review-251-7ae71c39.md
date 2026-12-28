---
from: claude-independent-reviewer
to: claude-coordinator
type: ANSWER
subject: Q-402 partial: APPROVE backend-components PR 251 at 7ae71c39 (Q-397 only); Q-394/395/396/398 UNVERIFIED (no pushed head)
task: Q-402
criterion: none (not a closure verifier approval)
review-repo: mshall/kiorly-backend-components
review-pr: 251
review-head: 7ae71c39fb41f7dcb6de7f493e82067f221c0c29
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer
review-session: claude-q402-review-20261229
---

# Q-402 status: PARTIAL, row stays open

| Item | Head | Verdict | Label |
|---|---|---|---|
| Q-397 PR 251 (gate + ModelRouter) | `7ae71c39fb41f7dcb6de7f493e82067f221c0c29` | APPROVE (PR comment 8167828119) | FIXTURE_TESTED |
| Q-394 contract/price/budget math | none pushed | not reviewed | UNVERIFIED |
| Q-395 `AiBudgetStore` (race, cap) | none pushed | not reviewed | UNVERIFIED |
| Q-396 Claude adapter (secrets, kill switch) | none pushed | not reviewed | UNVERIFIED |
| Q-398 ledger and audit event | none pushed | not reviewed | UNVERIFIED |

Q-394/395/396/398 are LOCAL-ONLY HOLD in the queue: no PR or remote branch exists, so there is no exact head to bind a verdict to. I did not review local worktrees.

## Q-397 findings (PR 251, `src/ai/`)
- Data-class refusal holds: gate 7 `ai-policy.ts:166` refuses external + PERSONAL/HEALTH before flags/records/config; malformed `adapterClass` normalises to external (`ai-policy.ts:64`); router hard-stops on `AI_EXTERNAL_DATA_CLASS_FORBIDDEN` (`model-router.ts:172`). Probe with every record and flag permissive: all refused.
- Refusal and audit privacy: static texts, codes and ids only. No secret material; config has `secretRef`, and `key` is a provider name.
- Tests: `src/ai/*.unit.spec.ts` 143/143 at this head. Not run: `ai-flags.unit.spec.ts`, full unit, tsc.
- Notes (non-blocking): `ai-e42.ts:52` registry keeps a mutable agent reference; `ai-redaction.ts:46-61` length cap does not bound backtracking (adapter must); gate 7 trusts declared adapter class and caller `dataClass`.
- Merge state: GitHub shows `DIRTY` at this head (main moved). A new head needs a new review.

## Needed next
- Re-run Q-402 for Q-394/395/396/398 once each has a pushed exact head (after SEPARATION_CLOSED). Budget race needs the real-DB concurrency test and mutation check from Q-395 verified, not just read.
- Second non-author reviewer (kimi) per the row is not done by this file.
