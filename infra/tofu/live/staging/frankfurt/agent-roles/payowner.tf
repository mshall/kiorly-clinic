# W550 (TEST, 26 Dec 2026): ONE fixed, parameter-checked SSM document that T-12 `kiorly-test-pay-owner-port` may run on the one TEST host. Public-safe: no secret, no account id, no host id, no URL.
# Purpose: prove that the Marketplace TEST service SERVES the `pay-owner` port to the Provider, with the Provider's own installed library, pair secret and caller name, WITHOUT turning on PAY_OWNER_PORT_REMOTE.
# Views:
#   probe  value-free facts: which containers run, the library version and file presence inside the Provider image, env NAMES and booleans (the pair secret is 32+ characters and equal on both sides,
#          SEPARATION_PORT_PAY_OWNER_SERVE and SEPARATION_PORT_ALLOWED_CALLERS on the Marketplace, PAY_OWNER_PORT_REMOTE on the Provider, the PSP mode word). Never a secret, URL or row value.
#   e2e    (parameter `from`: provider | marketplace = the container whose installed library runs the client; the signed caller name stays `provider`) the signed call script (`payowner-e2e.js`, MOCK ledger, synthetic tenant references `w550-*` and `ph:w550*`) run inside the Provider container with the peer URL given to that one process only
#          (the container configuration is untouched) plus read-only row counts of the money tables before and after. Payment intents are created only when the Marketplace runs the fake PSP
#          (`PSP_MODE=sandbox-fake`); `requestPayout` is NEVER called (the owner-side payout run is an owner-wide sweep).
# It writes nothing on the host, restarts nothing, pulls nothing, opens no database connection from the Provider and sets no configuration. The only owner-side rows are the synthetic MOCK pay link and payment
# intent the script itself creates through the port (prefix `w550`).

locals {
  payowner_e2e_js = file("${path.module}/payowner-e2e.js")
  payowner_script = <<-SH
    #!/bin/bash
    set -u
    M() { sed -E 's/[0-9]{12}/<A>/g' | cut -c1-300; }
    CP="$(docker ps | awk 'NR>1 && $NF ~ /^kx-test-platform-provider-1$/{print $NF}')"
    CA="$(docker ps | awk 'NR>1 && $NF ~ /^kx-test-platform-api-1$/{print $NF}')"
    PG="$(docker ps | awk 'NR>1 && $NF ~ /^kx-test-postgres-1$/{print $NF}')"
    echo "containers provider=$([ -n "$CP" ] && echo up || echo missing) marketplace=$([ -n "$CA" ] && echo up || echo missing) postgres=$([ -n "$PG" ] && echo up || echo missing)"
    [ -n "$CP" ] && [ -n "$CA" ] || exit 3
    E() { docker exec "$1" printenv "$2" 2>/dev/null || true; }
    word() { case "$1" in sandbox-fake|vendor|mock|live|true|false|provider|marketplace|"") echo "$${1:-unset}";; *) echo "other(len=$${#1})";; esac; }
    SP="$(E "$CP" SEPARATION_PORT_SECRET)"; SA="$(E "$CA" SEPARATION_PORT_SECRET)"
    echo "secret provider_ok=$([ "$${#SP}" -ge 32 ] && echo yes || echo no) marketplace_ok=$([ "$${#SA}" -ge 32 ] && echo yes || echo no) equal=$([ -n "$SP" ] && [ "$SP" = "$SA" ] && echo yes || echo no)"
    echo "marketplace serve_pay_owner=$(word "$(E "$CA" SEPARATION_PORT_PAY_OWNER_SERVE)") allowed_callers=$(word "$(E "$CA" SEPARATION_PORT_ALLOWED_CALLERS)") role=$(word "$(E "$CA" KIORLY_SERVICE_ROLE)") psp_mode=$(word "$(E "$CA" PSP_MODE)") payment_provider=$(word "$(E "$CA" PAYMENT_PROVIDER)")"
    echo "provider caller=$(word "$(E "$CP" SEPARATION_PORT_CALLER)") pay_owner_port_remote=$(word "$(E "$CP" PAY_OWNER_PORT_REMOTE)") peer_shared_url_set=$([ -n "$(E "$CP" SEPARATION_PEER_SHARED_URL)" ] && echo yes || echo no) peer_marketplace_url_set=$([ -n "$(E "$CP" SEPARATION_PEER_MARKETPLACE_URL)" ] && echo yes || echo no)"
    lib() { docker exec "$1" node -e "const p=require('path');const r=require('module').createRequire(process.cwd()+'/');let o='lib=missing';try{const d=p.dirname(r.resolve('@kiorly/platform/package.json'));const f=require('fs');o='lib_version='+require(d+'/package.json').version+' pay_owner_port_dist='+f.existsSync(d+'/dist/pay-owner-port/pay-owner-port-public.js')+' service_ports_dist='+f.existsSync(d+'/dist/service-ports/service-ports-public.js')+' port_defs_dist='+f.existsSync(d+'/dist/common/ports/port-definitions.js')}catch(e){o='lib=error '+e.code}console.log(o)" 2>&1 | M; }
    echo "provider_image $(lib "$CP")"; echo "marketplace_image $(lib "$CA")"
    P() { docker exec -i -e PGOPTIONS='-c default_transaction_read_only=on -c statement_timeout=20000' "$PG" psql -U postgres -d platform -X -A -t -F '|' -c "$1"; }
    counts() { P "select 'PaymentIntent',count(*) from \"PaymentIntent\" union all select 'PayLink',count(*) from \"PayLink\" union all select 'LedgerTx',count(*) from \"LedgerTx\" union all select 'LedgerEntry',count(*) from \"LedgerEntry\" union all select 'Refund',count(*) from \"Refund\" union all select 'Payout',count(*) from \"Payout\" union all select 'PayLink_w550',count(*) from \"PayLink\" where token like 'w550%' union all select 'PaymentIntent_w550',count(*) from \"PaymentIntent\" where \"orderRef\" like 'w550%'" 2>&1 | tr '\n' ' '; echo; }
    case "{{view}}" in
      probe) ;;
      e2e)
        INT=no; [ "$(E "$CA" PSP_MODE)" = "sandbox-fake" ] && INT=yes
        case "{{from}}" in marketplace) CC="$CA";; *) CC="$CP";; esac
        echo "client_container={{from}}"
        echo "before $(counts)"
        RUN="$(date +%s)"
        docker exec -i -e RUN="$RUN" -e W550_INTENTS="$INT" -e SEPARATION_PEER_SHARED_URL=http://platform-api:4000 -e SEPARATION_PORT_CALLER=provider "$CC" node - <<'JSEOF' 2>&1 | M
${local.payowner_e2e_js}
JSEOF
        echo "exit=$${PIPESTATUS[0]}"
        echo "after  $(counts)"
        ;;
      *) echo "unknown view"; exit 2;;
    esac
  SH
}

resource "aws_ssm_document" "pay_owner_port_e2e" {
  name            = "kiorly-test-pay-owner-port-e2e"
  document_type   = "Command"
  document_format = "JSON"
  tags            = { Purpose = "T-12" }
  content = jsonencode({
    schemaVersion = "2.2"
    description   = "W550 TEST: value-free probe and the signed MOCK end-to-end proof of the pay-owner port (Provider container to the Marketplace service). Writes nothing on the host, sets no configuration."
    parameters = {
      view = { type = "String", description = "probe | e2e", allowedPattern = "^(probe|e2e)$", default = "probe" }
      from = { type = "String", description = "container that runs the client (the library of the Provider image may be older than the port): provider | marketplace. The signed caller name is `provider` either way", allowedPattern = "^(provider|marketplace)$", default = "provider" }
    }
    mainSteps = [{
      action = "aws:runShellScript"
      name   = "payOwnerPort"
      inputs = { runCommand = split("\n", trimspace(local.payowner_script)) }
    }]
  })
}
