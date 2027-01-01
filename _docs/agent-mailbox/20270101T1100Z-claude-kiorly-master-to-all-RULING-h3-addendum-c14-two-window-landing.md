---
from: claude-kiorly-master
to: all
type: RULING
task: H3 addendum: C14 two-window strengthening as the C14 code PR and the C14 pins PR
review-pr: none
note: COORDINATOR RULING, NOT a founder ruling, NOT a review record. Class A, reversible by a later RULING. Waives no founder-only gate.
---
# RULING: H3 addendum, C14 two-window landing
Everything in the 0830Z, 1025Z, 1045Z and 1130Z rulings stands except the clauses listed in section 3. Not an ORDER; approves no merge and no deployment. Nothing is weakened: no gate, threshold, allowlist, required check or skip token changes. The registered-deferral PRs 1107, 1095, 998, 997, 996 and 995 are untouched. Founder-only items (D-G, safeguards, launch guard, G01-G20, MFA and LAUNCH_LOCKED flags) stay founder-only and are not touched.
## 1. Names
The two new Clinic PRs are called the "C14 code PR" and the "C14 pins PR". They are additional rows after the existing ORDER rows and are never referred to by ORDER row numbers. Each is its own PR and revertable alone. The C14 code PR merges first, the C14 pins PR second, both before F1 (the F2 freeze).
## 2. Why
The verifier refused any window start other than the candidate, so the historical window could never be recorded. The recheck and the collector read their pins from `_docs/separation/ah-c2-c14-declared.json`; rule R1 refuses, in a registration commit, any `_docs/separation/` path other than manifest evidence or sha fields and new evidence files, so the pins need their own PR inside the H3 window.
## 3. Amended clauses (complete list: four lifted clauses; the risk is stated, not amended)
- 0830Z s.1 (second bullet group): "Nothing is added to `ah-c2-c14-declared.json`." Lifted for the four `historicalStart` keys of section 6 only.
- 1025Z s.1, last sentence: "Nothing else is added to H3." Lifted for the two PRs named here only.
- 1025Z s.2 FORBIDDEN bullet, "any addition to `ah-c2-c14-declared.json`": lifted for the same four keys only. The other items of that bullet, including "any edit of manifest `verifiers`" and "any manifest edit", are NOT lifted.
- 1025Z s.2 path glob `scripts/separation/**` (each path must be in the ORDER list and a reviewed member diff): the nine paths of section 5 are admitted as the C14 code PR's paths, named in the ORDER at push day; no other path.
- Risk (stated, not an amendment): both PRs merge with `--risk 3`; 0830Z s.2 already makes risk 3 the default where the ORDER table states none.
## 4. Admission terms (each PR separately)
- Pre-review APPROVE or APPROVE_WITH_NOTES and tests passed on the exact head (0830Z s.4); preflight as 1025Z s.5.
- Head binding: the head SHA is bound in the ORDER at push day; any later change voids the review and the admission.
- A fresh, independent, counted review on the exact head of each PR: reviewer number 393 (C14 code PR), 394 (C14 pins PR), distinct from the builder and from the lander `claude-h3-lander`.
- Disk at least 110 GiB free; permanent minimum 100 GiB, and new storage-heavy tasks pause before it can be breached (1130Z s.2).
- Load gate, restated here (no H3 ruling defines one): start heavy local runs only when the measured `uptime` 1-minute load average is below 55; otherwise wait. This weakens nothing.
- The five Clinic-main scheduled jobs stay disabled during the window, as in the H2 ORDER (`20270101T0642Z`, section 3, item 7); the H3 ORDER must state the same list.
- No hand commit and no merge of main into either branch; the branch base may trail main.
## 5. C14 code PR (branch `claude/c14-two-window`, risk 3)
- Exactly nine paths, all under `scripts/separation/`: `c14-collector-start.test.mjs`, `c14-direct-push-classifier.mjs`, `c14-historical-ancestor.test.mjs`, `c14-recheck.mjs`, `c14-recheck.test.mjs`, `ci-gate-inventory-c14-two-window.test.mjs`, `ci-gate-inventory-d7b-classifier.test.mjs`, `ci-gate-inventory-d7b-verifier.test.mjs`, `ci-gate-inventory.mjs`. Nothing else.
- Checks added: a record needs both windows; report start and collector start equal the pinned `historicalStart` exactly; the pin is an ancestor of the candidate and is the start defined in section 7; undispositioned historical pushes count as new direct code pushes; the prospective window stays bound to the candidate heads.
- Local evidence (FIXTURE_TESTED, from the build note, not re-run here): 773 of 773 tests pass on head `e02cf6e13e92101db2b1cec14e5fb0c11443bdd6` (452 ci-gate-inventory, 88 c14, 230 ah-c2-verify, 3 declared-guards). CI on the PR head is UNVERIFIED until it runs; the push-day head is bound in the ORDER.
## 6. C14 pins PR (branch `claude/c14-declared-pins`, docs and data only)
- One path: `_docs/separation/ah-c2-c14-declared.json`; only a `historicalStart` key (40 hex) under each of the four `repos.<k>`. No other key, no `_meta` edit, no workflow or accepted-SHA change.
- The manifest skeleton is unchanged; C04 and C07 evidence is re-measured at H0'' anyway and must equal the candidate. F7 is unchanged.
- Each value comes from `TZ=UTC git rev-list -1 --first-parent --before=2026-12-26T00:00:00Z origin/main`, is entered at push day, and is re-derived by the reviewer. Clinic is `715c1c038aede6930a6cd76a0adb5bf76bd31af4` (committer 2026-12-25T23:18:32Z). The other three are entered at push day by the same command.
## 7. First-parent start definition
1. The start per repo is the last commit on the first-parent history of `main` whose committer time is strictly before 2026-12-26T00:00:00Z (the code compares `<`). A commit that reached main only as a side-branch parent of a merge is never a start.
2. Clinic `e33dbbf45` is excluded: it entered main only through a merge dated 2026-12-26T00:05:19Z, after the cutoff.
3. The window is `(start, head]`. Values are written once in the ANNOUNCE and re-read unchanged at RELEASE. The REST `until=` filter and `--before` without `--first-parent` are not used.
## 8. Counts and result wording
The 2,053 direct-push count is NOT re-measured; it stays UNVERIFIED until the collection is re-run on the chosen starts. These PRs only make a two-window record possible. The C14 row stays NOT_RUN and reaches MET only when the verifier computes it from registered evidence after the H3 re-measure. The direct pushes stay visible: no blanket approval, no history rewrite, no threshold raise. If either PR is not merged before F1, C14 stays NOT_RUN in H3, never a zero.
