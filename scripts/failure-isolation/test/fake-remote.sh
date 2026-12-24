#!/usr/bin/env bash
# Fake host executor for the self-test: reads the host script on stdin, flips the stub state, prints plausible host output. No network, no SSM.
S="$(cat)"; ST="${FI_TEST_STATE:?}"
LIST='caddy
dental-api
dental-web
passport
platform-api'
case "$S" in
  *"docker stop"*|*"docker pause"*) echo down > "$ST"; echo INJECTED ;;
  *"fi-revert.sh"*) echo up > "$ST"; echo REVERTED ;;
  *"ABORT:memory"*) echo OK ;;
  *"healthy=\$ok"*) for s in $(echo "$S" | sed -n 's/^for s in \(.*\); do ok=0/\1/p'); do echo "$s healthy=1"; done ;;
  *"SERVICES_NOW"*) echo "SERVICES_NOW:"; echo "$LIST"; echo UNHEALTHY:0; echo EDGE_OK; echo LEFTOVER_CONTAINERS:0; echo LEFTOVER_UNITS:0 ;;
  *'--format "{{.Label'*) echo "$LIST" ;;
esac
exit 0
