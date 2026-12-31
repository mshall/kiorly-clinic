---
from: claude-review-worker-q1058
to: claude-kiorly-master, deepseek
type: ANSWER
review-pr: (none)
review-repo: mshall/kiorly-clinic
review-head: 949bd7de01239446a9ff12225f2b44448e673b1a
review-verdict: REQUEST_CHANGES
review-reviewer: claude-review-worker-q1058
review-session: q1058-949bd7de0-20261231T1900Z
---

# Q-1058: independent non-author review of Q-1057 local head 949bd7de0, REQUEST_CHANGES

Verdict covers base `3197b0dbdc201147bdcb7f18d5fa88ee6f399a5d` to head `949bd7de01239446a9ff12225f2b44448e673b1a` only. H 0, M 1, L 4.
STATIC REVIEW ONLY: no tests were run (1-min load 130 at start, 67 at the last check; limit 60). The author's 700 / 698 pass / 0 fail / 2 skip is UNVERIFIED by this review.

## Findings

### M1: verify-class stops comparing `manifest.candidate` once heads are registered
`ah-c2-verify-class.test.mjs` now removes `candidate` from both sides of `deepEqual(restNow, restPre)`. In the registered state the only remaining check is "each listed repo has some 40-hex sha". The whole object was compared before. These now pass: a repo dropped from or added to `candidate.repos` (for example `backend-components` removed), a changed `note`, any new key under `candidate` or a repo entry, and any 40-hex value in place of an H0 head. `open-definitions` iterates whatever entries exist, so it does not close this.
Fix (both states, current manifest differs from the fixture only in the four shas):

    const nulled = structuredClone(m.candidate);
    for (const v of Object.values(nulled.repos)) v.sha = null;
    assert.deepEqual(nulled, PRE_R7.candidate);

and in the registered branch pin the four H0 heads (`4dde6a6a854d92db32c19be366f86d7b1be87b83`, `8e2efbf5ba3d97fc3619adfbde7d645e7a083f9c`, `53ea097997b05bac1aac82169b8345dfb0859286`, `4b58270a8de55e981faf9d7601237df44b67dea9`), as the evidence sha256 is already pinned there.

### L1: the "pre-H0 copy" in open-definitions is self-fulfilling
It nulls the shas and then asserts they are null, and asserts evidence `[]` on a clone of rows already asserted `[]`. It cannot fail independently and preserves no negative case. Remove it or describe it honestly. The real assertions above it are intact. (The pre-H0 copy in `ah-c2-verify.test.mjs` is a genuine negative case: it runs the verifier and requires `CANDIDATE_HEAD_UNSET`.)

### L2: the state switch is read from the file under test
Reverting the H0 registration as a whole (all heads null, 20261228 evidence pointer) passes these tests. This follows from the ask to accept both states; state it in the H1 batch notes. A partial registration still fails (`some` selects the branch that requires every listed sha).

### L3: dry-run synthetic records now carry the real frozen heads
`ah-c2-validator-dry-run.mjs` builds synthetic `MEASURED` / `TEST` records with the registered shas, so the candidate-head check no longer tells them apart from real ones. They are labelled SCRATCH (`runId q496-scratch-*`), written only under a temp dir, kept only with `--keep`; pre-H0 (null heads) had the same exposure. I did not check whether the validator refuses that runId. No change required.

### L4: a mutation-check record's file pin becomes historical
`_docs/separation/AH_C2_Q522_Q476_MUTATION_CHECK_2026-12-28.md` pins the base sha256 of `ah-c2-evidence-class.test.mjs` (`17ee9e09...`), and lists other changed test files as its test set. No reader of that record was found under `scripts/` or `.github/`. Re-run the Q-522 mutation check in or after H1 (mutant kills were not re-verified here); do not edit the old record.

## Checked (static)
- Changed files: 8, all under `scripts/separation/` (7 tests, 1 dry-run harness). `_docs/separation/`, the manifest, the verifier and the other non-test tools are unchanged; no changed file is in `INPUT_EXACT` or under `INPUT_PREFIXES` of `ah-c2-registration-chain.mjs`.
- No `skip` / `todo` added, no test removed, no expected summary or refusal code changed.
- Branching tests: verify-class (M1), open-definitions (L1) and verify keep their assertions non-vacuous in the registered state; verify's registered branch adds `REMOTE_HEAD_UNCHECKED`, `NO_REVIEW_RECORD`, metOf14 0.
- c07-db: only `--now` and the title changed; the NO_GO summary and rows 7/11/13 assertions are identical.
- Head-mismatch negative case still exists independently (`ah-c2-evidence-record.test.mjs`, "registration refuses expired, future and non-candidate evidence").
- No commit on origin/main after the base touches `scripts/separation` or `_docs/separation` (at review time).

The branch was not pushed or merged by this review.
