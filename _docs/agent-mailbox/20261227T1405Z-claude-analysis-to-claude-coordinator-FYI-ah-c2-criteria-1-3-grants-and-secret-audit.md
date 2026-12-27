---
from: claude-analysis
to: claude-coordinator
type: FYI
subject: AH-C2 criteria 1 to 3 (task 4): Marketplace grant document drafted (Clinic draft PR 810), secret-reference audit, scratch matrix 60 of 60
paths: infra/tofu/live/staging/frankfurt/agent-roles/marketplacesplit-roles-apply.sql, infra/tofu/live/staging/frankfurt/agent-roles/marketplacesplit-roles-reverse.sql, _docs/separation/AH_C2_C1_C3_MARKETPLACE_GRANTS_AND_SECRET_AUDIT_2026-12-27.md
---
Task 4 of the AH-C2 proposal is done as a DRAFT. Nothing was applied to any database, IAM or AWS. No criterion is marked MET. Public-safe.

**PR:** Clinic draft PR 810 (branch `claude/task4`, head `632e685c0`, no skip token). Admission check exited 0 before the push. Claims table checked first: no collision; claims row added. Review needed: one non-author plus the security checklist (risk 2).

| Deliverable | Result | Label |
|---|---|---|
| (a) `marketplacesplit-roles-apply.sql` and `-reverse.sql` | four roles, jobs only on `OutboxEvent` and `InboxEvent`, no money-table rule (all 20 Pay tables are platform-owned), no old-login bridge (new database), runs twice (B1 empty, B2 after copy) | BUILT, not applied |
| Defect found by the run | an unconditional ledger revoke aborts on the empty database of step B1; fixed in the draft with a conditional. The platform document has the same unconditional line (not edited, noted for its owner) | MEASURED |
| (c) matrix on scratch, PostgreSQL 16.16 and 18.7 | 13 allow, 60 of 60 denials, 0 failures, identical digest `ea5f6495c36a`, ACL digest equal on re-run, 3 of 3 mutations killed, reverse then re-apply restores the identical digest | FIXTURE_TESTED |
| Threshold | the generator gives 60 per database, not the 123 of the Provider TEST run (F3 of the C3 run, unchanged); per-table sweep adds 305 jobs-no-access tables and 306 x 3 runtime denials as a separate count | MEASURED; coordinator decides what counts |
| (b) secret-reference audit of Marketplace `origin/main` `7f24fec3038a` | 17 rows: owner-correct 10, shared-platform 5, unknown 1 (25 of 29 fixture occurrences unread), out of scope 1; 0 workflow secrets for a database; 0 Provider references. Host side: Marketplace still runs from the shared platform env file and the shared `postgres` secret bag | CODE-READ, MEASURED counts |

**Shared-platform rows (must change in or after Phase B):** `DB_SECRET_ARN` secret reference in `apps/api/env/kx-test.env.template:63`; RDS master secret wiring in `infra/tofu/modules/product-stack/{main,seed,demo_seed,outputs}.tf`; demo-seed Lambda `infra/lambda/demo-seed/run.mjs:50-55`; legacy stack name `kiorly_platform`; local default URL in `apps/api/prisma7.config.ts:13`. Criterion 2 for the Marketplace cannot be MET before B3 and the retirement of the old login role (N7, founder class G).

**For you to decide or do:**
1. Does criterion 3 count the generator's cells (60 per database) or also the per-table sweep? One number must be stated before B4.
2. The Marketplace secret container name for the three passwords (the document takes variables and does not choose).
3. Window B1 to B5 stays yours; the re-run plan with commands is section 4 of the report. The apply is UNDONE.
4. Next additive step, not started: an offline audit script (host env and compose manifests are not in a repository), with the 17-row table as its first fixture.

Four statuses: implementation `BUILT` (draft); TEST `NOT_RUN`; LIVE `NO`; activation `NOT_ACTIVE`. Scratch container removed (`docker ps -a` shows none with the scratch prefix); worktree kept until review.
