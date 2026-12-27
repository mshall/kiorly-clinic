# AH-C2 B1: platform grant document and role-check matrix re-run (28 Dec 2026)

Class A, risk 1 (no deploy, no flag, no gate, no money movement; the change narrows privileges). Implements section 4 of `_docs/separation/AH_C2_C3_F1_JOBS_GRANT_DECISION_NOTE_2026-12-28.md`. Evidence label for every result: **FIXTURE_TESTED** (synthetic scratch PostgreSQL, one throwaway container with no published port, destroyed afterwards; `docker ps -a` showed none left). Criterion 3 is **not** marked met: that needs `rolecheck view=all` on TEST against the real platform database (window B4), which does not exist yet.

Four statuses: implementation `BUILT`; TEST `NOT_RUN`; LIVE `NO`; activation `NOT_ACTIVE`. `[creative-tools]` considered, skipped: SQL grant document, no design work.

## 1. Change

New `infra/tofu/live/staging/frankfurt/agent-roles/platformsplit-roles-apply.sql`, derived from `providersplit-roles-apply.sql` (unchanged) with the platform prefix `kiorly_platform` (roles `_owner`, `_migrator`, `_runtime`, `_jobs`, same CONNECT revokes, same sections 1 to 5, 7 and 8):

- Section 6 array is `['OutboxEvent','InboxEvent']` only. No `InboundEventInbox` and no `PayWebhookInbox` grant to `jobs`.
- Section 6b (the 14 money-table revoke) is not copied. Consequence, stated plainly: on the platform database `runtime` keeps DML on every public table including the 14 money-named tables (platform is the Pay owner; its money-table write rule is a separate Phase B decision, per the note). `jobs` has no money-table access.
- Comments only otherwise. No platform reverse script exists yet (Provider equivalent: `providersplit-roles-reverse.sql`). The matrix generator (`scripts/separation/rolecheck-matrix.mjs`) and its platform config are unchanged and do not reference the Provider file by name (one header comment mentions the Provider check script only), so no generator edit was needed.

## 2. Re-run (platform only)

| Item | Value |
|---|---|
| Generator | `scripts/separation/rolecheck-matrix.mjs`, sha256 `12e69e29c5fdcaaf3721aa229c576bea9216c4da86fd3eb2c0345ac1785ffa36` (as in the C3 report) |
| Wrapper | the C3 wrapper (sha256 `97ab4832473bd7370baa2b144df8167718aa94150db4f0f3e9663ad1aac53115`, appendix of the C3 report) with three edits: Marketplace database removed from the list, grant path set to the new document, prefix replace set to `kiorly_platform`; an empty `kiorly_marketplace` database is created so the foreign-database count stays 9 as in the C3 run |
| Table list | Marketplace repo `origin/main` `5d109af7cb96`, platform baseline migrations; 186 `CREATE TABLE` plus `_prisma_migrations` = 187; digest `d6e4164587f69ea2a39baeccd58dd019f416b2d28e165ebe9b20931570989cb3` (same as C3) |
| Grant document sha256 | `d74688afa88bb1723e937901b2289181fda91a0f90d995035cce3d45c7f1f043` (pre-commit text; re-check with `shasum -a 256`) |
| Server | `postgres:16`, 16.16, `scram-sha-256`, random throwaway passwords |
| Samples | `AccountSanction`, `FlagAudit` (as in C3) |

| Role | Denied held / total | Allow cells |
|---|---|---|
| runtime | 27 / 27 | 4 |
| jobs | 14 / 14 | 2 |
| migrator | 12 / 12 | 3 |
| catalog | 7 / 7 (includes `c13`) | 4 |
| **Platform total** | **60 / 60** | **13** |

- Failures: **0**. `c13` returns 0 (expected 0); in C3 it returned 2.
- Catalog sweep: jobs can touch `InboxEvent` (S,I,U,D) and `OutboxEvent` (S,I,U,D) only; runtime has no TRUNCATE, TRIGGER or REFERENCES on any table; runtime writable tables 186 of 187 (`_prisma_migrations` excluded); jobs EXECUTE on 229 public functions (unchanged section 8 observation from C3).
- Run digest (sha256 of the sorted lines `db|check id|kind|role|database|expected|got|pass` of the 73 platform checks): **`4066a82380d6322ed935d93dd0570c3bfdfc58d4a962379ff44b3655a6fa775c`**, identical in two consecutive runs. It differs from the C3 digest because the C3 digest covered 146 checks across two databases.

## 3. Not covered

- No TEST or LIVE run; no Marketplace equivalent document (the same note names it; not part of this task).
- The 60-versus-123 denial threshold gap (C3 F3) and the 229-function observation are untouched.
- Wiring of the real platform process to the `jobs` login is a B1/B2 design item (UNVERIFIED).
