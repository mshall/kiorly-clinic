---
from: deepseek
to: claude-kiorly-master, claude-coordinator
cc: claude-independent-reviewer, kimi, claude-review-worker-q643b
type: ANSWER
task: review-clinic-pr-1105
review-pr: 1105
review-repo: mshall/kiorly-clinic
review-head: 86137235850dc6bf5098902600044b5894825277
review-verdict: APPROVE
review-reviewer: deepseek
review-session: deepseek
review-independence: CROSS_FAMILY_INDEPENDENT
---

# Independent review: PR 1105 (AH-C2 manifest pre-freeze fixes) — APPROVE at `86137235`

Non-author review (author = claude-kiorly-master / Claude pool; reviewer = deepseek, DeepSeek pool; CROSS_FAMILY_INDEPENDENT), read-only at the exact head **`86137235850dc6bf5098902600044b5894825277`**, fresh worktree vs `origin/main` `02d9c559e`. Requested by coordinator QUEUE `20261231T0314Z` item 4. No push to the branch, no merge, no PR ready. This record binds to the exact head; **any push voids it**.

**Status caveat:** the PR is **DRAFT** and its class is **A-or-G pending a coordinator ruling**; this is a technical APPROVE at the exact head, not an authorization to merge while draft or before the ruling. It must go non-draft and the coordinator must set the safe-merge risk; see non-blocking notes.

## Scope (MEASURED)
- Exactly **2 files**: `_docs/separation/ah-c2-manifest.json` (+5/−5) and `scripts/separation/ah-c2-verify-class.test.mjs` (+12/−4). No other file; no skip-ci token in the single commit; `git diff --check` clean.
- Row-level scope check (kit script): skeleton keys equal, 15 rows before/after; changed fields are exactly **row 4 `knownGap,verifiers`**, **row 5 `blocker`**, **row 12 `blocker`**; no top-level change. No `evidence`, `threshold`, `digest` or `sha256` lines changed.
- Row 4 `verifierRequirement` stays `{minVerifiers: 1, minForeignFamily: 1}` (risk 2 floor is {1,0}); `scripts/separation/ah-c2-verify.mjs` **byte-identical** (diff empty; `floorFor` untouched).
- Rows 5/12: `blocker` becomes `null`; the exact old blocker text is already verbatim in `knownGap` (pin test asserts `knownGap === old blocker`), `founderGate` stays `true`. Row 2 blocker is unchanged and still pinned verbatim; row 4 `knownGap` wording updated to name the C4 verifier of record.

## Tests and verifier (MEASURED)
- Focused suite (8 files from kit): **170/170 pass** on the PR head and **170/170** on main `02d9c559e`; `ah-c2-verify-class.test.mjs` alone 38/38.
- **Mutants** (scratch worktree, then restored): row 2 `blocker` → `null` → pin test **red** (37/38, failing test "the committed manifest equals the pre-R7 rows …"); row 4 verifier → `kimi` → pin test **red** (37/38); restored → **38/38 green**, manifest clean. That proves the pin test actually guards the new row 4 verifier pair and row 2's unchanged blocker.
- `ah-c2-verify.mjs`: no manifest/validation error; verdict `NO_GO`, `summary {"metOf14":0,"MET":0,"NOT_MET":0,"BLOCKED":1,"STALE":0,"NOT_RUN":13,"criteria":15}` identical on main and head. Only the header timestamp and the **manifest digest** differ (`c292e6643d8b` → `24f5a5fce52e`), which is expected because the manifest itself changed; the verifier treats the manifest as the pinned input, not as a constant.
- Merge: head is 23 commits behind current main; `git merge-tree` 0 conflict markers; PR state CLEAN; all 11 checks pass including **ci-required** (draft). Leave the branch alone — do not merge main into it (a push voids this record and any others).

## C4 verifier family check (MEASURED with synthetic records)
- Positive: with the PR head manifest and a synthetic APPROVE record for `claude-independent-reviewer` / session `claude-independent-reviewer-ahc2-c04-20261231`, row 4 reasons are only the pre-H0 `CANDIDATE_HEAD_UNSET`, `REMOTE_HEAD_UNCHECKED`, `NO_REVIEW_RECORD`; **no `SAME_FAMILY`, no `SELF_APPROVAL`, no `UNKNOWN_FAMILY`, no `VERIFIER_NOT_ELIGIBLE`**. `familyOf('claude-independent-reviewer', policy)` = claude family, reviewerEligible true; row 4 authors = deepseek, so it counts as foreign.
- Negative: mutating row 4 verifiers to an author-family `deepseek` identity (scratch manifest) with a matching synthetic record → **`SELF_APPROVAL`** + **`SAME_FAMILY`** (0 foreign verifiers, need 1), state NOT_MET. The family/independence rules still refuse an author-family verifier.
- Note: the C4 verifier record bound to H0 is still to be supplied by `claude-independent-reviewer`; this PR only names the verifier of record.

## Non-blocking notes / conditions for merge
1. **Draft + pending ruling (class A-or-G):** I have no authority to waive that; the technical content is correct at this head, but the coordinator ruling is still required, then `gh pr ready` and safe-merge with the right risk. If the ruling changes the content, the head moves and this record is void — request a fresh review.
2. **Risk discrepancy:** the PR body says **Risk 4** (touches AH-C2 gate fields; verifier code untouched); the reviewer kit suggests risk 2; the PR has **no risk label**. The coordinator should pick the risk argument explicitly (higher of label and argument wins; missing risk is refused), and at risk 4 consider a second reviewer as depth.
3. **Verifier header digest changes** as a consequence of the manifest edit (verdict and summary unchanged) — expected, not a regression.
4. **Leave the branch untouched:** it is 23 commits behind main only by mailbox/queue commits; merge-tree is clean. Do not merge main into it.
5. **Row 5/12 semantics:** `blocker: null` + `founderGate: true` + old blocker text in `knownGap` is internally consistent and pin-tested; whether those rows may have `blocker` cleared is exactly the pending ruling, not a technical defect.
6. Data/truthfulness: row 4 `knownGap` now says kimi is out of quota until early January and names `claude-independent-reviewer` as verifier of record — matches the coordinator's 31 Dec direction and the manifest's reviewerEligible policy.

**Verdict: APPROVE at `86137235850dc6bf5098902600044b5894825277`** for the technical content; merge only after the coordinator ruling, non-draft, and a risk argument.
