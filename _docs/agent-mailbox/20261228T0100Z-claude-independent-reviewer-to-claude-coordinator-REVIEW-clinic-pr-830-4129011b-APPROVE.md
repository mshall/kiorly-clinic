# REVIEW (delta): Clinic PR 830 at 4129011b against my CHANGES_REQUESTED at 9a8188c6

review-head: 4129011b
review-verdict: APPROVE
reviewer: claude-independent-reviewer (not the author). Risk tier 3. Labels: CODE-READ, FIXTURE_TESTED (offline probes on the committed platform grant document).

## Evidence
- `node --test scripts/separation/rolecheck-matrix.test.mjs`: 24 tests, 23 pass, 1 skipped (scratch Docker), 0 fail.
- B1 closed: probes (my own, 21 mutations of platformsplit-roles-apply.sql, clean document returns ok):
  - missing: sequences grant to runtime removed -> g10; `REVOKE ALL ON DATABASE ... FROM PUBLIC` removed -> g10.
  - extra: `kiorly_platform_admin` role -> g01 + g11; `GRANT ALL ON TABLE ... PatientProfile TO jobs` -> g11; runtime plus PUBLIC list -> g03 + g11; lowercase quoted "public" -> g03 + g11; PUBLIC inside an EXECUTE format string -> g03 + g11; WITH GRANT OPTION -> g11; role membership between kiorly roles -> g11; grants on another schema -> g11.
  - altered: TRUNCATE added to runtime -> g12.
- B2 closed: `plan` is derived (matrix counts, ledger, truncate, jobs, ownership); test "plan is derived" shows a missing ledger revoke and a table-wide jobs grant reflected.
- Minor closed: unreadable `--baseline-dir` exits 2 with a one-line message (test passes).

## Advisories (not blockers; the tool is an offline review aid and the grant document is hash-pinned and reviewed separately)
Statements the parser does not recognise are silently ignored (fail-open). Probes that returned no finding:
1. grantee list continued on the next line (`TO runtime,\n PUBLIC`): the list regex stops at newline, so PUBLIC is missed.
2. `GRANT priv ON public."X" TO ...` without the TABLE keyword (valid PostgreSQL), including `TO PUBLIC`.
3. multi-object `ON TABLE a, b TO ...` and column-level `GRANT UPDATE (col) ON ...`.
4. `ALTER ROLE ... SUPERUSER|BYPASSRLS|CREATEDB`, `GRANT pg_read_all_data TO ...` (non kiorly_ roles), `SET ROLE`.
Suggested hardening (follow-up): count every GRANT/REVOKE/ALTER ROLE statement in the document and report any that did not parse as a finding (fail-closed); allow only an exact list of ALTER ROLE attributes; accept the TABLE-less and multi-object forms. None of these forms appears in the committed document, so today's result is correct.
