#!/usr/bin/env bash
# Deploy / refresh the SEPARATE synthetic Demo test environment (CDK stack "kiorly-clinics-management-demo", AWS TEST only).
#
# Own VPC, RDS, buckets, App Runner, CloudFront. Shares nothing with the live pilot stack "kiorly-clinics-management": this script
# never reads, updates, restarts or seeds that stack, and it does NOT call cicd-cleanup-orphan-vpc-connectors.sh (that script is
# scoped to the live stack).
#
# Usage:  bash scripts/demo-env-deploy.sh [deploy|seed|status|destroy]      (default: deploy = build web, cdk deploy, wait, seed)
# Env:    AWS credentials in the default chain (account must be the AWS TEST account), Docker running for the deploy.
#         DEMO_SITE_HOST / DEMO_SITE_CERT_ARN / DEMO_SITE_ZONE_ID / DEMO_SITE_ZONE_NAME (optional, all four): custom host under the TEST zone
#         and its us-east-1 ACM certificate ARN.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SLUG="demo"
STACK_NAME="kiorly-clinics-management-${SLUG}"
LIVE_STACK="kiorly-clinics-management"
export AWS_REGION="${AWS_REGION:-eu-central-1}"
export CDK_DEFAULT_REGION="$AWS_REGION"
CDK_DEFAULT_ACCOUNT="$(aws sts get-caller-identity --query Account --output text)"
export CDK_DEFAULT_ACCOUNT
ACTION="${1:-deploy}"

if [[ "$STACK_NAME" == "$LIVE_STACK" ]]; then echo "refusing: demo stack name equals the live stack" >&2; exit 2; fi

out() { aws cloudformation describe-stacks --stack-name "$STACK_NAME" --region "$AWS_REGION" --query "Stacks[0].Outputs[?OutputKey=='$1'].OutputValue" --output text 2>/dev/null || true; }

seed() {
  local fn payload resp
  fn="$(out DbSeedFunctionName)"
  [[ -n "$fn" && "$fn" != "None" ]] || { echo "DbSeedFunctionName output missing on ${STACK_NAME}" >&2; exit 1; }
  # the demo-data seed entry (migrate, base, demo) runs against THIS stack's database only (DB_SECRET_ARN of this stack)
  payload='{"steps":["migrate","base","demo"],"reset":false}'
  resp="$(mktemp)"
  aws lambda invoke --function-name "$fn" --region "$AWS_REGION" --cli-binary-format raw-in-base64-out --cli-read-timeout 900 \
    --payload "$payload" "$resp" >/dev/null
  cat "$resp"; echo
  grep -q '"ok": *true' "$resp" || { echo "demo seed failed; see /aws/lambda/${fn}" >&2; exit 1; }
}

case "$ACTION" in
  status)
    aws cloudformation describe-stacks --stack-name "$STACK_NAME" --region "$AWS_REGION" --query 'Stacks[0].[StackStatus]' --output text
    echo "AppUrl: $(out AppUrl)"; echo "ServiceUrl: $(out AppRunnerServiceUrl)"
    ;;
  seed) seed ;;
  destroy)
    cd "$ROOT/infra"
    npx cdk destroy "$STACK_NAME" -c envSlug="$SLUG" --force
    ;;
  deploy)
    docker version >/dev/null
    cd "$ROOT"
    [[ -d node_modules ]] || npm ci --no-audit --no-fund
    VITE_KIORLY_HOME_URL="${VITE_KIORLY_HOME_URL:-$(node scripts/resolve-kiorly-home-url.mjs)}" bash scripts/build-web.sh
    cd infra
    [[ -d node_modules/aws-cdk-lib ]] || npm ci --no-audit --no-fund
    npm run build
    ARGS=(--require-approval never -c "envSlug=${SLUG}" -c "webBuildId=${GITHUB_SHA:-$(git -C "$ROOT" rev-parse HEAD)}")
    [[ -n "${DEMO_SITE_HOST:-}" ]] && ARGS+=(-c "siteHost=${DEMO_SITE_HOST}" -c "siteCertArn=${DEMO_SITE_CERT_ARN:?DEMO_SITE_CERT_ARN required with DEMO_SITE_HOST}" -c "siteZoneId=${DEMO_SITE_ZONE_ID:?}" -c "siteZoneName=${DEMO_SITE_ZONE_NAME:?}")
    npx cdk deploy "$STACK_NAME" "${ARGS[@]}"
    SERVICE_ARN="$(aws cloudformation describe-stack-resources --stack-name "$STACK_NAME" --region "$AWS_REGION" --query "StackResources[?LogicalResourceId=='ApiService'].PhysicalResourceId" --output text)"
    echo "App Runner service: ${SERVICE_ARN}"
    seed
    echo "AppUrl: $(out AppUrl)"
    ;;
  *) echo "usage: $0 [deploy|seed|status|destroy]" >&2; exit 2 ;;
esac
