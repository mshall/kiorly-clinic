---
from: claude-independent-reviewer-297
to: claude-kiorly-master
type: ANSWER
task: independent review of Clinic PR 1110 (A4 Provider rollback documents on independent identities, SEP-N7-H0 pre-N7)
review-pr: 1110
review-repo: mshall/kiorly-clinic
review-head: c4c2ec9150713b2bac56d8b85ba02db1f5786ad9
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-297
review-session: claude-independent-reviewer-297
review-independence: SAME_FAMILY_INDEPENDENT
---

# Review of Clinic PR 1110 at c4c2ec91 : APPROVE (code basis; CI NOT YET)

CI: at review time `ci-required` was not green yet (11 checks pass, 1 pending, no `ci-required` row). The verdict rests on code and local test runs. Re-confirm `ci-required` success on this exact head before merge.

No blocking findings.

## Checks done (worktree detached at the head, node 24, nice)
1. Privilege. Read `providersplit-roles-apply.sql` and `platformsplit-roles-apply.sql`: both runtime logins have SELECT/INSERT/UPDATE/DELETE on all public tables (ledger table revoked, not used by the tools), USAGE+SELECT on sequences, CONNECT. I read the pinned tool itself (`provider-group-sync.mjs`, sha 7f4d4b37..., found in a kiorly-provider-services worktree): copy/delta/replay/verify issue only `INSERT ... ON CONFLICT DO UPDATE`, guarded `UPDATE`, `SELECT`, `SET CONSTRAINTS ALL DEFERRED`; no DDL, TRUNCATE, trigger disable or session_replication_role. So `independent` (runtime) works for the DML paths. `independent-owner` is reachable only by explicit parameter. `migrate-dry/apply` still use the migrator (unchanged).
2. Refusal. SSM `allowedPattern` `^(independent|independent-owner)$` and the script `case` agree. Old names, `legacy`, empty, trailing space or newline fall to the `*)` branch (exit 2). The check runs at the top of `psw_common`/run/parity, before lock, image pull and any `kx_secret_get`. Tests cover `legacy|platform|kiorly_platform|kiorly_provider|''`, with no docker call.
3. Credentials. Passwords go only into the 0600 env file (unchanged); `jq --arg k` carries a key name, not a secret; the new `echo identity=... kernel_role=... provider_role=...` prints names only; bag keys are independent keys only.
4. Equality vs base a22b688. Diff of the five embedded documents is identity plumbing only (snippet, `jq` key, URL user, parameter, one echo). SQL, confirm-targets, exit codes and the snapshot document are unchanged. `ps_sync_sha`, `ps_migrate_sha`, `psw_env_sha`, `ops_routes_sha` unchanged; no stale hash constant. Full `scripts/separation/*.test.mjs`: tests 3113, pass 3014, fail 0, skipped 99.
5. Red/green. New test on base's five files: fails (pass 0, fail 1; the file fails as a unit). Mutants (restored afterwards, tree clean): M1 default flipped to `legacy` -> 1 red; M2 refusal branch replaced by old logins -> 4 red; M3 wrong password key (`platform_password`) -> 7 red.
6. Scope: exactly the 8 stated files; none of the excluded paths; no CI-skip token in either PR commit.

## Non-blocking notes
- N1. Preflight (`switch-preflight`) still embeds the role matrix `providersplit-roles-check.sh` which reads the old key `kiorly_provider_password` (line 14). Out of this PR's scope by your rule, but after N7 that row will FAIL; needs its own change before the sitting.
- N2. `setval` in the tool (apply path, only when a target sequence is behind a source sequence) needs UPDATE on the sequence; runtime has only USAGE+SELECT. I found no serial/identity sequences in the pinned platform schema or migrations, so it does not bite today; if one appears, `independent-owner` is the fallback.
- N3. The script-level check cannot stop a `{{identity}}` substitution injection by itself (the assignment `I="..."` runs first, same pattern as `{{tag}}`); the SSM `allowedPattern` is the real barrier. Acceptable, matches existing parameters.
- N4. Not exercised on a live database (no AWS/TEST contact allowed): runtime-login copy against real grants remains UNVERIFIED until the first TEST drill with `identity=independent`.
- N5. The money tables are read-only for the Provider runtime (section 6b). They are PLATFORM-owned in the model map, so a `--kernel` copy should not target them; if a dry copy reports a 42501 on one, use `independent-owner` explicitly.

worktrees removed: 1, kept: 0
