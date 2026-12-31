#!/bin/bash
echo "$*" >> "$STUB_LOG"
[ -z "$STUB_DOCKER_DOWN" ] || { echo "Cannot connect to the Docker daemon at unix:///var/run/docker.sock" >&2; exit 1; }
cmd="$1"; shift
sfx() { printf '%s' "$1" | tr -c 'A-Za-z0-9\n' _; }
case "$cmd" in
  inspect)
    tpl="$2"; ctr="$3"; v="$(sfx "$ctr")"
    case "$tpl" in
      *State.Status*) eval "st=\${STUB_STATE_$v:-running}"
        case "$st" in absent) echo "Error: No such object: $ctr" >&2; exit 1;; unreadable) echo "Cannot connect to the Docker daemon" >&2; exit 1;; *) echo "$st";; esac;;
      *Config.Env*) eval "e=\${STUB_CENV_$v:-[]}"; printf '%s\n' "$e";;
    esac;;
  exec)
    all="$*"; role=""; svc=""; hflag=""
    set -- $all
    while [ $# -gt 0 ]; do case "$1" in -U) role="$2"; shift;; -h) hflag="$2"; shift;; -v) case "$2" in svc=*) svc="${2#svc=}";; esac; shift;; esac; shift; done
    cat >/dev/null
    if [ "$hflag" = postgres ]; then
      eval "mode=\${STUB_LOGIN_$role:-ok}"
      case "$mode" in
        down) echo "psql: error: connection to server at \"postgres\" (172.18.0.2), port 5432 failed: Connection refused" >&2; exit 2;;
        timeout) echo "psql: error: connection to server at \"postgres\" failed: timeout expired" >&2; exit 2;;
        28000) echo "psql: error: connection to server at \"postgres\" failed: FATAL:  role \"$role\" is not permitted to log in" >&2; exit 2;;
        28P01) echo "psql: error: connection to server at \"postgres\" failed: FATAL:  password authentication failed for user \"$role\"" >&2; exit 2;;
        nothing) exit 0;;
      esac
      u="${STUB_IDENT_USER:-$role}"; om="${STUB_OLDM:-f}"
      echo "probe identity user=$u session=$u database=${STUB_IDENT_DB:-platform} old_member=$om"
      n="${STUB_STEPS:-4}"; i=0
      if [ "$svc" = api ]; then names="read_PatientProfile read_FlagValue write_PatientProfile delete_PatientProfile"; else names="read_OutboxEvent read_InboxEvent write_InboxEvent delete_OutboxEvent"; fi
      for s in $names; do i=$((i+1)); [ "$i" -le "$n" ] || break; if [ "$mode" = 42501 ] && [ "$i" = 2 ]; then echo "ERROR:  42501" >&2; exit 3; fi; echo "probe step=$s ok"; done
      [ -n "$STUB_NODONE" ] || echo "probe done svc=$svc"
      exit 0
    fi
    if [ "$role" = postgres ]; then
      case "${STUB_OLD_CANLOGIN:-t}" in unreadable) echo "psql: error: connection refused" >&2; exit 2;; *) echo "${STUB_OLD_CANLOGIN:-t}";; esac
      exit 0
    fi;;
  *) exit 0;;
esac
