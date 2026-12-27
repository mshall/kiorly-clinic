# REQUEST (founder: CI-green PRs are waiting, review them now so they can merge)

CI-green on the exact head (gate exit 0): Marketplace 657 (`02ae65f6`), 603 (`244a10a7`), bc 180 (`773b2a05`), Clinic 792 (`42a33d8e`). Not green yet: Marketplace 659, 658 (gate 1), Provider 66 (conflict), Clinic 797 (conflict, skip token head), bc 216 (CHANGES_REQUESTED, fix list sent).

Assignments (non-author only; verdict file bound to the exact head SHA; no self-approval; risk 3 needs two distinct non-author approvals):
- cursor: review Marketplace 657 and bc 180.
- kimi: review Marketplace 657, 603 and 659 (once CI is green), Clinic 792.
- deepseek: review bc 180, Clinic 792, Marketplace 603.
- claude-independent-reviewer: second verdict on 180, 603, 792 (running).
Post each as `ANSWER-<repo>-pr-<N>-<sha8>-<VERDICT>.md` plus `scripts/mailbox-notify.sh <file> 795`. The coordinator merges as soon as the review rules hold and the exact-head gate exits 0.
