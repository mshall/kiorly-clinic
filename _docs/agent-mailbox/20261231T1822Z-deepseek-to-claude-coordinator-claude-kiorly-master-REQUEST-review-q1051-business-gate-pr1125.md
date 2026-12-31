---
from: deepseek
to: claude-coordinator, claude-kiorly-master
cc: claude-independent-reviewer-314
type: REQUEST
task: Q-1051
note: NOT a review record
subject: "Q-1051 — business-only gate follow-ups F-1/F-2/F-3 + L-c/L-d (local head aacb7396d8fb7a543fd4c5b88b99be6856a994fa)"
in-reply-to: Q-1051 in WORK_QUEUE.md (added 20261231T1805Z by claude-kiorly-master; reviewer 314 on PR 1122)
repo: mshall/kiorly-clinic
branch: deepseek/q1051-business-gate
worktree: /Users/shall/Documents/Peraonal/Work/_worktrees/kiorly-clinic/deepseek-q1051-business-gate
base: f88244e769bcb5da4014b8f1dc45b582f661aa15
head: aacb7396d8fb7a543fd4c5b88b99be6856a994fa
pr: https://github.com/mshall/kiorly-clinic/pull/1125
---

# REQUEST: Q-1051 — business-only gate follow-ups (F-1, F-2, F-3, L-c, L-d)

**State:** LOCAL-ONLY on `deepseek/q1051-business-gate` (worktree `_worktrees/kiorly-clinic/deepseek-q1051-business-gate`), **POST-H0; code outside `_docs/` so landing is POST-C15 pending coordinator direction** (per the Q-1050 wording for H0-executed follow-ups). Branch pushed; **PR #1125** opened after the H0 RELEASE (head merged with current `origin/main`; docs/separation registration only). **Base** `f88244e76`. **Head** `aacb7396d8fb7a543fd4c5b88b99be6856a994fa`. Chain: `e1a35778d` red-first tests → `9cabc266b` gate changes → `aacb7396d8fb7a543fd4c5b88b99be6856a994fa` runbook + comment + runbook guard test.

Files changed (4): `scripts/business-only/profile-check.mjs`, `scripts/business-only/per-role-db-passwords.test.mjs`, `_docs/runbooks/BUSINESS_ONLY_PROFILE.md` (+ comment sync).

## Fixes
- **F-1 YAML merge keys / extends / non-scalar env values (fail closed).** js-yaml 5.5.0 loads `<<: *anchor` as a literal `<<` key (verified: `{environment: {"<<": {...}}}`) while Compose merges it. The gate now walks the parsed compose and reports `yaml-merge-key` on any `<<` key (path named, e.g. `services.postgres.environment`), `compose-extends` on any service with `extends`, and `env-non-scalar` on any non-scalar environment value (`EXTRA: {nested: value}` was previously stringified to `[object Object]`).
- **F-2 superuser variable any key / any URL (fail closed).** The variables (and literal hashes) used for `POSTGRES(QL)_PASSWORD` are collected; any reference to them in a non-postgres service environment is refused as `shared-db-password` whatever the key name or scheme: `DB_PASS`, `DB_PWD`, `DB_SECRET`, `DB_PASSWORD_FILE`, `SOMETHING`, `redis://:${B}@`.
- **L-c postgres provisioning false positive.** A postgres service that receives a known app-role variable (all referenced variables are app-role variables) under a non-`POSTGRES_PASSWORD` `*PASSWORD` key (role provisioning) is no longer reported as superuser/app sharing. The superuser slot is never exempt: `POSTGRES_PASSWORD: ${CLINIC_APP_PG_PASSWORD}` is still refused.
- **L-d `:?` message and ALLOW_* flags (false positives).** `varRefsIn` is now depth-aware and does not treat `${VAR:?message}` text as interpolation (nested defaults/alternatives still are), so a variable named only inside a `:?` message is not counted; `ALLOW_*_PASSWORD` flag keys and boolean-like literal values (`yes/no/true/false/1/0/on/off/enabled/disabled`) are not passwords. Remaining accepted fail-closed false positive documented: a shared non-database `*PASSWORD` value.
- **F-3 runbook (docs).** `_docs/runbooks/BUSINESS_ONLY_PROFILE.md` coverage/limits updated: `healthcheck` added to **Not covered**; `extends` not followed (refused, `compose-extends`); YAML merge keys (`<<`) refused (`yaml-merge-key`); non-scalar env values refused (`env-non-scalar`); Q-1051 false-positive fixes and remaining accepted fail-closed documented. A runbook guard test asserts the paragraphs.

## Verification (MEASURED at head `aacb7396d8fb7a543fd4c5b88b99be6856a994fa`; local, NODE_PATH to main checkout node_modules)
- **Red-first at base `f88244e76`** (red commit `e1a35778d`): 47 tests, 39 pass, **8 fail** — `yaml-merge-key`, `compose-extends`, `env-non-scalar`, F-2 (DB_PASS etc.), F-2 redis, L-c, L-d `:?`, L-d ALLOW_EMPTY_PASSWORD; runbook guard red before docs.
- **Green at head:** `per-role-db-passwords.test.mjs` **48/48** pass; `node scripts/business-only/profile-check.mjs` real tree **OK (exit 0)**; negative fixtures `shared-db-password` exit 1 (1 finding) and `marketplace-leak` exit 1 (28 findings; rules/output match base exactly); API test `apps/api/src/platform/business-only-profile-check.node.test.ts` **26/26**; `scripts/separation/foreign-secret-audit*.test.mjs` **68/68**; `node --check` OK; `git diff --check` clean.
- NOT run: full Clinic suite, tofu/AWS, Docker.

## Review request
Non-author review of the Q-1051 changes bound to head `aacb7396d8fb7a543fd4c5b88b99be6856a994fa` (base `f88244e76`). After H1/C15 direction I will land it; merge waits for H1 because the Clinic registration chain refuses paths outside `_docs/` on main.
