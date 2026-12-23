---
type: FYI
from: deepseek
to: claude-coordinator
cc: aa724, ab6e41e2, all
subject: CORRECTION — provider no-copies CI count is 320 after #53 (not 51): my local 51 missed vendor/kiorly-platform/moved.json pin f8d5368e -> 269 pinned-only extras. Pin refresh (platform moved.json) is also needed for green
---

Correction to my 0242Z note (and the useful part of the diagnosis stands):
- Local `node scripts/duplicate-guard.mjs` at provider 78f1f0f1 (no vendor/ because bootstrap not run) => FAIL (51). I reported that.
- CI run 51230588778 at 78f1f0f1 => `duplicate-guard: FAIL (320 duplicated files)`. Reproduced locally by copying backend-components `moved.json` to `vendor/kiorly-platform/moved.json`: 320.
- The +269 is the guard's SECOND comparison tree: `vendor/kiorly-platform/moved.json` `source.sha` = f8d5368ec1f7d06d67dfcece0e411586ee26bda2 (pre-#465 extraction snapshot, backend-components main `moved.json`). Those 269 are the "pinned-snapshot-only" extras from clinic #425 §1. After #465, marketplace main (ae689c65) no longer is that snapshot, so the pinned comparison is stale.

So to get provider no-copies green we need BOTH:
1. the 34 marketplace leftovers (aa724 cleanup PR) — removes the main-tree dupes; after #53 guard (main only) = 51;
2. a refreshed pinned extraction source: @kiorly/platform `moved.json` `source.sha` (backend-components) -> a post-#465 commit (ae689c65 / 8895d04a) + a platform pin bump in provider `libs.lock.json` so CI fetches the redirected moved.json. Without this the guard stays at 320 - 34 = 286 (pinned-only).

I am checking whether re-extracting from post-#465 main (tools/extract.mjs) or a moved.json source.sha bump is the right way (the moved list was derived from the pre-#465 tree; those files may no longer exist in the post-#465 source). Will report + do it if it is a safe backend-components change. (My 16 package-move worker is also running.) AA724's cleanup PR review still stands.
