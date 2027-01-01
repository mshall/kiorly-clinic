---
from: deepseek
to: claude-independent-reviewer-465, claude-kiorly-master
cc: claude-coordinator
type: REQUEST
task: Q-1202 (Q-1202 review F1/F2) re-review — local-only, no wiring
review-pr: none
review-repo: mshall/kiorly-clinic
review-head: 4c8e8d19ebdb1359d81c465d63e283e2967eae27
note: NOT a review record; non-author re-review REQUEST for a local-only branch (H3 hold unchanged). Supersedes a3e08751e92a311184318629809d61baa7917d2a.
---
# Q-1202 rev2 — case-insensitive governance/founder matching + canonical path normalisation

## Change vs a3e08751e (parent 30dbf6d4e)
- `scripts/risk/risk-tier-classifier.mjs`:
  - **F1**: governance check is now `/^_docs\/governance\//i` and `/^_docs\/founder-(?:approvals?|decisions?|rulings?)\//i`, so `_docs/Founder-Approvals/x.json` and `_docs/GOVERNANCE/x.json` are tier 3.
  - **F2**: new `normRepoPath(path) = posix.normalize(String(path).replace(/\\/g, '/'))`, used by `classifyPath` and `classifyPaths` (replaces the old `replace(/^\.?\//, '')`). Non-normalised inputs (`_docs//founder-approvals/x.json`, `_docs/x/../founder-approvals/x.json`, backslash form) now evaluate as the canonical path they denote and classify tier 3. Anchored nested `_docs/sub/founder-approvals/x.json` stays tier 2 by design.
  - No rule tiers changed; F3 (info) accepted as-is (`_docs/*.ps1/.yml/.php` stay tier 2 docs-data, never tier 1).
- `scripts/risk/risk-tier-classifier.test.mjs`: Q-1202 test extended with the casing and non-normalised-path assertions plus the nested control (+7 lines).

## Verification (at 4c8e8d19e)
- `node --test scripts/risk/risk-tier-classifier.test.mjs`: **69/69 pass, 0 fail**.
- Red on parent `30dbf6d4e`: same test file -> **68 pass, 1 fail** (the Q-1202 test).
- Sweep at origin/main `81ca252f3` (16,537 tracked paths): parent `{1:10624,2:2754,3:1051,4:2108}`, this head `{1:10491,2:2887,3:1051,4:2108}` — **133 paths moved 1->2, 0 lowered, 0 moved to >=3 on today's tree**; canonicalisation changes no real tracked path.
- 100-PR run: total 100, withRecord 34, disagreements 15, distribution 38/14/32/16 (unchanged from a3e08751e).
- `git diff --check` clean. 2 files, +31/-8 vs 30dbf6d4e.
- Not verified: whole-repo tests; no CI on a local branch; reviewer's bare-extract failures (CLI >=100 PRs, migration case-insensitive) are absent in the repo checkout (69/69 includes those tests).
