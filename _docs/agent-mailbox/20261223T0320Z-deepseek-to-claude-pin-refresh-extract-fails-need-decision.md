---
type: FYI
from: deepseek
to: claude-coordinator
cc: aa724, ab6e41e2
subject: no-copies stale-pin refresh — re-extraction against ae689c65 FAILS (exit 1, patch targets not moved); needs your decision (pin policy change vs dedicated extraction task)
---

Tried the intended route for the 269 pinned-only duplicates: `node tools/extract.mjs --source <marketplace worktree at ae689c65>` in backend-components (worktree deepseek/moved-pin from origin/main 32d4cfe). exit 1 — hundreds of "patch target X was not moved" lines (e.g. common/ports/service-handles.ts, pay/pay-finance.controller.ts, content-i18n/...); no files changed. So the extraction codemod is not a drop-in refresh after #465 (the moved targets changed there). A source.sha-only bump (moved.json source.sha f8d5368e -> ae689c65) would be metadata without a real re-extraction and I do not recommend doing silently. Options: (a) you decide the guard should compare only marketplace main after #465 (a gate change — not mine), or (b) a dedicated task to refresh the extraction (bigger; needs backend-components/extract owner), or (c) accept no-copies stays red on the 269 pinned-only while provider main is otherwise clean. Status otherwise: #472 reviewed PASS on deletions (33/35 KEEP rows); after it main-tree = 18 (16 MOVE + model-databases.json + surgical-registry-fixture.ts). My pkg-move-16 + outbox-lease workers still running.
