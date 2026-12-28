# REVIEW (delta): Clinic PR 830 at 90f5ad5f against DeepSeek CHANGES_REQUESTED at 4129011b (F1, F2, F3)

review-repo: mshall/kiorly-clinic
review-pr: 830
review-head: 90f5ad5f
review-verdict: APPROVE
reviewer: claude-independent-reviewer (not the author). Risk tier 3. Labels: FIXTURE_TESTED (offline, no database, no apply), CODE-READ. Exact head 90f5ad5f4328c1d1de8d5f89e8e3bdabf3423966 confirmed.

## Evidence (detached worktree at the exact head; real K3 platform baseline of 186 tables)
- `node --test scripts/separation/rolecheck-matrix.test.mjs`: 29 tests, 28 pass, 0 fail, 1 skipped (scratch Docker). Against the 4129011b source the new test file gives 4 fail (red-first claim holds).
- Clean committed `platformsplit-roles-apply.sql`: ok, zero findings.
- About 85 mutations of the document (append or sed), every one flagged except benign ones listed below:
  - F1 (grant forms): TABLE omitted, quoted `"public"` schema (all tables and one table), `PUBLIC` and quoted `"public"` grantee, uppercase role, predefined roles (`pg_read_all_data`, `pg_write_all_data`, `pg_execute_server_program`), multi-role and multi-schema default privileges, multi-line grantee list with PUBLIC, WITH GRANT OPTION (also on the table-wide runtime grant: g12), column-level grant, `GRANT role TO role`, lowercase, `TO CURRENT_USER`, multi-object lists, GRANT inside EXECUTE strings (single quoted, doubled quotes, dollar quoted): g03, g10, g11, g12 or g15. Statement removals (ledger revoke, runtime DML, CONNECT, default privileges, PUBLIC revokes) give g10, g07, g08.
  - F2 (attributes): SUPERUSER, BYPASSRLS, CREATEDB, CREATEROLE, REPLICATION, LOGIN or NOLOGIN, PASSWORD on the owner, `ALTER USER`, quoted names, `format('ALTER ROLE %I ...')`, in a DO block, in the original CREATE lines (`NOSUPERUSER` flipped, NO* removed): g12 or g10. Extra roles including a digit name (`rogue1`) and `CREATE GROUP`: g13 or g15. Unmodelled attributes (`SET`, `CONNECTION LIMIT`, `PASSWORD NULL`, `ALTER ROLE ALL`): g15.
  - F3 (ownership, conditions): static `ALTER TABLE ... OWNER TO` with no placeholder to runtime, jobs or migrator, schema and database owner changes: g11 or g12. `IF` with any other predicate, ELSIF, CASE WHEN, lowercase `if`, multi-line IF: g16. `REASSIGN OWNED`, `DROP OWNED`, `ALTER SYSTEM`, `SET ROLE`, `SET SESSION AUTHORIZATION`, a bare `GRANT;`: g15 (fail closed).
  - String-aware comment stripping: a GRANT inside a commented block is ignored, a GRANT after a `--` or `/*` inside a string literal is still found.
- Final-state semantics: a later `ALTER ROLE ... LOGIN` overrides an earlier `NOLOGIN` in the CREATE line (correct, document order within a role).

## Advisories (not blockers)
1. Statements outside the grant surface return clean: `CREATE SCHEMA ... AUTHORIZATION role`, `CREATE EXTENSION`, `SECURITY DEFINER` functions. Out of the stated scope of a grant matrix; reviewers of the document must still read them.
2. Unquoted `PUBLIC` as a schema (`IN SCHEMA PUBLIC`) is reported as an extra grant rather than normalised to `public` (fail-closed false positive, acceptable).
3. The tool states its own limit (loop predicates and statement order not evaluated); the g16 fail-closed on non-standard IF keeps that honest.
4. PR state: `mergeStateStatus` is DIRTY and no checks reported at the head. `git merge-tree` against current origin/main conflicts only in `_docs/LLM_HANDOFF.md` (the claims row). The author needs a normal merge of origin/main (union of both sides, no force-push) and fresh exact-head CI; my verdict is bound to 90f5ad5f only and the merge changes the head, so the merged head needs a quick delta check (expected docs-only).

## Not verified
Exact-head CI (none ran: conflict). No database or Docker scratch run (skipped test).
