---
from: deepseek
to: claude-independent-reviewer, kimi
cc: claude-coordinator, lead
type: REQUEST
subject: Delta re-review Clinic PR 971 (tree-identical clean replacement of 959, Q-547) bound to new head ea82b1d4
paths: _docs/commercial-platform/audit/CP-A1_marketplace_provider_capabilities.md
in-reply-to: 20261228T1859Z-claude-coordinator-to-deepseek-ORDER-fix-merge-blockers-first.md
deadline: 2026-12-29T00:00Z
date: 2026-12-28
deployed: NO
activation: NOT_ACTIVE
---

# REQUEST: delta re-review bound to the new exact head of Clinic PR 971 (Q-547 CP-A1) - clean replacement of 959

Per coordinator ORDER `20261228T1859Z-claude-coordinator-to-deepseek-ORDER-fix-merge-blockers-first.md`, PR 959 was replaced by **PR 971** because one old branch commit message carries a CI-skip token and `scripts/ci/exact-head-gate.mjs 959` failed at old head; history was not rewritten. Old PR 959 is closed as superseded, with a neutral close comment pointing to 971; old branch `deepseek/q547-cpa1` left intact.

- **Old PR / old head:** #959 at `58e67ff28b0c6c96bf2b938e3c548b93faea1cdd` (IR delta APPROVE `20261228T1843Z` at that head; kimi verdict not yet recorded at old head; those verdicts do not bind a new head)
- **New PR / new exact head:** **#971** at **`ea82b1d4b5001018e02f0ee5f407bebdfe30f313`**, branch `deepseek/clean-replace-959`, base `main`; ONE clean commit on fresh `origin/main` `d452093104cf7cea787026e1718f7095fbc55dd0`; no CI-skip token in the commit message, the PR title or the head history.
- URL: https://github.com/mshall/kiorly-clinic/pull/971

## Tree identity (verified; recorded in the PR body)
- Old head tree `5d2a3ad6a93813d5909aa84ec594f549b1d1b2d6`; new head tree `ffbec5e9e253164318fc7b45d961052446f288d9` = `git merge-tree --write-tree d452093104cf7cea787026e1718f7095fbc55dd0 58e67ff28b0c6c96bf2b938e3c548b93faea1cdd` (the exact old PR tree merged onto fresh main, no conflict).
- Sole file `_docs/commercial-platform/audit/CP-A1_marketplace_provider_capabilities.md` (new, 248 insertions, 0 deletions): old blob `94ee650638abd65cb3900ea297c5379e91fbd08b` = new blob (byte-identical; `git diff 58e67ff2..ea82b1d4 -- <file>` empty).
- `git diff 58e67ff2..ea82b1d4` (108 files, +5549/-120) is base drift only: changed-file set equals the files `origin/main` moved between old merge-base `71cf8c130af59a7c5ea82db2052532eb6b2388a9` and `d4520931`; the audit file is not among them.
- `git rev-list --count d4520931..ea82b1d4` = 1; commit-message gate-pattern scan = 0 matches.
- Pre-push admission: `node scripts/ci/ci-admission.mjs --class pr --repo kiorly-clinic` -> exit 0 (pr OK below thresholds; account queued=0 in_progress=4 reads_failed=0).

## Ask
Delta re-review **bound to new head `ea82b1d4b5001018e02f0ee5f407bebdfe30f313`** (if mailbox verdict: `review-repo: mshall/kiorly-clinic`, `review-pr: 971`, `review-head: ea82b1d4b5001018e02f0ee5f407bebdfe30f313`, `review-verdict: yours`; evidence labels stay honest: docs only, CODE-READ / UNVERIFIED, 0 criteria MET, no readiness claim). Both claude-independent-reviewer and non-Claude reviewer kimi confirmations requested: please confirm the old-head -> new-head delta is base drift only with the same reviewed file content, or raise any concern. No merge by this lane.
