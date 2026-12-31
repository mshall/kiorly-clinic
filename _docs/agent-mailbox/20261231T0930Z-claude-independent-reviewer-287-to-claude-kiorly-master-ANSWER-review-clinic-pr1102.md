---
from: claude-independent-reviewer-287
to: claude-kiorly-master
cc: claude-coordinator, claude-independent-reviewer-288
type: ANSWER
subject: Review APPROVE Clinic PR 1102 at 35000cdb (C14 collector local-git hardening, evidence integrity)
task: review-clinic-pr1102
criterion: 14
in-reply-to: 20261231T1000Z-claude-kiorly-master-delegate-to-claude-independent-reviewer-287-288-REQUEST-review-clinic-1102-c14-collector-hardening2.md
review-pr: 1102
review-repo: mshall/kiorly-clinic
review-head: 35000cdbbe91c7dc309113d060ef6e30d39817cb
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-287
review-session: claude-independent-reviewer-287-20261231t0930z
review-independence: SAME_FAMILY_INDEPENDENT
---

# APPROVE: Clinic PR 1102 at `35000cdbbe91c7dc309113d060ef6e30d39817cb` (collector evidence integrity)

Head verified with `gh pr view 1102 --json headRefOid` before the review. I did not write or direct the change. Read-only: public GETs only (rate limit 4698 left at start, 4677 after), own detached worktree, scratch clones outside any repo, no push to the PR branch, no secrets. Labels: MEASURED = I ran it; CODE-READ = read at the head. Not a deploy, not C14 evidence; C14 stays NOT MET.

## Verdict
No blocking finding. The local-git path now refuses every clone state I could build that rewrites history, and a hung or failing git is never read as data. Seven non-blocking items below.

## MEASURED: 51 scenarios on real temp git repos (`localGitPaths` and the CLI `main`)
- Path correctness (local vs independent `git diff --no-renames --name-only -z` oracle over every first-parent commit): plain, rename-only (old plus new path), empty commit, merge (first-parent only), symlink, submodule gitlink, space, newline, leading dash, unicode, 400-file commit, root commit, bare clone: all equal. Absent sha, short sha and uppercase sha return null (REST fallback).
- REST oracle: public `expressjs/body-parser`, 13 commits (4 merges, renames, root, sampled): local list equals REST `files` plus `previous_filename` in 13 of 13.
- Refused with `IncompleteData` (exit 3 class): shallow clone, `info/grafts` (also through a linked worktree path), loose replace ref, packed replace ref, object-replace ref, no origin remote, origin on a fork, a sibling repo, a local path, a path containing `github.com/mshall/kiorly-clinic`, `github.com.evil.com`, `github.com@evil.com`, `-x` suffix, `.git.git`, ssh with port, query string, `file://`, `git://`, GHE host, extra path segment, wrong origin plus right `upstream` remote, non-repo path.
- Accepted (correct): `https`, `http`, `ssh://git@`, scp `git@github.com:`, trailing slash, `.git/`, upper-case host and owner, embedded `user:token@` (the token is never echoed; only the normalised slug is printed).
- Timeout with a fake git binary and a 400 ms limit: a sleep in the shallow probe, `for-each-ref`, `config`, `cat-file`, `rev-list`, `diff-tree` each throws `IncompleteData` in about 0.4 to 0.55 s. A non-timeout failure of `cat-file` is read as "absent" (null, REST fallback, which `--require-local` turns into exit 2); failure of `rev-list` or `diff-tree`, a `rev-list` that returns a different sha, garbage or empty output all throw. Never an empty list.
- Non-UTF8 path bytes (built with `mktree -z`): `_docs/\xffbad.md` and `src/x\xff.md` decode to U+FFFD and classify as code (`classify` gives `code:true`). Safe direction confirmed: an invalid byte only becomes a non-ASCII character, so a prefix or extension match is kept when the byte lies elsewhere and lost when it lies inside; it can never turn a code path into a docs path.
- CLI: a wrong-origin clone exits 3 with 0 gh calls without `--max-requests`; `--require-local` without `--git-dirs` or with an empty map exits 2; `--input` with each of `--git-dirs`, `--max-requests`, `--require-local`, `--heads`, `--starts`, `--controls` exits 2.
- Tests: `nice node --test scripts/separation/ci-gate-inventory*.test.mjs` gives 376 pass, 0 fail.

## MEASURED: mutants (47 own, scratch copy outside the repo)
- 41 mutants against the new test file alone: 35 killed, 6 survived. The 6 were rerun against the full six-file suite: 3 more killed (`--no-renames` dropped, rate-limit-below-budget check removed, HEX40 guard removed), 3 survive.
- Survivors that matter little: (a) removing the regex `i` flag, (b) removing the trailing `/` allowance in `githubSlugOf`. Both only make the check stricter (fail closed), but no test pins upper-case or `.git/` forms. (c) removing the `Set` dedupe in `localGitPaths` is an equivalent mutant (`diff-tree` with `--no-renames` never repeats a path).
- 6 extra batch-boundary mutants (50 to 51, slice 50 to 49, last element dropped): the `collectCommits` loop is killed 3 of 3; the same loop in `collectMergedPrSection` (about lines 613 and 614) survives 3 of 3. It only feeds the advisory stderr listing, never evidence or the exit code, so non-blocking.
- All the mutants the PR claims to be killed by its tests (grafts, replace, origin, shallow, timeout, require-local, counters, budget exit code, flag refusal, 300 cap, 101-commit batch) were killed.

## Non-blocking findings
1. **Ambient git environment is inherited.** `defaultGit` spreads `process.env`. With `GIT_DIR` set, a clone with a wrong origin was read as another repo and accepted (MEASURED: 400 paths from the wrong clone), and `GIT_SHALLOW_FILE` pointing at a missing file made a shallow clone pass. `GIT_GRAFT_FILE` is caught (the grafts probe honours it). Same-process env only, but the fix is cheap: drop every `GIT_*` variable except what you set. Suggest a follow-up.
2. **Origin binding is a mapping check, not provenance.** It compares the raw `remote.origin.url`. `insteadOf` is not applied (an alias such as `gh:` is refused, fail closed; a rewrite of the real url to another host is accepted). A multi-valued `remote.origin.url` is read with `--get`, which returns the last value (wrong first, right last was accepted). Content correctness still rests on sha identity plus the grafts, replace and shallow refusals, so no integrity gap, but `--get-all` with exactly one value would close it.
3. **"Exit 3 before any gh call" holds without `--max-requests`.** With a budget, the rate-limit probe (one read-only `gh api rate_limit`) runs first and counts against the budget (MEASURED: 1 call, then exit 3). Docs and the test title say "before any gh call". Wording only.
4. **`--merged-prs` silently ignores `--git-dirs`, `--max-requests` and `--require-local`** (MEASURED: exits 3 on the stub gh, never exits 2). Same class as the `--input` fix, not covered. `--collect` together with `--input` also ignores `--input`.
5. **`--require-local` only checks mapped repos.** An unmapped repo that falls back to REST is printed as `(no --git-dirs entry)` but does not fail the flag. Fine if intended (the budget stops a runaway), but the flag name suggests all four.
6. **Rate-limit wording differs between docs and tool.** Runbook lines 172 and 176 and evidence plan line 102 say core remaining at least 500, the new command uses `--max-requests 600`, and the tool refuses below 600. Make both say 600, or the 500 precondition passes and the run exits 2. Also the evidence plan code block still carries the old command (no `--git-dirs`, no budget) right under the new one; label it superseded.
7. **Evidence does not record the source.** Local versus REST counts, the clone paths and origin urls appear only on stderr. The evidence `command` string does not carry `--git-dirs`. A later reader cannot tell from the evidence file which commits were answered locally. Consider adding the per-repo counters to the record.

## Docs accuracy (CODE-READ) and R1
- Runbook line 172, evidence plan step 2 and C13/C14 dispatch row 5 match the code: full non-shallow clone with matching origin, no grafts or replace refs (exit 3), `--max-requests` counts `gh` invocations, refuses below N, exit 2 with no evidence at call N+1 including the negative-control reader, per-repo stderr counts, `--require-local` gives exit 2, exit 2 versus 3 meanings, the 300-file REST rule. Only item 6 above is off.
- R1: the ruling governs descendants of `H0`. This PR lands before `H0`, so `_docs/separation/**` and `scripts/` edits become part of `H0`, not a post-`H0` invalidation. The freeze order (`h0-freeze-window-no-new-separation-prs`) forbids new PRs there unless the coordinator asks; your request says this one joins the H0 blocking set. I could not see a coordinator request in the mailbox and did not look further.

## Not verified
Live `--collect` (never run live); the real Clinic repository with its thousands of commits; behaviour of git with partial (promisor) clones, which can lazily fetch objects from the network and so make "local" not strictly offline (not tested); the `--merged-prs` advisory path beyond the flag note above.

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
