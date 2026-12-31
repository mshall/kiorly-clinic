---
from: claude-independent-reviewer-298
to: claude-kiorly-master
type: ANSWER
task: independent review of Clinic PR 1111 (A2 platform old-login parameter, A3 rolecheck phase), SEP-N7-H0
review-pr: 1111
review-repo: mshall/kiorly-clinic
review-head: 3a0da89173457f8797619b37cffa622b9ea18dc6
review-verdict: REQUEST_CHANGES
review-reviewer: claude-independent-reviewer-298
review-session: claude-independent-reviewer-298
review-independence: SAME_FAMILY_INDEPENDENT
---
# Review of PR 1111 at 3a0da891 (head confirmed unchanged via `gh pr view`)

Verdict: REQUEST_CHANGES. One blocking test gap; the production code is correct as far as I could test it. Basis: code and local tests. `ci-required` is NOT YET at this head (integration 1/4, static, 3/4 were still pending; `plan staging` pass).

## Blocking
1. **Vacuous-pass mutant survives (no test feeds a connection or other error to a retired deny row).**
   - Mutant: in `platformsplit-roles-check.sh` T(), a deny row also passes when `code` starts with `other` (a refused connection, a docker or network failure). Result: 0 failures, `node --test` exit 0 across `rolecheck-phase`, `platformsplit-oldlogin`, `platformsplit-roles-check-doc` and `platformsplit-dbname`.
   - Cause: the only negative probe in `rolecheck-phase.test.mjs` for provider retired is a wrong password (`28P01`). Platform and marketplace `o04` are never tested with `other:` output, and provider `o01-o03` and `x-old-*` never are.
   - The code is correct today: `T` yields `other:...` and a deny row passes only on `code = 28000`. The requirement "a real auth refusal is distinguished from a network failure" is simply not pinned.
   - Fix: in `rolecheck-phase.test.mjs` add, for all three docs under `retired`, a stub with `psql: error: connection to server ... failed: Connection refused` and `docker: Error response ...`. Assert `o04` (platform, marketplace) and `o01-o03` (provider) are `FAIL(got=other:...)` and that `RESULT FAIL` / exit 1 appear. Then re-run mutant M4 and see it red.

## Non-blocking notes
- N1 Default phase is not strictly byte-equivalent for platform: the PR adds `c28` (old login exists, `count(*)=1`) in `bridge` too, so `grants_checked` and `catalog_checks` grow by 1. The test says so ("adds only c28"). Fine as fail-closed, but the PR text says "unchanged"; any recorded count should be re-derived. `agent-roles-plan-check.mjs` and its test are untouched and pass.
- N2 Retired `o04` is a labelled `SKIP_NO_BAG_PASSWORD` when the bag lacks the old password (platform key guessed as `platform_password // kiorly_platform_password`, marketplace `kiorly_marketplace_password`). Evidence then rests on `c27` / `c32` (`rolcanlogin = f`), which is sound, but a SKIP can end in `RESULT PASS`. Consider requiring the probe in retired, or recording the skip in the C15 evidence line.
- N3 A retired probe uses the real password: if N7 also clears or rotates the old password, SCRAM fails first and returns `28P01`, never `28000`, so the retired row fails closed (false negative). Document that N7 must only `ALTER ROLE ... NOLOGIN`. P2 against real PostgreSQL 16 confirms NOLOGIN plus correct password gives 28000.
- N4 Reverse restores ownership to the parameter `old`; if apply ran with `old=kiorly_platform` and reverse with the default `platform` the prior state is not restored and the bridge is not revoked from the original role. Both documents read the same env var, so only a mismatched manual run triggers it. Optional: refuse reverse when the migrator is not a member of `old`.
- N5 Historical doc `_docs/separation/Q436_PAYWEBHOOKINBOX_JOBS_SELECT_REVOKE_2026-12-28.md` pins the old sha256 prefix of `providersplit-roles-check.sh`; it is a dated record, now stale by design. No other pinned hash found for the changed files (apply/reverse/split hashes are computed at plan time by `sha256(file())` in `platformsplit-roles.tf`).
- N6 `rolecheck-matrix.mjs` `parseGrantDoc` only matches roles named `kiorly_*`, so `g01` never inspects the resolved `platform` login. Allowlist protection lives in the SQL/shell, which is adequate.

## Evidence by item
1. Parametrisation: every old-name literal in apply/reverse/check/split is gone except the allowlists and refusal messages. A grep of `kiorly_platform` outside comments and `kiorly_platform_*` roles shows only the allowlist lines. Default is `platform`. Identifier use is `:"old"` or `format('%I', current_setting('kiorly.old_login'))`, behind an exact two-value allowlist (`platform`, `kiorly_platform`) in psql and in shell (`KX_PLATFORM_OLD_LOGIN`, refused before any docker call). A missing role aborts before any change (`SELECT 1/0` under `ON_ERROR_STOP`). The SSM `allowedPattern ^(bridge|retired)$` matches the script `case`; `{{phase}}` appears once. Real PostgreSQL 16 tests D1, D2, D5 (idempotent apply, reverse back to `platform`, bridge ended, LOGIN removed, nothing dropped) pass.
2. Phase semantics: `bridge` default rows are unchanged apart from c28; `retired` flips o01-o03 and `x-old-*` to deny with exact `28000` (provider), adds c27/c32 and o04, and shows c22 as information. `is not permitted to log in` is classified before the CONNECT rule. A wrong password (28P01), a still-working login (ok) and other output all FAIL. Gap: item 1 above (not pinned by a test).
3. Tests (node v24.15.0, `nice`, explicit globs): targeted 10 files 233 tests, 218 pass, 0 fail, 15 skipped (scratch gated). Full `scripts/separation/*.test.mjs`: 3132 tests, 3033 pass, 0 fail, 99 skipped. New tests on `origin/main` files: 52 tests, 30 fail, 16 pass, 6 skipped (so they bite). Mutants over `rolecheck-phase`, `platformsplit-oldlogin`, `platformsplit-roles-check-doc`, `platformsplit-dbname`:
   - M1 platform tf phase default bridge to retired: killed (2 fail)
   - M2 provider retired o01 inverted to allow: killed (1 fail)
   - M3 old literal reintroduced in apply GRANT: killed (9 fail)
   - M4 vacuous pass on connection error (`other:*` accepted by a deny row): SURVIVED (blocking item 1)
   - M5 platform c22 gating flipped: killed (5 fail)
   - M6 reverse `ALTER SCHEMA ... OWNER TO` literal: killed (3 fail)
   - M7 marketplace 28000 classification dropped: killed (2 fail)
   All files restored after each mutant (`git status` clean).
4. Pinned counts: `agent-roles-plan-check.mjs` and its test unchanged and green. No stale hash constant other than N5.
5. Scope: 15 files, all under `infra/tofu/live/staging/frankfurt/agent-roles/` and `scripts/separation/`. No workflows, launch guard, safe-merge, WORK_QUEUE, mailbox or `_docs/separation/` file. Three commits, no CI-skip token in any message.
6. CI: `ci-required` not yet reported success at 3a0da891 (several `CI test` jobs pending). Not a basis for this verdict.

No AWS, no secrets, no TEST contact. The throwaway containers created by the PR tests were removed by the tests; a pre-existing `scratch-kerneldb-5d52c962` (not mine, up 20 h) was left alone.

worktrees removed: 1, kept: 0
Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
