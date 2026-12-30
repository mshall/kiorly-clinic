# Safe merge wrapper and main-push guard (W604, V22.1 item 13)

Scope: the broker's merge path for Clinic PRs. Extends existing mechanisms only: `scripts/ci/exact-head-gate.mjs`, `.githooks/pre-push`, the mailbox. No service, no paid feature, no organization feature.

## Why (two incidents)
- W582: the exact-head gate was called from the wrong repo and piped into `tail`, which hid a `MODULE_NOT_FOUND` exit status.
- W599: `git push origin HEAD:main` from a PR branch carrying unreviewed guard code, then reverted.

## Merging a PR (broker only)
```
scripts/ci/safe-merge.sh <pr> --verified-sha <40-hex head you verified> --subject "<exact squash title>" --agent <your agent id> [--risk 1-4]
```
The script refuses (exit 1, nothing merged) unless all hold:
1. The gate is found next to the script, never from the current directory, and runs with `set -euo pipefail`; the gate output is captured, never piped, its exit status is checked explicitly, and it must print `exact-head-gate OK` naming the verified sha. A silent exit 0 counts as failure.
2. PR is open, not a draft, base `main`, and its head equals `--verified-sha` (re-checked right before the merge; the merge itself uses `--match-head-commit`).
3. The PR branch does not belong to `--agent` (branch convention `<agent>/<task>` or `<family>/<agent>-<task>`; the GitHub account is shared, so the branch is the author identity). Separately, review records by the PR author never count: author identities come from the branch name, the PR commits (author, committer, `Co-authored-by`) and `from` of REQUEST mailbox files on `origin/main` whose author request names the PR. An author request is the **union** of (a) a clean `review-pr` number list and (b) every `PR <n>` / `PRs <n>` in the subject after replacing each matched balanced parenthesised group with a non-word placeholder (nested pairs included; a stray `(` stays), including the chain forms `PRs <n> and <m>`, `PRs <n>, <m>, and <k>`, `PRs <n>/<m>` and `PRs #<n> and #<m>`. A `d,ddd` token contributes both the joined number and each comma-separated part (so `PR 269,270` names 269, 270 and 269270). A subject reference is qualified to a repo only when the repo word is separated from `PR`/`PRs` by **whitespace alone** (`Clinic PR 945`, `bc PR 211`, `Marketplace PR 685`); punctuation or a removed parenthetical breaks the qualification (`Export results to the lab, PR 269` and `Review dental (new) PR 269` are unqualified). A bare lowercase English word that is also an alias (`account`, `hub`, `lab`) does not qualify (`Review patient account PR 269`, `Review the pay hub PR 269`, `Deflake lab PR 269` keep the requester); a single-word alias qualifies when capitalised (`Clinic`, `Marketplace`, `Hub`), the short forms `bc`/`mp` qualify, and hyphenated repo names (`backend-components`, `ui-components`) always qualify. Any remaining ambiguity keeps the requester (RULING `20261230T0624Z` item 3). A subject mention that **names the merging repo** — including a lowercase word or a `kiorly-*` name that does not qualify for exclusion — keeps the requester even when a clean `review-repo` names another repo (fail closed; IR B1 `0644Z`). A `review-pr:` that is empty or only quotes/whitespace is treated as absent (so the parenthesised-only fallback can run). A qualified reference names that repo only; an unqualified one names the PR unless a clean `review-repo` names another known repo (a clean `review-repo` naming the merging repo is never overridden). When `review-pr` is absent/empty **and** the subject has no PR reference outside parentheses, the parenthesised references are read too (so `Review the fix (PR 269)` names the requester; the measured `0410Z` note still names 270 only because 270 is outside its parentheses). Ambiguous values — parenthesised labels holding digits or a known repo, `#` not followed by a digit, the `1,028` form, ranges, `Q-749`, a `/` repo token other than a URL or `mshall/<repo>`/`kiorex/<repo>` — keep the requester as an author (fail closed); an ambiguous `review-pr` keeps the requester only for a PR the value or subject names (ruling `20261230T0521Z`; implementation `scripts/ci/safe-merge-lib.mjs` `authorIdsFromMailbox`). Another worker of the same family (`claude-w616` against author `claude-w604`) is allowed; a bare family name (`claude`) is not.
4. A code PR (any changed path, new or previous name of a rename, outside `_docs/**` and `*.md`) never takes a squash title with a skip token. Docs-only PRs may.
5. Risk is known: a `risk-N` label or `--risk N` (the higher wins; the author cannot downgrade; neither given means refusal).
6. Review records on `origin/main` (fetched by the script, never the PR branch) bound to the exact head: risk 1-2 need one APPROVE, risk 3-4 need two APPROVE records from two different `review-reviewer` names (several sessions of one reviewer count once). The reviewer must not be the invoking agent. The latest record per reviewer decides, so a later `CHANGES_REQUESTED` blocks. An approval for an older head is void.

## Review record format (mailbox ANSWER file, merged to `origin/main` by the reviewer)
Front matter keys, one per line, in the usual `_docs/agent-mailbox/<stamp>-<from>-to-<to>-ANSWER-<subject>.md`:
```
type: ANSWER
review-repo: mshall/kiorly-clinic
review-pr: <number>
review-head: <full 40-hex head sha reviewed>
review-verdict: APPROVE | CHANGES_REQUESTED | REJECT
review-reviewer: <deepseek | kimi | claude-... >
review-session: <id of the reviewer session; aliases of one session use the same id>
```
Body: findings, tests the reviewer ran independently, evidence links (V22 review record). A new push invalidates the record: the reviewer writes a new one for the new head.

## Direct pushes to main (`.githooks/pre-push`, logic in `scripts/ci/main-push-guard.sh`)
The hook delegates to the guard script and refuses the push if the script is missing. The guard lives under `scripts/ci` because CI checks out only that folder.
- Refused: any commit in the push range that touches a code path (anything outside `_docs/**` and `*.md`), whatever branch the push comes from, including `HEAD:main` from a PR branch. Paths are checked per commit, so a code commit that is later reverted still counts.
- Refused: deleting `main`; a push whose remote `main` sha is not known locally (fetch first).
- Allowed: docs-only pushes (mailbox, handoff) to main, from `main` or from a worktree branch via `HEAD:main`, because shared main checkouts must not be edited. This is the one deliberate softening of "never push to main from another branch".
- The wrapper merges server-side (`gh pr merge`), so it never passes through this hook and needs no exemption.
- Everything else in the hook is unchanged (no local CI by default, `FORCE_LOCAL_CI_TEST`, `SKIP_CI_TEST`).

## Skip-CI token on a code PR (W658, 27 Dec incident)
A skip-CI token in a commit message (the bracketed phrase GitHub reads, or a `skip-checks: true` trailer; list in `scripts/ci/exact-head-gate.mjs`) suppresses every Actions run on that push, so `ci-required` never exists on the head and the fix costs a new head and voids the reviews bound to the old one. Code PRs never carry it; only docs-only commits (`_docs/**`, `*.md`) may.
- `exact-head-gate.mjs` now says it plainly: when the head commit carries the token and has no `ci-required` run it reports that the token suppressed CI and names the remedy (push a new head without the token, wait for `ci-required` on it, re-record the reviews). A token in an earlier commit also fails the gate with the same remedy. It still fails closed; nothing is relaxed.
- Local check: `.githooks/commit-msg` calls `scripts/ci/no-skip-token-on-code.sh`, which refuses the token when the commit touches any non-docs path (staged paths; an amend also counts the amended commit's paths). `scripts/ci/no-skip-token-on-code.sh --commit <rev>` inspects an existing commit. The hook reads the raw message file and does NOT drop `#` lines: git strips them only when it opens an editor, so with `-m` or `-F` a token on a `#` line is stored in the commit and would skip CI (W719). A false refusal costs a reworded message; a miss costs a head. A `git commit -v` diff that itself contains a token spelling is refused too: use `-m`/`-F` or describe the token in words. It works wherever `core.hooksPath` is `.githooks`; a dispatcher that only runs `pre-push` will not call it. Like the pre-push guard it is bypassed by `--no-verify`, so the gate above is the backstop.
- Write your own commit messages and PR bodies by describing the token in words, never with the literal characters.
- Tests: `node --test scripts/ci/no-skip-token-on-code.test.mjs scripts/ci/exact-head-gate.test.mjs`.

## Making the guard active in every worktree (W636, `scripts/ci/ensure-hooks.sh`)
Root cause of W599 and W626 (MEASURED on this machine, 26 Dec 2026): `core.hooksPath` was set, but in the ONE config shared by all worktrees (`<repo>/.git/config`) it pointed to a Cursor dispatcher (`~/.cursor/agent-hooks/<id>`) whose saved original path is the ABSOLUTE path of the shared main checkout's `.githooks`. That checkout is never edited, so it lagged origin/main and had no guard; all 47 worktrees ran the old hook and `git push origin HEAD:main` of code went through. A relative `core.hooksPath=.githooks` is resolved against each worktree's own top, so each worktree runs its own committed hook.
- One-time, from any checkout or worktree: `bash scripts/ci/ensure-hooks.sh` (writes the shared local git config, repairs per-worktree overrides, prints what it changed and how to restore). It is local config, not versioned, never pushed; new worktrees need nothing. `scripts/install-git-hooks.sh` now calls it.
- Check, changes nothing: `bash scripts/ci/ensure-hooks.sh --check` (exit 1 names every worktree whose effective hooksPath is not `.githooks`). Run it at task start and after Cursor updates (a tool that re-points `core.hooksPath` brings the failure back; the check detects it). No-op outside git, with `CI=true` or `ENSURE_HOOKS_SKIP=1`, so it is safe in `prepare`/Docker.
- Worktrees on a commit older than the guard have no `.githooks/pre-push`: rebase them on origin/main (`--check` prints a NOTE).
- Tests: `node --test scripts/ci/ensure-hooks.test.mjs` (local bare remote; reproduces the unguarded push, then proves the fix blocks it in old and new worktrees). `--no-verify` still bypasses, as above.

## Honest limits
- Client-side hooks can be bypassed (`git push --no-verify`, a different `core.hooksPath`, another clone). The test `hook: --no-verify bypasses...` documents it. The hook is a seat belt for honest mistakes, not access control.
- The shared checkout's `core.hooksPath` may point to a dispatcher that runs this repo's `.githooks/pre-push`; a clean clone must run `git config core.hooksPath .githooks` to enable it.
- There is no organization, so no native required-reviewer rule and no way to stop someone running `gh pr merge` directly. The wrapper only protects agents that use it. Reviews are mailbox records on the trusted base, not GitHub approvals (one shared account).
- The script cannot prove reviewer independence or that a risk 4 reviewer is qualified; it counts distinct reviewer names and checks the exact head. Risk 4 negative-path and recovery checks stay a human/coordinator judgement.
- Author detection is heuristic (branch name, commit names, and REQUEST mailbox files on `origin/main`: the union of a clean `review-pr` list and subject PR references after replacing matched balanced parentheses with a placeholder, with punctuation-safe repo qualifiers, chain forms, `d,ddd` double readings and ambiguous decorations keeping the requester): an author with an unusual branch, commit identity and no REQUEST is not detected, and a reviewer who also sent a REQUEST naming the PR is excluded (fails closed). Every REQUEST file on the trusted base is read; `authorIdsFromMailbox` decides.
- Tests: `node --test scripts/ci/safe-merge.test.mjs` (real scripts against fixtures, fake `gh` on PATH, real `git push` through the real hook). Run in CI by the existing `node --test "scripts/ci/*.test.mjs"` step.
