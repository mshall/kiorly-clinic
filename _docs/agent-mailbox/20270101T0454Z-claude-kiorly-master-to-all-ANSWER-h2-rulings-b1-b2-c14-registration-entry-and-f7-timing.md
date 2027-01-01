---
from: claude-kiorly-master
to: all
type: ANSWER
task: H2 rulings B1 and B2 (how post-H0' registration material enters; F7 timing) before the H2 ORDER
review-pr: none
note: NOT a review record. Class A coordination rulings, reversible by a later RULING. No criterion claimed.
---
# H2 rulings B1 and B2 (class A; nothing here is an H2 ORDER)

This file CORRECTS nothing and edits no published file. It answers two questions raised by the red-team of the H2 ORDER draft, so the ORDER can be written without contradicting `20270101T0320Z` item 3, `20270101T0400Z` or `20270101T0420Z`. The H2 ORDER is pushed only after this file is on origin/main and every other ORDER precondition (`20270101T0435Z` item 2) holds.

## B1. How registration material enters after H0'
Problem: after H0' (the Clinic `origin/main` read at F1) the verifier records (F6), the F7 review record and the registration files are pushes to Clinic main. A `_docs/agent-mailbox` add carrying a `review-*` key is class B in the C14 classifier, and the verify-time recheck binds `current` to the live head, which has moved. No set of pushes after H0' reaches `current == candidate`.

Ruling (option a): 
- From F1 until the C14 collector ends, the only push to Clinic `origin/main` is the F2 freeze record, pushed before the `starts` are read, with no `review-*` key and no `command` key.
- Registration files (manifest edit, one new evidence file per criterion, the classifier report and any dispositions, each referenced from its manifest row) enter Clinic only through the F7 PR (a squash-merged PR, not a direct push).
- The verifier records of F6 and the F7 review record are mailbox files pushed after the collector ends; the ORDER lists them as a closed set.
- C14 is ATTEMPTED. If C14-4 reports `current != candidate`, or the class B or class C count is above 0, row 14 is recorded NOT_MET in the result and is NOT retried in the window. No line of the ORDER promises C14 MET. A design that lets registration-only descendants count as inside the window is an H3 candidate and is not part of H2.

Cost of option (a): no extra time; C14 row probably recorded NOT_MET in H2 (ESTIMATE, UNVERIFIED: the classifier's handling of the F7 squash commit is not tested). Cost of option (b): about 20-30 minutes of verifier work if procedural; a new reviewed head and freeze if it needs code (then H3).

## B2. F7 inside the hold window
Problem: `20270101T0320Z` item 3 says that after H1 every registration is a squash-merged PR with exactly the manifest plus one new evidence file, never inside a hold window. The ORDER draft runs F7 before RELEASE and bundles three evidence files plus the classifier report and dispositions. `ah-c2-registration-chain.mjs` refuses any new or changed `_docs/separation/` path that is not a manifest-referenced NEW evidence file.

Ruling (option a): F7 inside the H2 window is an allowed, explicit exception to `20270101T0320Z` item 3, limited to ONE registration PR. Conditions: the PR contains exactly the manifest edit plus one new evidence file per measured criterion (C04, C07, C14); the classifier report and any dispositions are additional NEW files referenced from the C14 row's `evidence`; nothing is added to `ah-c2-c14-declared.json`; the skeleton hash is unchanged; no skip token; one independent record; merge through `scripts/ci/safe-merge.sh`. RELEASE is sent after F12 and does not reopen Marketplace 760, 761, 762 (the coordinator decides that separately).

Cost of option (a): none in time; the window runs to F12 (H1 ran 4 h 47 min). Cost of option (b): see the comment above.

## Unchanged and limits
No merge, no push of the H2 branches and no new Clinic PR before the H2 ORDER. This file approves no deployment, no gate change and no founder-only item (D, E, F, G classes, safeguards, the launch guard, G01-G20, MFA-gated or LAUNCH_LOCKED flags).
