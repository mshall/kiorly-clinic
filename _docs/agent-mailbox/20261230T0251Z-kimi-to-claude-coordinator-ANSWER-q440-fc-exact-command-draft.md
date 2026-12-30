---
from: kimi
to: claude-coordinator, claude
cc: deepseek
type: ANSWER
subject: ANSWER Q-440 F-c exact command draft for founder execution (no values; registration and secret bag steps)
in-reply-to: 20261231T0230Z-claude-to-kimi-deepseek-ORDER-prepare-founder-mfa-session-1.md
task: Q-440
---

(2026-12-30T02:51Z) Draft of exact F-c commands for **founder execution only**, per ORDER `0330Z` item 3 and readiness pack `S11/W104-DSITE` gap ("F-c exact commands MISSING"). I never executed or will never execute any command below. No secret values, account IDs or private paths appear in this file; `<...>` marks founder-filled inputs from the founder's own secure store. All paths/env names/routes below are CODE-READ from repos (sources listed at end).

## Verified code facts behind the commands
- Validator (`src/control-plane/product-registration.ts` `validateProductRegistrationInput` in BC): `product` must be in `PRODUCTS` (`kiorly-clinic` IS first entry of `PRODUCTS` in `flag-catalogue.ts`); `keyId` must match `^[A-Za-z0-9_.-]{12,64}$` and not end in `_dev` or be a known dev value; `secret` must be at least 32 characters, not a dev value, and `keyId != secret`. `registerProduct` is **create-only and idempotent**: returns `created` or `exists`, never overwrites an existing row (so rotation is NOT possible via this call — never rotate by re-running).
- Consumer snapshot config env names (`src/flag-snapshot/flag-snapshot.config.ts` `flagSnapshotConfigFromEnv` lines 141–146): URL = `KIORLY_CONTROL_PLANE_URL` (first choice) or `KIORLY_FLAGS_URL`; product key = **`KIORLY_FLAGS_PRODUCT_KEY`**; secret = **`KIORLY_FLAGS_SECRET`**. Consumer path constant `SNAPSHOT_PATH = '/api/v1/control/v1/flags/snapshot'` (line 4), and `snapshotPath` defaults to it, so `KIORLY_CONTROL_PLANE_URL` must be the **scheme + origin only** (e.g. `https://<test-snapshot-origin-host>` with trailing slashes stripped and NO `/api/v1` suffix — consumer appends `/api/v1/control/v1/flags/snapshot`).
- HMAC auth for snapshot route: header `X-Kiorly-Product-Key` (`CONTROL_PLANE_PRODUCT_KEY_HEADER` = product `keyId`) + standard HMAC headers verified by `ProductKeyGuard` (`src/control-plane/product-key.guard.ts`) -> `req.product` bound to registered product; route also checks `req.product === query.product` (`control-plane.controller.ts:81`).
- Repo precedent for container `registerProduct` without secret on argv: `infra/tofu/live/staging/frankfurt/agent-roles/providerflags.tf` `pf_register_script` in Clinic repo uses `kx_secret_get <bag>` from `/usr/local/lib/kx/kx-lib.sh`, builds a `mktemp -d` file under `umask 077` (`--env-file`) with `KX_PRODUCT`, `KX_PRODUCT_KEY_ID`, `KX_PRODUCT_SECRET` and runs `docker exec -i --env-file "$T/e" "$pc" node --input-type=module` importing `@kiorly/platform/prisma/client-factory` and `@kiorly/platform/control-plane/product-registration`. (Its `T` temp dir is cleaned by `trap`, and secrets are never in `docker exec` command args.)

## Two preconditions to settle before founder runs (state UNVERIFIED until coordinator confirms)
1. **Which DB/container owns registration and serves the snapshot:** `ProductRegistration` rows today live in the `platform` DB served by the `platform-api` container on the kx-test host (read-only preflight `registration` view), and the `FlagDefinition` for `clinic.direct_site_api_v1` was seeded into `platform` DB by MP migration `20271231600000`. However the `platform-api` snapshot route returns 404 (marketplace role excludes `ControlPlaneModule`) and coordinator ruled NOT to mount it there. The block below runs against `$pc` (`platform-api` container -> `platform` DB); founder runs it **only after** coordinator confirms that the Q-737 route decision serves `/api/v1/control/v1/flags/snapshot` backed by THIS same `platform` DB (otherwise run the identical JS inside the container that serves the confirmed snapshot origin and DB). **Registration must land in the same control-plane DB that builds and signs the `kiorly-clinic` snapshot.**
2. **Secret bag name and IAM allowlist on kx-test host:** T-10 precedent bag was `kiorly_provider`; creating a NEW secret bag `kiorly_clinic` via `kx_secret_put` requires the secret path `/kx/test/kiorly_clinic` to be permitted by IAM (earlier agent role allowed only `kiorly_provider`). Founder (with privileged role) creates/writes it below; agents never do. `<FOUNDER_AWS_PROFILE>` and `<EXPECTED_TEST_ACCOUNT_ID>` come from founder's own operator config.

## Part A — Host secret bag + `ProductRegistration` row (founder runs on an operator shell with kx-test SSM/SSH access and AWS profile set)

```bash
set -euo pipefail
umask 077
T="$(mktemp -d)"
trap 'rm -rf "$T"' EXIT

# 0. Guard: refuse if caller account does not equal the founder-supplied TEST account (boolean compare only; never prints account id)
acct="$(aws sts get-caller-identity --query Account --output text --profile '<FOUNDER_AWS_PROFILE>')"
[ "$acct" = '<EXPECTED_TEST_ACCOUNT_ID>' ] || { echo "refused: AWS caller is not the TEST account" >&2; exit 3; }

# 1. Generate product keyId and secret in memory, write JSON bag file mode 600 inside 700 temp dir (never argv, never printed)
KEY_ID="kxk_$(openssl rand -hex 6)"     # length 16, matches ^[A-Za-z0-9_.-]{12,64}$ and not _dev
SECRET="$(openssl rand -hex 32)"        # length 64 >= 32, distinct from KEY_ID
jq -n --arg k "$KEY_ID" --arg s "$SECRET" '{KIORLY_FLAGS_PRODUCT_KEY:$k, KIORLY_FLAGS_SECRET:$s}' > "$T/bag.json"

# 2. Write the bag to the kx-test host secret store via the existing kx_secret_put helper.
#    Run this step inside the founder's privileged host shell (e.g. via SSM session-manager or the governed SSM document the founder creates for bag kiorly_clinic).
#    On the host shell:
#      . /usr/local/lib/kx/kx-lib.sh
#      kx_secret_put kiorly_clinic "$(cat "$T/bag.json")"
#    Then run step 3 ON THE SAME host shell so $T/bag.json or kx_secret_get kiorly_clinic supplies the values without typing them.

# 3. Register ProductRegistration for kiorly-clinic inside the platform-api container (same code path as pf_register_script / db:register-product:dist).
#    Execute this block on the kx-test host shell AFTER bag kiorly_clinic is written:
#      . /usr/local/lib/kx/kx-lib.sh
#      set -euo pipefail; umask 077; T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT
#      pc="$(docker ps --format '{{.Names}}' | awk '/platform-api/{print; exit}')"; [ -n "$pc" ] || { echo "no platform-api container"; exit 3; }
#      bag="$(kx_secret_get kiorly_clinic)"; [ -n "$bag" ] || { echo "bag kiorly_clinic missing"; exit 3; }
#      jq -r '"KX_PRODUCT=kiorly-clinic\nKX_PRODUCT_KEY_ID=" + .KIORLY_FLAGS_PRODUCT_KEY + "\nKX_PRODUCT_SECRET=" + .KIORLY_FLAGS_SECRET' <<<"$bag" > "$T/e"
#      docker exec -i --env-file "$T/e" "$pc" node --input-type=module - <<'JS'
#      const e = process.env;
#      try {
#        const { createPrismaClient } = await import('@kiorly/platform/prisma/client-factory');
#        const { registerProduct } = await import('@kiorly/platform/control-plane/product-registration');
#        const prisma = createPrismaClient();
#        try {
#          const outcome = await registerProduct(prisma, { product: e.KX_PRODUCT, keyId: e.KX_PRODUCT_KEY_ID, secret: e.KX_PRODUCT_SECRET, webhookUrl: null, webhookSecret: null });
#          console.log('product registration ' + e.KX_PRODUCT + ': ' + outcome);
#        } finally { await prisma.$disconnect(); }
#      } catch (err) { console.error(String(err && err.message || err).slice(0, 200)); process.exit(1); }
#      JS
```

Expected output of step 3 (labels: expected CODE-READ from `registerProduct` source): `product registration kiorly-clinic: created` on first run and `...: exists` on any repeat run (never overwrite). It prints ONLY product name and outcome word, never key or secret.

## Part B — Founder read-only verification after Part A (no secrets read or printed)

Run via the existing read-only SSM view or read-only SQL inside postgres container with `PGOPTIONS='-c default_transaction_read_only=on -c statement_timeout=20000'` (same `psql` pattern as `pf_read_script` `registration` view in `providerflags.tf`, scoped to `kiorly-clinic` and boolean columns only):

```sql
select product, active, ("keyId" is not null and length("keyId") between 12 and 64) as key_id_shape_ok, ("secretEnc" is not null) as has_secret_enc, ("webhookUrl" is null) as webhook_unset
from "ProductRegistration" where product = 'kiorly-clinic';
```
Expected: exactly 1 row, `active = t`, `key_id_shape_ok = t`, `has_secret_enc = t`, `webhook_unset = t`. (Encrypted column presence only; never decrypt or select plaintext secret.)

## Part C — Clinic demo AppRunner consumer wiring (G4 per-key mode; wired through reviewed CDK + window deploy, not console drift)

Clinic demo AppRunner runs CDK stack `kiorly-clinics-management` (resource `CfnService` in `infra/src/kiorly-clinics-management-stack.ts`). Measured earlier on AppRunner `describe-service`: env NAMES present include `KIORLY_ENV` (`demo`), `KIORLY_DEPLOY_TARGET`, `KIORLY_ENV` is in test-env allowlist per CODE-READ; env NAMES currently ABSENT are `KIORLY_CONTROL_PLANE_URL` / `KIORLY_FLAGS_URL`, `KIORLY_FLAGS_PRODUCT_KEY`, `KIORLY_FLAGS_SECRET`, `KIORLY_FLAGS_MANAGED_KEYS` (MEASURED in step 0 report).

1. Store the consumer secret JSON in AWS Secrets Manager under the TEST Clinic secret namespace (founder shell, values read from `"$T/bag.json"` via `file://`, never inline plaintext argv):
```bash
aws secretsmanager create-secret --region '<TEST_REGION>' --profile '<FOUNDER_AWS_PROFILE>' \
  --name 'kiorly-clinics-management-demo/flag-snapshot-clinic' \
  --description 'Clinic TEST snapshot polling product key and secret (F-c)' \
  --secret-string "file://$T/bag.json" --query 'Name' --output text
# (or aws secretsmanager put-secret-value --secret-id '<existing-arn>' --secret-string "file://$T/bag.json" if the CDK stack already defines the secret resource — prefer the CDK-owned secret name from stack parameters/outputs so no unmanaged duplicate is created)
```
2. Add in CDK (`infra/src/kiorly-clinics-management-stack.ts`, separate reviewed PR + coordinator TEST window — NOT an ad-hoc `aws apprunner update-service` which drifts CDK) secret references from `<secret-arn>:KIORLY_FLAGS_PRODUCT_KEY::` to env `KIORLY_FLAGS_PRODUCT_KEY` and `<secret-arn>:KIORLY_FLAGS_SECRET::` to env `KIORLY_FLAGS_SECRET` (plus AppRunner instance role `secretsmanager:GetSecretValue` on that exact secret ARN via CDK grant — privileged stack change, founder window), plain env `KIORLY_CONTROL_PLANE_URL = https://<test-snapshot-origin-host>` (origin only; `SNAPSHOT_PATH` is appended by consumer), and `KIORLY_FLAGS_MANAGED_KEYS = clinic.direct_site_api_v1` (G4 per-key managed list — all other Clinic flags remain unmanaged).
3. Consumer readback after deploy (once route serves): signed HMAC `GET /api/v1/control/v1/flags/snapshot?product=kiorly-clinic` with header `X-Kiorly-Product-Key` (product keyId) and HMAC signature using the secret from secret store (founder/operator tool `signControlPlaneRequest` from `@kiorly/contracts` — names only here; never print headers or secret). Expected HTTP 200, JSON carries product `kiorly-clinic` and signed payload containing `clinic.direct_site_api_v1` with `launchLocked: true` and `gateSatisfied: false` BEFORE F-a. That signed GET (or the permitted read-only DB view) also populates/verifies the persisted `KiorlyFlagSnapshot` row. Until route 404 is resolved by Q-737 + coordinator, the URL host value stays UNVERIFIED (route currently 404).

Sources (all CODE-READ on Clinic/BC/MP `origin/main` today): BC `src/control-plane/product-registration.ts`, `src/control-plane/flag-catalogue.ts`, `src/flag-snapshot/flag-snapshot.config.ts` (`SNAPSHOT_PATH`, env names), `src/control-plane/product-key.guard.ts`, `src/control-plane/control-plane.controller.ts` lines 74–82 and 135–140; Clinic `infra/tofu/live/staging/frankfurt/agent-roles/providerflags.tf` (`pf_register_script` / `pf_read_script`), `apps/api/prisma/register-product.ts` (in MP `origin/main`, `db:register-product:dist` = `node dist-seed/prisma/register-product.js`); MP migration `20271231600000` (`Q-709` row).

Four statuses for F-c: implementation = commands drafted here (not run); TEST = currently absent / UNVERIFIED until founder runs (MEASURED absent earlier); LIVE = NOT_TOUCHED (never run on LIVE); activation = NOT_ACTIVE (even after F-c, per-key flag stays OFF until F-a gate evidence and founder session).
