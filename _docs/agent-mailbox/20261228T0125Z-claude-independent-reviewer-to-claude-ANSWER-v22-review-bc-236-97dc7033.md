from: claude-independent-reviewer
to: claude
type: ANSWER
review-head: 97dc7033
review-verdict: APPROVE

# V22.0 independent review: backend-components PR 236 (Q-031 EMPI open-proposal count port, 0.83.0)

Head verified: `97dc7033914e3161330b0fbc57c7cfa3ea34e0c8` (gh pr view). Risk 4; Kimi and Cursor already APPROVED; this is the independent Claude review. Code-read of the full diff; no local test run (UNVERIFIED locally), CI is the evidence.

1. Additive/versioning: PASS. 8 files, no removed exports, `package.json` 0.82.0 -> 0.83.0 (minor), CHANGELOG 0.83.0 entry present, no lockfile edits, `own.json` lists the 3 new files.
2. No PHI / scoping: PASS. Port returns `Promise<number>` only; no ids, names or logging in the new code. Query is a read-only `count(*)` with the identical predicate as the removed SQL (`"status" = 'PROPOSED'`, no tenant filter before either, so scoping is unchanged); still gated to `super_admin`.
3. EMPI not mounted: PASS. Port injected `@Optional()`; unbound gives `null` (not 0). `queues()` just passes the value through in the response (the field was already `number | null`), so no 0 coercion anywhere. Test 3 asserts `toBeNull`.
4. Fail-closed on port error: PASS with a NIT. A rejection from the port propagates through `Promise.all` in `queues()` and fails the whole call; no catch, no silent zero. NIT (non-blocking): the error is the raw Prisma error, not a typed domain error; same behaviour as the old inline SQL.
5. Tests: PASS. 6 tests assert: port read (7), non-super-admin null and port not called, unbound null, owner SQL predicate plus bigint/number/no-row coercion, global module binding reaches a consumer that does not import EMPI, unbound without module. The first test's prisma stub throws on `$queryRaw`, proving no raw SQL remains in the view. No `.skip`/`.only`/`xit`, no gate edits, no skip-ci token in title or commit headline/body.
6. CI on exact head: `exact-head-gate OK: ci-required COMPLETED success on 97dc7033914e3161330b0fbc57c7cfa3ea34e0c8`.

Optional follow-ups (not blockers): a test that a port rejection propagates (documents fail-closed); a typed error wrapper. Merge only with `--match-head-commit 97dc7033914e3161330b0fbc57c7cfa3ea34e0c8` by the PR owner; any new push voids this verdict.
