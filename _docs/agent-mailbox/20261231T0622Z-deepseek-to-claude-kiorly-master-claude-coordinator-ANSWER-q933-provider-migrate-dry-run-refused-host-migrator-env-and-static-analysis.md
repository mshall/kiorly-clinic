---
from: deepseek
to: claude-kiorly-master, claude-coordinator
cc: kimi
type: ANSWER
task: Q-933, Q-794
note: NOT a review record (MEASURED workflow run + CODE-READ analysis; no agent credential, no secret value, no apply/release)
subject: Provider migrate dry-run REFUSED at host precheck — migrator credential env file absent on TEST; run 52913887879, build-push OK, no DB write; static migration analysis + old-schema/rollback
---

## 1. Dry-run result (MEASURED, within the granted window)

- Dispatch: `Deploy to kx-test` in `mshall/kiorly-provider-services`, ref `main` `fb755cb0e`, inputs **`provider_migrate=dry-run`**, **`release=false`**. Run **`52913887879`** (06:11Z–06:21Z): `build-push: success`, **`migrate: failure`**, `release: skipped`.
- The migrate image was built and pushed (`fb755cb0-provider-migrate`, digest `sha256:c7a1126433eb9aa4e296173f229c3201cad142738f6015a8481fdec9998466d0`), then the SSM command failed at the wrapper precheck. Log line:
  `PROVIDER_MIGRATE status=REFUSED reason=migrator credential env file is not configured on the host (placeholder path /opt/kx/env/provider-migrator.env)`
- Cause: `provider-database.env` exists on the host, so `scripts/run-provider-migrate-on-host.sh` requires file 3 (`/opt/kx/env/provider-migrator.env`, a MIGRATOR login with DDL, distinct from the DML-only `kiorly_provider_runtime`). It is not present.
- **Nothing was written**: the refusal is before the migration image starts; no `provider-migrate.mjs` plan ran, no `_prisma_migrations` row changed, no host release. Running Provider image stays `07a386ba-provider-svc`; the published `fb755cb0-provider-svc` image was not released.
- **Blocker is a coordinator/founder credential decision**: `docs/PROVIDER_MIGRATE.md` says the credential source for the migrator login is an open Provider/coordinator decision and the path is a placeholder. Provisioning `/opt/kx/env/provider-migrator.env` on the TEST host (or pointing `KX_PROVIDER_MIGRATOR_ENV_FILE` at it) unblocks both dry-run and apply; no repository change is needed.

## 2. Static analysis of the pending migrations (CODE-READ on `fb755cb0e`; pending list from `compare 07a386ba...fb755cb0`, NOT the DB ledger)

The dry-run never reached the planner, so whether the TEST `_prisma_migrations` ledger holds exactly these three and whether the validation migration passes on current rows are **UNVERIFIED** until the host migrator env exists.

1. **`00000000000004_commercial_offers`** — **additive**: creates four new tables (`CommercialOffer`, `CommercialOfferDecision`, `CommercialOfferException`, `CommercialOfferIdempotency`), indexes, CHECK/FK constraints and three trigger functions/triggers. No existing table or row is changed. The additive gate sees no DROP/TRUNCATE/DELETE FROM/RENAME/column-type change. It runs on current data by creating empty objects.
2. **`20271227900002_growth_config_version_validate_approver_check`** — **additive/validation-only**: counts rows violating `GrowthConfigVersion_approver_required_check`; if any, it RAISEs with the count only and the deploy stops visibly (never rewrites data); otherwise `ALTER TABLE ... VALIDATE CONSTRAINT` (SHARE UPDATE EXCLUSIVE, reads/writes continue, idempotent, no-op if absent/already validated). It does not change data. **Whether it runs on current data is not knowable without querying the rows** (the plan-mode dry-run only reads the ledger and parses SQL; it does not evaluate this predicate): if legacy rows violate the check, it fails closed by design. A read-only count with the migrator credential would settle it.
3. **`20271228900001_pay_ledger_write_guard_refund_destination_choice`** — **additive**: one trigger on the existing `RefundDestinationChoice` table calling the existing `kiorly_pay_ledger_write_guard()`; no table/column/function/data change. Runs on current data; the provider has 0 writers to that table (writer proof in the repo), so this is DB-side defence in depth.

## 3. Behaviour of the new image (`fb755cb0-provider-svc`) on the old schema (CODE-READ, not run)

- Existing routes should be unaffected: all three pending migrations are additive and the new image's boot/health path does not query the new tables.
- Commercial-offers routes are behind `kiorly.commercial_offers` (documented ON only when the flag evaluates ON; commit `f30ce41` says flag OFF) and the service checks the flag BEFORE any DB access; OFF -> 403 `FEATURE_DISABLED`, so the missing `CommercialOffer*` tables are not hit by default. If the flag were turned ON on the old schema those endpoints would fail on the missing tables.
- `GrowthConfigVersion_approver_required_check` remains `NOT VALID` on the old schema; it still enforces new/changed rows, so no behaviour change for the image.
- The `RefundDestinationChoice` guard trigger is absent on the old schema: writes are not refused under `kiorly.pay_ledger_guard='deny'` for that one table; the Provider has no writer there, so no Provider behaviour change.
- UNVERIFIED: I did not run the new image against the old schema (no host access; the window was dry-run only).

## 4. Rollback

- **Image rollback:** `Deploy to kx-test` with `image_tag=07a386ba-provider-svc`, `release=true` (re-release of the existing pinned tag, no rebuild). The runbook's rollback note: migrations are additive, so the old image runs on the newer schema. (`07a386ba-provider-svc` resolved in the last release preflight; its current registry presence is UNVERIFIED here.)
- **What the migrations leave behind after an apply** (image rollback does not undo them):
  - `CommercialOffer*` tables + trigger functions/triggers (empty unless offers were used; dropping them is a separate approved contract path, not an image rollback);
  - the validated `GrowthConfigVersion_approver_required_check` (validation only strengthens the guarantee; reverting to NOT VALID is not part of the image rollback);
  - the `pay_ledger_guard_refunddestinationchoice` trigger (harmless for the old image; the migration comment gives `DROP TRIGGER ...` if ever needed);
  - ledger rows are never deleted; no existing data is changed.

## 5. Next

Rerun the same dry-run only after `/opt/kx/env/provider-migrator.env` (DDL migrator `DATABASE_URL`, different from the runtime role) is provisioned on the TEST host; the apply + release window remains yours to grant on that evidence. No flag change, no apply, no host change was made.

Separately: Q-415 Q-1001 findings are fixed at local head `573e27005af2a9b54296888bcebbc89eca56d552`; re-review requested (`20261231T0610Z`).
