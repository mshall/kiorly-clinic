#!/usr/bin/env bash
# W604 (V22.1 item 13): fail-closed merge wrapper. The ONLY sanctioned way for a broker to merge a Clinic PR.
#   scripts/ci/safe-merge.sh <pr> --verified-sha <40-hex> --subject "<squash title>" --agent <your-agent-id> [--risk 1-4] [--repo owner/name]
# Refuses unless: PR open, not draft, base main, head == verified sha, not authored by the invoking agent, exact-head-gate passes (exit status
# checked explicitly, never piped), squash title carries no skip token for code PRs, and APPROVE records bound to the exact head exist on origin/main
# (risk 3-4: two distinct reviewer sessions). Then `gh pr merge --squash --match-head-commit`. Limits: see _docs/runbooks/SAFE_MERGE.md.
set -euo pipefail

die() { echo "safe-merge REFUSED: $*" >&2; exit 1; }
usage() { echo "usage: safe-merge.sh <pr> --verified-sha <sha> --subject <title> --agent <id> [--risk 1-4] [--repo owner/name]" >&2; exit 2; }

# The gate is found relative to THIS script, never relative to the current directory (W582: gate called from the wrong repo -> MODULE_NOT_FOUND).
SELF_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(git -C "$SELF_DIR" rev-parse --show-toplevel)" || die "script is not inside a git checkout"
GATE="$ROOT/scripts/ci/exact-head-gate.mjs"
LIB="$ROOT/scripts/ci/safe-merge-lib.mjs"
[[ -f "$GATE" && -f "$LIB" ]] || die "gate or lib missing under $ROOT/scripts/ci (run from a Clinic checkout)"
[[ -d "$ROOT/_docs/agent-mailbox" ]] || die "$ROOT is not a Clinic checkout (no _docs/agent-mailbox)"
cd "$ROOT"

PR=""; VERIFIED=""; SUBJECT=""; AGENT="${SAFE_MERGE_AGENT:-}"; RISK_ARG=""; REPO="mshall/kiorly-clinic"
[[ $# -ge 1 ]] || usage
while [[ $# -gt 0 ]]; do
  case "$1" in
    --verified-sha) [[ $# -ge 2 ]] || usage; VERIFIED="$2"; shift 2 ;;
    --subject) [[ $# -ge 2 ]] || usage; SUBJECT="$2"; shift 2 ;;
    --agent) [[ $# -ge 2 ]] || usage; AGENT="$2"; shift 2 ;;
    --risk) [[ $# -ge 2 ]] || usage; RISK_ARG="$2"; shift 2 ;;
    --repo) [[ $# -ge 2 ]] || usage; REPO="$2"; shift 2 ;;
    -*) usage ;;
    *) [[ -z "$PR" ]] || usage; PR="$1"; shift ;;
  esac
done
[[ "$PR" =~ ^[0-9]+$ ]] || usage
[[ "$VERIFIED" =~ ^[0-9a-f]{40}$ ]] || die "--verified-sha must be the full 40-character lowercase sha you verified"
[[ -n "$SUBJECT" ]] || die "--subject is required (the exact squash title)"
[[ "$AGENT" =~ ^[A-Za-z0-9][A-Za-z0-9._-]*$ ]] || die "--agent <your agent id> is required (or SAFE_MERGE_AGENT)"
[[ -z "$RISK_ARG" || "$RISK_ARG" =~ ^[1-4]$ ]] || die "--risk must be 1-4"

TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT

fetch_pr() { # writes PR json to $TMP/pr.json and the validated facts to the shell variables below
  gh api "repos/$REPO/pulls/$PR" >"$TMP/pr.json" || die "cannot read PR $PR from $REPO"
  node "$LIB" pr-facts "$TMP/pr.json" >"$TMP/facts.txt" || die "PR facts invalid"
  F_STATE=""; F_DRAFT=""; F_HEAD=""; F_HEADREF=""; F_BASEREF=""; F_LABELS=""
  while IFS='=' read -r k v; do
    case "$k" in state) F_STATE="$v" ;; draft) F_DRAFT="$v" ;; head) F_HEAD="$v" ;; headRef) F_HEADREF="$v" ;; baseRef) F_BASEREF="$v" ;; labels) F_LABELS="$v" ;; esac
  done <"$TMP/facts.txt"
}

fetch_pr
[[ "$F_STATE" == "open" ]] || die "PR $PR is $F_STATE, not open"
[[ "$F_DRAFT" == "false" ]] || die "PR $PR is a draft"
[[ "$F_BASEREF" == "main" ]] || die "PR $PR targets $F_BASEREF, not main"
[[ "$F_HEAD" == "$VERIFIED" ]] || die "PR head $F_HEAD is not the verified sha $VERIFIED (new push after verification: re-verify, any earlier approval is void)"

# Author rule: one shared GitHub account, so the PR branch name is the author identity (<agent>/<task> or <family>/<agent>-<task>).
node "$LIB" own-branch --branch "$F_HEADREF" --agent "$AGENT" || die "branch $F_HEADREF belongs to invoking agent $AGENT (or the check failed): a broker never merges its own PR"

# Docs or code, from the PR file list (paginated, fail closed on any error).
gh api --paginate "repos/$REPO/pulls/$PR/files" >"$TMP/files.json" || die "cannot list PR files"
[[ -s "$TMP/files.json" ]] || die "PR file list is empty"
CLASS="$(node "$LIB" classify "$TMP/files.json")" || die "cannot classify PR files"
if [[ "$CLASS" == "code" ]]; then
  if ! node "$LIB" skip-token --text "$SUBJECT"; then
    die "squash title carries a skip token but PR $PR changes code: a code squash must run CI (title: $SUBJECT)"
  fi
fi

RISK="$(node "$LIB" risk --labels "$F_LABELS" --arg "$RISK_ARG")" || die "risk level missing: label the PR risk-N or pass --risk N"

# Exact-head gate: explicit exit status, output captured (NEVER piped: W582 hid a MODULE_NOT_FOUND exit behind `| tail`).
set +e
GATE_OUT="$(node "$GATE" "$PR" --repo "$REPO" 2>&1)"
GATE_RC=$?
set -e
echo "$GATE_OUT"
[[ "$GATE_RC" -eq 0 ]] || die "exact-head-gate exited $GATE_RC"
[[ "$GATE_OUT" == *"exact-head-gate OK"* && "$GATE_OUT" == *"$VERIFIED"* ]] || die "exact-head-gate exited 0 but did not confirm $VERIFIED (treated as failure)"

# Review records come from the trusted base branch (origin/main), fetched now.
git fetch -q origin main || die "cannot fetch origin/main (needed to read review records)"
gh api --paginate "repos/$REPO/pulls/$PR/commits" >"$TMP/commits.json" || die "cannot list PR commits (needed to derive the PR author)"
AUTHORS="$(node "$LIB" author-ids --root "$ROOT" --base origin/main --pr "$PR" --branch "$F_HEADREF" --commits "$TMP/commits.json")" || die "cannot derive the PR author identities"
node "$LIB" reviews --root "$ROOT" --base origin/main --repo "$REPO" --pr "$PR" --head "$VERIFIED" --risk "$RISK" --agent "$AGENT" --authors "$AUTHORS" || die "review requirements not met"

# Q-431 P4 (V22.5-D2): trusted IP pre-merge verification (Layer 2). Affected PRs need a valid trusted-run evidence record; when none exists the verifier
# dispatches the ip-exposure-premerge workflow on main and waits (bounded). Unaffected PRs return NOT_AFFECTED without dispatch. A missing verifier fails
# closed in a real checkout (root package.json); minimal fixture checkouts without a root package.json keep the legacy note-and-skip path.
_ip_verifier="$ROOT/scripts/ci/ip-premerge.mjs"
PREMERGE_RUN=""
EXPECTED_TREE=""
if [[ -f "$_ip_verifier" ]]; then
  set +e
  IP_OUT="$(node "$_ip_verifier" verify --pr "$PR" --repo "$REPO" --head "$VERIFIED" --ensure 2>&1)"
  IP_RC=$?
  set -e
  echo "$IP_OUT"
  [[ "$IP_RC" -eq 0 ]] || die "ip-premerge verification refused (exit $IP_RC): see the IP_* reason above; no merge"
  [[ "$IP_OUT" == *"IP-PREMERGE: VERIFIED"* || "$IP_OUT" == *"IP-PREMERGE: NOT_AFFECTED"* ]] || die "ip-premerge exited 0 without a VERIFIED/NOT_AFFECTED verdict (treated as failure)"
  PREMERGE_RUN="$(printf '%s\n' "$IP_OUT" | sed -n 's/.*trusted run \([0-9][0-9]*\) attempt.*/\1/p' | head -1)"
  # Q-431 P5 (design 8.2.2): the current origin/main tip must have a green post-merge ip-exposure run before any merge; else dispatch+wait or refuse.
  set +e
  MS_OUT="$(node "$_ip_verifier" main-state --repo "$REPO" --ensure 2>&1)"
  MS_RC=$?
  set -e
  echo "$MS_OUT"
  [[ "$MS_RC" -eq 0 ]] || die "base post-merge state refused (exit $MS_RC): no merge while main is not green"
  [[ "$MS_OUT" == *"IP-MAIN: GREEN"* ]] || die "main-state exited 0 without GREEN (treated as failure)"
  # Expected landed tree for the after-merge comparison; a real commit must exist (verified head); fixture tests with synthetic SHAs skip this local prediction.
  if git rev-parse --verify "${VERIFIED}^{commit}" >/dev/null 2>&1; then
    EXPECTED_TREE="$(git merge-tree --write-tree "$(git rev-parse origin/main)" "$VERIFIED" 2>/dev/null | head -1 || true)"
    [[ "$EXPECTED_TREE" =~ ^[0-9a-f]{40}$ ]] || die "cannot compute the expected merge tree for $VERIFIED (IP_MERGE_CONFLICT)"
  fi
elif [[ -f "$ROOT/package.json" ]]; then
  die "ip-premerge verifier missing at $_ip_verifier; the IP pre-merge gate cannot be skipped in a repo checkout"
else
  echo "safe-merge: ip-premerge.mjs not present in this fixture checkout (no root package.json) — IP pre-merge verification omitted" >&2
fi

# Last look: the head must still be the verified one right before the merge, and the merge itself is bound to it.
fetch_pr
[[ "$F_HEAD" == "$VERIFIED" ]] || die "PR head moved to $F_HEAD during the checks"
gh pr merge "$PR" --repo "$REPO" --squash --match-head-commit "$VERIFIED" --subject "$SUBJECT" --body "" || die "gh pr merge failed (head moved or merge not allowed)"
# Q-431 P5 (design 8.2.3): after the merge, compare the landed tree with the expected merge tree and wait for/reuse the landed post-merge gate.
if [[ -f "$_ip_verifier" ]]; then
  git fetch -q origin main || { echo "safe-merge: POST-MERGE ALARM: cannot fetch origin/main after merge; STOP THE LINE (no further merges) and follow _docs/ip-governance/IP_EXPOSURE_POSTMERGE_RUNBOOK.md" >&2; exit 1; }
  LANDED_SHA="$(git rev-parse origin/main)"
  _pm_args=(after-merge --repo "$REPO" --landed-sha "$LANDED_SHA" --ensure)
  [[ -n "$EXPECTED_TREE" ]] && _pm_args+=(--expected-tree "$EXPECTED_TREE")
  [[ -n "$PREMERGE_RUN" ]] && _pm_args+=(--premerge-run "$PREMERGE_RUN")
  set +e
  PM_OUT="$(node "$_ip_verifier" "${_pm_args[@]}" 2>&1)"
  PM_RC=$?
  set -e
  echo "$PM_OUT"
  if [[ "$PM_RC" -ne 0 || "$PM_OUT" != *"IP-POSTMERGE: CLEAN"* ]]; then
    echo "safe-merge: POST-MERGE ALARM: $REPO#$PR merged at $VERIFIED, but landed-tree/post-merge verification failed (exit $PM_RC). STOP THE LINE: no further merges; follow _docs/ip-governance/IP_EXPOSURE_POSTMERGE_RUNBOOK.md" >&2
    exit 1
  fi
  echo "safe-merge OK: $REPO#$PR merged at verified head $VERIFIED (risk $RISK, class $CLASS; post-merge CLEAN at landed $LANDED_SHA)"
else
  echo "safe-merge OK: $REPO#$PR merged at verified head $VERIFIED (risk $RISK, class $CLASS)"
fi
