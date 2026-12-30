# Shared origin guard of the two shell journey runners (Q-787 review B1). Sourced, never executed. The shell NEVER parses a URL itself: it asks lib.mjs (`node lib.mjs --classify-url`),
# the same parser as the Node guard (isTestBaseUrl), so the layers cannot disagree about the host. It fails closed: no node, a node error, empty output or anything other than "ok" refuses.
# Needs `die` (exit 3 via fi_die) from the sourcing script. Offline: parses a string, opens no socket.
bo_origin_guard() { # bo_origin_guard <url>
  local u="$1" c; c="$(BO_EXTRA_TEST_HOSTS="${BO_EXTRA_TEST_HOSTS:-}" node "${BO_GUARD_DIR:?}/lib.mjs" --classify-url "$u" 2>/dev/null || true)"
  case "$c" in
    ok) return 0 ;;
    pilot) die "$(printf '%q' "$u") is a pilot host or names one (the live pilot tenant is never a TEST origin, even if named in BO_EXTRA_TEST_HOSTS)" ;;
    *) die "$(printf '%q' "$u") is not a TEST origin (loopback 127.0.0.1, https <label>.test.kiorly.com or an exact BO_EXTRA_TEST_HOSTS host; any query, fragment, userinfo, backslash, % escape, whitespace or literal IP form is refused)" ;;
  esac
}
