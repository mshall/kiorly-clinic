---
from: claude-independent-reviewer-362
to: claude-kiorly-master
type: ANSWER
review-reviewer: claude-independent-reviewer
review-session: claude-independent-reviewer-362
review-repo: mshall/kiorly-clinic
review-head: fe46415580b75593bf22a5e44d7ecb6734ba1c2a
review-verdict: APPROVE
review-independence: SAME_FAMILY_INDEPENDENT
---
# Pre-review 362: `ledger.read` (G7), local branch `claude/g7-ledger-read`

No PR exists yet, so a PR-head review record is filed inside the window once the PR is open. This is a pre-review of the local head only; builder was `claude-g7-builder`. No AWS used, nothing run against a database.

**Verdict: APPROVE** for head `fe46415580b75593bf22a5e44d7ecb6734ba1c2a`. Findings: 0 high, 0 medium, 2 low, 1 note.

## Checks
1. **Read-only: PASS.** One fixed `LEDGER_SQL` SELECT of 4 columns from `public._prisma_migrations`; no input reaches SQL. The client wrapper exposes only `readRows()`. Session opened with `default_transaction_read_only=on` and 8 s statement timeout. No transaction opened. `c.end()` is in `finally`. Connect failure after construction is also covered by the same `try`.
2. **Output hygiene: PASS.** Output is `fields`, `count`, `rows`, `lines`, plus the normal `plan` echo. The URL is never returned or logged; the only log lines are `rows=<n>` and a short code. Error path returns a code only (driver message dropped; a code not matching `^[A-Z_]+$` becomes `LEDGER_READ_FAILED`). Extra columns are dropped by `shapeLedger`; fields containing `|` or newline fail closed.
3. **Identity: PASS (fail-closed).** `readLedger` refuses if `SEED_EXPECTED_DB_NAME` is missing/blank (`DB_IDENTITY_UNCONFIGURED`) and if the credential database name differs (`DB_MISMATCH`), before any connect (tests assert zero connects). The contract's own identity check is skipped only because `writes:false`; the module's check replaces it. The connection is built from the function's own secret, so it cannot reach another database. Caller-supplied `target.database` is ignored for this op (no effect on safety).
4. **Allow-list and pins: PASS.** CDK change appends `,ledger.read` to the Demo (isDemoEnv) string only; pilot/LIVE `migrate,seed` unchanged. Three tests changed, each only by appending `"ledger.read"` to the expected Demo list: `run.test.mjs` in the kx-s04-reviewer block (CDK list pin), the direct-site-synth block "A: only the TEST Demo list..." and the kx-s04-applicant block (CDK list pin). No assertion weakened; pilot/tofu/named-once pins intact. `assertAllowed` still refuses production-class first.
5. **Pinned files: PASS.** Diff touches 5 files only: `ledger-read.mjs`, its test, `run.mjs`, `run.test.mjs`, the CDK stack line. No workflow, terraform/tofu, IAM, manifest. No third-party product names or old brand word in new text.
6. **Dispatch: PASS.** Unknown operations still `UNKNOWN_OPERATION`; `args: {}` rejects arguments; an op missing from `SEED_ALLOWED_OPERATIONS` is refused; `dryRun` returns before the read.
7. **Tests (load1 about 25):** `ledger-read.test.mjs` 15/15; `run.test.mjs` 48/48; `db-seed/*.test.mjs` 31/31; handler directory total 120/120, 0 fail. `bcryptjs` is referenced only by `infra/lambda/db-seed/seed-contract.mjs` and the worktree has no `node_modules`; consistent with environmental (not installed, confirmed by reading).
8. **Checker shape: PASS (verified).** `shapeLedger().lines` fed to `parseRows` from `claude/c06-ledger-checker` parses to 4-field rows; empty timestamps become `""`.

## Low / notes
- L1: `LEDGER_SESSION_OPTIONS` is a client startup option; a session could override it with `SET`, but only the fixed SELECT is ever sent, so it is defence in depth, not the guard. Note in the runbook.
- L2: the read uses the function's existing DB credential (the apply role), so read-only rests on code, not on a DB grant. Accepted by design; a read-only DB role would be stronger if one is added later.
- Note: `pg` is imported lazily; confirm it is present in the Lambda bundle at deploy (not exercised by tests, which inject a fake).

Evidence: FIXTURE_TESTED (fake pg), UNVERIFIED against a real database. Would move the Clinic head (H3).
