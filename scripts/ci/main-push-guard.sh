#!/usr/bin/env bash
# Main-push guard, called by .githooks/pre-push (kept under scripts/ci so CI sparse checkouts of scripts/ci can test it). Reads the pre-push
# stdin lines (`<local ref> <local sha> <remote ref> <remote sha>`) and must run inside the repository being pushed from.
set -euo pipefail
# W604 (V22.1 item 13): main-push guard. Runs first and fails closed; the rules below it are unchanged.
#  1. A push to refs/heads/main from any branch other than the local `main` is allowed ONLY when every commit it carries is docs-only
#     (mailbox and docs pushes legitimately go HEAD:main from a worktree branch, shared main checkouts must never be edited).
#  2. A commit that touches any code path (anything outside `_docs/**` and `*.md`) never goes directly to main; code lands by PR and the
#     broker's scripts/ci/safe-merge.sh (a server-side squash merge, so it never passes through this hook).
#  3. Deleting main is refused. Client-side only: `git push --no-verify` bypasses it (see _docs/runbooks/SAFE_MERGE.md, limits).
_zero="0000000000000000000000000000000000000000"
_refuse() { echo "pre-push REFUSED: $*" >&2; exit 1; }
while read -r _lref _lsha _rref _rsha; do
  [[ "${_rref:-}" == "refs/heads/main" ]] || continue
  [[ "$_lsha" != "$_zero" ]] || _refuse "deleting main is not allowed"
  if [[ "$_rsha" == "$_zero" ]]; then
    _commits="$(git rev-list "$_lsha" --not --remotes)" || _refuse "cannot list the commits being pushed to main"
  else
    git cat-file -e "${_rsha}^{commit}" 2>/dev/null || _refuse "remote main $_rsha is not known locally: git fetch first, then retry"
    _commits="$(git rev-list "${_rsha}..${_lsha}")" || _refuse "cannot list the commits being pushed to main"
  fi
  _code=""
  for _c in $_commits; do
    _paths="$(git diff-tree -r --root -m --no-commit-id --name-only "$_c")" || _refuse "cannot read the paths of commit $_c"
    while IFS= read -r _p; do
      [[ -n "$_p" ]] || continue
      if [[ "$_p" != _docs/* && "$_p" != *.md ]]; then _code="$_code $_c:$_p"; fi
    done <<<"$_paths"
  done
  if [[ -n "$_code" ]]; then
    _refuse "code commit(s) to main (${_code# }): code lands by PR and scripts/ci/safe-merge.sh, never by a direct push, from main or from any branch (W599)"
  fi
  if [[ "$_lref" != "refs/heads/main" ]] && ! { [[ "$_lref" == "HEAD" ]] && [[ "$(git symbolic-ref -q HEAD || true)" == "refs/heads/main" ]]; }; then
    echo "pre-push: docs-only push to main from '$_lref' (every path is under _docs/ or is *.md): allowed" >&2
  fi
done
