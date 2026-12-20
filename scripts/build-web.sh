#!/usr/bin/env bash
# Builds the web app for a deploy. With HEALTH_TWIN=1 it first fetches the private Health Twin engine (E51) from the
# account's private S3 bucket. The package never enters git, the Actions cache or an artifact, and its build output is
# not printed (this repository and its logs are public). Any failure builds the app without the feature.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

VERSION="0.4.2"
SHA256="3d57ddd29a79bbeb5f7934fe319bc7b52d7d536e6b130c41acfbb1c2569ff8cf"
BUCKET="${HEALTH_TWIN_BUCKET:-kx-private-packages-990597228737}"
DEST="apps/web/node_modules/@kiorly/health-twin"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP" "$ROOT/apps/web/node_modules/@kiorly"' EXIT

with_health_twin() {
  local tgz="$TMP/health-twin.tgz"
  aws s3 cp "s3://${BUCKET}/health-twin/kiorly-health-twin-${VERSION}.tgz" "$tgz" --region "${AWS_REGION:-eu-central-1}" >/dev/null 2>&1 || return 1
  echo "${SHA256}  ${tgz}" | { sha256sum -c - 2>/dev/null || shasum -a 256 -c -; } >/dev/null || return 1
  rm -rf "$DEST" && mkdir -p "$DEST"
  tar -xzf "$tgz" -C "$DEST" --strip-components=1 || return 1
  # Founder decision 12 Dec 2026: the brain module is on in every environment (generic reference anatomy, no patient data, no study).
  # To turn it off, empty the value below (VITE_HEALTH_TWIN_SPECIALTIES=). The other specialty modules stay off: there is no server-side authorization for them yet.
  (cd apps/web && npx tsc -p tsconfig.health-twin.json >/dev/null 2>&1) || return 1
  VITE_HEALTH_TWIN=1 VITE_HEALTH_TWIN_SPECIALTIES=brain npm run build -w web >"$TMP/build.log" 2>&1 || return 1
  test -d apps/web/dist/health-twin/models
}

# Licensed Twinlit visuals (private package, pinned). Without access the dashboard simply keeps its own cards.
fetch_premium() { if [ -f scripts/fetch-premium.sh ]; then bash scripts/fetch-premium.sh apps/web/dist || true; fi; }

if [[ "${HEALTH_TWIN:-}" == "1" ]]; then
  if with_health_twin; then
    echo "OK  web build includes Health Twin 3D ${VERSION}"
    fetch_premium
    exit 0
  fi
  echo "::warning::Health Twin 3D could not be built in; deploying the web app without it."
  rm -rf "$DEST"
fi
VITE_HEALTH_TWIN= npm run build -w web
fetch_premium
