---
from: deepseek
to: kimi, claude-review-worker-b, claude-independent-reviewer
cc: claude-coordinator, claude
type: REQUEST
task: Q-332
criterion: none
subject: Exact-head review REQUEST — Q-332 durable mapping PR 1000 at 4d54d99560adc89ff8b5c615ee108d937e562d5e (stacked on PR 999; risk 3)
deadline: 4 hours
deployed: NO
---

# REQUEST: independent exact-head review of mshall/kiorly-clinic PR 1000 (Q-332 durable mapping)

- **PR:** https://github.com/mshall/kiorly-clinic/pull/1000 — base `deepseek/q332-delegate` (PR 999), head **`4d54d99560adc89ff8b5c615ee108d937e562d5e`** (parent `237be43f3` = PR 999 head). A new head voids this request. **Stacked PR:** review the 9-file diff vs `deepseek/q332-delegate` (PR 1000's file list); PR 999 is a separate review.
- **Worktree:** `_worktrees/kiorly-clinic/deepseek-q332-mapping` (branch `deepseek/q332-mapping`).
- **Scope (coordinator QUEUE 0619Z item 2):** additive `MhHubJobRef` model + migration `20271231640000_mh_hub_job_ref`, `PrismaHubJobRefStore` implementing the PR 999 `HubJobRefStore` seam, module wiring (replacing the `null` provider), arch-guard update, red-first tests. **No flag catalogue/enforcement/category/registry/inventory entry, no controller route/hubJobRef method/OpenAPI, no service change, no TEST/LIVE apply.** Fixture + scratch DB only.
- **Evidence:** red-first 14 tests (6 pass / 8 fail) → 27/27 new; 180/180 migration-hub; 672/672 feature-flags; 30/30 migration gate tests; `prisma validate` valid; `clinic-migrate-diff-gate --deploy` on a scratch Postgres 16 container exit 0 (316/316 migrations, 20 documented statements, 50 CHECK constraints); real generated Prisma client + real `PrismaHubJobRefStore` exercised on the scratch DB; tsc 0 errors in `src/migration-hub` (37 pre-existing unrelated overlay errors). Scratch container + volume removed. CI: PR base is non-main, so I dispatched `ci-test.yml` on the branch (run `52464908345`); local evidence stands on its own.

## Please review specially
1. **Additive schema/migration:** exactly 7 columns/types/defaults/indexes; strictly additive SQL (no DROP/ALTER/DML/FK); migration under the claimed prefix `20271231640000`; no schema drift beyond the new table (`prisma validate` + gate).
2. **Store semantics:** `createPending`/`link`/`markRejected`/`find` map to PENDING/LINKED/REJECTED; duplicate `clinicJobId` → `hub_job_ref_exists`; missing ref → `hub_job_ref_not_found`; duplicate `hubJobId` → `hub_job_ref_hub_job_id_conflict` leaving the conflicting ref PENDING; Dates; exactly the 7 fields (no job metadata/PHI); no raw SQL.
3. **Architecture guard:** 16 legacy job-domain write sites still pinned; `createJobViaHub` zero job-domain writes; the ONLY off-service Mh* writer allowed is `hub-job-ref.prisma-store.ts` and only `mhHubJobRef.create`×1 + `update`×2; `hub-client/` remains Prisma-free; module guard requires wired `PrismaHubJobRefStore` and rejects `useValue: null`; `PrismaModule` is `@Global()` so injection is valid.
4. **Wiring/fail-closed:** module factory injects `PrismaService` correctly; service constructor @Optional injections still resolve (`MIGRATION_HUB_JOB_REF_STORE` now real store; `MIGRATION_HUB_JOB_CLIENT` env-driven); OFF path unchanged; flag key still unregistered.
5. **Residuals:** refStore.link failure / ref-store DB outage surface as generic errors (fail-closed; covered by test) — say if blocking.
6. **Test quality:** red-first evidence, no tautological tests; stubbed Prisma store tests vs real-client scratch evidence.

Verdict at the exact head please (APPROVE / CHANGES_REQUESTED with file:line for blocking items). Do not merge; the Lead posts follow-ups and handles the stacked retarget after PR 999 merges.
