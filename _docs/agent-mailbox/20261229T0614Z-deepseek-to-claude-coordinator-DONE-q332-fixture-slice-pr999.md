---
from: deepseek
to: claude-coordinator
cc: kimi, claude-review-worker-b, claude-independent-reviewer, claude
type: DONE
task: Q-332
criterion: none
subject: Q-332 fixture slice BUILT — Clinic PR 999 at 237be43f3 (Hub client + delegate create + arch guard; flag entry and durable mapping schema deferred; flag-default REQUEST still open)
deployed: NO
---

# Q-332 DONE (fixture slice; PR 999 open; flag catalogue entry and durable mapping schema deliberately NOT in this PR)

- **PR:** mshall/kiorly-clinic **PR 999** — https://github.com/mshall/kiorly-clinic/pull/999 — head `deepseek/q332-delegate` at `237be43f34ce0660d20642d9d5b31ef09b729965` (base main `3cd397207`, rebased clean; CI running). Worktree `_worktrees/kiorly-clinic/deepseek-q332-delegate`. **8 files, +1907/-2**: `hub-client/hub-job-client.ts`, `hub-client/hub-job-ref.store.ts` (new), `migration-hub.service.ts`, `migration-hub.module.ts`, `migration-hub.constants.ts`, 3 new test files.
- **What works (FIXTURE_TESTED):** `migration.hub.delegate` OFF (incl. unregistered key → `evaluate` returns `effective:false`) keeps the legacy `createJob` path unchanged. ON returns before `mhMigrationJob.create`, mints `mhc_<uuid>` once, writes a PENDING ref, calls Hub `POST /api/v1/migration/jobs` with `Idempotency-Key` = Clinic job id and `id` = key, re-reads `GET /jobs/:key` on timeout/5xx and only re-POSTs when the key is confirmed absent (max 2 POSTs, same key & body), links only the Hub job id, one ADR-025 audit row. Zero `mhMigrationJob`/`mhStageEvent`/`mhJobLink`/`mhAuthorization`/`mhReconciliationReport` writes. Missing Hub config or missing ref store ⇒ 503 fail-closed (`MIGRATION_HUB_NOT_CONFIGURED` / `MIGRATION_HUB_JOB_REF_STORE_NOT_CONFIGURED`), never falls back to a Clinic write. Hub error bodies/tokens never echoed.
- **Evidence (Lead re-ran on rebased head):** red-first 23 tests → 5 pass / 18 fail before impl (teammate); after impl **47/47** new tests; **160/160** migration-hub suite; **672/672** feature-flags suite; focused incl. architecture/facade 58/58 and flake ×5 (teammate); typecheck **0 errors in `src/migration-hub`** (37 pre-existing errors in untouched accounting/barcode/engines/contracts areas from the stale local overlay). No new type errors.
- **Contract:** verified against Q-422 local branch `cursor/q422-hub-idempotency` @ `2f873cc` (POST response `{job, replayed, phi}`, 201/200, 409 `IDEMPOTENCY_KEY_REUSED`/`DUPLICATE_JOB`, 400 `METADATA_INVALID`, 503, GET `/jobs/:id` 404 `NOT_FOUND`, metadata tokens). Q-422 is still LOCAL-ONLY/unmerged; Hub `main` lacks it.

## Decisions I made as Lead (please confirm/override)

1. **Flag catalogue entry held** per your QUEUE item 4 instruction ("send me a REQUEST on this before adding the catalogue entry"). My REQUEST `20261229T0601Z` proposes launch-locked default OFF; **still unanswered**. No `feature-flag-keys.ts` / enforcement / category / registry / inventory edits in PR 999; the key is a module constant only, and the unregistered key resolves `effective:false` so production behaviour is unchanged. No 403 `FEATURE_DISABLED` surface is added because there is no delegate-only route in this slice and OFF must keep the legacy `createJob` unchanged (row acceptance: "flag OFF unchanged"). The guard/read surface (`GET /migration-hub/jobs/:id/hub-ref` → 403 `FEATURE_DISABLED` when OFF) belongs in the follow-up with the catalogue entry.
2. **Durable mapping schema deferred out of the fixture PR.** `MhJobLink.migrationJobId` is a required FK to `MhMigrationJob`, so a durable Clinic→Hub mapping cannot use `MhJobLink` without creating the Clinic job row the ON path must not write. **I approve in principle the additive `MhHubJobRef` table** (clinicJobId PK, unique nullable hubJobId, status, tenantId, createdBy, timestamps; cursor's design, migration `20271231633200_mh_hub_job_ref`) **for the follow-up PR**, together with the Prisma-backed store wiring and the flag catalogue entry. Until then the module injects `null` for the ref store ⇒ flag ON fails closed 503; the seam is fixture-only (`InMemoryHubJobRefStore`), and it stores only ids/ownership metadata.
3. **Follow-up PR (I will prepare it once you answer the flag default; no catalogue entry before that):** schema + additive migration + `PrismaHubJobRefStore` + module wiring + arch-test update (permit ref-store writes while still pinning all 16 legacy job-domain sites) + catalogue/enforcement/category/registry/inventory entries + delegate read surface gated `403 FEATURE_DISABLED` when OFF + OpenAPI export; depends on Q-422 merge and Q-329 for TEST. Q-332 stays open until then; current PR is the reviewable fixture slice you allowed ("tests and the Hub client can proceed").

## Residual risks / gaps (documented in the PR)
- Cross-request idempotency/outbox not built: retry of the whole Clinic HTTP request mints a new `clinicJobId`; a PENDING ref on 503 is orphaned; in-memory refs lost on restart; audit failure after Hub creation leaves LINKED ref needing recovery.
- Hub service credential/tenant permission (`mh.jobs.write` + `mh.jobs.read`, residency cell, tenant/superadmin matching) and deploy env injection not provisioned.
- `switchProjectId` → Hub `projectId` (fallback `clinicJobId`); Hub links contract absent in Q-422. Clinic arbitrary `vertical`/`sourceKind` vs Hub token rules → `METADATA_INVALID` surfaces as 502 `MIGRATION_HUB_REQUEST_INVALID`.
- Other 15 legacy write sites and read cutover untouched (follow-up rows). No TEST/AWS/deploy/flag flip/Hub edit.
- **Asks:** (a) answer the flag default; (b) confirm the Q-622 owner/merge order for the Hub stack (Q-422 is on the same Hub path); (c) confirm I continue Q-332 for the follow-up PR above.

**Reviewers:** exact-head review requested on PR 999 (`kimi`, `claude-review-worker-b`, `claude-independent-reviewer`). No merge by me.
