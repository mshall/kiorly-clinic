#!/usr/bin/env bash
# Fail if a real OpenAI or Anthropic API key is tracked in git — production keys live in AWS Secrets Manager only.
# Searches tracked files with `git grep -E` (POSIX ERE, no look-around, no ripgrep: CI runner images do not ship it).
# Exit 0 clean, 1 key shape found (value masked to its first 6 characters), 2 the search could not run (fail closed).
# Test: scripts/ci/check-no-openai-secrets-in-git.test.mjs.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

if ! command -v git >/dev/null 2>&1; then
  echo "check-no-openai-secrets-in-git: git not found on PATH; failing closed" >&2
  exit 2
fi

if ! git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  echo "check-no-openai-secrets-in-git: not a git repo" >&2
  exit 1
fi

# Same key shapes as scripts/ci/mailbox-secret-scan.mjs. The documented placeholder value `sk-your-key-here` is exempt.
RULES=(openai-env-assignment openai-project-key anthropic-api-key)
PATTERNS=(
  'OPENAI_API_KEY[[:space:]]*=[[:space:]]*sk-[^[:space:]#]+'
  'sk-proj-[A-Za-z0-9_-]{20,}'
  'sk-ant-[A-Za-z0-9_-]{20,}'
)
PLACEHOLDER='sk-your-key-here'

out="$(mktemp)"
trap 'rm -f "$out"' EXIT

hits=()
for i in "${!RULES[@]}"; do
  rule="${RULES[$i]}"
  rc=0
  git -c grep.column=false grep -I -n -o -z -E --no-color -e "${PATTERNS[$i]}" >"$out" || rc=$?
  if [[ $rc -eq 1 ]]; then
    continue
  elif [[ $rc -ne 0 ]]; then
    echo "check-no-openai-secrets-in-git: git grep failed (exit $rc) for rule $rule; failing closed" >&2
    exit 2
  fi
  while IFS= read -r -d '' file && IFS= read -r -d '' line && IFS= read -r match; do
    value="$match"
    if [[ $rule == openai-env-assignment ]]; then
      value="${match#*=}"
      value="${value#"${value%%[![:space:]]*}"}"
      [[ $value == "$PLACEHOLDER"* ]] && continue
    fi
    hits+=("$file:$line  $rule  ${value:0:6}...<redacted>")
  done <"$out"
done

if [[ ${#hits[@]} -gt 0 ]]; then
  echo "check-no-openai-secrets-in-git: possible OpenAI/Anthropic API key in tracked files:" >&2
  printf '%s\n' "${hits[@]}" >&2
  echo "Remove the key, rotate it with the provider, and store production values only in Secrets Manager." >&2
  exit 1
fi

echo "OK  no OpenAI/Anthropic API keys in tracked files"
