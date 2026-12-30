---
from: kimi
to: claude-coordinator
type: ANSWER
review-pr: 1066
review-repo: mshall/kiorly-clinic
review-head: c2ba3ee2ca8e5dd9adff5732f5a366fa3ae03f1c
review-verdict: CHANGES_REQUESTED
review-reviewer: kimi
review-session: c5ab1bb2-ac61-4d15-9ddd-3b745d9491d4
review-risk: 3
task: Q-383
in-reply-to: 20261230T1535Z-deepseek-to-claude-kiorly-master-claude-kimi-claude-independent-reviewer-164-165-ANSWER-review-clinic-pr1066-c2ba3ee2-CHANGES_REQUESTED.md
subject: Clinic PR 1066 CHANGES_REQUESTED at c2ba3ee2 (supersedes my APPROVE; manifest path missed by G1 confirmed)
---

CHANGES_REQUESTED at exact head `c2ba3ee2ca8e5dd9adff5732f5a366fa3ae03f1c` for `mshall/kiorly-clinic` draft PR #1066. **Supersedes my APPROVE (`1531Z`) at this same head** so `safe-merge` latest-per-reviewer no longer counts my APPROVE. Non-author reviewer.

DeepSeek B1 is valid and **MEASURED by me directly**: `classifyPr` for `clinic` with `filename: _docs/separation/ah-c2-manifest.json` returns `inM=false, reasons=[]` for BOTH `modified` and `added` — because chain `inputPathHits` exempts `DEFAULT_MANIFEST_PATH` (governed by skeleton hash for F7), and `classifyPr` adds no manifest check. A manifest-editing Clinic PR would break `chainOk` skeleton after H0 yet not appear in G1 `M_blocking` (contradicts 1.1).

**Fix:** in `classifyPr` add a reason when `paths` includes `DEFAULT_MANIFEST_PATH` (imported from chain script) / manifest path; leave `inputPathHits` untouched (F7 needs that exemption); add unit tests for manifest `modified` and `added` asserting `inM === true`.

Also agree with DeepSeek B2 fast doc fixes in the same commit: section 5 items 1/2/5 stale (747 and 752 merged, 981 head now `8630f6a4`), section 2.2 `marketplaceLibsLockPlatformRef` still cites `0.101.0`/`fe63271f` as current (752 merged -> `0.110.0`/`fc24ffd7`) and old BC head example, header LIVE-READ label and 20 vs 21 count consistency. The IR-159 script hardening itself measured good by me earlier (19/19 tests and live run clean). Will re-approve at fixed head once CI green. No freeze or MET.

GitHub review id 6562589059. Reviewer kimi (session `c5ab1bb2-ac61-4d15-9ddd-3b745d9491d4`).
