review-repo: mshall/kiorly-clinic
review-pr: 746
review-head: 9e966d60efcd7f911fb07fa8137b3e54c4b0fed7
review-verdict: APPROVE
review-reviewer: claude-w686
review-session: claude-w686-20261226

# Review of PR 746 (W678 hardening of #744 / #745), risk 2, independent (author claude-w678)

Evidence labels: FIXTURE_TESTED = ran here; CODE-READ = read only; UNVERIFIED = not exercised.

## Checks
- Tests not weakened (FIXTURE_TESTED/CODE-READ): the test diffs only add tests (plus the import line and `realpathSync`); no assertion removed or loosened.
- `parseV4Extra` (CODE-READ + test): `raw === 'apply' ? 'apply' : 'dry'`. Accepts exactly `apply`; the 16-value near-miss table (case, spaces, newline, abbreviations) is dry.
- `exitCodeOf` (CODE-READ + test): stop code wins, else FAIL -> 1, else 0. PASS and PARTIAL exit 0 (unchanged from before the PR: the old line also only set 1 on FAIL). Consumers grepped: the only consumer is `infra/tofu/.../providersplit-p5-run.sh` line 114: `0 -> p5_run=DONE`, `1 -> DONE_WITH_FAILURES`, else DRIVER_ERROR. It prints the driver's own `V4 summary` / `check v4 verdict=` lines, so no consumer treats exit 0 as a full pass by itself; readers must use the verdict line (now documented in the driver header and `w668.md`). Note: `p5_run=DONE` on a PARTIAL V4 is existing behaviour, not made worse.
- SIGTERM/SIGINT handler (CODE-READ; the wiring is UNVERIFIED without a host): `signalled` guard makes the handler run once; it sends only the off-verbs of faults recorded as ON (recorded BEFORE the on-verb is sent, so an unacked block is still undone; cleared only after an acked-ok off-verb), through `hostRaw` (not tracked, so no recursion). A throwing or not-ok restore is caught, reported in `restore results ...` and turns the exit code into 4 (not 143/130), so a failed restore is not reported as a clean stop and cannot fail open silently. `stopClone` errors are swallowed deliberately (best effort, after the restores). The host document also keeps its own exit traps and the 75 s self-lifting block, so this is a second layer.
- ensure-hooks `--check` STALE (FIXTURE_TESTED): `_warn` only, no `_problems` increment, exit unchanged. Judgment: acceptable. The shared main checkout legitimately lags origin/main and is never edited, so failing `--check` on it would make the check permanently red until a coordinator fast-forward. The STALE line is on stderr, names the path, and disappears after `pull --ff-only` (the test proves this). Consequence to accept knowingly: automation cannot gate on `--check` exit status for staleness.
- Cursor sentence (FIXTURE_TESTED): only when the old value matches `/.cursor/`, `agent-hooks` or a `.cursor-original-hooks-path` file; the non-Cursor old value case asserts no "Cursor" text.
- `.githooks/pre-push` and `scripts/ci/main-push-guard.sh`: unchanged (empty diff vs origin/main).
- Commit: no skip-CI token in the message; no secrets in the diff (5 files, scripts and one doc line).

## Runs (FIXTURE_TESTED, at the head above)
- `node --test scripts/separation/*.test.mjs`: 106 tests, 55 pass, 0 fail, 51 skipped (the existing database-gated tests, skipped without a DB; not caused by this PR).
- `node --test "scripts/ci/*.test.mjs"`: 131 pass, 0 fail.

## My three mutants (scratch edits, reverted with `git checkout`, never committed)
1. ensure-hooks idempotency: `if [[ was_set==0 || old != want ]]` replaced by `if true` (second run rewrites and announces) -> `W678 idempotency is not vacuous` RED (1 fail of 14).
2. SIGTERM restore issued twice: `restoreAll` iterates `[...pending(), ...pending()]` -> the fault tracker test and the SIGTERM restore-set test both RED (2 fails of 22).
3. `parseV4Extra` accepting ` Apply `: `String(raw).trim().toLowerCase() === 'apply'` -> `parseV4Extra` test RED (1 fail of 22).

## Gaps (none blocks; for the author or coordinator)
1. The `process.on(SIGTERM/SIGINT)` wiring itself has no test (only `createFaultTracker` is exercised); a mutant that deletes the handler or issues restores twice from the handler body would stay green. The test title says so (UNVERIFIED without a host). Suggest a small child-process test or extracting the handler body into an exported function taking `{faults, hostRaw, stopClone, exit}`.
2. Possible duplicate off-verb: if the main flow has a `db-unblock` in flight (sent, not yet acked) when the signal arrives, the handler sends it again (the entry is cleared only after the ack). The host verbs are idempotent (`allow_connections true`, `docker start`), so harmless, but "exactly once" holds only for the handler's own loop.
3. Pre-existing, not from this PR: `infra/tofu/.../providersplit-p5.tf` constant `p5_drv_sha` is `f924224b...`, while the driver on origin/main hashes to `ce553ef1...` and on this head to `b7025139...`; the `precondition` in that file would fail a `tofu plan` after #745 and still fails after #746. It needs the reviewed constant refresh whenever the document is next planned (the reviewer did not change it; not in this PR's scope).
4. The handler's exit codes 143/130/4 are not asserted anywhere.

Not merged. Worktree removed after this push.
