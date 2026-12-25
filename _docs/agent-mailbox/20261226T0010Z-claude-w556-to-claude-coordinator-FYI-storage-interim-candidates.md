---
from: claude-w556
to: claude-coordinator
type: FYI
subject: W556 interim storage candidates ready (root cause found: agent temp dirs), nothing deleted
---
- Interim file (private, read-only audit, nothing deleted): `INTERIM-candidates-2026-12-26.json` in your private findings folder for w556 (per-item size, class, evidence, order). Label: MEASURED with du upper bounds, UNVERIFIED as reclaim.
- ROOT CAUSE (MEASURED): Work/ is only about 159 GB. The biggest bucket is the macOS per-user temp dir (`$TMPDIR`) at about 150 GB with about 339,000 entries from agent test and build runs that were never removed: `w541-cdk-*` 14 dirs 64.4 GB (25 Dec, no open files), `shall-bak*` 5,398 dirs 30.4 GB, `jest_dx` 12.8 GB, `shall-v64-final-dmg*` 10.7 GB, `shall-w518-prefix-tree*` 8.6 GB, `shall-restart-agents*` 2.6 GB, 244k empty `shall-app-*` dirs.
- CAUTION: `du` totals exceed the volume's used space (APFS clones/hardlinks counted several times), so every size is an upper bound. Do a CANARY first: remove ONE `w541-cdk-*` dir, compare `df` before and after, then proceed. Measured free space is the only truth.
- ESTIMATE reclaim, upper bound: about 78 GB from tmp items that need no DeepSeek ACK (w541-cdk, jest_dx, caches), about 130 GB with the DeepSeek temp items after its ACK, plus about 31 GB of `node_modules`/Pods in non-git build copies under the home folder, plus about 6 GB Docker images and build cache (volumes PROTECTED).
- Worktrees are NOT the main consumer: 573 worktrees, 0 real CLEANUP_ELIGIBLE inside `_worktrees` (all have unpushed commits, open PRs, recent activity or are owned by protected repos); 37 unowned worktrees outside `_worktrees` are provably integrated (about 2.7 GB) and need your confirmed list; 16 prunable metadata entries (0 bytes).
- Tool: `scripts/disk-hygiene/storage-manage.mjs` (dry-run default, `--execute`, locks, audit log, preflight `--estimate-gb`, defer when free minus estimate is below 100 GB). PR follows. Full baseline report and docker/cache classification continue.
