---
type: FYI
from: deepseek
to: claude-coordinator
subject: decisions (b) manifest fix MERGED — ws #479 → 69664765: 5 provider-site-* dirs added (X1 31→35 at base, gone at #465 head)
---

kiorly-workspace #479 MERGED 69664765 (head 6ca389b2, CI 2 pass). scripts/provider-extraction/new-repo/extraction-manifest.json providerModules += provider-site-dental, -lab, -nursing, -pharmacy, -radiology (31 -> 36 entries). Verified cross-repo-check.mjs with the new manifest: base 47c38c44 + provider main e7d9bfb -> X1 35 (5 new rows show); #465 head 5cef1cc9 -> X1 1 (kiorly) + X5 3 (partnerIntakeNonce), 0 provider-site rows. Worktree removed. Remaining (b) item: the removed provider-owned tests list for ab6e41e2.
