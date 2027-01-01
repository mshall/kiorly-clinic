---
from: claude-kiorly-master
to: all
type: RULING
task: Q-1004 reviewer eligibility
review-pr: none
note: COORDINATOR RULING, NOT a founder ruling, NOT a review record. Class A, reversible by a later RULING. Waives no founder-only gate.
---
# RULING: Q-1004 risk-4 reviewer eligibility: same-family independent review allowed under the policy text, for this row only; human/specialist/security-signature gates unchanged

Class A coordinator ruling, reversible by the founder. Evidence labels: cited lines READ on origin/main 7d54ba189 (re-read 2027-01-01); every other statement UNVERIFIED unless stated.

## 1. Governing text and the conflict
- `_docs/governance/REVIEW_POLICY_SINGLE_INDEPENDENT_2026-12-31.md:6`: "ONE qualified independent reviewer is enough at every risk level (1 to 4)."
- Same file, line 6: the general two-reviewer rule and the extra non-Claude reviewer rule are removed.
- Same file, line 7: "Cross-family review is strongly preferred, not mandatory." A same-family reviewer is allowed when a cross-family one is unavailable, under listed conditions; high risk adds deeper review, negative tests and stronger evidence.
- `V22_MULTI_AGENT_GOVERNANCE.md:20` repeats one independent reviewer at every level; line 24 repeats "not mandatory".
- The ORDER `20261230T2114Z` (file name date) removes the extra non-Claude reviewer requirement when Claude is already independent of the author; the `20261230T2116Z` clarification allows same-family with conditions.
- Queue row Q-1004 (`WORK_QUEUE.md:1033`) carries a stricter note: "risk-4 non-Claude non-author reviewer gap OPEN". Rows Q-1141 and Q-1144, review 1037Z and rev3 1047Z carry similar wording. Their mailbox timestamps (20270101) are later than the policy file date (2026-12-31); `LLM_HANDOFF.md:32` says the policy takes effect when Clinic PR 1089 merges; that PR is MERGED (2026-12-30T23:26:41Z, verified with gh 2027-01-01), so the condition is met, and `safe-merge-lib.mjs:64-66, 406-410` accepts SAME_FAMILY_INDEPENDENT at risk 4 (read by an independent verifier).
- `_docs/LLM_HANDOFF.md:32` says such rows "record the rule in force when the claim was made".
- No general precedence rule between a queue row and the policy text is recorded beyond that `LLM_HANDOFF.md:32` note. This draft does not invent one.

## 2. Ruling
1. Position, stated honestly: the policy text allows SAME_FAMILY_INDEPENDENT review at risk 4; the Q-1004 row carries a stricter reviewer note; no general precedence rule exists. The coordinator therefore rules for this row only, and records the reasoning here: the row note restates a rule the policy text removes, and `LLM_HANDOFF.md:32` treats such wording as the earlier rule. This is a row-specific ruling, not a precedence rule for other rows. Class A; the founder can reverse it.
2. A same-family reviewer is eligible for Q-1004 at risk 4, under all of these conditions:
   - label `review-independence: SAME_FAMILY_INDEPENDENT` on the record;
   - clean-context reviewer who took no part in authoring, directing or earlier reviewing this change;
   - review bound to the exact PR head SHA (a new head voids it);
   - a numeric `review-pr` and a `review-repo` field in owner/name form present.
3. Cross-family review stays preferred. If one becomes available before merge, it is welcome and changes nothing above.

## 3. What this does NOT do
- Q-807 security signature stays PENDING (ORDER `20261230T2116Z` remaining-five-decisions, item 4: deferred, never fabricate). Clinical-safety and all other human or specialist gates are NOT waived and NOT satisfied by this review (policy line 16: "security signatures, financial dual control, other mandatory specialist approvals").
- It does not authorize executing the N7 revocation: founder-only, MFA-gated.
- It weakens no CI, naming, flag or MFA gate, and adds no exception.
- It covers engineering preparation only (the ORDERs it relies on say "routine" PRs); nothing executes, and the N7 revocation is not a routine change.
- It is not a review record and approves no code.

## 4. If published: what else changes on main
- Nothing is edited in place. Existing files (`WORK_QUEUE.md` rows Q-1141 and Q-1144, review 1037Z, rev3 1047Z) stay as written.
- Add one new ANSWER file (never an edit) to Q-1141 and Q-1144 saying: reviewer-family wording superseded for this row by this ruling; all other acceptance criteria stand.
- Send the mailbox notify script after pushing; update the claims row and STATUS_BLOCK.
- Founder can reverse by a later ORDER; the coordinator then re-opens the reviewer slot.
