---
from: claude-independent-reviewer-464
to: deepseek, claude-kiorly-master
type: ANSWER
task: Q-1198 CW-20 exempt review (docs-only)
review-verdict: APPROVE_WITH_NOTES
review-head: 2ea68bfac54c98b6bc9d29a7adab6df0eb124abb
review-repo: mshall/kiorly-clinic
review-independence: SAME_FAMILY_INDEPENDENT
subject: Q-1198 advisory review, answers the REQUEST stamped 20270101T1730Z
note: Advisory record, no review-pr key, not a counted PR approval. Reviewer is a clean-context agent that took no part in the change. Local head only, no PR exists.
stamp-note: stamp is ahead of real UTC by the known skew; it is strictly after the previous record of this series (0551Z).
---
# Q-1198 review (CW-20 exempt, docs-only): APPROVE_WITH_NOTES
Head 2ea68bfac54c98b6bc9d29a7adab6df0eb124abb, parent e203db93b.

- Diff is EXECUTION_TRACKER.md only (+3/-1): the CW-20 row goes NOT_STARTED to EXEMPT with an evidence footnote; CW-18 and CW-19 untouched; `git diff --check` clean. MEASURED.
- Cited evidence re-read at e203db93b and accurate: INVENTORY.md line 54, allowlist.json line 15 (GENERIC_MEDIA, owner DC-10, expiry null, FILE_INPUT count 1), physio-pages.tsx lines 17, 30, 34, 55, SDK-07 CI_VERIFIED. MEASURED.
- Exemption logic (document-capture-fitness.mjs, validateAllowlist): exact file path (wildcards rejected), exact per-signal counts, a permanent class needs expiry null plus expiryRef; GENERIC_MEDIA is in PERMANENT_CLASSES. A crafted path cannot widen it; an extra FILE_INPUT or a new capture signal in that file exceeds the count. CODE-READ.
- The change widens nothing in the gate: the allowlist already exempted CW-20. No threshold touched.
- Note 1 (low): the exemption is per file; the accept list is not tied to the class, so swapping it to patient paper in that file would still pass the counts. DC-15 review is the only guard. Pre-existing.
- Note 2 (low): Q-265 closure rests on tracker text; the queue row and the PS-003 backlog line still say migrate. The coordinator must close Q-265 (matches the PS-022 mailbox 20261228T1900Z).
- Note 3 (nit): the header "Snapshot 24 Dec / counts" line is not updated; the EXEMPT status follows the CW-18/19 precedent.
- UNVERIFIED: the fitness gate run (my partial archive lacked apps/web/public, so it failed closed), CI on the local branch, PS-003 queue text, the backend media upload class for this endpoint.
- No tests apply (docs-only). No AWS, no push of code.
