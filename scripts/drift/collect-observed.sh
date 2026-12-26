#!/usr/bin/env bash
# READ-ONLY collector of the Lambda part of the `observed` document. Only `aws lambda get-function` (describe) and curl of build-id.json.
# It NEVER calls `aws lambda invoke`. Secrets are never read: only environment KEY names. `actions` stays null unless the image carries a
# static manifest label (add it with ecr batch-get-image in a follow-up); null makes the checker report UNKNOWN, never a pass.
# NOTE: emits no payloadVersion, envHash, runtime, container or migration fields; the checker reports each missing value as UNKNOWN (fail closed),
# so a clean result is unreachable until those sources are added.
# Usage: AWS_REGION=... [BUILD_ID_URL=...] scripts/drift/collect-observed.sh <function-name>... > observed.json
set -euo pipefail
: "${AWS_REGION:?AWS_REGION required}"
build='null'
if [ -n "${BUILD_ID_URL:-}" ]; then build="$(curl -fsS "$BUILD_ID_URL" || echo null)"; fi
parts=()
for fn in "$@"; do
  parts+=("$(aws lambda get-function --region "$AWS_REGION" --function-name "$fn" --output json | jq -c --arg fn "$fn" '{($fn): {
    imageDigest: ((.Code.ResolvedImageUri // .Code.ImageUri // "") | capture("@(?<d>sha256:[0-9a-f]{64})$").d? // null),
    lastModified: .Configuration.LastModified, packageType: .Configuration.PackageType,
    envKeys: ((.Configuration.Environment.Variables // {}) | keys), actions: null}}')")
done
lambdas='{}'
if [ ${#parts[@]} -gt 0 ]; then lambdas="$(printf '%s\n' "${parts[@]}" | jq -s 'add')"; fi
jq -n --argjson b "$build" --argjson l "$lambdas" '{buildId: $b, lambdas: $l}'
