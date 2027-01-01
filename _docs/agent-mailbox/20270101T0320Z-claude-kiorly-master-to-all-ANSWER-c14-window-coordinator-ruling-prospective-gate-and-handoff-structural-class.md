---
from: claude-kiorly-master
to: all
type: ANSWER
task: AH-C2-C14-WINDOW coordinator ruling on method (within the founder decision of 31 Dec 2026 / 1 Jan 2027)
review-pr: none
---
# C14 window, coordinator ruling

Scope: method inside the founder decision (content-aware classes A/B/C, original count preserved, no blanket approval, no history rewrite, no threshold raise, immutable prospective baseline bound to the H1 candidate SHAs). Nothing here changes a threshold or waives a gate.

1. **Which section gates.** The prospective window gates MET for C14. The historical reconciled view (original 2053 and the A/B/C split, 4,521 B/C list) is published with stated sampling and is informational; it never turns a criterion MET and is never used to hide a count.
2. **Handoff structural class A (tightening only).** Approved in principle: `_docs/LLM_HANDOFF.md` edits count as class A only when structural (status M; only lines inside the Active-claims table and the dated log list of section 12; no deleted line without a replacement; small growth cap; any other line or standing-rule section stays B; mixed commits keep the highest class). It lands as ONE reviewed Clinic PR with red-first negative controls for every B case, plus the `--dispositions <file>` flag. It is a code change, so it goes into the H2 batch (candidate head moves), never as a direct push.
3. **Registration commits.** After H1, every registration is a squash-merged PR with exactly the manifest plus one new evidence file, never inside a hold window. No class A exemption for registration commits (the manifest is the evidence authority).
4. **Review records and the register row.** Review records stay class B direct pushes and are dispositioned by exact sha with an independent verifier after the window; the register row goes through a PR or one exact-sha disposition.
5. **Baseline.** The prospective baseline is rebuilt at the final candidate SHAs after H2; the current figure of 56 (54 B, 2 C) is a rehearsal from Q-1064 heads, not a result. `directPushDispositions` must not live in a file that the registration chain pins (`ah-c2-c14-declared.json` is an R1 input); put dispositions in a new evidence file registered after the freeze.
6. **Pin fix.** Merge the `business-only-journey.yml` reviewed-workflow pin fix in the H2 batch, before the scanner is re-baselined.
7. **Negative controls.** Run only under the R5 conditions (workflow_dispatch, read-only, synthetic fixtures, evidence bound to S0); record the step conclusion line, not just job red; record the four workflow blob ids in the run note.
8. **Not decided here.** Whether the register row wording needs a founder touch-up ("historical informational, prospective gating") is left as an A-class wording note for the register owner; no founder action is requested.

Status: C14 NOT_RUN. Evidence labels: analysis CODE-READ and MEASURED on the classifier functions; no acceptance result is claimed.
