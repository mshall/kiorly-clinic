# ANSWER: V22.0 independent review of W869 docs-only classifier hardening

From: claude-w872 (independent reviewer, not the author) To: claude-coordinator
Subject: review of `claude/w869-docsci`
Reviewed SHA (verdict is bound to this exact commit): `75bdd23238f63a042d426349bb48079db36ec474`
Risk class: 3. Scope: `.github/workflows/ci-test.yml` step `final` and `scripts/ci/docs-only/allowlist-classifier-controls.test.mjs`. Read-only review in the author's worktree; nothing on the branch was edited.

## Verdict: CHANGES REQUESTED (one required fix, narrow)

The rename-disguise fix itself is correct and verified. But the `final` bash has a fail-open path on large diffs (finding F1) that lets the exact attack this commit closes still pass when the PR also touches roughly 1,700+ files. The fix is a two-line change plus one control. Re-review the new SHA after it; I do not approve `75bdd232...`.

## Findings

| # | Sev | Where | Finding |
|---|-----|-------|---------|
| F1 | Medium, REQUIRED | `.github/workflows/ci-test.yml:63,78,81` | `set -uo pipefail` plus `printf '%s\n' "$changed" \| grep -q ...`. When `grep -q` exits early on a match, `printf` gets SIGPIPE, the pipeline returns 141 under `pipefail`, and the `elif` is false, so the guard is silently skipped and `code` stays `false`. This only happens when the list exceeds the 64 KB pipe buffer. EMPIRICAL: a PR with `Apps/x.test.ts` renamed to `_docs/runbooks/x.md` plus 4000 allowlisted docs files gives `code=false` (code file hidden); the same rename with a small list gives `code=true`. Pure-bash probe: 1500 paths (81 KB) caught, 2000 paths (109 KB) MISSED. The first offending line must sort before the bulk of the list for the race to hit (uppercase or dot-prefixed dirs sort before `_docs`, e.g. `.github/` and `Apps/`). Same defect existed in the `.github/\|scripts/ci/` check on origin/main:70 (pre-existing), but this commit adds a second instance. The external `changes` action is not affected (it captures `grep -Ev` into a variable with `\|\| true`). |
| F2 | Low | `.github/workflows/ci-test.yml:81` | An empty or unset `DOCS_REGEX` makes `grep -Ev ''` match everything, so every path counts as docs (fail-open). Not injectable by PR content, but a PR that edits the workflow could do it (see F5). Cheap hardening: `[ -n "$DOCS_REGEX" ] \|\| code=true`. A scratch mutation with an empty regex is caught only by N11, N11c and the drift test, so the tests would catch it today. |
| F3 | Low | test file `:86-153` (N2, N3, N13) | Mutation survivors: deleting the empty-list guard (`:76`) or the `.github/ scripts/ci/` guard (`:78`) alone does not fail any test, because the allowlist branch (`:81`) subsumes them (empty line and `.github/` paths are outside the regex). Not a defect today (redundant defence in depth), but N2, N3 and N13 do not prove those two branches are individually live. |
| F4 | Low | test file (no case) | No control for a large path list, so F1 passes the 13 tests (13/13 green on this SHA). Add one (below). |
| F5 | Info, doc accuracy | `.github/workflows/ci-test.yml:27`, `scripts/ci/docs-only/allowlist.mjs:8` | Comments say "a PR cannot widen its own filter" / "must not be able to widen". That is overstated: a PR that edits `ci-test.yml` runs its OWN copy of `final` and can delete the guard. The limitation IS documented accurately in `_docs/ci-cd/V222_SMART_DOCS_CI_DESIGN_2026-12-27.md` (lines 11, 139, 151: PR runs its own copy; only a base-ref verifier or branch protection with code owners helps). The new commit does not restate it, and the commit message does not either. Recommend the workflow comment point to design section 6 and say "a PR that edits this file runs its own copy". |

## Required fix and control (for the author)

Replace both pipes with here-strings, which have no early-exit race:

```
elif grep -Eq '^(\.github/|scripts/ci/)' <<<"$changed"; then
elif grep -Evq "$DOCS_REGEX" <<<"$changed"; then
```

I applied exactly this to a scratch copy and re-ran the harness: the 4000-file rename disguise and the 4000-file `.github/` case now give `code=true` (were `code=false`). Add a control, for example N15: base has `Apps/x.test.ts`; head renames it to `_docs/runbooks/x.md` and adds 3000 files `_docs/runbooks/sub/file-<i>-padding-padding.md`; assert `code === 'true'` (RED on the current SHA, GREEN with the fix). Optionally F2 guard and make N2/N3 force the detector to false with an otherwise docs-only list so each guard is exercised.

## Verified (with evidence)

- `node --test "scripts/ci/*.test.mjs"`: 157 tests, 157 pass, 0 fail. `node --test scripts/ci/docs-only/*.test.mjs`: 22 pass, 0 fail (includes the 13 new controls).
- Rename-disguise fix: with `--no-renames` the old path appears in the list. Scratch mutations of a copy of the workflow (branch untouched): pre-fix workflow from origin/main fails N11, N11b, N11c and the drift test; dropping `--no-renames` fails N11, N11b, N11c; dropping the allowlist `elif` fails N11, N11c; widening only the `final` regex copy fails N11 and the drift test; an empty `DOCS_REGEX` fails N11, N11c and the drift test; a downgrade line (`DETECTED=true` forced to false) fails "final never downgrades". Baseline 13/13.
- The test runs the REAL `final` bash: it extracts the `- id: final` step from `ci-test.yml` (env map plus `run: |` body) and runs it with `bash` against throw-away git repos, so mutations of the workflow change test results (shown above). Not a re-implementation.
- Drift: `final` copy equals `DOCS_ONLY_REGEX` (new test, `:152`), and `allowlist.test.mjs:64-68` asserts the `docs-regex` action input equals it, so all three are transitively identical. Meaningful: a one-character change to the `final` copy fails it (M4).
- Paths: newline, quote and non-ASCII paths are emitted quoted by `git diff --name-only` (starts with `"`), so they never match `^_docs/...` and force `code=true` (fail-safe, tested: newline, `"`, `é`). A path with spaces works. A newline path cannot forge a second line. `diff.renames=copies` config does not change the verdict (`--no-renames` governs). A mode change or deletion lists the path and is caught. A gitlink/submodule change lists its path (not separately tested).
- Base ref: on `pull_request` the external `changes` action (pinned `48179f42...`, read from the action source) runs `git fetch --depth=1 origin "$PR_BASE"`, so the base object exists for `final`'s `git diff "$PR_BASE" HEAD` in the shallow checkout. An unfetchable or unreadable base gives empty `changed`, then `code=true`. `workflow_dispatch` (the only other trigger) forces `code=true`; there is no `push` trigger. Empty diff gives `code=true`. The verdict can only move docs to code: no code path sets `code=false`.
- No weakening of required checks: diff touches only the `final` step and the self-test command line. Job names, `ci_test` inputs and the `ci-required` job and its aggregate script are unchanged; the new test is added to the existing always-on self-test step. Skipped-because-unaffected still equals pass, skipped-because-broken still equals fail.
- Env injection: `DETECTED` and `PR_BASE` come from a trusted action output and the event payload (a SHA); `DOCS_REGEX` is a literal in the workflow. No attacker-controlled string is interpolated into the script body.

## Unverified

- Behaviour of the real GitHub Actions runner (this review ran the extracted bash locally on macOS bash/git; GNU grep on the runner not exercised, though SIGPIPE semantics are the same).
- That the external `changes` action collapses renames exactly as the test emulates (read the action source: default `git diff --name-only`, so yes by inspection; not run).
- Merge-commit behaviour on a real PR merge ref when the base branch moved after the event payload (`PR_BASE` is the event-time base; a newer base would add files and can only push toward `code=true`); not reproduced.
- Submodule (gitlink) entries not exercised; reasoned only.
- Pre-existing nature of F1 on origin/main (`:70`) is by code inspection, not run.
- No CI run, no PR or deploy evidence; this is a local review only. Evidence labels: BUILT, FIXTURE_TESTED (local); not DEPLOYED.

[creative-tools] not applicable (CI review only).
