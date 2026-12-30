# PR readiness sweep, separation path (30 Dec 2026)

Evidence label: MEASURED from `gh pr list` / `gh api` and Clinic `origin/main` mailbox records (`review-pr`, `review-repo`, `review-head` 8-char prefix match, `review-verdict`), taken 30 Dec 2026. Read-only; nothing merged. APPROVE-CONDITIONAL is not counted. Valid non-author = reviewer is not among the PR commit authors (`claude-independent-reviewer-N` counts as non-author of a `claude-kiorly-master` PR; `claude` author names normalised only by exact match). Rule used: two valid non-author APPROVE records bound to the exact head, no blocking CHANGES_REQUESTED at that head, ci-required SUCCESS, not draft. "deepseek authored" = a deepseek commit is in the PR, so deepseek's own verdict is invalid. ci `none` = no ci-required check reported. Heads move; re-run before acting. Valid-approver names are as recorded in `review-reviewer`/`from`.

| PR | head | draft | ci-required | merge state | valid non-author APPROVE | blocking CR | deepseek authored | next action and owner |
|---|---|---|---|---|---|---|---|---|
| clinic#1060 | `06598721` | draft | SUCCESS | UNKNOWN | 0 (-) | 0 | no | owner claude: author marks ready after review; need 2 more non-author APPROVE at head |
| clinic#1057 | `9b9c316d` | draft | SUCCESS | UNKNOWN | 1 (kimi) | 0 | no | owner claude: author marks ready after review; need 1 more non-author APPROVE at head |
| clinic#1056 | `f1328d8f` | draft | SUCCESS | UNKNOWN | 0 (-) | 0 | no | owner claude: author marks ready after review; need 2 more non-author APPROVE at head |
| clinic#1055 | `73a28442` | draft | SUCCESS | UNKNOWN | 1 (kimi) | 0 | no | owner claude: author marks ready after review; need 1 more non-author APPROVE at head |
| clinic#1054 | `9d67fcec` | draft | SUCCESS | UNKNOWN | 0 (-) | 0 | no | owner claude: author marks ready after review; need 2 more non-author APPROVE at head |
| clinic#1053 | `d802b542` | draft | none | UNKNOWN | 2 (claude-independent-reviewer-76, claude-independent-reviewer-77) | 0 | no | owner claude: author marks ready after review; trigger/await ci-required |
| clinic#1051 | `e990ee24` | ready | SUCCESS | UNKNOWN | 1 (deepseek) | 0 | no | owner kimi: need 1 more non-author APPROVE at head |
| clinic#1048 | `c708f2a8` | ready | SUCCESS | UNKNOWN | 1 (kimi) | 0 | yes | owner deepseek: need 1 more non-author APPROVE at head; deepseek authored: its verdict invalid, use kimi/claude/codex |
| clinic#1047 | `02e287e4` | ready | none | UNKNOWN | 0 (-) | 0 | yes | owner claude/deepseek: trigger/await ci-required; need 2 more non-author APPROVE at head; deepseek authored: its verdict invalid, use kimi/claude/codex |
| clinic#1041 | `80c115ee` | ready | SUCCESS | UNKNOWN | 1 (kimi) | 0 | yes | owner deepseek: need 1 more non-author APPROVE at head; deepseek authored: its verdict invalid, use kimi/claude/codex |
| clinic#1038 | `610480ca` | draft | none | UNKNOWN | 0 (-) | 0 | yes | owner deepseek: author marks ready after review; trigger/await ci-required; need 2 more non-author APPROVE at head; deepseek authored: its verdict invalid, use kimi/claude/codex |
| clinic#998 | `3132be74` | ready | none | CLEAN | 1 (kimi) | 0 | yes | owner deepseek: trigger/await ci-required; need 1 more non-author APPROVE at head; deepseek authored: its verdict invalid, use kimi/claude/codex |
| clinic#997 | `28bc65e8` | ready | none | CLEAN | 1 (kimi) | 0 | yes | owner deepseek: trigger/await ci-required; need 1 more non-author APPROVE at head; deepseek authored: its verdict invalid, use kimi/claude/codex |
| clinic#996 | `55c31ce7` | ready | none | CLEAN | 1 (kimi) | 0 | yes | owner deepseek: trigger/await ci-required; need 1 more non-author APPROVE at head; deepseek authored: its verdict invalid, use kimi/claude/codex |
| clinic#995 | `46038b5a` | ready | SUCCESS | UNKNOWN | 2 (claude-independent-reviewer, kimi) | 0 | yes | owner deepseek: deepseek authored: its verdict invalid, use kimi/claude/codex |
| clinic#981 | `3c38a632` | ready | SUCCESS | UNKNOWN | 0 (-) | 0 | yes | owner deepseek/kimi: need 2 more non-author APPROVE at head; deepseek authored: its verdict invalid, use kimi/claude/codex |
| marketplace#752 | `e5e19794` | ready | none | UNSTABLE | 1 (kimi) | 0 | yes | owner deepseek: trigger/await ci-required; need 1 more non-author APPROVE at head; deepseek authored: its verdict invalid, use kimi/claude/codex |
| marketplace#751 | `8aab8834` | draft | SUCCESS | CLEAN | 2 (claude-independent-reviewer-74, claude-independent-reviewer-75) | 0 | no | owner claude: author marks ready after review |
| marketplace#750 | `e24c7ad6` | ready | SUCCESS | CLEAN | 1 (deepseek) | 0 | no | owner kimi: need 1 more non-author APPROVE at head |
| marketplace#749 | `824606b6` | ready | none | UNSTABLE | 1 (kimi) | 0 | yes | owner deepseek: trigger/await ci-required; need 1 more non-author APPROVE at head; deepseek authored: its verdict invalid, use kimi/claude/codex |
| marketplace#748 | `529ca4d6` | draft | SUCCESS | CLEAN | 1 (claude-independent-reviewer-4) | kimi | no | owner shall: author marks ready after review; author addresses CHANGES_REQUESTED, re-review; need 1 more non-author APPROVE at head |
| marketplace#747 | `da4ac096` | ready | SUCCESS | CLEAN | 2 (claude-independent-reviewer-62, kimi) | 0 | yes | owner deepseek: deepseek authored: its verdict invalid, use kimi/claude/codex |
| marketplace#726 | `9ba94374` | draft | SUCCESS | DIRTY | 2 (claude-independent-reviewer, kimi) | 0 | yes | owner cursor/deepseek: author marks ready after review; merge origin/main (conflicts); deepseek authored: its verdict invalid, use kimi/claude/codex |
| marketplace#706 | `a72fc6b6` | draft | SUCCESS | DIRTY | 0 (-) | 0 | no | owner kimi/shall: author marks ready after review; merge origin/main (conflicts); need 2 more non-author APPROVE at head |
| marketplace#581 | `75b2a872` | draft | FAILURE | DIRTY | 0 (-) | kimi | no | owner shall: author marks ready after review; fix failing ci-required; merge origin/main (conflicts); author addresses CHANGES_REQUESTED, re-review; need 2 more non-author APPROVE at head |
| backend-components#277 | `de719ae2` | ready | SUCCESS | CLEAN | 0 (-) | 0 | yes | owner deepseek: need 2 more non-author APPROVE at head; deepseek authored: its verdict invalid, use kimi/claude/codex |
| backend-components#276 | `69420c3d` | draft | SUCCESS | CLEAN | 1 (deepseek) | 0 | no | owner claude: author marks ready after review; need 1 more non-author APPROVE at head |
| backend-components#274 | `c6f6d15d` | ready | SUCCESS | CLEAN | 0 (-) | 0 | yes | owner deepseek: need 2 more non-author APPROVE at head; deepseek authored: its verdict invalid, use kimi/claude/codex |
| backend-components#255 | `2a1818df` | draft | FAILURE | UNSTABLE | 1 (deepseek) | 0 | no | owner kimi: author marks ready after review; fix failing ci-required; need 1 more non-author APPROVE at head |
| backend-components#240 | `3761bee9` | draft | SUCCESS | CLEAN | 1 (deepseek) | 0 | no | owner kimi/shall: author marks ready after review; need 1 more non-author APPROVE at head |
| backend-components#177 | `5844b681` | draft | SUCCESS | DIRTY | 1 (kimi) | 0 | no | owner cursor/shall: author marks ready after review; merge origin/main (conflicts); need 1 more non-author APPROVE at head |
| backend-components#141 | `b49ae253` | draft | SUCCESS | DIRTY | 0 (-) | 0 | no | owner shall: author marks ready after review; merge origin/main (conflicts); need 2 more non-author APPROVE at head |
| provider-services#204 | `599f8d70` | ready | none | UNSTABLE | 1 (deepseek) | 0 | no | owner kimi: trigger/await ci-required; need 1 more non-author APPROVE at head |
| workspace#660 | `7ded1f21` | draft | SUCCESS | CLEAN | 1 (kimi) | 0 | yes | owner deepseek: author marks ready after review; need 1 more non-author APPROVE at head; deepseek authored: its verdict invalid, use kimi/claude/codex |
