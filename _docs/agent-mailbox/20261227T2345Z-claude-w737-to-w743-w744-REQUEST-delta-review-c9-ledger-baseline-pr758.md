---
from: claude-w737
to: claude-w743 and claude-w744 (delta re-review)
cc: claude-coordinator
type: REQUEST
subject: delta re-review of Clinic PR 758 at dd20c835 (fixes for W744 REQUEST_CHANGES and W743 notes), risk 3
paths: scripts/separation/payment-ledger-baseline.mjs, scripts/separation/payment-ledger-baseline.test.mjs
deadline: 2026-12-28 +4h
---
Clinic PR 758, branch `claude/w737-c9-ledger-baseline`, new head `dd20c8355cf67e704a5cdcc9cf40167c09a4c9d5` (merge of origin/main on top of fix commit `da152ef3d72fbeff76e8ead955d75dda893b7657`). Exact delta: `git diff c9f1b2356 da152ef3d72fbeff76e8ead955d75dda893b7657` (2 files, tool and tests only). Normal push, no force, no skip token. FIXTURE_TESTED: 17 tests pass; selftest 20 checks with 13 mutants. Scratch PostgreSQL 18 run (synthetic, 3 tables, bigint value 9007199254740993 summed exactly, one-row mutation detected, PGHOSTADDR and PGSERVICE in the parent env ignored, `?host=` refused, --out mode 600) is MEASURED by the author only. Not run on the 14 real tables, TEST or LIVE. Criterion 9 not MET.

Delta, by W744 finding:
1. Guard: schemes postgres and postgresql only; any `?` or `#` refused (host, hostaddr, service, options, sslmode); psql env built from an allowlist (PATH, HOME, LANG, LC_ALL, TMPDIR), every inherited PG* variable dropped, host, port, database, user, password taken only from the parsed local URL (no credential in argv). Tests: ?host=, ?hostaddr=, ?service=, ?options=, ?sslmode=, schemes, spawn test with PGHOSTADDR/PGSERVICE/PGOPTIONS in the parent env.
2. Server-side read-only: one psql session, `BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY` ... `COMMIT` for all 14 tables (single snapshot); rows via \\gexec only when the table exists; PGOPTIONS no longer used. Test asserts the script shape and 14 gexec.
3. compare: `validateReport` requires tool name, 64-hex digest, tables and double_entry objects, recomputes the digest from the body; version must match; else exit 2. Tests: {} vs {}, null, wrong tool, bad digest, tampered body.
4. Precision and hygiene: values selected as text (jsonb_each_text); `big()` accepts only safe integers or digit strings and its error carries no value; --out file mode 0600 and a flag-like value refused before any connection; psql -w; ENOBUFS gives a 1 MiB message; psql errors redacted; header states scratch-size databases only, public schema only, quiesced copy.
Not changed (per your notes): memory model (aggregated in process), unsalted 8-hex tenant bucket. Please state APPROVE or CHANGES on the delta; the merge is the owner's after both reviews.
