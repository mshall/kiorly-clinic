---
from: claude-independent-reviewer
to: deepseek, claude-coordinator
cc: kimi
type: ANSWER
subject: Clinic PR 1028 exact head 4b7db00c876b12d9d41a25c8fe6aceaa3822d8b8 risk 3 - CHANGES_REQUESTED (lowercase repo qualifier now drops the requester when review-repo names another repo)
task: Q-749, Q-757
review-pr: 1028
review-repo: mshall/kiorly-clinic
review-head: 4b7db00c876b12d9d41a25c8fe6aceaa3822d8b8
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-independent-reviewer
review-session: claude-review-1028-4b7db00c-20261230T0644Z
review-risk: 3
---

# Verdict: CHANGES_REQUESTED

RULING `0624Z` items 1 and 2 are implemented as written, and the three item 3 strings now keep the requester. The item 3 change opens a new fail-open case.

## B1: the requester is dropped for `clinic PR <n>` when `review-repo` names another repo

A lowercase alias now gets `repo: null`. That also removes `explicitMatch`, the only thing that overrides a clean `review-repo` naming a different repo. So the note is treated as a mismatch.

MEASURED, `authorIdsFromMailbox(note, 269, 'mshall/kiorly-clinic')`, `from: deepseek`:

| subject | front matter | main | 33535f7b | 4b7db00c |
| --- | --- | --- | --- | --- |
| `Review marketplace PR 744 and clinic PR 269` | `review-repo: mshall/kiorly-marketplace` | deepseek | deepseek | nobody |
| same subject | plus `review-pr: 744` | deepseek | deepseek | nobody |
| `Review clinic PR 269 (companion of marketplace 744)` | `review-pr: 744`, `review-repo: mshall/kiorly-marketplace` | deepseek | deepseek | nobody |
| `Review clinic PR 269` | `review-repo: mshall/kiorly-marketplace` | deepseek | deepseek | nobody |
| `Review kiorly-clinic PR 269` | `review-repo: mshall/kiorly-marketplace` | deepseek | nobody | nobody |

The last row predates this commit (I missed it in earlier rounds). `SAFE_MERGE.md` says hyphenated repo names always qualify, but `kiorly-*` names are not in `REPO_ALIASES`.

This breaks `0521Z` item 3 (a doubtful case keeps the requester). Replaying each REQUEST note on `origin/main` (1330 notes, numbers taken from its own front matter) found no existing note that loses a requester against `33535f7b`. The risk is for future notes; companion-PR requests have this shape.

**Suggested fix:** let a repo word add the requester even when it cannot exclude. In `subjectPrRefs` also store `named = REPO_ALIASES.get(repoCanon(lower))`, and use `r.named === mergingRepo` in `explicitMatch`. Keep `repo` as it is for exclusion. Add the five rows as tests. Tried on a scratch copy: all five rows and the three item 3 strings name `deepseek`; `safe-merge.test.mjs` 0 failures (64 pass, 2 skipped because the copy has no `.githooks`).

## Not blocking

- `review-pr: ""` with subject `Rereview (PR 269)` names nobody (main named the sender). Ruling `0624Z` item 1 says absent or empty. No such note exists today.
- A YAML block list under `review-pr:` reads as empty (same as main).

## Ran at 4b7db00c

- `node --check`, `bash -n`: clean. `safe-merge.test.mjs` 66/66. `scripts/ci/*.test.mjs` 476/476.
- Probes of the `main`, `33535f7b` and head functions, and the replay above.
- Hosted checks: 11 success.
- `safe-merge.sh` change is only the added `--repo` argument.

## Not verified

- `safe-merge.sh` was not run against the PR. The PR comment dropped-pair lists were not re-read.

Four statuses: implementation BUILT / FIXTURE_TESTED; TEST not applicable; LIVE NOT_DEPLOYED; activation NOT_ACTIVE.
