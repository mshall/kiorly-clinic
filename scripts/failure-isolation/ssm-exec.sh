#!/usr/bin/env bash
# Reference host executor for the TEST host: reads a bash script on stdin, runs it through SSM, prints stdout, exits with its status.
# Use as FI_REMOTE_EXEC=scripts/failure-isolation/ssm-exec.sh. Needs FI_INSTANCE_ID (TEST host instance) and an AWS session for TEST.
# Document: FI_SSM_DOCUMENT (default AWS-RunShellScript). Output is capped by SSM (~24 KB): scripts must print counts, not logs.
# Refuses in CI. Evidence label: BUILT (not executed).
set -euo pipefail
[ -z "${CI:-}${GITHUB_ACTIONS:-}" ] || { echo "never run from CI" >&2; exit 3; }
: "${FI_INSTANCE_ID:?FI_INSTANCE_ID required}"
[ "${FI_ENV_LABEL:-}" = TEST ] || { echo "FI_ENV_LABEL=TEST required" >&2; exit 3; }
B64="$(base64 | tr -d '\n')"
PARAMS="$(node -e 'process.stdout.write(JSON.stringify({commands:["echo "+process.argv[1]+" | base64 -d | bash"],executionTimeout:["600"]}))' "$B64")"
CID="$(aws ssm send-command --instance-ids "$FI_INSTANCE_ID" --document-name "${FI_SSM_DOCUMENT:-AWS-RunShellScript}" \
  --parameters "$PARAMS" --query 'Command.CommandId' --output text)"
aws ssm wait command-executed --command-id "$CID" --instance-id "$FI_INSTANCE_ID" 2>/dev/null || true
aws ssm get-command-invocation --command-id "$CID" --instance-id "$FI_INSTANCE_ID" --query 'StandardOutputContent' --output text
ST="$(aws ssm get-command-invocation --command-id "$CID" --instance-id "$FI_INSTANCE_ID" --query 'Status' --output text)"
[ "$ST" = Success ] || { echo "[ssm-exec] status $ST" >&2; exit 1; }
