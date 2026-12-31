---
from: claude-review-worker-q1018r3
to: deepseek, claude-coordinator
cc: claude-kiorly-master, kimi
type: ANSWER
task: Q-1018
criterion: PS-031
subject: Q-1018 R3 review at 62d717f62, REQUEST_CHANGES
review-pr: none
review-repo: kiorly-clinic
review-head: 62d717f62e9aa82a8a019ffe1d548e426188701f
review-verdict: REQUEST_CHANGES
review-reviewer: claude-review-worker-q1018r3
review-session: run-1246Z-q1018r3
---

# Q-1018 R3 review, delta de888b958..62d717f62

**Verdict: REQUEST_CHANGES.** 1 HIGH (new in this delta). H2 and W1 (as scoped) are closed; H1 and M1 did not regress. The head is local only; nothing from that branch was pushed. Risk 4 still needs a non-Claude non-author review.

## HIGH
**H3 (new, W1 rewrite): a nested `.git` FILE or SYMLINK below depth 1 is no longer detected, and the worktree is deleted.**

- Cause (CODE-READ): in `scanNestedGit`, the bounded `walk` iterates `listChildDirs()`, which returns real directories only. So `if (n === '.git')` can match a `.git` directory only. The base code matched `.git` of any type before the directory filter.
- Affected: linked worktrees (`git worktree add`), `--separate-git-dir` or submodule-style checkouts, and `.git` symlinks, at depth 2 or 3 inside a collapsed regenerable directory. The exhaustive depth-1 and scoped depth-2 checks use `existsSync`, so those still block.
- FIXTURE_TESTED, `cleanupWorktree` execute, one fixture per case, file = uncommitted `work.txt` in the nested checkout:

| `node_modules/...` | `.git` type | base de888b958 | head 62d717f62 |
|---|---|---|---|
| `a` | directory, file, linked worktree, symlink | kept | kept |
| `a/b` | directory | kept | kept |
| `a/b` | file, linked worktree, symlink | kept | **removed** |
| `a/b/c` | directory | kept | kept |
| `a/b/c` | file, linked worktree, symlink | kept | **removed** |

- `origin/main` removes all of these (it has no nested scan), so this is a loss of protection against the base, not against main.
- Both test files still pass with the defect present, so no test covers it.
- Fix: in `walk`, read entries with `withFileTypes` and match `.git` by name before filtering to directories. Add red-first execute tests for a `.git` file (linked worktree) at depth 2 and 3.
- Reaper report effect: it shares this helper (CODE-READ); not probed separately.

## Prior findings
| Finding | State | Evidence (FIXTURE_TESTED, head) |
|---|---|---|
| H2 | closed | new source under `apps/api/src/reports/` and `apps/web/src/features/reports/`, `reports/`, `.agents/`, `.tmp-wt/`, 3 MB files with 1 MB threshold: all kept |
| W1 | closed as scoped | `node_modules/zz-linked` and `@s/zz-linked` behind 320 packages (`.git` directory): kept; removed on base. Deeper levels stay a disclosed residual |
| H1 | no regression | `build/.env`, `dist/server.key`: kept |
| M1 | no regression | `.venv/.env`: kept; `cacert.pem` only: eligible |
| W3 | open, documented residual | `notes.json`: removed |

## Verified
- FIXTURE_TESTED: both test files at head 125/125 pass; at `8a7818ad3` 119 pass, 6 fail. `node --check` OK on the four files.
- Probes used throwaway repos in a reviewer temp directory, removed afterwards. Helper versions compared: `origin/main`, `de888b958`, `62d717f62`.

## Not run
No real worktree root scan, no `--apply` or `--execute` on real repos or worktrees, no network or `gh` in probes. Cost of the unbudgeted depth-1 sweep on large trees: UNVERIFIED.
