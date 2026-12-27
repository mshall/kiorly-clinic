#!/usr/bin/env bash
# G13 window / B6: run the Provider release-ledger tool ON the TEST host from the provider migrate image, through scripts/failure-isolation/ssm-exec.sh (stdin).
# Prepended by the caller: MIGRATE_IMAGE='<registry>/kx-test/platform:<8 hex>-provider-migrate' and LEDGER_ARGS='<tool arguments>'. The product env file stays on the host by path;
# DATABASE_URL is never printed. Arguments are restricted to the tool's own vocabulary. Evidence label: BUILT (never executed against TEST).
set -euo pipefail
[[ "${MIGRATE_IMAGE:-}" =~ ^[0-9]+\.dkr\.ecr\.[a-z0-9-]+\.amazonaws\.com/kx-test/platform:[0-9a-f]{8}-provider-migrate$ ]] || { echo "MIGRATE_IMAGE must be the kx-test platform repository, tag <8 hex>-provider-migrate" >&2; exit 64; }
[[ "${LEDGER_ARGS:-}" =~ ^(ensure|record-migrations|record-image|snapshot)([\ ]--?[A-Za-z0-9-]+|[\ ][A-Za-z0-9_.:=,/-]+)*$ ]] || { echo "LEDGER_ARGS outside the tool vocabulary" >&2; exit 64; }
net="$(docker network ls --format '{{.Name}}' | grep -x 'kx-test_default' || true)"
[ -n "$net" ] || { echo "compose network kx-test_default not found" >&2; exit 1; }
registry="${MIGRATE_IMAGE%%/*}"
aws ecr get-login-password --region "${AWS_REGION:-eu-central-1}" | docker login --username AWS --password-stdin "$registry" >/dev/null 2>&1
docker pull -q "$MIGRATE_IMAGE" >/dev/null
# shellcheck disable=SC2086
docker run --rm --label kiorly.owner=release-ledger --label kiorly.purpose=ci-scratch --label "kiorly.created=$(date +%s)" --label kiorly.ttl-hours=1 --network "$net" --env-file /opt/kx/env/platform.env -e KX_ENV=test "$MIGRATE_IMAGE" node scripts/release-ledger.mjs $LEDGER_ARGS
