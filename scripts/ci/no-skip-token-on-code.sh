#!/usr/bin/env bash
# W658: refuse a commit message that carries a CI-skip token when the commit touches any code path (anything outside `_docs/**` and `*.md`,
# the same docs rule as main-push-guard.sh). A token on a code PR commit suppresses every GitHub Actions run on that head; the exact-head
# gate then sees no ci-required run and the fix costs a new head and voids reviews (27 Dec incident). Docs-only commits may carry it.
#   hook mode:    no-skip-token-on-code.sh <commit-msg-file>     (paths = staged index; an amend also counts the amended commit's own paths)
#   inspect mode: no-skip-token-on-code.sh --commit <rev>        (message and paths of an existing commit)
# Fails closed: unreadable message, unreadable paths or a missing git repository exit non-zero. Client-side only: `--no-verify` bypasses it
# (see _docs/runbooks/SAFE_MERGE.md); the exact-head gate is the server-visible backstop. The token list matches scripts/ci/exact-head-gate.mjs.
set -euo pipefail
_refuse() { echo "no-skip-token-on-code REFUSED: $*" >&2; exit 1; }
_token_re='\[(skip ci|ci skip|skip actions|actions skip|no ci)\]|^[[:space:]]*skip-checks:[[:space:]]*true[[:space:]]*$'

git rev-parse --git-dir >/dev/null 2>&1 || _refuse "not inside a git repository"
_msg=""; _paths=""
case "${1:-}" in
  --commit)
    [[ -n "${2:-}" ]] || _refuse "usage: --commit <rev>"
    _msg="$(git log -1 --format=%B "$2" --)" || _refuse "cannot read commit $2"
    _paths="$(git diff-tree -r --root -m --no-renames --no-commit-id --name-only "$2")" || _refuse "cannot read the paths of commit $2"
    ;;
  "") _refuse "usage: no-skip-token-on-code.sh <commit-msg-file> | --commit <rev>" ;;
  *)
    [[ -r "$1" ]] || _refuse "cannot read the commit message file: $1"
    # W719: do NOT drop `#` lines. Git strips them only when it opens an editor (cleanup=strip); with `-m` or `-F` (cleanup=whitespace) they are stored
    # verbatim, so a token on a `#` line reaches the commit and suppresses CI on the head. The hook cannot tell the modes apart, so it reads the raw
    # file: a false refusal costs a reworded message, a miss costs a head and voids reviews. (`git commit -v` appends the diff after a scissors line;
    # a diff that itself contains a token spelling is refused too: use `-m`/`-F` or describe the token in words.)
    _msg="$(cat -- "$1")" || _refuse "cannot read the commit message file: $1"
    _paths="$(git diff --cached --no-renames --name-only)" || _refuse "cannot read the staged paths"
    # An amend: the final commit also keeps the amended commit's own paths, which are not in the staged diff against HEAD.
    # No env var tells a hook about --amend, so look for `commit ... --amend` on the ancestor command lines; a message-only amend (empty staged diff) counts too.
    if git rev-parse -q --verify HEAD >/dev/null 2>&1; then
      _amend=""; _pid="$$"
      for _i in 1 2 3 4 5; do # script -> hook -> (shell) -> git commit
        _pid="$(ps -o ppid= -p "$_pid" 2>/dev/null | tr -d ' ' || true)"; [[ -n "$_pid" && "$_pid" != 0 && "$_pid" != 1 ]] || break
        [[ "$(basename "$(ps -o comm= -p "$_pid" 2>/dev/null || true)")" == git ]] || continue # only the git process itself, never a shell that mentions it
        [[ "$(ps -o args= -p "$_pid" 2>/dev/null || true)" == *commit*--amend* ]] && { _amend=1; break; }
      done
      if [[ -n "$_amend" || -z "$_paths" ]]; then
        _own="$(git diff-tree -r --root -m --no-renames --no-commit-id --name-only HEAD)" || _refuse "cannot read the paths of HEAD"
        _paths="$_paths"$'\n'"$_own"
      fi
    fi
    ;;
esac

grep -Eiq -- "$_token_re" <<<"$_msg" || exit 0
_code=""
while IFS= read -r _p; do
  [[ -n "$_p" ]] || continue
  if [[ "$_p" != _docs/* && "$_p" != *.md ]]; then _code="$_code $_p"; fi
done <<<"$_paths"
if [[ -n "$_code" ]]; then
  _refuse "the message carries a CI-skip token but the commit touches code (${_code# }). The token suppresses all CI on the PR head, so ci-required never runs and the exact-head gate fails. Reword the message without the token (describe it in words); only docs-only commits (_docs/** and *.md) may carry it."
fi
exit 0
