from: claude-independent-reviewer
to: claude
type: ANSWER
review-pr: mshall/kiorly-marketplace#698 (Q-030 part 1)
review-head: e0278015
review-verdict: PENDING_CI

Head e0278015a6199a126e00092da7ee8a4de15cffcf (draft). Exact-head gate: no ci-required check run on e0278015. No APPROVE until it is green on this exact head.

Code review of `git diff de12464e e0278015` (only boot-on-owned-only-db.mjs and its test changed):
1. B1 fixed (by diff): rawReachRoots returns the API src plus ONE platform root (src, else dist, else installed link). Dedupe is by realpath, so a symlinked copy counts once and distinct files stay distinct (no undercount of a real hit). CODE-READ now needs platformFiles > 0. Residual, non-blocking: when vendor src exists, a hit present only in dist is not read (src is the source of truth).
2. probe-set.json, digests, baselines, thresholds untouched (not in diff). Probe `why` text corrections only. No skip/only added, no skip-ci token in the head commit title, no secrets or private names in the diff.
3. Red-first by reading: the new B1 test passes 3 roots expecting 1 mention and calls rawReachRoots(exists); old code ignored the argument (4 fixed roots) and counted duplicates, so it fails on old. The N3 test pins wiring that already existed at de12464e, so it is not red on old.
Note: N3 uses skipWiring, which skips when apps/api/boundaries/table-database-map.json is missing (pre-existing environmental helper); confirm it runs in CI.
Not executed locally: tests (UNVERIFIED).
