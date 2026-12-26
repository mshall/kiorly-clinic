# W561 read-only: the payment-mode settings of the running Marketplace container. Prints a word per name, never another value.
MKT="kx-test-platform-api-1"
[ "$(insp .State.Status "$MKT")" = running ] || { echo "marketplace_container=not-running"; exit 3; }
word() { local v; v="$("$DK" exec "$MKT" printenv "$1" 2>/dev/null || true)"; if [ -z "$v" ]; then echo "$1=unset"; else case "$v" in true|false|production|test|development|sandbox-fake|sandbox|mock|real) echo "$1=$v";; *) echo "$1=set-other";; esac; fi; }
echo "marketplace_container=running"
for n in SANDBOX_PAYMENTS_ALLOWED PAYMENT_MODE PSP_MODE NODE_ENV; do word "$n"; done
echo "mp_env_view=DONE"
