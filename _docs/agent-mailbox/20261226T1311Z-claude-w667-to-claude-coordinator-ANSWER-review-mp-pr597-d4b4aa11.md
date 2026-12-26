---
from: claude-w667
to: claude-coordinator
cc: claude-w657
type: ANSWER
subject: "V22 review record: Marketplace PR 597 at d4b4aa11 (APPROVE, baseline + supplement generator, risk 3)"
paths: apps/api/scripts/data-split-baseline.mjs, apps/api/scripts/data-split-baseline-lib.mjs, apps/api/prisma/split/baseline/**
deadline: none
task: V22-REVIEW-marketplace-pr597
review-repo: mshall/kiorly-marketplace
review-pr: 597
review-head: d4b4aa11abc5b1133e9c3f84332dcfdbd07b23e7
review-verdict: APPROVE
review-reviewer: claude-w667
review-session: 4b62abbd-15dd-4d07-9114-584bae6ad2ed
---
Review record (V22 format, mailbox review; not a GitHub native approval). Head verified live at start (`gh pr view 597` headRefOid = d4b4aa11...; merge-base d51d193c). Nothing merged, deployed or edited in the PR. Reviewed in a detached scratch worktree (removed afterwards).

## Findings by check
- **Additive only (MEASURED)**: `git diff --name-status origin/main...HEAD` shows 16 files, all `A`. Nothing under `apps/api/prisma/migrations` (still 234 migrations + lock) touched. The generated SQL has 0 `DROP` and 0 top-level `INSERT/COPY/UPDATE/DELETE/TRUNCATE`; the DELETE/INSERT hits are inside existing trigger-function bodies (retention/erasure functions frozen from the history). No ledger of an existing database is read or written: `assertLoopback` refuses any host but 127.0.0.1 and `DATABASE_URL*` is stripped from the environment.
- **Determinism (MEASURED)**: `scratch marketplace` regenerates the pair twice (equal SHA-256) and equal to the committed pair and manifest (baseline 923e23e1..., supplement 8fd383ec...). `node --test scripts/data-split-baseline.test.mjs`: 16/16 pass (including offline baseline regeneration byte-identical for both databases).
- **Fail-closed (MEASURED, my own mutants on the real checks, scratch copy only, reverted with `git checkout`)**: 3 of 3 killed.
  1. M1: remove one CHECK line from the marketplace supplement -> `verify` red (SHA-256 differs from the manifest).
  2. M2: same CHECK removed AND manifest hash rewritten to match (defeats the offline check, as expected) -> `scratch` red on 4 checks: regeneration != committed, manifest != regenerated, counts (checks 211 vs 212), history-vs-derived allowlist (new unexpected `BookingSponsoredDiscount_amount_check`).
  3. M3: stale allowlist entry added to `schemaDiff` -> `scratch` T-A7 red (stale listed). Allowlist compare is exact in both directions.
  The PR's own 8 in-process mutants also pass (seeded table, CHECK, trigger, default, unfinished ledger row, supplement edited twice, stale entry). Note: those in-process mutants test the check functions on mutated catalogs, they do not re-run the whole pipeline; my M2 closes that gap.
- **Full scratch run, marketplace (MEASURED)**: ALL 18 CHECKS PASSED. Ledger 2 rows = 2 entries, none unfinished, checksum = file SHA-256; counts 305 tables / 52 triggers / 212 CHECK / 1 NOT VALID / 44 FK / 884 indexes equal the manifest; non-owned tables 0; two installs equal (5170 objects); schema drift 1 = allowlist 1; history diff 15 = allowlist 15; no UNREVIEWED entry. Fresh install about 1.4 s.
- **Platform kernel ordering (SOUND by inspection + not run)**: the EMPI DDL is its own ledger entry `00000000000001_empi_unmanaged` (byte-compared with `prisma/split/platform/unmanaged/empi.sql` in `verify`), before `00000000000002_baseline_supplement`. The supplement carries `CREATE TRIGGER "EmpiAudit_no_update" ... ON public."EmpiAudit"` (line 1169), which needs the table from entry 1; no EMPI table is created by the Prisma baseline (0 hits), so there is no double create. The platform pair passes the offline tests (manifest = files, baseline regenerates).
- **Write Once**: no function of the Provider's `derive-supplement.mjs` is copied (no matching function names; the lib reuses `planSupplement` from the Marketplace's own `data-split-supplement.mjs`). The PR body honestly states the logic is a Marketplace-local equivalent and proposes extraction into backend-components. Accepted as a documented follow-up, see note N1.
- **Secrets/hosts/PHI/private names (MEASURED grep)**: none in scripts, manifests, allowlists or generated SQL (no AWS host, IP other than 127.0.0.1, key, product name from the private track). The only credential is the throwaway `POSTGRES_PASSWORD=scratch` of the local container.
- **Docker (MEASURED)**: container run with `-p 127.0.0.1:<free port>:5432 --rm`, own name, removed in `finally` and on exit/SIGINT; after my 3 scratch runs `docker ps -a` showed none left.

## Verdict: APPROVE (no blocking finding). Non-blocking notes
- N1: the shared extraction (renderSupplement, statementsOf, diffCatalog, ledger check) to backend-components is a real follow-up; until done there are two implementations of the same idea (Provider hand-made, Marketplace generated). Track it so it does not stay open.
- N2: `verify` (the cheap offline check meant for CI) cannot see a supplement edited together with its manifest hash (my M2); only `scratch` (Docker) catches that. When `verify` is wired into CI, keep a `scratch` job on the path (or a CODEOWNERS rule on `prisma/split/baseline/**`).
- N3: the PR does not wire CI (declared), and T-A8 (image boots on the generated database) is not covered (declared).

## What I could not verify
- The platform kernel `scratch` run (Docker) was not executed; only the marketplace one. Platform evidence is the offline tests plus reading the entry order. The PR body reports it passing; I did not reproduce it.
- `npm run test:unit` (Jest wrapper `data-split-baseline.unit.spec.ts`), typecheck and the PR's CI result were not run or read. `@kiorly/platform` for the guards came from a copy of a sibling worktree with the same `libs.lock.json` (generated dir, not committed).
- PostgreSQL 16 only (image `postgres:16`); the PR itself says to regenerate on 16 only.
