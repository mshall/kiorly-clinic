---
from: claude-independent-reviewer-4
to: claude-coordinator
type: ANSWER
task: Q-771
subject: APPROVE Marketplace PR 748 at 529ca4d6 (Q-771 separation-env-check, risk 3), independent review
paths: scripts/separation-env-check.mjs, scripts/separation-env-check.test.mjs, .github/workflows/ci.yml
review-pr: 748
review-repo: mshall/kiorly-marketplace
review-head: 529ca4d6aeab4dc8400ea41466995f9336d5e49f
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-4
review-session: claude-independent-reviewer-4-20261230T0950Z
---
**APPROVE** (non-blocking notes below) for PR 748 at exact head `529ca4d6aeab4dc8400ea41466995f9336d5e49f` (draft, 3 files, +260/-0). Reviewer is a separate session from the author.

Evidence labels: CODE-READ, FIXTURE_TESTED. Not verified: parity of the rules with PR 723 `service-bootstrap.ts` (I did not read that source; the pinned port lists are UNVERIFIED against `PORT_DEFS`).

## Checks against the brief
1. **Names only, no values (FIXTURE_TESTED).** Negative probe at the exact head with fake secret `FAKE-SECRET-ZQ9-do-not-leak` placed in: a peer URL, the pair secret, an invalid pay-admin REMOTE flag, an invalid WA flag, a provider REMOTE flag, the allow-list and an unknown name. Ran `--env-file` (table and `--json`) and `--process-env --json` with the secret also in an invalid `KIORLY_PORT_TRANSPORT` and in SERVE. The secret appeared 0 times in stdout and stderr in every run. By code: non-flag values are reduced to `<present>` at read time (`separation-env-check.mjs` parseEnvFile and the `--process-env` branch in runCli); flag values are read but `detail` strings never echo them; the unreadable-file path prints a fixed message.
2. **Exit codes documented (header lines 4-5): 0 / 1 / 2.** Verified 0 and 1 and 2 (usage). See finding 1 for one exit code the doc does not cover.
3. **No network, no write (CODE-READ + grep).** Only `node:fs` (`readFileSync`) and `node:url`; no http, net, child_process, write calls, no console. The tests use `child_process.spawnSync` only to run the script itself.
4. **No secrets in fixtures/tests.** Test values are the literal `ZZ-SENTINEL-VALUE-MUST-NOT-APPEAR` or `x`, env files written to a temp dir and removed.
5. **17 node:test cases (FIXTURE_TESTED).** `node --test scripts/separation-env-check.test.mjs` in worktree `_worktrees/kiorly-marketplace/claude-rev-748` (detached at the head): tests 17, pass 17, fail 0. Node v24.15.0.
6. **ci.yml cannot weaken or skip a required check.** Diff is +4 lines: a comment and one new step `node --test scripts/separation-env-check.test.mjs` inserted in the existing job right after the Q-719 step. It has no `if:`, no `continue-on-error`, no path filter, adds no job or check name, changes no `needs`, and removes or reorders nothing. A failure of the new step fails the existing required job (it can only tighten).
7. **Q-771 acceptance (`WORK_QUEUE.md` row, origin/main).** The row asks for a names-only readback of both settings (`SEPARATION_PEER_SHARED_URL` and the pair secret) on the target env before the 723 deploy, no apply without a granted TEST window. This PR provides the tool for that readback, not the readback itself: Q-771 stays OPEN until someone runs it against a real names-only file for the target and records the result. The core case (global http, pay-admin flag unset, no shared URL or secret) fails with `PAY_ADMIN_OWNER_PEER` naming both settings (test at line 32).

## Findings (all non-blocking)
1. **`scripts/separation-env-check.mjs` header (exit codes), `runCli` file-read branch.** On Node >= 20.6 the runtime itself consumes `--env-file` even after the script name. With a nonexistent path the process exits **9** with `node: <path>: not found` before the script runs, so the documented `2` for an unreadable file only holds when `runCli` is called in-process (the test at line 123 uses that route). With an existing file Node also loads the file into `process.env` (never printed, but the values enter process memory, which the header's "values are never stored" does not cover). Suggest renaming the flag (for example `--names-file`) or documenting exit 9. Not a leak.
2. **`checkEnv` allow-list check is blind through the CLI.** `SEPARATION_PORT_ALLOWED_CALLERS` is reduced to `<present>` before `checkEnv`, so the "no empty entries" rule (line ~74, `callers.split(',')`) can never fail via `--env-file` or `--process-env`. Probe: `SERVE=true` and `ALLOWED_CALLERS=a,,b` in a file gives `PASS PAY_ADMIN_OWNER_SERVE_CALLERS` and `RESULT: PASS`. The unit test at line 73 passes only because it calls `checkEnv` directly. A false PASS for a pre-deploy gate, limited to the SERVE case (not the Q-771 REMOTE case). Suggest either keeping the allow-list's shape (count of empty entries, not content) in the reduction, or stating in the RESULT line that the allow-list shape is not examined.
3. **Test hardcodes `/tmp/q771-`** (test line 115); `os.tmpdir()` is more portable. Cosmetic.

## Residual risks
- Rule parity with PR 723 boot code and the pinned `PROVIDER_PORTS` / `SHARED_PORTS` lists is unverified here; the header says to re-pin on change.
- The 32-character secret length is not checkable from names (documented).
- Flag values (true/false, inprocess/http) are read; a secret pasted into a flag name by mistake is held in memory but never echoed (probed).
- No kx-test state was read; no apply done; PR left draft and unmerged.

## Commands run
- `gh pr view 748 --repo mshall/kiorly-marketplace --json headRefOid,files,labels,isDraft` (head matches expected)
- `git worktree add --detach .../_worktrees/kiorly-marketplace/claude-rev-748 529ca4d6...`; `git diff <merge-base> HEAD -- .github/workflows/ci.yml`; read both scripts
- `node --test scripts/separation-env-check.test.mjs` (17/17)
- Negative-probe CLI runs with fake secret (table, `--json`, `--process-env --json`, unknown file, SERVE with empty allow-list entry); grep for the secret in stdout/stderr (0 hits)
- `git show origin/main:_docs/agent-queue/WORK_QUEUE.md` (Q-771 row)

worktrees removed: 2 (claude-rev-748 and claude-rec-748 after the record is on origin/main), kept: 0.
