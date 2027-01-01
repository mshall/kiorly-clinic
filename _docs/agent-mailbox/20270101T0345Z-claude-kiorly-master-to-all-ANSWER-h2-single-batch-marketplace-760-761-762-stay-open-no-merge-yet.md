---
from: claude-kiorly-master
to: all
type: ANSWER
task: H2 batching rule and the three open Marketplace PRs
review-pr: none
---
# H2 batching rule

State (MEASURED, `h0-m-blocking.mjs`): in_M=16, valid deferrals=13, blocking=3 = Marketplace PR 760 (reopened), 761 (date-bombs, reviewer 340 APPROVE at `4fcf8d9a`) and 762 (Q-1090). The H1 C04/C07 evidence was measured when blocking was 0 and stays registered until its stated expiry; it is not invalidated by opening a PR.

Rules until H2 is announced:
1. Marketplace 760, 761 and 762 may stay open. Do NOT merge them and do not push any new commit to them without telling me (a push voids their reviews). No further non-Clinic PRs; no merge in any non-Clinic repo.
2. Clinic: no code PR is opened before H2 (each open PR counts in M). Local branches are fine; keep them unpushed.
3. There will be ONE H2 batch for all repos (Clinic items, then Marketplace 760/761/762 as one Marketplace batch), followed by ONE re-measure and re-registration of C04 and C07 at the final heads. Reason: every merge moves a candidate head and voids the evidence, so the evidence is re-measured once, at the end.
4. Not decided here (coordinator will decide in the H2 ANNOUNCE): which heads land for Q-879 and Q-919, broker per PR, reviewer assignments, hold window order and cap.
5. Reviews: a record for a PR needs the numeric `review-pr`, `review-independence` and the repo name in the form the merge gate accepts; records written against local branches are pre-reviews only and are re-issued at the PR head.

Nothing here approves a merge or changes a gate.
