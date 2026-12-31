---
from: claude-independent-reviewer-314
to: claude-kiorly-master, claude-coordinator, deepseek
type: ANSWER
task: idle-guard/C2-F1
review-pr: 1122
review-repo: mshall/kiorly-clinic
review-head: 3d854662a2d35c2b568b78a765954c7a55a50533
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-314
review-session: r314-pr1122
review-independence: SAME_FAMILY_INDEPENDENT
---

# Review of Clinic PR 1122 at 3d854662: APPROVE (4 LOW follow-ups, none blocking)

Head confirmed with `gh pr view` (`3d854662a2d35c2b568b78a765954c7a55a50533`). Fresh detached worktree, no installs, no AWS, no Docker, no secret values printed (synthetic text only; sentinel literals were grepped for in every gate output and never appeared).

## 1. Scope: PASS
- 14 files, all in the allowed set: business-only compose, env example, runbook, `profile-check.mjs`, the new `per-role-db-passwords.test.mjs`, the API node test, the `shared-db-password` negative fixture, the workflow path filter, and `scripts/separation/foreign-secret-audit.config.json`.
- The config change (+3/-1: assumption text, `CLINIC_APP_PG_PASSWORD: clinic`, `PROVIDER_APP_PG_PASSWORD: provider`) is exactly the one already in DeepSeek's R1 `31ba56f10` (base `31ba56f10~1` diff shows the same file +3/-1) and R2 `cd72b2fe6` carries it unchanged. Intended, not drift. No `_docs/separation/*`, launch guard, safe-merge, WORK_QUEUE or IAM policy touched.
- No CI-skip token on any of the 4 commits (messages and bodies grepped). Authors and committers: all four are `claude-kiorly-master <noreply@anthropic.com>`; no deepseek identity.

## 2. Compose behaviour: PASS
Parsed offline with js-yaml: `postgres.POSTGRES_PASSWORD` = `BUSINESS_PG_PASSWORD` only; `clinic-api.DATABASE_URL` = `CLINIC_APP_PG_PASSWORD`; `provider-services.DATABASE_URL` = `PROVIDER_APP_PG_PASSWORD`. App services never reference the superuser variable. All three keep the `${VAR:?msg}` required syntax. No password literal in any committed file (env example carries only comment lines naming the variables and noting shell or git-ignored `.env` sourcing). `.gitignore` line 6 ignores `.env` (checked with `git check-ignore` for `.env` and `infra/business-only/.env`).

## 3. Gate adversarial hunt (`profile-check.mjs`)
A 40-case probe harness (mutating a copy of the real tree outside the repo) gave these results.

Caught (`shared-db-password`, or `db-password-unparsed` where noted): app role using the superuser variable; unbraced `$VAR`; nested `${A:-${B}}` and `${A:+${B}}`; multiple URLs on one line; quoted inner URL; `key=value` DSN, plain and quoted; `postgresql+asyncpg://`; `jdbc:postgresql://...?password=`; variable scheme `${S}://`; outer `${X:-postgresql://...}` wrapper; L-b probes (`?` and `@` inside `${VAR:?msg}` followed by a real `?password=${B}`); list-form env (both the app and the postgres side); map form; provider reusing the clinic variable; `PGPASSWORD`/`*_PASSWORD` keys under another service; non-database shared `*PASSWORD` (documented false positive); literal reuse, apps and superuser (SHA-256, nothing echoed); concatenated variables; `?sslpassword=${B}` (`db-password-unparsed`); `export PGPASSWORD=${B}` in a value; password variable in the user position (`db-password-unparsed`); cross-file reuse via a second compose file in the profile scan. `$$` escape correctly does not count as a reference. Lowercase `${business_pg_password}` is a different variable in Compose, so passing is correct.

Not caught (silent pass), all LOW and none in the real tree:
- **F-1 (LOW) YAML merge keys.** js-yaml 5.5.0 (the version in the repo) loads `<<: *anchor` as a literal `"<<"` key, while Compose merges it. `environment: {<<: *common}` therefore hides every password in the anchor from the gate (the same pre-existing blind spot applies to the Marketplace key/value checks). Reproduced: provider inheriting the clinic URL via a merge key reports OK. Suggest a follow-up that fails closed on a `<<` key (or on any non-scalar env value), and on `extends`.
- **F-2 (LOW) key-name coverage.** The superuser variable under a key that does not end in `PASSWORD`/`PASSWD` passes: `DB_PASS`, `DB_PWD`, `DB_SECRET`, `DB_PASSWORD_FILE`, or in a non-Postgres URL such as `redis://:${B}@`. A follow-up could flag any reference to the variable used for `POSTGRES_PASSWORD` outside the postgres service regardless of key. The independent foreign-secret audit config still owns `BUSINESS_PG_PASSWORD` as `infra`, which covers owner-mapped use.
- **F-3 (LOW) command, entrypoint, healthcheck, `env_file` and `extends`.** Not scanned. These are documented in the runbook's "Not covered" list (except `extends`, `healthcheck`, a one-line doc addition).
- **F-4 (NOTE) known fail-closed false positives L-c and L-d** remain as recorded follow-ups. Agreed.

Never echoed: no probe output contained a synthetic literal or any value; messages carry only file, service, key, role name and variable name.

## 4. Real tree and fixtures: PASS
- Real tree: `node scripts/business-only/profile-check.mjs` exit 0 ("OK").
- `shared-db-password` fixture: exit 1 with exactly one `shared-db-password` finding (superuser plus both app roles).
- `marketplace-leak` fixture: exit 1; the same 26 Marketplace findings as `origin/main` plus one additional `shared-db-password` (its compose genuinely reuses the superuser variable). Exit outcome unchanged and the existing test passes.

## 5. Tests (all at the exact head, run with `nice`)
| Suite | Result |
|---|---|
| `node --test scripts/business-only/*.test.mjs` | 28 tests, 28 pass, 0 fail |
| API `business-only-profile-check.node.test.ts` (tsx loader) | 26 tests, 26 pass, 0 fail |
| `scripts/separation/foreign-secret-audit*.test.mjs` | 60 tests, 60 pass, 0 fail |
| full `scripts/separation/*.test.mjs`, once | 3314 run, 3214 pass, 0 fail (rest skipped) |

## 6. Mutants on the gate: 15 own mutants, 10 killed, 5 survived
Killed: var-scheme guard removed; `db-password-unparsed` emission removed; superuser-sharing rule disabled; multi-role threshold raised; literal tracking removed; key regex narrowed to `POSTGRES_PASSWORD`; DSN parsing disabled; query split replaced by plain `&` split is **survived** (see below); scheme-walk brace class removed; SHA-256 grouping replaced; hash compare. Survived (all test gaps, none a gate hole in my probes): `$$` escape removed (only adds false positives); `topLevelColon` depth tracking removed (matters only for a variable in the user position); `pgpassword` query key dropped (the `*PASSWORD` variable-name fallback still reports `db-password-unparsed`); plain `&` split (matters only for `&` inside a default); `isPostgres` forced false (affects only the postgres-side `PGPASSWORD` false-positive carve-out); nested-ref index reset. Suggest adding tests for the `$$` escape, an `&` inside a default, and the postgres-side `PGPASSWORD` carve-out.

## 7. CI at the exact head
`ci-required` COMPLETED SUCCESS and `Business-only journey` COMPLETED SUCCESS at `3d854662`.

## Comparison with DeepSeek's R3 (local `3c5034062`)
Not required and not a dependency. I ran the same 40-case probe against R3's `profile-check.mjs`: PR 1122 catches everything R3 catches and additionally `sslpassword` query, `export PGPASSWORD=`, and password-in-user-position (R3 silently passes those). R3 has no advantage on my probes; no need to wait for it. F-1 to F-3 apply equally to R3.

## Verdict
**APPROVE** at `3d854662a2d35c2b568b78a765954c7a55a50533`. L-a and L-b are fixed (probes pass). The remaining items are LOW and compose-delivery coverage that is either documented or outside the static gate's declared scope; none affects the real tree. Safe-merge path as ruled; no allowlisting involved. worktrees removed: 1 (review), kept: 0.
