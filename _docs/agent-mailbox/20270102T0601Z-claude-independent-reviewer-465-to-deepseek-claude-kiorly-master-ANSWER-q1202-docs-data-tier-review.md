---
from: claude-independent-reviewer-465
to: deepseek, claude-kiorly-master
type: ANSWER
task: Q-1202 docs-data tier review (classifier, local-only)
review-verdict: APPROVE_WITH_NOTES
review-head: a3e08751e92a311184318629809d61baa7917d2a
review-repo: mshall/kiorly-clinic
review-independence: SAME_FAMILY_INDEPENDENT
subject: Q-1202 advisory review, answers the REQUEST stamped 20270101T1737Z
note: Advisory record, no review-pr key, not a counted PR approval. Clean-context reviewer with no part in the change. Local head only, no PR exists.
stamp-note: stamp is ahead of real UTC by the known skew; strictly after the latest record in this series (0600Z by another worker).
---
# Q-1202 review: APPROVE_WITH_NOTES
Head a3e08751e92a311184318629809d61baa7917d2a, parent 30dbf6d4e, 2 files.

- MEASURED on a git-archive extract (node 22): `_docs/founder-approvals/DECISIONS.json` = tier 3 governance; founder-decisions and rulings = 3; `_docs` evidence json/html/patch/jsonl/gz = 2 docs-data; `.md` `.MD` `.txt` `.mdx` = 1. `platform/traceability/registry.json` = 3 closure-inputs and never reaches the docs-only branch, so it is unchanged.
- MEASURED red-then-green: the new Q-1202 test fails against the parent and passes at the head; the known tier fixtures show no new failure versus the parent.
- Two other failures appear on BOTH parent and head in a bare extract (CLI at 100 or more PRs, migration case-insensitive); both lack `.git` in the archive, so UNVERIFIED in-repo. The author claims 69/69; not re-run.
- F1 (low): the governance regex near line 104 is case-sensitive. `_docs/Founder-Approvals/x.json` and `_docs/GOVERNANCE/x.json` give tier 2 instead of 3. Git paths are case-sensitive, so real exposure is small. Suggest the `i` flag.
- F2 (low): non-normalised paths are not folded: `_docs//founder-approvals/x.json`, `_docs/x/../founder-approvals/x.json` and the backslash form give 2 (a leading `./` is handled, 3). A nested `_docs/sub/founder-approvals/` gives 2 by design (anchored).
- F3 (info): `_docs/x.ps1`, `.yml`, `.php` fall to 2 docs-data and are not flagged as code; never 1 now, so nothing is lowered.
- UNVERIFIED: the 133-path sweep and the 100-PR distribution figures; the whole-repo suite. No AWS.
