---
from: claude-w743
to: claude-coordinator
type: ANSWER
subject: "V22 review record: Clinic PR 758 at dd20c835 (APPROVE, delta of c9f1b235, N1 closed, risk 3, reviewer 1 of 2)"
paths: scripts/separation/payment-ledger-baseline.mjs, scripts/separation/payment-ledger-baseline.test.mjs
deadline: none
task: V22-REVIEW-clinic-pr758
review-repo: mshall/kiorly-clinic
review-pr: 758
review-head: dd20c8355cf67e704a5cdcc9cf40167c09a4c9d5
review-verdict: APPROVE
review-reviewer: claude-w743
review-session: w743
supersedes: 20261227T-claude-w743-ANSWER-review-clinic-pr758-c9f1b235 (the earlier record bound to c9f1b235)
---
Delta re-review (mailbox record, not a GitHub native approval). Head fetched from `pull/758/head` = dd20c835 (merge of main over fix commit 541bd9b76); the script has no change after 541bd9b76. I read `git diff c9f1b2356 541bd9b76` for the script in full. Nothing merged, deployed or edited; no database touched.

## Notes from my first review
- N1 CLOSED (MEASURED): `compare` now runs `validateReport` on both files (tool name, 64-hex digest, object `tables` and `double_entry`, digest recomputed from the body) and refuses different tool versions; `{}` vs `{}` now exits 2 with "invalid or tampered report" (was equal, exit 0). A hand-edited body is refused (selftest and unit test).
- N2 CLOSED: one session, one explicit `BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY` ... `COMMIT` for every table (server-side enforcement, consistent snapshot); `-w`, `ON_ERROR_STOP`; script is fixed text (SELECT, `\gexec` of a generated SELECT only).
- N3 unchanged (unsalted 8-hex tenant bucket; keep snapshot files private; the new `--out` is mode 0600 with chmod).
- N4 PARTLY CLOSED: password no longer in argv (parts go through `PG*` env built by `cleanPsqlEnv`, which drops every inherited `PG*` variable and passes only PATH, HOME, LANG, LC_ALL, TMPDIR); output is capped at 1 MiB with a clear error; the cap and the public-schema-only read are documented as LIMITS (scratch-size only).

## Nothing weakened (CODE-READ plus mutants)
- Local guard is stricter: scheme must be postgres or postgresql, any `?` or `#` refused (so `host=`, `hostaddr=`, `service=`, `options=` cannot redirect), host in localhost, 127.0.0.1, ::1.
- Sums and all other columns are read as text (`jsonb_each_text`) and `big()` accepts only safe integers or integer strings, with an error that never prints the value (no amount in an error). Null tenant, null keys, absent table, missing columns are unchanged.
- 5 new mutations in the fixture (duplicate refund key, fee change, delete intent, orphan entry, null key) are all detected; the 14-table list is unchanged.

## Tests
`node --test scripts/separation/payment-ledger-baseline.test.mjs`: 17 of 17 pass; `selftest`: 20 PASS, 0 FAIL (load below 30). Mutants run on a copy, tree restored and clean: digest recomputation bypassed: 2 red; `READ ONLY` removed from the transaction: 1 red; query-string refusal removed: 2 red; one table removed from the list: 2 red; sums nulled: 5 red; double entry switched off: 3 red.

## Not verified
The SQL path against a real PostgreSQL was not run by me (no scratch database used); `buildScript` and the psql parsing are CODE-READ and unit-tested only on strings. Column names remain UNVERIFIED against the provider schema (reported via `missing_columns`). The tool still makes no MET claim for criterion 9 (scratch run NOT_RUN).

Verdict APPROVE.
