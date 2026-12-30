# F-c exact founder commands: register `kiorly-clinic` and write its snapshot secret (TEST only)

Row: `Q-738` (coordinator QUEUE `20261230T0713Z` item 2; ORDER `20261231T0330Z` item for kimi). Status of this document: **BUILT (text written, syntax-checked; nothing executed)**.

## Who runs this and hard boundaries

- **Founder only, on TEST only, inside the founder's own privileged operator session.** No agent runs any command below. Nothing in this file was run by an agent.
- **No values are in this document.** Every `<...>` token is filled by the founder from their own operator store at run time. No secret is ever placed on a command argv, printed to stdout, or written outside mode-`700`/`600` temp files that are deleted on exit.
- **Scope is F-c only** (secret bag write + `ProductRegistration` row + readback). This document does NOT change a flag value, does NOT lift any launch lock (`clinic.direct_site_api_v1` stays `launchLocked: true`, `gateSatisfied: false` before F-a), does NOT touch MFA-gated flags, does NOT run on LIVE, and does NOT edit application code. Consumer environment wiring and route resolution (Q-737) are separate steps named below, never patched by console drift.
- **Why rotation cannot be done by re-running:** `registerProduct` (BC `src/control-plane/product-registration.ts`, CODE-READ) returns `'created'` on first insert and `'exists'` without modifying an existing row. Re-running never overwrites a stored secret, so re-generating a secret for an existing row would desynchronize bag and row. Step 1 below therefore **reuses an existing valid bag `kiorly_clinic`** if present and only generates new random values when no complete bag exists.

## Two founder/coordinator preconditions (STOP before Step 1 until both answered)

1. **Same control-plane DB for registration and snapshot verification:** `ProductRegistration` rows read by `flags.productSecret(keyId)` must be in the same database the snapshot-serving container queries. Today preflight `registration` view lives on the `platform` DB (default container `platform-api`), while `platform-api` returns 404 for the snapshot route. The coordinator's Q-737 route decision must name the snapshot-serving container `SC` and its database so the registration container `PC` writes to that same database. If `platform-api` serves both, set `PC` and `SC` both to that container. **If unclear, STOP and ask coordinator before running.**
2. **Secret bag path permission on host:** `kx_secret_put kiorly_clinic` writes the host secret-store bag named `kiorly_clinic` (helper `/usr/local/lib/kx/kx-lib.sh`, same helper family used by Clinic `marketplacesplit-roles-split.sh` and `providerflags.tf`). Founder confirms their privileged host role allows writing this bag name before running. Bag keys written are only `KIORLY_FLAGS_PRODUCT_KEY` and `KIORLY_FLAGS_SECRET` (merged into existing bag keys, never wiping other keys). Note consumer env names in BC `flag-snapshot.config.ts` are `KIORLY_FLAGS_PRODUCT_KEY` and `KIORLY_FLAGS_SECRET` (first-choice URL env `KIORLY_CONTROL_PLANE_URL` or `KIORLY_FLAGS_URL`), verified CODE-READ.

Fill in shell environment BEFORE running blocks (prose instructions, not a command block — export these in the founder's session with real operator values):
- `EXPECTED_TEST_ACCOUNT_ID`: the expected TEST account id string (used only in a string-equality check; never echoed). Required for safety.
- `PC`: container name to run registration in (defaults to `platform-api` in block if unset). Confirm with read-only `docker ps --format '{{.Names}}'` first.
- `SC`: container name that serves the snapshot HTTP route after coordinator's Q-737 decision (only needed for Step 4).

## Step 1 — write/merge secret bag `kiorly_clinic` and register `ProductRegistration` (founder, kx-test host shell)

Copy-paste in the founder's privileged host shell (zsh-safe: no comment lines inside the block; `bash -n` verified by author on the text only):

```bash
set -euo pipefail
umask 077
T="$(mktemp -d)"
trap 'rm -rf "$T"' EXIT
. /usr/local/lib/kx/kx-lib.sh
PC="${PC:-platform-api}"
ACCT="$(aws sts get-caller-identity --query Account --output text)"
[ -n "${EXPECTED_TEST_ACCOUNT_ID:-}" ] || { echo "refused: EXPECTED_TEST_ACCOUNT_ID not set" >&2; exit 3; }
[ "$ACCT" = "$EXPECTED_TEST_ACCOUNT_ID" ] || { echo "refused: caller is not the expected TEST account" >&2; exit 3; }
docker inspect "$PC" >/dev/null
EXISTING="$(kx_secret_get kiorly_clinic 2>/dev/null || true)"
if [ -n "$EXISTING" ] && jq -e '.KIORLY_FLAGS_PRODUCT_KEY and (.KIORLY_FLAGS_SECRET | length >= 32)' >/dev/null 2>&1 <<<"$EXISTING"; then
  BAG="$EXISTING"
else
  KEY_ID="kxk_$(openssl rand -hex 6)"
  SECRET="$(openssl rand -hex 32)"
  BASE_BAG="{}"
  if [ -n "$EXISTING" ] && jq -e 'type == "object"' >/dev/null 2>&1 <<<"$EXISTING"; then BASE_BAG="$EXISTING"; fi
  BAG="$(jq --arg k "$KEY_ID" --arg s "$SECRET" '. + {KIORLY_FLAGS_PRODUCT_KEY:$k, KIORLY_FLAGS_SECRET:$s}' <<<"$BASE_BAG")"
  kx_secret_put kiorly_clinic "$BAG"
fi
jq -r '"KX_PRODUCT=kiorly-clinic\nKX_PRODUCT_KEY_ID=" + .KIORLY_FLAGS_PRODUCT_KEY + "\nKX_PRODUCT_SECRET=" + .KIORLY_FLAGS_SECRET' <<<"$BAG" > "$T/e"
chmod 600 "$T/e"
docker exec -i --env-file "$T/e" "$PC" node --input-type=module - <<'JS'
const e = process.env;
try {
  const { createPrismaClient } = await import('@kiorly/platform/prisma/client-factory');
  const { registerProduct } = await import('@kiorly/platform/control-plane/product-registration');
  const prisma = createPrismaClient();
  try {
    const outcome = await registerProduct(prisma, { product: e.KX_PRODUCT, keyId: e.KX_PRODUCT_KEY_ID, secret: e.KX_PRODUCT_SECRET, webhookUrl: null, webhookSecret: null });
    console.log('product registration ' + e.KX_PRODUCT + ': ' + outcome);
  } finally {
    await prisma.$disconnect();
  }
} catch (err) {
  console.error(String(err && err.message || err).slice(0, 200));
  process.exit(1);
}
JS
```

**Expected Step 1 output and readback (CODE-READ from `registerProduct` and BC validator):**
- The last line prints exactly `product registration kiorly-clinic: created` on first insert, or `product registration kiorly-clinic: exists` if a row already existed. No key or secret value is printed. Any earlier refusal line (`refused: ...`) exits non-zero with nothing registered.
- Validator rules matched by generated values: `keyId` = `kxk_` plus 12 hex characters = 16 characters matching `^[A-Za-z0-9_.-]{12,64}$` and not ending `_dev`; `secret` = 64 hex characters (at least 32) and differs from `keyId` (`openssl rand` nonces distinct).
- Inside container `$PC`, `docker exec --env-file` inherits the container's own configured environment (DB URL and field-encryption key env for `encryptField`) and adds only the three `KX_*` variables from the mode-`600` temp file; `T` is removed on shell exit by `trap`.

## Step 2 — secret bag readback on host (booleans and lengths only; never prints values)

```bash
set -euo pipefail
. /usr/local/lib/kx/kx-lib.sh
B="$(kx_secret_get kiorly_clinic)"
jq -r '{has_key: (.KIORLY_FLAGS_PRODUCT_KEY | type == "string" and (length >= 12 and length <= 64)), has_secret: (.KIORLY_FLAGS_SECRET | type == "string" and length >= 32), key_prefix_shape: (.KIORLY_FLAGS_PRODUCT_KEY | startswith("kxk_")), distinct: (.KIORLY_FLAGS_PRODUCT_KEY != .KIORLY_FLAGS_SECRET)}' <<<"$B"
```

Expected JSON booleans: all four values `true` (`has_key: true`, `has_secret: true`, `key_prefix_shape: true`, `distinct: true`). Output contains only booleans.

## Step 3 — database row readback (read-only SQL, never selects or decrypts `secretEnc`)

Run on the control-plane database that `$PC` writes to (the founder's read-only DB session or postgres client container with `PGOPTIONS` read-only), substituting `<DB_CONTAINER>` with the verified database container name:

```bash
docker exec -i -e PGOPTIONS='-c default_transaction_read_only=on -c statement_timeout=20000' '<DB_CONTAINER>' psql -U postgres -X -v ON_ERROR_STOP=1 -A -t -F '|' -d platform -c "select count(*) as n, bool_and(active) as active_all, bool_and(\"keyId\" is not null and length(\"keyId\") between 12 and 64) as key_shape_all, bool_and(\"secretEnc\" is not null and length(\"secretEnc\") > 0) as secret_enc_present_all from \"ProductRegistration\" where product = 'kiorly-clinic'"
```

Expected single pipe-separated line: `1|t|t|t` (`n = 1` exactly one row, `active_all = t`, `key_shape_all = t`, `secret_enc_present_all = t` — encrypted column presence only, ciphertext never read). If database name differs from `platform` under coordinator's Q-737 answer, founder sets `-d` to that confirmed control-plane DB name.

## Step 4 — signed snapshot HTTP readback (run ONLY AFTER coordinator confirms route serves and DB shared)

Run inside the snapshot-serving container `SC` (loopback HTTP using the container's own `PORT`, bag read from secret store on host and passed via mode-`600` env file; signs via shared `signControlPlaneRequest` from `@kiorly/contracts` and verifies snapshot HMAC via `verifySnapshot` — the exact proven pattern of Clinic `providerflags.tf` `pf_verify_script`, with dotted-quad replaced by `localhost`):

```bash
set -euo pipefail
umask 077
T="$(mktemp -d)"
trap 'rm -rf "$T"' EXIT
. /usr/local/lib/kx/kx-lib.sh
SC="${SC:-platform-api}"
BAG="$(kx_secret_get kiorly_clinic)"
jq -r '"KX_PRODUCT_KEY_ID=" + .KIORLY_FLAGS_PRODUCT_KEY + "\nKX_PRODUCT_SECRET=" + .KIORLY_FLAGS_SECRET' <<<"$BAG" > "$T/e"
chmod 600 "$T/e"
docker exec -i --env-file "$T/e" "$SC" node --input-type=module - <<'JS'
const e = process.env;
const path = '/api/v1/control/v1/flags/snapshot';
const base = 'http://localhost:' + (e.PORT || '4000');
try {
  const { signControlPlaneRequest, verifySnapshot } = await import('@kiorly/contracts');
  const sign = () => signControlPlaneRequest({ productKey: e.KX_PRODUCT_KEY_ID, productSecret: e.KX_PRODUCT_SECRET, method: 'GET', path, body: undefined }).headers;
  const r = await fetch(base + path + '?product=kiorly-clinic', { headers: sign() });
  const text = await r.text();
  let body = null;
  try { body = JSON.parse(text); } catch (x) { body = null; }
  const flags = body && Array.isArray(body.flags) ? body.flags : [];
  const row = flags.find((f) => f && f.key === 'clinic.direct_site_api_v1') || null;
  const unsigned = await fetch(base + path + '?product=kiorly-clinic', { headers: {} });
  console.log(JSON.stringify({ status: r.status, product: body ? body.product : null, version: body ? body.version : null, signature_ok: body ? verifySnapshot(e.KX_PRODUCT_SECRET, body) : false, flag_present: Boolean(row), launchLocked: row ? row.launchLocked : null, gateSatisfied: row ? row.gateSatisfied : null, unsigned_status: unsigned.status }));
} catch (err) {
  console.error(String(err && err.message || err).slice(0, 200));
  process.exit(1);
}
JS
```

**Expected Step 4 readback before F-a (target JSON):**
`{"status":200,"product":"kiorly-clinic","version":<number>,"signature_ok":true,"flag_present":true,"launchLocked":true,"gateSatisfied":false,"unsigned_status":401}`

- `signature_ok: true` proves the snapshot signature verifies with the exact bag secret read from the secret store, and `status: 200` with `product: "kiorly-clinic"` proves `ProductKeyGuard` matched `req.product === product` (`control-plane.controller.ts`: mismatched key returns 403 `PRODUCT_KEY_MISMATCH`, unknown key returns 401 `UNKNOWN_PRODUCT_KEY`).
- `launchLocked: true` and `gateSatisfied: false` confirm F-c alone did not open or lift any gate.
- `unsigned_status: 401` confirms unauthenticated requests are still refused (no auth bypass introduced).
- **If `status` is 404 today:** that is the known Q-737 snapshot-route 404 (expected until route is resolved) — record `status: 404` and STOP; do not mount modules or change route code from this procedure.
- **If `status` is 401 `HMAC_*` or `UNKNOWN_PRODUCT_KEY`:** registration row and bag are out of sync or in different DBs — STOP and report to coordinator; never re-run Step 1 with fresh random secrets (create-only `registerProduct` will not overwrite an `exists` row).

## Consumer AppRunner environment names (context only — NOT commands of F-c, separate reviewed window)

For the Clinic consumer (`flag-snapshot.config.ts` `flagSnapshotConfigFromEnv`), expected env names after a separate reviewed CDK/window step are `KIORLY_CONTROL_PLANE_URL` (origin only; consumer default path is `SNAPSHOT_PATH` `/api/v1/control/v1/flags/snapshot`), `KIORLY_FLAGS_PRODUCT_KEY` and `KIORLY_FLAGS_SECRET` (from a secret manager reference with key-json keys matching the two bag keys), and `KIORLY_FLAGS_MANAGED_KEYS` if per-key management is enabled by coordinator. This file intentionally includes no console/env-edit command; that step belongs to a reviewed stack change and coordinator TEST window.

## Source basis (CODE-READ on current `origin/main`; nothing executed)

- BC `src/control-plane/product-registration.ts` (lines 18–36): validator rules, `create`/`exists` outcomes, `encryptField` storage into `secretEnc`/`webhookSecretEnc`, `active: true` on create.
- BC `src/control-plane/product-key.guard.ts`: `ProductKeyGuard` checks key header, product lookup, `verifyControlPlaneRequest` on `req.originalUrl.split('?')[0]` path and `req.rawBody`, nonce replay cache, sets `req.product`.
- BC `src/control-plane/control-plane.controller.ts` (`@Get('control/v1/flags/snapshot')`, lines 74–89): requires `product` query, `req.product === product` else 403 `PRODUCT_KEY_MISMATCH`, returns `snap.body`.
- BC `src/flag-snapshot/flag-snapshot.config.ts` (`SNAPSHOT_PATH` and default env names lines 141–144) and `src/flag-snapshot/flag-snapshot.types.ts` (`FlagSnapshot` `product`/`version`/`flags`, `SnapshotFlag` `key`/`launchLocked`/`gateSatisfied`); BC `src/flag-snapshot/flag-snapshot.crypto.ts` (`signControlPlaneRequest` and `verifySnapshot` from `@kiorly/contracts`).
- Clinic `infra/tofu/live/staging/frankfurt/agent-roles/providerflags.tf` (`pf_register_script` and `pf_verify_script`, lines 53–99) and `scripts` using `kx-lib.sh` `kx_secret_get`/`kx_secret_put` (`marketplacesplit-roles-split.sh`).

Four statuses for F-c after this document: implementation = command file written (not run by agent); TEST = UNVERIFIED / currently absent until founder executes and pastes booleans; LIVE = NOT_DEPLOYED / NOT_TOUCHED; activation = NOT_ACTIVE.
