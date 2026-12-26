#!/usr/bin/env bash
# W636: make the tracked git hooks (.githooks/pre-push -> scripts/ci/main-push-guard.sh) active in EVERY checkout and worktree of this repo.
#
# Root cause it fixes: all worktrees share ONE config (<common-dir>/config). Its core.hooksPath pointed to a Cursor dispatcher
# (~/.cursor/agent-hooks/<id>) whose saved "original hooks path" is the ABSOLUTE path of the shared main checkout's .githooks. That checkout
# is never edited and lags origin/main, so it had no guard: every worktree silently ran the old hook and `git push origin HEAD:main` of code
# went through (W599, W626). A RELATIVE core.hooksPath (`.githooks`) is resolved by git against the top of the worktree the hook runs in, so one
# value in the shared config serves every existing and future worktree and always uses that worktree's own committed hook.
#
# Usage (any checkout or worktree of the repo; safe to run repeatedly):
#   scripts/ci/ensure-hooks.sh            set shared core.hooksPath=.githooks, repair per-worktree overrides, verify, print a summary
#   scripts/ci/ensure-hooks.sh --check    change nothing; exit 1 when any worktree would not run its own .githooks/pre-push
#   scripts/ci/ensure-hooks.sh --quiet    only print problems
# Outside a git work tree, or when CI=true or ENSURE_HOOKS_SKIP=1, it does nothing and exits 0 (safe to call from npm `prepare`/Docker).
# This changes LOCAL git config only (<common-dir>/config, not versioned, not pushed). It never edits tracked files and never touches the guard.
# Limits: `git push --no-verify`, a clone without this script run once, and tools that re-point core.hooksPath later can still bypass; re-run
# with --check (exit 1) to detect. Worktrees whose commit predates the guard fail closed on every push until rebased (the hook refuses).
set -euo pipefail

_mode=fix
_quiet=0
for _a in "$@"; do
  case "$_a" in
    --check) _mode=check ;;
    --quiet) _quiet=1 ;;
    *) echo "usage: ensure-hooks.sh [--check] [--quiet]" >&2; exit 2 ;;
  esac
done
_say() { [[ "$_quiet" == 1 ]] || echo "ensure-hooks: $*"; }
_warn() { echo "ensure-hooks: $*" >&2; }
# Shell-safe quoting for the restore commands (printf %q output is eval-safe for any value: quotes, spaces, $(...), backticks).
_q() { printf '%q' "$1"; }
# W678: a hooksPath that is a Cursor dispatcher (~/.cursor/agent-hooks/<id>, or any dir holding .cursor-original-hooks-path) is being replaced: say so explicitly.
_is_cursor() { [[ "$1" == *"/.cursor/"* || "$1" == *"agent-hooks"* || -f "$1/.cursor-original-hooks-path" ]]; }
_cursor_note() { _say "NOTE: '$1' is a Cursor dispatcher hook path and it is being replaced by '$_want' so the committed guard runs; to put the dispatcher back run the restore command above (Cursor may re-point core.hooksPath itself later: re-run this script or --check)."; }

if [[ "${CI:-}" == "true" || "${ENSURE_HOOKS_SKIP:-}" == "1" ]]; then exit 0; fi
git rev-parse --is-inside-work-tree >/dev/null 2>&1 || exit 0

_want=".githooks"
_problems=0

if [[ "$_mode" == fix ]]; then
  _was_set=1; _old="$(git config --local --get core.hooksPath)" || { _was_set=0; _old=""; }
  if [[ "$_was_set" == 0 || "$_old" != "$_want" ]]; then
    git config --local core.hooksPath "$_want"
    if [[ "$_was_set" == 1 ]]; then _restore="git config --local core.hooksPath $(_q "$_old")"; else _restore="git config --local --unset core.hooksPath"; fi
    _say "shared core.hooksPath: $([[ "$_was_set" == 1 ]] && echo "'$_old'" || echo '<unset>') -> '$_want' (restore: $_restore)"
    if [[ "$_was_set" == 1 ]] && _is_cursor "$_old"; then _cursor_note "$_old"; fi
  fi
fi

# Walk every worktree of this repository (main checkout included) and check what git would really run there.
_wts=()
while IFS= read -r _l; do
  [[ "$_l" == "worktree "* ]] && _wts+=("${_l#worktree }")
done < <(git worktree list --porcelain)

_ok=0
for _wt in "${_wts[@]}"; do
  [[ -d "$_wt" ]] || continue
  _eff="$(git -C "$_wt" config --get core.hooksPath || true)"
  if [[ "$_eff" != "$_want" && "$_eff" != "$_wt/$_want" ]]; then
    # A per-worktree override (extensions.worktreeConfig) beats the shared value; repair it in fix mode.
    _wold="$(git -C "$_wt" config --worktree --get core.hooksPath 2>/dev/null || true)"
    if [[ "$_mode" == fix && -n "$_wold" ]]; then
      git -C "$_wt" config --worktree core.hooksPath "$_want"
      _say "worktree override repaired: $_wt: '$_wold' -> '$_want' (restore: git -C $(_q "$_wt") config --worktree core.hooksPath $(_q "$_wold"))"
      if _is_cursor "$_wold"; then _cursor_note "$_wold"; fi
      _eff="$_want"
    fi
  fi
  if [[ "$_eff" != "$_want" && "$_eff" != "$_wt/$_want" ]]; then
    _warn "PROBLEM $_wt: effective core.hooksPath is '${_eff:-<unset>}', not '$_want'"
    _problems=$((_problems + 1))
    continue
  fi
  if [[ ! -f "$_wt/.githooks/pre-push" ]]; then
    _warn "NOTE $_wt: no .githooks/pre-push in this commit (older than the guard): pushes from it fail closed or run no hook until it is rebased on origin/main"
    continue
  fi
  if ! grep -q 'main-push-guard' "$_wt/.githooks/pre-push"; then
    # W678: the hook exists but is the OLD one (the shared main checkout is never edited and lags origin/main): it would run, but without the guard.
    _warn "STALE $_wt: .githooks/pre-push does not call main-push-guard (older than the guard): code pushes to main are NOT guarded from it until it is fast-forwarded or rebased on origin/main (never edit the shared main checkout: use a worktree)"
  fi
  if [[ ! -x "$_wt/.githooks/pre-push" ]]; then
    if [[ "$_mode" == fix ]]; then chmod +x "$_wt/.githooks/pre-push"; else _warn "PROBLEM $_wt: .githooks/pre-push is not executable"; _problems=$((_problems + 1)); continue; fi
  fi
  _ok=$((_ok + 1))
done

if [[ "$_problems" -gt 0 ]]; then _warn "$_problems worktree(s) NOT covered"; exit 1; fi
_say "OK: $_ok worktree(s) run their own .githooks/pre-push (core.hooksPath=$_want)"
