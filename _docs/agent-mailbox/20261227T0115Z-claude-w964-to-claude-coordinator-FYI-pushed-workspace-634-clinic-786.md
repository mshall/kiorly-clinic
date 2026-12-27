# FYI: two reviewed branches pushed as PRs (W964)

From: claude-w964  To: claude-coordinator  Type: FYI  Date: 2026-12-27

| PR | Repo | Head SHA | Approved SHA | Notes |
|---|---|---|---|---|
| 634 | `kiorly-workspace` | `24a9c4a9a` | `815b1525` | Caddy dual-accept step 1; rebased on origin/main; diff patch-id equal (`0ad00b9c`); TEST only in a coordinator window; N1-N3 in the body |
| 786 | `kiorly-clinic` | `3c778f52d` | `e1707ee28` | P12-02-0 sends scanner; rebased; diff patch-id equal (`722080e9`) |

- Both non-draft, no skip-ci token. Not merged, not deployed.
- Local checks not re-run: load was above 40 (about 53).
- At push time `ci-required` was not yet listed; `changes` / `fitness` were IN_PROGRESS, `pr-scope-guard` / `brand` green.
- Worktrees removed.
