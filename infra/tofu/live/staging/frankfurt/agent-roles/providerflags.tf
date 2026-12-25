# W545 (AH-C2 Provider flag-snapshot credentials, 25 Dec 2026): fixed, parameter-checked SSM documents that T-10 `kiorly-test-provider-flags` may run on the one TEST host.
# Public-safe: no secrets, no account id, no host id (the host is pinned in the private role policy). Product is fixed to `kiorly`.
#   read              read-only, value-free views: `probe` (container, image reference, whether the platform library entry points resolve, env variable NAMES), `bag` (key NAMES and
#                     length booleans of the per-product secret bag `kiorly_provider`, and flag-prefixed key NAMES of the `platform` and `postgres` bags), `registration` (ProductRegistration rows:
#                     product, active, fetched version, age in seconds, push-error boolean; never a key id or secret).
#   register          reads the bag `kiorly_provider` on the host (host role), writes the values to a 0600 temporary env file that is deleted on exit, and runs the SAME function the Marketplace
#                     operator seed `db:register-product:dist` runs (`registerProduct`, create-only, an existing row is never overwritten) inside the running platform-api container.
#                     Prints the outcome word only (created or exists).
#   verify-snapshot   signs ONE request with the bag credentials (control-plane HMAC from the contracts library), GETs the signed flag snapshot for product `kiorly` from the in-network control
#                     plane, verifies the signature, and prints only status, etag, snapshot version, flag COUNT and booleans. A second request with If-None-Match proves the 304 path.
# There is no DROP, no DELETE, no free-text parameter and no value is ever printed. The secret bag itself is created and filled by the role (create-only IAM, no read, no update), never by a document.

locals {
  pf_prelude = <<-SH
    #!/bin/bash
    set -eu
    case "{{product}}" in kiorly) ;; *) echo "refused: product is fixed to kiorly"; exit 2;; esac
    . /usr/local/lib/kx/kx-lib.sh
    psout="$(docker ps)"; pc="$(awk 'NR>1 && $NF ~ /platform-api/{print $NF; exit}' <<<"$psout")"; [ -n "$pc" ] || { echo "refused: no platform-api container"; exit 3; }
  SH

  pf_read_script = <<-SH
    export PGOPTIONS='-c default_transaction_read_only=on -c statement_timeout=20000'
    c="$(awk 'NR>1 && $NF ~ /^kx-test-postgres-1$/{print $NF}' <<<"$psout")"; [ -n "$c" ] || { echo "no postgres container"; exit 3; }
    case "{{view}}" in
      probe)
        echo "container=$pc image=$(docker inspect "$pc" 2>/dev/null | jq -r '.[0].Config.Image' | sed -E 's#^[^/]*/##')"
        docker exec -i "$pc" node --input-type=module - <<'JS'
    const out = {};
    for (const m of ['@kiorly/platform/control-plane/product-registration', '@kiorly/platform/prisma/client-factory', '@kiorly/contracts']) {
      try { const x = await import(m); out[m] = 'ok:' + Object.keys(x).filter((k) => /registerProduct|createPrismaClient|signControlPlaneRequest|verifySnapshot/.test(k)).join(','); }
      catch (e) { out[m] = 'fail:' + String(e && e.code || e).slice(0, 80); }
    }
    console.log(JSON.stringify(out));
    console.log('env_names=' + Object.keys(process.env).filter((k) => /ENCRYPT|FIELD_KEY|PII|DATABASE_URL|^KIORLY_FLAGS|CONTROL_PLANE|^PORT$/.test(k)).sort().join(','));
    console.log('node=' + process.version + ' cwd=' + process.cwd());
    JS
        echo "peer_ports: $(docker port "$pc" 2>/dev/null | head -3 | tr '\n' ' ')"
        ;;
      bag)
        for b in kiorly_provider platform postgres; do
          if kx_secret_exists "$b"; then j="$(kx_secret_get "$b" 2>/dev/null || true)"; echo "bag=$b exists=yes keys=$(jq 'length' <<<"$j") flag_names=$(jq -r '[keys[] | select(test("^(KIORLY_FLAGS_|KIORLY_CONTROL_PLANE|KIORLY_PRODUCT_)"))] | join(",")' <<<"$j")"
          else echo "bag=$b exists=no"; fi
        done
        j="$(kx_secret_get kiorly_provider 2>/dev/null || true)"
        if [ -n "$j" ]; then echo "kiorly_provider key_id_len_ok=$(jq -r '(.KIORLY_FLAGS_PRODUCT_KEY // "") | (length >= 12 and length <= 64 and (test("^[A-Za-z0-9_.-]+$")) and (test("_dev$") | not))' <<<"$j") secret_len_ok=$(jq -r '(.KIORLY_FLAGS_SECRET // "") | length >= 32' <<<"$j") key_id_differs_from_secret=$(jq -r '.KIORLY_FLAGS_PRODUCT_KEY != .KIORLY_FLAGS_SECRET' <<<"$j")"; fi
        ;;
      registration) docker exec -i -e PGOPTIONS "$c" psql -U postgres -d platform -X -A -t -F '|' -c "select product, active, \"lastFetchedVersion\", case when \"lastFetchedAt\" is null then -1 else extract(epoch from now()-\"lastFetchedAt\")::bigint end as fetched_age_s, \"lastPushedVersion\", (\"lastPushError\" is not null) as push_error, (\"webhookUrl\" is not null) as has_webhook from \"ProductRegistration\" order by 1";;
      *) echo "unknown view"; exit 2;;
    esac
  SH

  pf_register_script = <<-SH
    bag="$(kx_secret_get kiorly_provider 2>/dev/null || true)"
    [ -n "$bag" ] || { echo "refused: bag kiorly_provider is missing or empty"; exit 3; }
    jq -e 'has("KIORLY_FLAGS_SECRET") and has("KIORLY_FLAGS_PRODUCT_KEY")' >/dev/null <<<"$bag" || { echo "refused: bag lacks the two expected key names"; exit 4; }
    umask 077; T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT
    jq -r '"KX_PRODUCT=kiorly\nKX_PRODUCT_KEY_ID=" + .KIORLY_FLAGS_PRODUCT_KEY + "\nKX_PRODUCT_SECRET=" + .KIORLY_FLAGS_SECRET' <<<"$bag" > "$T/e"
    docker exec -i --env-file "$T/e" "$pc" node --input-type=module - <<'JS'
    const e = process.env;
    try {
      const { createPrismaClient } = await import('@kiorly/platform/prisma/client-factory');
      const { registerProduct } = await import('@kiorly/platform/control-plane/product-registration');
      const prisma = createPrismaClient();
      try {
        const outcome = await registerProduct(prisma, { product: e.KX_PRODUCT, keyId: e.KX_PRODUCT_KEY_ID, secret: e.KX_PRODUCT_SECRET, webhookUrl: null, webhookSecret: null });
        console.log('product registration ' + e.KX_PRODUCT + ': ' + outcome);
      } finally { await prisma.$disconnect(); }
    } catch (err) { console.error(String(err && err.message || err).slice(0, 300)); process.exit(1); }
    JS
  SH

  pf_verify_script = <<-SH
    bag="$(kx_secret_get kiorly_provider 2>/dev/null || true)"
    [ -n "$bag" ] || { echo "refused: bag kiorly_provider is missing or empty"; exit 3; }
    umask 077; T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT
    jq -r '"KX_PRODUCT=kiorly\nKX_PRODUCT_KEY_ID=" + .KIORLY_FLAGS_PRODUCT_KEY + "\nKX_PRODUCT_SECRET=" + .KIORLY_FLAGS_SECRET' <<<"$bag" > "$T/e"
    docker exec -i --env-file "$T/e" "$pc" node --input-type=module - <<'JS'
    const e = process.env;
    const path = '/api/v1/control/v1/flags/snapshot';
    const base = 'http://127.0.0.1:' + (e.PORT || '4000');
    try {
      const { signControlPlaneRequest, verifySnapshot } = await import('@kiorly/contracts');
      const sign = () => signControlPlaneRequest({ productKey: e.KX_PRODUCT_KEY_ID, productSecret: e.KX_PRODUCT_SECRET, method: 'GET', path, body: undefined }).headers;
      const r = await fetch(base + path + '?product=kiorly', { headers: sign() });
      const text = await r.text();
      let body = null; try { body = JSON.parse(text); } catch (x) { body = null; }
      const flags = body && Array.isArray(body.flags) ? body.flags : [];
      console.log('status=' + r.status + ' etag=' + (r.headers.get('etag') || 'none') + ' product=' + (body && body.product) + ' version=' + (body && body.version) + ' flags=' + flags.length + ' signature_ok=' + (body ? verifySnapshot(e.KX_PRODUCT_SECRET, body) : false) + ' keys=' + (body ? Object.keys(body).sort().join(',') : 'none'));
      if (r.status !== 200) console.log('error_code=' + String(body && (body.code || body.error || body.message) || 'none').slice(0, 80));
      const etag = r.headers.get('etag');
      if (r.status === 200 && etag) {
        const r2 = await fetch(base + path + '?product=kiorly', { headers: { ...sign(), 'if-none-match': etag } });
        console.log('conditional_status=' + r2.status);
      }
      const bad = await fetch(base + path + '?product=kiorly', { headers: {} });
      console.log('unsigned_status=' + bad.status);
    } catch (err) { console.error(String(err && err.message || err).slice(0, 300)); process.exit(1); }
    JS
  SH

  pf_product_param = { type = "String", description = "kiorly (fixed)", allowedPattern = "^kiorly$", default = "kiorly" }
}

resource "aws_ssm_document" "provider_flags_read" {
  name            = "kiorly-test-provider-flags-read"
  document_type   = "Command"
  document_format = "JSON"
  tags            = { Purpose = "T-10" }
  content = jsonencode({
    schemaVersion = "2.2"
    description   = "W545 TEST: read-only, value-free views for the Provider flag-snapshot credentials (probe, bag key names and length booleans, ProductRegistration rows)."
    parameters = {
      product = local.pf_product_param
      view    = { type = "String", description = "probe | bag | registration", allowedPattern = "^(probe|bag|registration)$", default = "bag" }
    }
    mainSteps = [{
      action = "aws:runShellScript"
      name   = "readOnly"
      inputs = { runCommand = split("\n", trimspace("${local.pf_prelude}${local.pf_read_script}")) }
    }]
  })
}

resource "aws_ssm_document" "provider_flags_register" {
  name            = "kiorly-test-provider-flags-register"
  document_type   = "Command"
  document_format = "JSON"
  tags            = { Purpose = "T-10" }
  content = jsonencode({
    schemaVersion = "2.2"
    description   = "W545 TEST: create-only registration of product kiorly in the Marketplace control plane from the host secret bag (same function as the operator seed db:register-product:dist). Prints the outcome word only."
    parameters    = { product = local.pf_product_param }
    mainSteps = [{
      action = "aws:runShellScript"
      name   = "registerProduct"
      inputs = { runCommand = split("\n", trimspace("${local.pf_prelude}${local.pf_register_script}")) }
    }]
  })
}

resource "aws_ssm_document" "provider_flags_verify" {
  name            = "kiorly-test-provider-flags-verify-snapshot"
  document_type   = "Command"
  document_format = "JSON"
  tags            = { Purpose = "T-10" }
  content = jsonencode({
    schemaVersion = "2.2"
    description   = "W545 TEST: fetch and verify the signed flag snapshot for product kiorly from the in-network control plane; prints status, etag, version, flag count and booleans only."
    parameters    = { product = local.pf_product_param }
    mainSteps = [{
      action = "aws:runShellScript"
      name   = "verifySnapshot"
      inputs = { runCommand = split("\n", trimspace("${local.pf_prelude}${local.pf_verify_script}")) }
    }]
  })
}
