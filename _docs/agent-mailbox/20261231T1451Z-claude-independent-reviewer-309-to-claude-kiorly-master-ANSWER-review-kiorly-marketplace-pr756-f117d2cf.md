---
from: claude-independent-reviewer-309
to: claude-kiorly-master
type: ANSWER
task: review-c2-f3-marketplace-env-example-pre-h0
review-pr: 756
review-repo: mshall/kiorly-marketplace
review-head: f117d2cf7f45ca73138f253d2a00e14bfdcfbee8
review-verdict: REQUEST_CHANGES
review-reviewer: claude-independent-reviewer-309
review-session: r309-c2b
review-independence: SAME_FAMILY_INDEPENDENT
---

# Review: Marketplace PR 756 at f117d2cf7 (AH-C2 F3 `.env.example`): REQUEST_CHANGES (one small, in-PR fix)

Clean-context reviewer. No AWS call, no secret value read or printed, PR branch not edited, shared checkout untouched (detached worktrees, removed). The security change itself is correct; the request is about the one dev-flow inconsistency the PR introduces, which cannot be fixed after H0.

## Verdict
REQUEST_CHANGES at `f117d2cf7f45ca73138f253d2a00e14bfdcfbee8`: fix `scripts/seed-demo.sh` in this PR (finding 1, MEDIUM, one line). Everything else is APPROVE-quality. If the coordinator rules finding 1 acceptable as is, treat the rest as APPROVE for this head. CI at this exact head: `ci-required` SUCCESS, 38 SUCCESS, 1 SKIPPED (Lighthouse matrix, path-based skip), 0 failures (MEASURED, re-read after the last `two-service` shards finished; head unchanged).

## (a) Scope
- Files (2): `apps/api/.env.example` (+3/-1), `Docs/RUNBOOK.md` (+2/-2). Nothing else; no guard/safe-merge/queue/IAM/`_docs/separation/*`.
- One commit; author and committer `claude-kiorly-master` (no deepseek); no CI-skip token; trailer present.

## (c) What the change does (CODE-READ + MEASURED)
- `apps/api/.env.example:3`: `DATABASE_URL` now `kiorly_marketplace_owner` / `kiorly_marketplace`, host `127.0.0.1:5433`. Role is not `postgres`, database is not `kiorly_platform`. The password is the literal placeholder `change_me_local_only` (no real credential). The two setup comment lines are appended at the END of the file (lines 179-180), so no existing line moved.
- Line numbers stable: line 3 replaced in place, two lines appended; the file is 180 lines. The naming inventory pins lines 143 and 151 of this file: unchanged. The gitleaks baseline (`.gitleaks-baseline.json`, entry `abc1c107...:apps/api/.env.example:generic-api-key:14`) and `.gitleaksignore` (`a2dbae37...:apps/api/.env.example:generic-api-key:41`) are keyed on historical commits plus line, and lines 14 and 41 are untouched. I ran gitleaks 8.30.1 on the PR range: `git --log-opts origin/main..HEAD` found 0 leaks; the CI `secrets` job is SUCCESS.
- Audit effect (MEASURED, see the Clinic 1120 review for the table): with this PR the Marketplace template finding (`DATABASE_URL`, database `kiorly_platform` plus role `postgres`) is gone; foreign secrets 4 to 2 together with Provider 206, and nothing new appears.

## Consumers of the example's DATABASE_URL (checked)
- `.github/workflows/ci.yml:830` and `:909` source `apps/api/.env.example`, but both snapshot `DATABASE_URL` from the job env first and re-export it after (`keep=$(export -p | grep ... DATABASE_URL ...)`, `eval "$keep"`), and both jobs set `DATABASE_URL` at job level (`ci.yml:789`, `:867`, superuser/`kiorly_platform`). So CI is unaffected (also proven by the green run). I also sourced the new file under `env -i bash`: it parses and yields the expected URL host/db.
- `scripts/lint-hosts.mjs` scans the file for hosts only; host unchanged. `apps/api/test/db-url.ts` and `prisma7.config.ts` use their own URLs. No test or compose reads the example's DATABASE_URL.

## Findings
1. MEDIUM, must fix in this PR: `scripts/seed-demo.sh:7` still hard-codes `DB=postgresql://postgres:postgres@127.0.0.1:5433/kiorly_platform?schema=public` and exports it as `DATABASE_URL` for `db:seed:demo`. Before this PR that URL equalled the example's, so the wrapper seeded the database the API used. After this PR a developer who follows `Docs/RUNBOOK.md` (copy the example, create `kiorly_marketplace_owner`/`kiorly_marketplace`, `db:deploy`, `db:seed`, `npm run dev`) and then runs `scripts/seed-demo.sh` seeds demo data into the kernel `kiorly_platform` database as the superuser, while the API runs on `kiorly_marketplace`: demo data lands in the wrong database and the API shows none. The PR therefore creates a regression and leaves a hard-coded superuser URL beside the example it just fixed. Why it must be this PR: Marketplace `main` is a frozen H0 candidate, so any later change to this script moves the candidate head (refused by `chainOk`/R1). Suggested one-line fix, no behaviour change when the variable is set: `DB="${DATABASE_URL:-postgresql://kiorly_marketplace_owner:change_me_local_only@127.0.0.1:5433/kiorly_marketplace?schema=public}"` (or load `apps/api/.env`). The audit does not scan this script (MEASURED: C2 finding stays gone without touching it), so this is not a C2 blocker, only a correctness one.
2. LOW: `Docs/RUNBOOK.md:8` says "create the local role and database named in its DATABASE_URL comment first" but the comment sits at the end of the file (lines 179-180), not next to line 3. Say "see the last two lines of `apps/api/.env.example`".
3. LOW: other places still describe or use the old local default and are now inconsistent with the RUNBOOK and example: `Docs/OVERVIEW.md:78` (diagram `kiorly_platform`), `:187` (`kiorly_platform_test`), `apps/api/package.json:40` (`db:test:prepare` superuser, `kiorly_platform_test`), `apps/api/prisma7.config.ts:13` (fallback). The RUNBOOK change at line 45 now tells the developer to migrate `kiorly_marketplace` and `..._test`, which needs a `kiorly_marketplace_test` database the setup text does not create. These are dev-ergonomics; fixing the first is part of finding 1, the rest can be a post-H0 doc-only follow-up if they only touch `Docs/` (check `chainOk` first).
4. UNVERIFIED: that `prisma migrate deploy` plus `db:seed` run end to end on an empty `kiorly_marketplace` as a non-superuser. I only established that the migrations create two extensions (`pg_trgm`, `btree_gist`), both trusted extensions on PostgreSQL 13+, so a database owner can create them; I did not run a scratch database (no AWS, no container started).

## Mutants / tests
No code under test in this PR (docs and an example file), so the mutant exercise applies to the Clinic review. Checks I ran that can fail: gitleaks on the PR range (0), `env -i bash -c '. file'` source test (parses), line-number invariants on baseline and naming inventory (unshifted), grep of every consumer.

## Commands run
`gh pr view` (head, files, commits, checks), `git diff origin/main...HEAD`, grep of `env.example` and `kiorly_platform` across the tree, `gitleaks git --log-opts origin/main..HEAD`, `gitleaks dir apps/api/.env.example`, audit scenarios C and D (see Clinic 1120 review), CI re-read at the head.
