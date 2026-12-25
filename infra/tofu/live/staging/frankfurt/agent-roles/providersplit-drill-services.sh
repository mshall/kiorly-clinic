#!/bin/bash
# W565 TEST read-only service view and outage probe (P5 check V9). Rendered into the SSM document kiorly-test-provider-split-services-state by providersplit-drill.tf.
#   view=state   one table row per kx-test container: name, short container id, image id, image digest, image tag (registry stripped), start time, uptime seconds, status, health, restart count, exit code,
#                plus the HTTP status of the Marketplace API and of the Provider readiness endpoints, read from the host through the container address. Nothing is changed.
#   view=probe   `seconds` (1 to 1500): every 0.5 s the two readiness endpoints are read from the host; prints each change of status with a UTC time and, at the end, per service the samples, the
#                non-200 samples and every outage window (start, end, seconds). It does NOT take the host deploy lock (a deploy must be able to run while it measures) and changes nothing.
# Names, ids, hashes, counts and seconds only: no environment value, no URL, no registry host. The words view and seconds (double braces, below) are the only SSM parameters.
set -u
V="{{view}}"; N="{{seconds}}"
case "$V" in state|probe) ;; *) echo "refused: unknown view"; exit 2;; esac
case "$N" in ''|*[!0-9]*) echo "refused: seconds must be digits"; exit 2;; esac
[ "$N" -ge 1 ] && [ "$N" -le 1500 ] || { echo "refused: seconds must be 1 to 1500"; exit 2; }
. "${KX_LIB:-/usr/local/lib/kx/kx-lib.sh}"
[ "$KX_ENV" = "test" ] || { echo "refused: not the TEST host"; exit 2; }
DK="${KX_DOCKER:-docker}"
GT='{''{'; GE='}''}'   # go-template braces are built at run time: SSM treats every literal double brace as a parameter
fld() { "$DK" inspect -f "$GT$1$GE" "$2" 2>/dev/null || true; }
MKT=kx-test-platform-api-1; PRV=kx-test-platform-provider-1
ipof() { "$DK" inspect -f "${GT}range .NetworkSettings.Networks${GE}${GT}.IPAddress${GE} ${GT}end${GE}" "$1" 2>/dev/null | awk '{print $1}'; }
code() { # $1 container, $2 port, $3 path: HTTP status or 000
  local ip; ip="$(ipof "$1")"; [ -n "$ip" ] || { echo 000; return; }
  curl -s -o /dev/null -m 1 -w '%{http_code}' "http://$ip:$2$3" 2>/dev/null || true
}
state() {
  echo "view=state utc=$(date -u '+%Y-%m-%dT%H:%M:%SZ')"
  printf '%s\n' "name|id16|image_id|image_digest|image_tag|started_utc|uptime_s|status|health|restarts|exit"
  for n in $("$DK" ps -a --format "${GT}.Names${GE}" 2>/dev/null | grep '^kx-test-' | sort); do
    id="$(fld .Id "$n" | cut -c1-16)"
    img="$(fld .Image "$n")"; imgs="$(echo "$img" | sed 's/^sha256://' | cut -c1-16)"
    cfg="$(fld .Config.Image "$n")"; tag="${cfg##*/}"
    dg="$("$DK" image inspect -f "${GT}range .RepoDigests${GE}${GT}println .${GE}${GT}end${GE}" "$img" 2>/dev/null | head -1 | sed 's/.*@sha256:/sha256:/' | cut -c1-23)"
    st="$(fld .State.StartedAt "$n")"; s="$(fld .State.Status "$n")"
    up=n/a; [ "$s" = running ] && up="$(( $(date +%s) - $(date -d "$st" +%s 2>/dev/null || echo 0) ))"
    hl="$("$DK" inspect -f "${GT}if .State.Health${GE}${GT}.State.Health.Status${GE}${GT}else${GE}none${GT}end${GE}" "$n" 2>/dev/null)"
    printf '%s\n' "$n|$id|$imgs|${dg:-none}|$tag|$(echo "$st" | cut -c1-23)|$up|$s|$hl|$(fld .RestartCount "$n")|$(fld .State.ExitCode "$n")"
  done
  echo "ready_marketplace_api=$(code $MKT 4000 /api/v1/health/ready) ready_provider=$(code $PRV 4020 /api/v1/health/ready)"
}
probe() {
  echo "view=probe seconds=$N interval=0.5 start_utc=$(date -u '+%Y-%m-%dT%H:%M:%S.%3NZ')"
  end=$(( $(date +%s) + N )); a_ok=0; a_bad=0; p_ok=0; p_bad=0; la=""; lp=""; a_start=""; p_start=""; a_out=0; p_out=0; a_max=0; p_max=0
  while [ "$(date +%s)" -lt "$end" ]; do
    t="$(date +%s.%N)"; ts="$(date -u '+%H:%M:%S.%1N')"
    a="$(code $MKT 4000 /api/v1/health/ready)"; p="$(code $PRV 4020 /api/v1/health/ready)"
    if [ "$a" = 200 ]; then a_ok=$((a_ok+1)); else a_bad=$((a_bad+1)); fi
    if [ "$p" = 200 ]; then p_ok=$((p_ok+1)); else p_bad=$((p_bad+1)); fi
    if [ "$a" != "$la" ]; then echo "$ts marketplace_api=$a"; if [ "$a" != 200 ] && [ -z "$a_start" ]; then a_start="$t"; fi
      if [ "$a" = 200 ] && [ -n "$a_start" ]; then d="$(awk -v x="$a_start" -v y="$t" 'BEGIN{printf "%.1f", y-x}')"; echo "  marketplace_api outage_s=$d"; a_out=$((a_out+1)); a_max="$(awk -v m="$a_max" -v d="$d" 'BEGIN{print (d>m)?d:m}')"; a_start=""; fi; la="$a"; fi
    if [ "$p" != "$lp" ]; then echo "$ts provider=$p"; if [ "$p" != 200 ] && [ -z "$p_start" ]; then p_start="$t"; fi
      if [ "$p" = 200 ] && [ -n "$p_start" ]; then d="$(awk -v x="$p_start" -v y="$t" 'BEGIN{printf "%.1f", y-x}')"; echo "  provider outage_s=$d"; p_out=$((p_out+1)); p_max="$(awk -v m="$p_max" -v d="$d" 'BEGIN{print (d>m)?d:m}')"; p_start=""; fi; lp="$p"; fi
    sleep 0.4
  done
  echo "end_utc=$(date -u '+%Y-%m-%dT%H:%M:%S.%3NZ')"
  echo "SUMMARY marketplace_api samples=$((a_ok+a_bad)) ok=$a_ok non200=$a_bad outages=$a_out longest_outage_s=$a_max still_down=$([ -n "$a_start" ] && echo yes || echo no)"
  echo "SUMMARY provider samples=$((p_ok+p_bad)) ok=$p_ok non200=$p_bad outages=$p_out longest_outage_s=$p_max still_down=$([ -n "$p_start" ] && echo yes || echo no)"
}
if [ "$V" = state ]; then state; else probe; fi
