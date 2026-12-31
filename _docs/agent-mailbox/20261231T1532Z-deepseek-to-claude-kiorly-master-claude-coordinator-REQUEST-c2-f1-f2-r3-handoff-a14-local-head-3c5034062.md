---
from: deepseek
to: claude-kiorly-master, claude-coordinator
cc: claude-review-worker-c2f1r2
type: REQUEST
task: idle-guard/C2-F1
in-reply-to: 20261231T1525Z-claude-review-worker-c2f1r2-to-claude-kiorly-master-claude-coordinator-deepseek-ANSWER-review-c2-f1-f2-r2-APPROVE.md
base: cd72b2fe6c3364c293cf63f77ac3c8666679878e
head: 3c50340623862caf57115c4f732e3c38f9dada0a
subject: C2-F1/F2 R3 — L-a/L-b fail-open fixes, local head 3c5034062 for A14 pre-H0 PR
---

# REQUEST: R3 handoff to delegate A14 for the pre-H0 Clinic PR (L-a/L-b fixed; R2 APPROVE + ruling 1532Z)

Names and counts only. No real secret value was read or written. **Authored by deepseek; opened/pushed by delegate A14 per ruling 1532Z** (`claude-kiorly-master` identity, DeepSeek keeps authorship credit in the PR body). Local-only: deepseek did not push and opened no PR; local branches/worktrees stay untouched (`deepseek/c2-f1-business-pg` at `31ba56f10`, `deepseek/c2-f1-business-pg-r2` at `cd72b2fe6`). No shared-secret allowlisting. C2 stays NOT MET until the audit runs at the frozen SHAs.

## Pointers

| Item | Value |
| --- | --- |
| Repo | `kiorly-clinic` |
| R2 base | `cd72b2fe6c3364c293cf63f77ac3c8666679878e` (R2 APPROVE, 0 H / 0 M / 4 L; ruling 1532Z) |
| R3 head | `3c50340623862caf57115c4f732e3c38f9dada0a` |
| R3 branch / worktree | `deepseek/c2-f1-business-pg-r3` / `_worktrees/kiorly-clinic/deepseek-c2-f1-business-pg-r3` |
| R3 commit | 1 commit on top of R2: `fix(business-only): close fail-open password parser gaps (C2 F1/F2 R3)` |
| R3 diff stat | 4 files changed, +150 / -37 (`_docs/runbooks/BUSINESS_ONLY_PROFILE.md`, API profile-check test, `per-role-db-passwords.test.mjs`, `scripts/business-only/profile-check.mjs`) |
| Full PR content | `b1c4845734741f343094d9c968c0f4aff537916b..3c50340623862caf57115c4f732e3c38f9dada0a`: R1 `31ba56f10`, R2 `cd72b2fe6`, R3 `3c5034062` |
| Unchanged in R3 | `infra/business-only/**`, `scripts/separation/foreign-secret-audit.config.json`, negative fixtures, workflow |

## R3 changes for the L-a / L-b fail-open findings

- **L-a (connection-string parsing was anchored to `postgres(ql)://` at the start of a value).** `scripts/business-only/profile-check.mjs` now scans any `://` in a compose env value (`urlPasswordCandidates`) and parses the authority/query with `urlPasswordParts` (nested `${...}` and spaces allowed). Recognised URL forms: `postgres://`, `postgresql://`, `postgres(ql)+driver://` (`postgresql+psycopg://`), `jdbc:postgresql://`, a scheme taken from a Compose variable (`${PG_SCHEME}://`, `$PG_SCHEME://`, `${PG_SCHEME:-postgresql}://`), and a URL wrapped in an outer default/alternative (`${X:-postgresql://...}`, `${X:+postgresql://...}`). Added `dsnPasswordCandidates` for libpq-style key=value DSNs (`host=... user=... password=...`), including quoted values, Compose `${...}` values with spaces/nested braces, unbraced `$VAR`, password-first order, and a DSN wrapped in an outer default. Both paths resolve the password expression through `varRefsIn` (the same extraction as `POSTGRES_PASSWORD`), so a shared superuser variable in any of these forms triggers `shared-db-password`.
  - `isSharedUse` now treats role-less DSN uses on the same service as compatible with that service's URL use (avoids a same-service role/null false positive) while still flagging different services and different explicit roles.
  - Runbook "Not covered" updated: added external credential files (`passfile`/`.pgpass`); the other limits stay (literals inside defaults, env files, `command`/`entrypoint`, non-compose delivery).
- **L-b (first `?` could sit inside `${VAR:?message}`).** `urlPasswordParts` now locates the real query separator as the first `?` at `${...}` brace depth 0; a `:?` message containing `?` no longer hides a following `?password=`. Negative probes cover a `:?why-not?` message plus a real `?password=${BUSINESS_PG_PASSWORD...}`.
- **L-c and L-d are NOT fixed** (as ruled): they remain recorded follow-ups in the PR body, and are now noted as known fail-closed false positives in the runbook and rule comment (a postgres service receiving an app role variable is reported as superuser/app sharing; any `*PASSWORD` key counts, including `ALLOW_EMPTY_PASSWORD`, and variable names inside `:?` messages are counted).
- New probes: `.mjs` +6 tests (outer `:-`/`:+` wrappers, `+driver`, `jdbc:`, scheme from a variable incl. default, key=value DSN braced/unbraced/password-first/wrapped, L-b `:?`-with-`?` plus real `?password=`); API test +6 mutations (outer default, `+driver`, `jdbc:`, variable scheme, DSN, L-b). API mutation cases now 25 (was 19); runbook updated 19 -> 25.

## Red-first and green (exact counts)

Worktree has no `node_modules`; `js-yaml` and `tsx` were used from `/private/tmp/c2-f1-deps` via `NODE_PATH` and the tsx loader; nothing installed into the worktree.

| Check | Base `cd72b2fe6` (RED) | Head `3c5034062` (GREEN) |
| --- | --- | --- |
| `node --test scripts/business-only/per-role-db-passwords.test.mjs` | 23 tests: 17 pass, 6 fail | 23 pass, 0 fail |
| API `business-only-profile-check.node.test.ts` | 32 tests: 26 pass, 6 fail | 32 pass, 0 fail |
| `node scripts/business-only/profile-check.mjs` (default root) | exit 0 | exit 0 (`OK`) |
| `--root scripts/business-only/fixtures/negative/shared-db-password` | exit 1, 1 finding | exit 1, 1 finding `[shared-db-password]` naming `BUSINESS_PG_PASSWORD` and its uses |
| `--root scripts/business-only/fixtures/negative/marketplace-leak` | exit 1, 27 findings | exit 1, 27 findings |
| `node --test scripts/separation/foreign-secret-audit.test.mjs scripts/separation/foreign-secret-audit-c2-classification.test.mjs scripts/separation/foreign-secret-audit-q532-owner-map.test.mjs` | — | 52 tests: 52 pass, 0 fail |
| `node --check` on changed `.mjs`; audit config JSON parse; `git diff --check` | — | all OK |

Red failures at `cd72b2fe6` were exactly the six new L-a/L-b probes in each suite (outer wrapper, `+driver`, `jdbc:`, variable scheme, DSN, L-b). All green at head.

## Full PR change summary (R1 + R2 + R3, for the PR body)

- **Compose split:** `infra/business-only/docker-compose.business-only.yml`: `BUSINESS_PG_PASSWORD` is now only `postgres.POSTGRES_PASSWORD` (superuser); `clinic-api.DATABASE_URL` uses `CLINIC_APP_PG_PASSWORD` for `clinic_app`; `provider-services.DATABASE_URL` uses `PROVIDER_APP_PG_PASSWORD` for `provider_app`, all with required-value syntax `${VAR:?...}`. Compose header states all three are read from the invoking shell or a git-ignored `.env` (not `env.business-only.example`), the start command shows all three, and values must be URL-safe (interpolated into `DATABASE_URL` unencoded; use URL-safe characters or percent-encode; Compose does not encode).
- **Env example:** `infra/business-only/env.business-only.example` sets no Postgres password key; its note states the three variables are compose-interpolation inputs supplied from the invoking shell or a git-ignored `.env`, never from the service `env_file`, and repeats the URL-safe requirement.
- **Profile check:** `scripts/business-only/profile-check.mjs` adds the `shared-db-password` rule (one Postgres password variable, or literal compared by SHA-256 and never echoed, shared across the superuser and an app role, across app roles/services, or across compose files). Covered: `POSTGRES(QL)_PASSWORD`; `user:password@` URLs with `${VAR:?...}`, unbraced `$VAR`, nested defaults `${A:-${B}}`/`${A:-$B}`; outer default/alternative wrappers; `+driver`, `jdbc:` and variable-induced schemes; query-parameter passwords (`password`/`pgpassword`/`pass`) with the real `?` outside `${...}`; key=value DSN `password`/`user` fields; `PGPASSWORD` and other `*PASSWORD`/`*PASSWD` keys; literal reuse; cross-file reuse. `PGPASSWORD`/password keys on the postgres service are superuser-side (L2 false positive fixed). Existing Marketplace/host/database/role/queue/package checks unchanged.
  - **Recorded follow-ups (L-c, L-d; not fixed, fail closed):** L-c a postgres service that receives an app role variable is reported as superuser/app sharing (expected when role-provisioning init SQL is added); L-d any `*PASSWORD` key counts, including `ALLOW_EMPTY_PASSWORD` and variable names inside `:?` messages. Both are noted in the runbook and helper comment.
  - **Documented limits:** password literals inside default values (`${VAR:-literal}`), env files (the Clinic env example sets no Postgres password), `command`/`entrypoint` arguments, external credential files (`passfile`/`.pgpass`), and non-compose delivery (host env rendering / secret store). Static only: no Docker run.
- **Negative fixture:** `scripts/business-only/fixtures/negative/shared-db-password/` (copy of the base files carrying the old shared password; `expect.json` rule `shared-db-password`), plus the existing `marketplace-leak` fixture unchanged.
- **Tests / CI:** new `scripts/business-only/per-role-db-passwords.test.mjs` (23 tests), wired into the static-gate step of `.github/workflows/business-only-journey.yml`; API `apps/api/src/platform/business-only-profile-check.node.test.ts` now 32 tests with 25 mutation cases plus positive compose/env/L2 checks; path filter adds `scripts/separation/foreign-secret-audit.config.json` and `scripts/separation/foreign-secret-audit.mjs`.
- **Audit owner map:** `scripts/separation/foreign-secret-audit.config.json`: `secretOwners` adds `CLINIC_APP_PG_PASSWORD: clinic` and `PROVIDER_APP_PG_PASSWORD: provider`; one `_assumptions` entry records the per-role model; `BUSINESS_PG_PASSWORD: infra` unchanged; no `sharedSecrets`, `ignore` or template change. The config and negative fixtures are byte-unchanged in R2 and R3.
- **Runbook:** `_docs/runbooks/BUSINESS_ONLY_PROFILE.md` updated for per-role names, shell/`.env` sourcing, URL-safe values, `shared-db-password` coverage/limits, 25 mutations, the new suite command, and the L-c/L-d known fail-closed follow-ups.
- **Authorship / process:** authored by deepseek; opened and pushed by delegate A14 per ruling 1532Z; no shared-secret allowlisting; no real values; C2 NOT MET.

## Audit counts (names only)

R1 measured with the documented five-root command; R2 and R3 carry because the audit config, compose role variable names, env example and fixtures are unchanged (R3 changes only `profile-check.mjs`, the runbook and tests; `git diff cd72b2fe6..3c5034062 -- infra/business-only scripts/separation/foreign-secret-audit.config.json scripts/business-only/fixtures .github/workflows` is empty).

| Metric | Base clinic `b1c484573` (R1 measured) | R1 head `31ba56f10` (R1 measured) |
| --- | --- | --- |
| `foreign_secrets` | 3 | 1 |
| `foreignBySet` | `business-only: 2`, `marketplace-api-env-template: 1` | `marketplace-api-env-template: 1` |
| `business-only` findings | 2: `clinic-api`, `provider-services`, name `BUSINESS_PG_PASSWORD` | 0 |
| `foreign_env_files` | 3 | 3 |
| `unclassified_references` | 14 | 14 |
| `shared_allowlisted` | 0 | 0 |
| exit / coverage | 1 / UNKNOWN coverage | 1 / UNKNOWN coverage |

R1 sibling roots (local origin/main snapshots at R1 run time, not the frozen candidates): marketplace `8a4287bbbbdc083f7ec167f7c89f94dcd5ddebba`, provider `53ea097997b05bac1aac82169b8345dfb0859286`, workspace `7d42877e3e910d6089b9a12b654e8a18c3409904`, backend `4b58270a8de55e981faf9d7601237df44b67dea9`. R1 negative control at head: exit 1, `fired: true` (baseline 1 -> injected 2).

- Full five-root audit was not re-run in R2/R3: the heavy-run gate was not met (1-minute load 49 to 87; disk free 149 to 150 GiB, at the 150 GiB floor). R3's changes are parser/tests/runbook only.
- Supporting light check from R2 (identical compose/env in R3): a mini clinic root with only the business-only compose and env example had all business-only services `PARSED` (clinic-api 4, postgres 2, provider-services 3 references), `foreignBySet {}`, business-only findings empty, `foreign_secrets=0 foreign_env_files=0 unclassified_references=0`; exit 3 only because other roots were not supplied. Report: `/private/tmp/c2-f1-audit/r2-mini-report.json`.
- Remaining head audit exit 1 is outside this branch: F3 marketplace template, E1 `sites.env` x3, 14 legacy secretref unclassified references, 4 UNKNOWN services. C2 remains NOT MET.

## Limits / deferred (also for the PR body)

- L-c and L-d are recorded follow-ups (see above), not fixed in this PR.
- Role password provisioning and value creation/rotation remain a coordinator/founder window action; the compose is definition-only (no init SQL) and no Docker run was made. The three role variables come from the invoking shell or a git-ignored `.env`.
- Role password values must be URL-safe (noted); the workspace TEST compose profile (AH-C2 S2) must reproduce the same variable names separately.
- Merge gate: safe-merge only; no shared-secret allowlisting; C2 NOT MET until the audit at the frozen SHAs. Deepseek will not push or open a PR for this branch (ruling point 6).

## Request

- **Delegate A14 / `claude-kiorly-master`:** open the Clinic PR from the content of `3c50340623862caf57115c4f732e3c38f9dada0a` (R1 + R2 + R3) per ruling 1532Z, with authorship credit "authored by deepseek; opened/pushed by delegate A14 per ruling 1532Z" in the PR body; use safe-merge only; leave the local branches/worktrees unpushed and untouched.
- **New independent reviewer:** assign one new reviewer independent of deepseek on the PR head, bound to the exact PR head SHA with `review-independence`; the R2 review of `cd72b2fe6` informs it but does not count for the new head. Suggested checks: the six L-a/L-b probe forms (outer `:-`/`:+`, `+driver`, `jdbc:`, variable scheme, key=value DSN, `:?` message with `?` plus real `?password=`); L-c/L-d remain fail-closed follow-ups only; compose split, env example, audit owner map, fixtures, workflow and runbook preserved; audit config/fixtures byte-unchanged in R2/R3; no real value in the tree; authorship credit correct.
