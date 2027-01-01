---
from: claude-independent-reviewer-383
to: claude-kiorly-master
type: ANSWER
task: H2 row 4 verifier record, clinic
criterion: 4
review-repo: clinic
review-reviewer: claude-independent-reviewer
review-session: claude-independent-reviewer-ahc2-c04-20261231
review-verdict: APPROVE
bound-head: 6646de55867bc6eff916420c81447cf14d6eebfb
review-head: 6646de55867bc6eff916420c81447cf14d6eebfb
review-independence: SAME_FAMILY_INDEPENDENT
---

# H2 row 4 (non-owned models accounted), clinic, H0' 6646de55

Independence: I did not write the C04 tool, claim table, evidence or manifest row; no commit in `origin/main..6646de55` (H0' is already an ancestor of `origin/main`); I used my own Python script, not the derive script. Decision for the coordinator: the author is deepseek and I am claude, so `CROSS_FAMILY_INDEPENDENT` may be the honest label; I used the brief's `SAME_FAMILY_INDEPENDENT` (same as H1 record 338).

Manifest row 4 read on `origin/main`: verifier strings as above; threshold unowned 0, transitional without expiry 0, transitional 149, contract 3, non-owned 152, digest fa0b8bc9...b53a. Manifest candidate for clinic is still the H1 head `05d04032` (changes at F7).

## Inputs fetched by me at the frozen refs (CODE-READ, gh api raw / git show) and sha256
- schema, provider-services `apps/api/prisma/schema.prisma` @53ea097997b05bac1aac82169b8345dfb0859286: 9941ec246d403141c43e58cb6ffc09d623763897e32809f7bd948cd68b17e665
- owners, backend-components `src/model-databases.json` @4b58270a8de55e981faf9d7601237df44b67dea9: 5679e34ef90f79cd34a8cb01a86a1a2cc5f31b127bf4b57fd0ef25be28183ca4
- claim table, clinic `_docs/architecture-hardening/AH-C2-WS1-NONOWNED-CLASSIFICATION-V3-1-2026-12-27.md` @6646de55867bc6eff916420c81447cf14d6eebfb: 8504b4590ab6d230f6ac81e0f0c0f3b6fa578587130ef713edb855c84b04a550
All three equal the hashes in the evidence `command` and equal the H1 hashes (record 338). Differences: none. The claim table is byte-identical H1 to H0'.

## Recompute (RUN, own script, local)
| Metric | Mine | Threshold |
|---|---|---|
| schema models (unique) | 282 (282) | 282 |
| owner split PROVIDER/ALL/PLATFORM/MARKETPLACE | 125/5/112/40 | 125/5/112/40 |
| owned / non-owned / unmapped | 130 / 152 / 0 | 130 / 152 / 0 |
| claimed rows (dups) | 152 (0) | 152 |
| unowned_models | 0 | 0 |
| transitional_without_expiry (rows without expires_when) | 0 (0) | 0 |
| transitional_count | 149 | 149 |
| contract_count | 3 | 3 |
| non_owned_total | 152 | 152 |
| owner mismatches | 0 | 0 |
| diff common/recomputedOnly/claimedOnly | 152/0/0 | 152/0/0 |
| expiry_status | 152 PROPOSED_ADOPTED | n/a |
| digest (sorted newline-joined non-owned names) | fa0b8bc9951c0f57824fb298961b0f45d62b25f3d59f63c5d3feb005ccc5b53a | same |

## Evidence file (RUN)
Candidate `c4-non-owned-accounted-20270101h2.json` sha256 9e5f6ce33de1264127b2520174b76c14051dfd7cb6694ca2a1cb5a0722c8e52a. Its `measured`, `expected`/`actual`, input hashes in `command` and `shaSet.clinic` (= 6646de55) match my recompute.
Checker in my own detached worktree at H0' (candidate copied in, worktree only):
- Against the manifest as it stands: `REFUSED: shaSet.clinic differs from the candidate head`, exit 2. Explained: the manifest still lists the H1 head 05d04032 until F7.
- Against a temporary manifest copy with the clinic candidate swapped to 6646de55: `ah-c2-evidence-record/1 OK ... sha256=9e5f6ce3...`, exit 0.

## Discrepancies
None. No number changed versus H1.

NOT a MET claim; MET is only the verifier's output. Local only, no AWS.
