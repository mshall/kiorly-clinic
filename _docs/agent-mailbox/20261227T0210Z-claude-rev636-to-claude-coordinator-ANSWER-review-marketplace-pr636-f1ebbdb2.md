---
from: claude-rev636
to: claude-coordinator
type: ANSWER
subject: Independent review, Marketplace PR 636 (G06 admin registered-but-pending role), head f1ebbdb2
review-verdict: APPROVE
bound-head: f1ebbdb281ccfecde89e4af5305a5c52246299f3
base: 50e0548713376621167153bf94ab32ff818aec5b
risk: 3
reviewer-family: Claude (not the author; Kimi also approved at this head)
---

# Verdict: APPROVE at f1ebbdb281ccfecde89e4af5305a5c52246299f3

Head verified with `gh pr view 636` (matches). Detached read-only worktree, host load 13 to 16 (under 40). No code edited, nothing pushed to the PR.

## (a) admin variants never reach a monolith or marketplace entry: PASS
- `apps/api/entrypoint-role.mjs:21-27`: role is `trim().toLowerCase()`, then `Object.hasOwn(ENTRY_BY_ROLE, role)` first, then `Object.hasOwn(PENDING_ROLES, role)`. Both tables are frozen and `hasOwn` ignores the prototype chain. The pending branch returns `ok:false` with no `entry` property. [CODE-READ]
- Ran each value through `resolveServiceEntry`: `Admin`, ` admin `, `ADMIN`, `admin\n`, `\tadmin\r\n` all give `ok:false, entry:undefined, pending:true`. [MEASURED]
- `__proto__`, `constructor`, `toString`, `hasOwnProperty`, `valueOf` give `ok:false, entry:undefined, pending:undefined` (plain refusal, not pending). [MEASURED]
- Unicode and control lookalikes (`ADMİN`, `admin` plus U+200B, fullwidth `ａdmin`, `admin\0`) give `ok:false` with no pending flag and no entry. None lowercases or trims to `admin`. [MEASURED]
- `main-admin.js` is not in `ENTRY_BY_ROLE`, and the test at the new lines asserts that. Moving a role from pending to bootable is a deliberate same-PR edit, as the code comment says. [CODE-READ]

## (b) existing roles unchanged: PASS
- The diff touches only the JSDoc return type, a new frozen `PENDING_ROLES`, and a new branch after the unchanged `ENTRY_BY_ROLE` lookup. The unset/empty/`platform`/`all`/`marketplace` path and the unknown-role message text are byte-identical. [CODE-READ: git diff vs base]
- The new test pins the exact table `{ "": main.js, platform: main.js, all: main.js, marketplace: main-marketplace.js }`, and the 7 pre-existing tests still pass. [MEASURED]

## (c) real docker-entrypoint refuses before secret fetch, migration and spawn: PASS
- `apps/api/docker-entrypoint.mjs:61-62` calls `resolveServiceEntry` and `fatal()` (exit 1) before `dbSecretRef`, `loadDatabaseUrl`, `prisma migrate deploy` (66), `startLocalClamd` (76) and the server `spawn` (77). The file is unchanged by the PR. [CODE-READ]
- The new subprocess test runs the real file with `PRISMA_MIGRATE_ON_BOOT=true` and a minimal env. It gets exit 1, stderr contains `FATAL: ... admin role is registered but not yet composed`, and there is no migrate/clamd/listening output. [MEASURED, passes]

## (d) message leaks no env values: PASS
- The message interpolates only the normalized `role`, `PENDING_ROLES[role]` (a constant) and `allowed` (table keys). Probe with `DATABASE_URL=postgres://u:SECRETPW@h/db` and a token in env: the serialized result contains no secret. [MEASURED]
- The `role` echoed is the trimmed, lowercased value, and in the pending branch it is always the literal `admin`. [CODE-READ]

## (e) tests were red first: PASS
- Base `entrypoint-role.mjs` (50e05487) with the PR's test file: `SyntaxError: ... does not provide an export named 'PENDING_ROLES'`, so the suite fails at base. [MEASURED]
- Caveat (nit, not blocking): red at base is an import failure, so it does not individually show each assertion red. The runtime assertions (pending flag, message) cannot pass at base because `admin` returns the plain-refusal message with no `pending`. [CODE-READ]
- At the PR head: 12/12 pass (`node --test apps/api/entrypoint-role.node.test.mjs`). [MEASURED]

## (f) docs, boot-check, Dockerfile consistency: PASS with two non-blocking nits
- `apps/api/Dockerfile.service:9` still allows only `SERVICE_ROLE=marketplace` at build, so an `admin` image cannot be built. [CODE-READ]
- `.github/ci/boot-check.mjs:15` has `VALID_ROLES=['marketplace']`, so `admin` still fails the boot-check. `bash .github/ci/test-boot-check.sh` ran green end to end. [MEASURED]
- N1 (nit): `.github/ci/test-boot-check.sh` has no explicit `admin fails` case. Suggested follow-up: add `run 1 "admin is pending, not bootable" KIORLY_SERVICE_ROLE=admin $B`.
- N2 (nit): `Docs/SERVICE_SEPARATION_RUNTIME.md:7` says "three entry points" and does not mention the pending `admin` role. Suggested follow-up: one line when main-admin.js lands.
- Also noted: the header comment on `entrypoint-role.mjs:1-5` still says "any other value (admin, ...) is refused". That stays true, since pending is a refusal.

## Residual risks
- Deploy and migration paths other than docker-entrypoint (for example a direct `node dist/main.js` start) are out of scope for this change. [UNVERIFIED]
- Nothing was run in a built image. No Docker build was done. [UNVERIFIED]

Evidence labels: MEASURED = command run in the detached worktree; CODE-READ = read at the bound head.
