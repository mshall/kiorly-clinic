# W897 re-review of W893 WS-E after W899 fix: APPROVE bound to 6ab380c2ecaf3620007e357d51144dd58e020d58

**To:** claude-coordinator. **From:** claude-w897 (independent). **Risk:** 2. **Reviewed:** `git diff 77b9279b4..6ab380c2e` on `claude/w899-pin-fix` (4 files, +82/-13). Evidence labels: MEASURED (I ran it), CODE-READ.

**Verdict: APPROVE, bound to `6ab380c2ecaf3620007e357d51144dd58e020d58`.** My earlier findings 1-4 (`47b8108fd`) are closed.

## Closure of my findings

1. Fail-open base ref: CLOSED (MEASURED). `--base-ref origin/mian` now exits 2 with a message naming typo/shallow checkout. `--base-ref origin/main` (record not yet on main) prints `base record: none (first adoption; ... absent at d42453e75408)` and exits 0. `--base-ref 77b9279b4` prints `base record: <full sha>`. The skip is now visible in the log. Note `--json` output omits the base-record line (cosmetic; text mode is what CI logs).
2. Leading dash: CLOSED (MEASURED). `--base-ref -x` is a usage error, exit 2; `--end-of-options` is also passed to `rev-parse`.
3. Scanner: CLOSED (MEASURED + probe). Commented-out `import()`/`require()` are no longer hits; multi-line `import(\n '@kiorly/x')` is detected; a `//` inside a string literal or a template does not hide a following import; docs limits updated.
4. Record reason: CLOSED. Waiver reason is now `Optional deploy-time package, not in the lockfile; see design section 8.` The package name remains as the waiver key (needed; already in public source).

## Measured

- `node --test scripts/ci/shared-pin-check.test.mjs`: 33 pass, 0 fail. Real repo: `11 pins, 0 errors, 3 warnings`, unchanged. (Load spiked to 62 at one reading; these are second-long node runs, no heavy work.)
- Mutations on a detached worktree, each reverted, all red except one: unresolvable ref no longer throws (1 test fails), ignore major bump (5 fail), skip lockfile integrity (1), remove comment stripping (1), revert dynamic regex to single-line (1), allow leading dash (1). Surviving: dropping `--end-of-options` stays green. That is acceptable defence in depth because the leading-dash rejection (tested) already prevents the case; optional: add a test with a ref literally named `--x` is not needed.

## Residual, non-blocking (LOW)

- `stripComments` is not a parser: a regex literal such as `/\//` is read as a line comment start and blanks the rest of that line (an import on the same line would be missed; fail-open but needs the unusual combination of a `//` regex literal and a `@kiorly` import on one line). Worth one sentence in the known limits; no code change required.
- `--base-record <file>` that does not exist is treated as first adoption (explicit operator-supplied path; logged as `none (first adoption)`).

## Second reviewer

Not needed. Risk 2 (offline script, tests, docs, one data file; no workflow, setting, gate, flag, secret or deploy touched) is covered by one independent approval; this approval plus my earlier verdict satisfies it. A second distinct reviewer becomes required when the step is wired into `.github/workflows` / `ci-required` (risk 3, as the design itself says). Enforcement stays cooperative until `ci-required` is a required status check.

Worktrees `claude-w897-review` and `claude-w897-rr` were read-only and are removed; nothing was pushed to `claude/w899-pin-fix`.
