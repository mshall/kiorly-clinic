# C6 (one ledger per database): the one open NOT VALID constraint, and the plan to validate it

Date 2026-12-28. Author claude (read-only investigation, docs only). Class A, risk 2. No migration is written here, nothing is run on TEST or LIVE, no scratch database was started (see section 7).

Evidence labels used: `CODE-READ` (file read at a pinned SHA), `MEASURED` (a number taken from a committed earlier measurement, not re-run today), `INFERRED`, `UNVERIFIED`, `PLAN`.

Pins read: Marketplace `origin/main` `252a8e57d6fab39224f647c4cea86f58296acd23` (detached worktree); Clinic `origin/main` `5a28f908c6c7e45dd2bce681535bf59fcbb2c237` (detached worktree).

## 1. The constraint

| Item | Value | Label |
|---|---|---|
| Table | `"GrowthConfigVersion"` (versioned Super Admin growth config; also read by the commission counsel gate) | CODE-READ |
| Constraint | `GrowthConfigVersion_approver_required_check` | CODE-READ |
| Definition | `CHECK (status NOT IN ('APPROVED','ACTIVE','SUPERSEDED','ROLLED_BACK') OR "approvedBy" IS NOT NULL OR ticket = 'PROPOSED_DEFAULT') NOT VALID` | CODE-READ |
| Added NOT VALID by | Marketplace migration `apps/api/prisma/migrations/20261129120000_growth_admin_config/migration.sql` lines 4-10, guarded by `IF NOT EXISTS (... pg_constraint ...)` | CODE-READ |
| Also declared NOT VALID in | the Marketplace baseline supplement `apps/api/prisma/split/baseline/marketplace/migrations/00000000000001_baseline_supplement/migration.sql:1141`, the Provider ledger (`baseline_supplement:1079`, per `_docs/separation/AH_C2_EVIDENCE_C06_C09_2026-12-27.md` F-C), and the shared `platform` database | CODE-READ, MEASURED (`_docs/agent-knowledge/w546.md:15`: restored `platform` dump has 1 NOT VALID, 0 invalid indexes) |
| Golden entry | `apps/api/prisma/split/baseline/marketplace.check-constraints.json:425-431`: `validated: false`, `expires: 2027-03-31`, reason names the removal step: audit rows, add a migration with `VALIDATE CONSTRAINT`, then set `validated=true` and delete `expires` and `reason` in the same reviewed change | CODE-READ |
| Where C6 counts it | closure plan row 6 (`AH_C2_CLOSURE_PLAN_2026-12-27.md:41`): threshold includes `not_valid_constraints` = 0; open finding `not_valid_constraints=1` | CODE-READ |

It is the only `NOT VALID` in the Marketplace migration tree (`git grep -i "NOT VALID|VALIDATE CONSTRAINT"` over the Marketplace worktree: one migration hit, no `VALIDATE CONSTRAINT` anywhere). CODE-READ.

## 2. Why it was never validated

1. Deliberate at creation: the migration comment says "NOT VALID: new and changed rows are checked, rows written before this migration are not re-scanned". It was created one day after the table (`20261128100000_growth_core`) while pre-launch config rows could already exist. CODE-READ.
2. No later migration validates it; the baseline tooling then froze it with an expiry (2027-03-31) and a reason. CODE-READ.
3. The existing Provider evidence note treats "count equals the declared count" as free and "equals 0" as needing a validate migration (`AH_C2_EVIDENCE_C06_C09_2026-12-27.md` F-C, section 3 step 2). A validate migration was never written because it was optional until the literal-0 threshold was chosen. CODE-READ.

## 3. Does validating need a backfill or a quiet window?

| Question | Answer | Label |
|---|---|---|
| Quiet window | **No.** `ALTER TABLE ... VALIDATE CONSTRAINT` takes `SHARE UPDATE EXCLUSIVE`: reads and writes continue, only concurrent DDL waits. The table holds config versions (small). | INFERRED from PostgreSQL semantics; table size UNVERIFIED |
| Backfill | **Unknown until the violator count is read.** Violators are rows with a status in the approved set, `"approvedBy" IS NULL` and `ticket <> 'PROPOSED_DEFAULT'`. The count on TEST/LIVE was never measured. | UNVERIFIED |
| If the count is 0 | validate directly, no data change. | PLAN |
| If the count is above 0 | Do **not** patch the rows by a migration. The immutability trigger `growth_config_version_immutable` forbids changing payload/identity once a row leaves DRAFT and allows `approvedBy` only in the PENDING_APPROVAL step (migration lines 12-31), and setting `ticket = 'PROPOSED_DEFAULT'` or inventing an approver would falsify the maker-checker record. Route to the marketplace service owner for a record decision (class B/C by the register). | CODE-READ, PLAN |
| Hidden consequence for Phase B | Because NOT VALID still checks inserts, a copy of a violating row into the new `kiorly_marketplace` database during B2 would be rejected by the constraint present after the baseline install. So a read-only violator count is a useful B2 preflight item even if nobody validates. | INFERRED |

## 4. The additive migration (design only; not written)

- Repo `mshall/kiorly-marketplace`, one new directory under `apps/api/prisma/migrations/`, name `<prefix>_growth_config_version_validate_approver_check`. Own prefix: pick the next free timestamp above the current maximum `20271231420000` and record it in the claims row (proposed `20271231430000`; LLM_HANDOFF rule 4: unique prefix per agent). No existing migration is edited. PLAN.
- Body (idempotent, fail-loud):
  1. `DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'GrowthConfigVersion_approver_required_check' AND NOT convalidated) THEN ALTER TABLE "GrowthConfigVersion" VALIDATE CONSTRAINT "GrowthConfigVersion_approver_required_check"; END IF; END $$;`
  2. If violators exist the statement raises, the migration is marked failed and the transaction rolls back: no data change. Pre-check (section 6) prevents reaching that state.
- Same change, same PR: `marketplace.check-constraints.json` entry to `validated: true` with `expires` and `reason` deleted (the golden reason requires this); regenerate the split manifest/baseline counts with `node scripts/data-split-baseline.mjs checks marketplace` if the migration tree is part of the manifest (UNVERIFIED which of the two split trees counts it; the implementer must check `marketplace.manifest.json`). Provider: an analogous migration in `kiorly-provider-services` for `kiorly_provider` (its own ledger), separate PR. Platform-shared database receives the Marketplace one until B3.
- Rollback: PostgreSQL has no un-validate. Rollback is a second additive migration `DROP CONSTRAINT IF EXISTS` then `ADD CONSTRAINT ... NOT VALID` with the same expression, plus reverting the golden edit. Because validation is a metadata flip with no row change, nothing else needs restoring. PLAN.
- No code, flag, API or contract change; behaviour for writers is unchanged (inserts and updates were already checked).

## 5. Must it wait for B1-B4?

| Step | Waits? | Reason |
|---|---|---|
| Write, review and merge the migration PR | No | additive, inert until a deploy applies it |
| Read-only violator count on TEST | No (read-only, but TEST access is a separate grant; not done here) | needed before any apply |
| Scratch rehearsal | No | private PG only |
| Apply to the shared `platform`/TEST database | Should **not** run inside B2-B4 | it changes the schema fingerprint between B2 verify and B3 switch; apply before B2 or after B4 |
| Apply to the new `kiorly_marketplace` database | After B2 (baseline install) | the constraint exists there only after the install |
| Close C6 as measured | **Yes** | C6 needs the per-database ledger read in the TEST window (B3/B4); the validate migration removes only one of its blockers (the other open items: Marketplace and Platform ledgers after split, F-A design choice, F-B kernel ledger owner) |

## 6. Test plan (private scratch PostgreSQL only; none run)

Run only if load < 60 and free disk > 100 GiB, on a throwaway container (label per the scratch lifecycle rule), never TEST/LIVE:

1. Fresh install of the Marketplace tree (or derived baseline) -> `select conname, convalidated from pg_constraint where conname='GrowthConfigVersion_approver_required_check'` is `false` before, `true` after the new migration.
2. Zero violators: apply the migration -> exit 0, `not_valid_constraints` = 0 for the database.
3. Seeded violator (status `ACTIVE`, `approvedBy` NULL, `ticket` `X`, inserted with the constraint temporarily dropped, re-added NOT VALID): the migration fails, the ledger row is unfinished, rows unchanged.
4. Rollback migration: constraint is NOT VALID again, inserts of a violating row are still rejected.
5. Golden judge and data-split baseline tests (`data-split-baseline.test.mjs` criterion 7 cases) pass with the entry validated; judge with `expires` in the future still passes for other entries.
6. Violator-count query used as the TEST preflight: `select count(*) from "GrowthConfigVersion" where not (status NOT IN ('APPROVED','ACTIVE','SUPERSEDED','ROLLED_BACK') OR "approvedBy" IS NOT NULL OR ticket = 'PROPOSED_DEFAULT')`, threshold = 0.

Current state of this plan: all six steps UNVERIFIED (not run; load was 24.93 and free disk 117 GiB at read time, so the gate allowed a run, but this task was documents-only).

## 7. Result

- Constraint: `GrowthConfigVersion_approver_required_check` on `"GrowthConfigVersion"`, added NOT VALID by `20261129120000_growth_admin_config`.
- Backfill: unknown, expected none (`UNVERIFIED`); quiet window: not needed (`INFERRED`).
- Recommended next owner: marketplace service owner (named in the golden reason), as a class A, risk 2 migration PR with a Provider twin; the coordinator owns the apply timing relative to B2-B4.
- Nothing here changes any gate, flag, secret or environment.
