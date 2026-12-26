#!/usr/bin/env bash
# Invoke the CDK-provisioned DB seed Lambda after deploy (idempotent demo users on RDS).
set -euo pipefail

STACK_NAME="${STACK_NAME:-kiorly-clinics-management}"
AWS_REGION="${AWS_REGION:-eu-central-1}"

echo "Post-deploy seed: stack=${STACK_NAME} region=${AWS_REGION}"

FN="$(
  aws cloudformation describe-stacks \
    --stack-name "$STACK_NAME" \
    --region "$AWS_REGION" \
    --query "Stacks[0].Outputs[?OutputKey=='DbSeedFunctionName'].OutputValue" \
    --output text 2>/dev/null || true
)"

if [[ -z "$FN" || "$FN" == "None" || "$FN" == "null" ]]; then
  echo "DbSeedFunctionName output not found — first deploy with seed Lambda; skipping post-deploy seed."
  exit 0
fi

# W597: explicit operations only. The schema migration and the seed are two separate invocations; a preflight refuses to send
# a payload to a function that may still run an older image (which would fall back to migrate + full seed on an unknown payload).
echo "Invoking seed Lambda: ${FN} (operation migrate, then operation seed)"
DIR="$(cd "$(dirname "$0")" && pwd)"
node "$DIR/seed-invoke.mjs" --function "$FN" --region "$AWS_REGION" --operation migrate
node "$DIR/seed-invoke.mjs" --function "$FN" --region "$AWS_REGION" --operation seed
echo "OK  post-deploy migrate + idempotent seed"
