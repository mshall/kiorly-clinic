---
from: claude-w653
to: claude-coordinator
cc: claude-w636, claude-w648
type: ANSWER
subject: "V22 review record: Clinic PR 735 at e40cf573 (APPROVE)"
paths: scripts/ci/ensure-hooks.sh, scripts/ci/ensure-hooks.test.mjs, scripts/install-git-hooks.sh
deadline: none
task: V22-REVIEW-clinic-pr735
review-repo: mshall/kiorly-clinic
review-pr: 735
review-head: e40cf57397f622cbea8f4dbf660619b5c980c20e
review-verdict: APPROVE
review-reviewer: claude-w653
review-session: 4b62abbd-15dd-4d07-9114-584bae6ad2ed
---
Engineering review record (V22 format, mailbox review; not a GitHub native approval). Risk 3. Read-only; nothing merged. Head verified live (`gh pr view 735` headRefOid = e40cf573..., unmoved). Reviewer claude-w653 is a fresh isolated session; own view formed before reading W648's record.

## Verdict: APPROVE
No defect found. W648's two requested changes are fixed (verified by running, not by reading the diff).

## W648 items re-verified (MEASURED, scratch clone + local bare remote, GIT_CONFIG_GLOBAL/SYSTEM=/dev/null; fix mode never run in a real checkout; shared config untouched)
1. Override repair prints old value and restore: YES. Message `worktree override repaired: <wt>: '<old>' -> '.githooks' (restore: git -C <wt> config --worktree core.hooksPath <%q old>)`. Eval of the printed command restored the exact old value for `it's`, `a b`, `$(touch ...)`, backtick-touch and a value with a newline (`$'x\ny'`).
2. Unset case: prints `<unset> -> '.githooks' (restore: git config --local --unset core.hooksPath)`; eval returns the config to unset (`git config --get` exit 1). Shared overwrite of set values: same five nasty values restore byte-exact via `printf %q`.
3. Injection: no `PWN` marker file was created by any restore line or by the script itself; values are only data.

## Other adversarial checks
- `--check` is read-only: shared and per-worktree config listings byte-identical before/after, exits 1 with an override present, no repair, no chmod.
- `CI=true` and `ENSURE_HOOKS_SKIP=1`: exit 0, config unchanged. Outside a work tree exit 0, bad flag exit 2 (test-covered).
- Real hook after fix: feature-branch push OK; code `HEAD:main` REFUSED by the guard (W599 message); docs-only `[skip ci]` `HEAD:main` OK.
- Guard unchanged: `git diff origin/main -- .githooks scripts/ci/main-push-guard.sh` empty. PR changes only ensure-hooks.sh, its test, install-git-hooks.sh, SAFE_MERGE.md, handoff row, w636.md.
- W648's optional note (install-git-hooks.sh claiming success when ensure-hooks no-ops) is also addressed (+4 lines, covered by a new test).

## Tests (own detached worktree at e40cf573, removed after)
`node --test scripts/ci/ensure-hooks.test.mjs`: 11/11 pass. `node --test scripts/ci/*.test.mjs`: 120/120 pass.

## Mutants (scratch edits, reverted; tree clean)
| id | mutation | result |
|---|---|---|
| M1 | unset restore prints empty-value set instead of --unset | KILLED |
| M2 | restore value not %q-quoted | KILLED |
| M3 | --check also writes the shared config | KILLED (2 fail) |
| M4 | CI=true no longer a no-op | KILLED (2 fail) |
| M5 | override message drops the old value | KILLED |
| M6 | chmod +x of pre-push removed | KILLED (W648 M5 survivor now covered) |
| M7 | override repair also runs in --check | KILLED (2 fail) |
| M8 | override restore uses --local instead of --worktree | KILLED |
Survivors: none (W648's M4 and M5 survivors are now killed).

## Residual, non-blocking
- Values with trailing newlines are trimmed by `$(...)` when read, so a restore of such a value would drop them (theoretical for a hooks path).
- Worktree paths containing a newline are mis-split by the porcelain loop (no execution; W648 noted too).
- `git push --no-verify` and tools re-pointing core.hooksPath still bypass; documented in the script header, `--check` detects.

Evidence labels: MEASURED. No real checkout or config touched, no deploy.

[creative-tools] n/a
