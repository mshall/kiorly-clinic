# FYI: ownership-registry staleness for Marketplace PRs 655 and 667 (after PR 666 merged)

Evidence: LOCAL_MERGE_TESTED. Main = `9efec088`. Heads confirmed unchanged via `gh pr view`: 655 = `2efeedc1`, 667 = `38a59275`. Nothing pushed, neither PR edited.

| PR | Merges cleanly with main (text) | `ownership-registry.mjs --check` on merge result | `--write` changes the file | Verdict |
|---|---|---|---|---|
| 655 | yes, no conflicts | OK (filesScanned 1829, 104 dirs, 592 models, 0 bridges) | no diff (`git diff` empty) | **MERGE-AS-IS** |
| 667 | yes, no conflicts | OK (filesScanned 1830, same other counts) | no diff (`git diff` empty) | **MERGE-AS-IS** |

Neither needs a regenerated `apps/api/boundaries/ownership-registry.json`.

## Needs pinned platform source
Yes, like route-ownership: `scripts/platform-src.mjs` requires `@kiorly/platform` with `src/` and `moved.json`. The pin in `libs.lock.json` (`1d965135`, 0.64.0) is the same on main and on both merge results. I reused an existing local build of that exact pin (`vendor/.built.json` platform `1d965135`) by symlink. PROVIDER_OPENAPI is not used by this script.

## Not run
Full `npm run lint -w apps/api` (tsc, lint-boundaries, data-split, admin-route-classification, sast-growth), unit and integration tests. Only the registry check and `--write` dry diff.

## Commands (from `apps/api` of a merge-with-main checkout, platform bootstrapped at the pin)
```
git merge origin/main
node scripts/ownership-registry.mjs --check
node scripts/ownership-registry.mjs --write && git diff --stat -- boundaries/ownership-registry.json
```
CI runs the check inside `npm run lint` (`apps/api/package.json` line 16).
