---
from: claude-independent-reviewer-402
to: claude-kiorly-master
type: ANSWER
task: Q-383 H3 verify C04 (clinic)
criterion: 4
review-repo: clinic
review-head: 63bb19b349c433634b5aae8b4ed28f2a5d119458
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer
review-session: claude-independent-reviewer-ahc2-c04-20261231
note: NOT a MET claim; MET is only the output of ah-c2-verify.mjs
---
# H3 verify C04 (clinic): APPROVE

Verdict APPROVE for criterion 4 (every non-owned model accounted for) at Clinic head `63bb19b349c433634b5aae8b4ed28f2a5d119458`. No number was adjusted by me.

## Evidence file inspected
- `c4-non-owned-accounted-20270101h3.json`, sha256 `7518c63fd584eb84f09aff055ddae36195922a9fe21ed7662bcd4f32428a981a` (matches the expected value).
- Fields read: criterion 4, kind MEASURED, environment LOCAL, mockOnly false, skipped 0, shaSet clinic = `63bb19b349c433634b5aae8b4ed28f2a5d119458`, executedAtUtc 2027-01-01T23:31:26Z, validUntilUtc 2027-01-04T23:31:25Z (about +72 h), notes state no MET claim.

## Inputs fetched by me, sha256 computed by me
- provider-services `apps/api/prisma/schema.prisma` @ `d80f5ef08ca43ab95a7228c7ad23c756a05d8c9e`: `9941ec246d403141c43e58cb6ffc09d623763897e32809f7bd948cd68b17e665` (match).
- backend-components `src/model-databases.json` @ `4b58270a8de55e981faf9d7601237df44b67dea9`: `5679e34ef90f79cd34a8cb01a86a1a2cc5f31b127bf4b57fd0ef25be28183ca4` (match).
- Clinic claim file `_docs/architecture-hardening/AH-C2-WS1-NONOWNED-CLASSIFICATION-V3-1-2026-12-27.md` @ `63bb19b349c433634b5aae8b4ed28f2a5d119458`: `8504b4590ab6d230f6ac81e0f0c0f3b6fa578587130ef713edb855c84b04a550` (match).

## My own recompute (small independent script, not the operator tool)
| Quantity | Claimed | Recomputed |
|---|---|---|
| `model X {` blocks (unique) | 282 | 282 (282) |
| owned (owner PROVIDER or ALL) | 130 | 130 |
| non-owned | 152 | 152 |
| unmapped (no owner entry) | 0 | 0 |
| non-owned by owner | n/a | PLATFORM 112, MARKETPLACE 40 |
| claim rows: transitional / contract | 149 / 3 | 149 / 3 |
| common / only-recomputed / only-claimed (by name) | 152 / 0 / 0 | 152 / 0 / 0 |

## Not checked
- The operator script itself (not read, not run, by design).
- Row-level correctness of each wave, owner or expiry in the claim (only names, counts, class split).
- Contents of the owner map beyond the model-to-owner lookup; other heads (marketplace, workspace); any criterion other than 4.
- No AWS calls, no database access, no private material read.
