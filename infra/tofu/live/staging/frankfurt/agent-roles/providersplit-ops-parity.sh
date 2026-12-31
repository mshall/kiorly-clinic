T="{{tag}}"; PART="{{part}}"; I="{{identity}}"
[[ "$T" =~ ^[0-9a-f]{8}-provider-migrate$ ]] || { echo "refused: tag form"; exit 2; }
# A4: the kernel source is read through an independent login, never the old login `platform` (it stops authenticating at N7). The target stays the Provider's own runtime login.
case "$I" in
  independent) KR=kiorly_platform_runtime;;
  independent-owner) KR=kiorly_platform_migrator;;
  *) echo "refused: identity must be independent or independent-owner (the old login platform is retired)"; exit 2;;
esac
case "$PART" in all|p5|routes) ;; *) echo "refused: unknown part"; exit 2;; esac
# W559 `parity`: the P5 parity script and the 92-route status parity on the CURRENT topology, both read only, all connections held inside the host (no credential, URL or row value is printed).
#   p5      scripts/separation/vertical-booking-p5-parity.mjs (embedded, sha256-checked) runs in the hash-checked migrate image, source = `platform` (login `platform`), target = `kiorly_provider` (the runtime role, which is also
#           what the Provider uses). Every session is forced read-only by the script itself (default_transaction_read_only=on, refused otherwise). The image has node and `pg` but no psql binary, so a tiny embedded stand-in
#           (also sha256-checked) answers the one psql call the script makes. Exit 0 PASS, 1 FAIL, 3 BLOCKED (same database), 2 error.
#   routes  GET parity of the 92 Provider-owned parameterless paths, status only, from inside each container: Provider baseline 401 x 80, 200 x 7, 403 x 5, Marketplace 404 on all.
# Refusals: 2 bad input or not TEST, 3 disk under 5 GiB or no compose network, 5 password key missing, 6 an embedded file or an image script differs from the reviewed hash. No lock is taken (read only).
set +e
verdict=PASS
echo "parity part=$PART provider=$(ctr_status) env_file=$([ -e "$ENVF" ] && echo present || echo absent)"
b64run() { # base64 file, sha, outfile
  printf '%s' "$1" | base64 -d > "$3" 2>/dev/null; [ "$(sha256sum "$3" | cut -d' ' -f1)" = "$2" ] || { echo "refused: embedded file hash differs from the reviewed constant"; exit 6; }
}
if [ "$PART" = all ] || [ "$PART" = routes ]; then
  RT="$(mkt)"; b64run "@@ROUTES_B64@@" "@@ROUTES_SHA@@" "$RT"
  echo "--- routes (status only, from inside each container)"
  for spec in "kx-test-platform-provider-1 provider" "kx-test-platform-api-1 marketplace"; do
    set -- $spec
    if [ "$(insp .State.Status "$1")" != running ]; then echo "routes_$2=FAIL container-not-running"; verdict=FAIL; continue; fi
    o="$("$DK" exec -i -e ROLE="$2" "$1" node - < "$RT" 2>&1 | sed -E 's/[0-9]{12}/<A>/g' | cut -c1-220 | head -30)"
    printf '%s\n' "$o"; printf '%s' "$o" | grep -q "^routes_$2=PASS" || verdict=FAIL
  done
fi
if [ "$PART" = all ] || [ "$PART" = p5 ]; then
  echo "--- p5 parity (platform -> kiorly_provider), read only"
  free_kb="$(df -Pk / | awk 'NR==2{print $4}')"; [ "$free_kb" -gt 5242880 ] || { echo "refused: less than 5 GiB free on the root disk"; exit 3; }
  image="$KX_REGISTRY_URL/platform:$T"
  kx_registry_login; "$DK" pull -q "$image" >/dev/null
  got="$("$DK" run --rm "$image" sha256sum scripts/provider-group-sync.mjs scripts/provider-migrate.mjs | awk '{print $1}' | tr '\n' ' ')"
  [ "$got" = "@@SYNC_SHA@@ @@MIGRATE_SHA@@ " ] || { echo "refused: script hashes in the image differ from the reviewed constants"; exit 6; }
  echo "script_hashes=match"
  net="$(netname)"; [ -n "$net" ] || { echo "refused: compose network not found"; exit 3; }
  pgb="$(kx_secret_get postgres)"
  pwo="$(jq -r --arg k "$KR""_password" '.[$k] // empty' <<<"$pgb")"; pwr="$(jq -r '.kiorly_provider_runtime_password // empty' <<<"$pgb")"
  [ -n "$pwo" ] && [ -n "$pwr" ] || { echo "refused: password keys missing"; exit 5; }
  W="$(mkd)"; chmod 755 "$W"; mkdir "$W/bin"; chmod 755 "$W/bin"
  b64run "@@P5_B64@@" "@@P5_SHA@@" "$W/p5.mjs"; b64run "@@SHIM_B64@@" "@@SHIM_SHA@@" "$W/bin/psql"; chmod 755 "$W/p5.mjs" "$W/bin/psql"
  SRC="postgresql://$KR:$pwo@postgres:5432/platform"; TGT="postgresql://kiorly_provider_runtime:$pwr@postgres:5432/kiorly_provider"
  run_p5() { # facts yes|no
    local E; E="$(mkt)"; EF="$(mkt)"
    if [ "$1" = yes ]; then printf 'P5_SOURCE_URL=%s\nP5_TARGET_URL=%s\nP5_FACTS_URL=%s\n' "$SRC" "$TGT" "$SRC" > "$E"; else printf 'P5_SOURCE_URL=%s\nP5_TARGET_URL=%s\n' "$SRC" "$TGT" > "$E"; fi
    out="$("$DK" run --rm --network "$net" --memory 512m --env-file "$E" -e PATH=/w559/bin:/usr/local/bin:/usr/bin:/bin -e NODE_PATH=/app/node_modules -v "$W:/w559:ro" --entrypoint node "$image" /w559/p5.mjs --env test --json 2>"$EF")"; rc=$?
  }
  run_p5 yes
  if [ "$rc" = 2 ] && grep -q ReliabilityFact "$EF"; then echo "facts_check=unavailable (no ReliabilityFact table in platform): rerun without it"; run_p5 no; fi
  # the script's JSON report becomes a table on the host (counts, per-gate extras and hashed samples only; no row value exists in it)
  if [ -n "$out" ] && printf '%s' "$out" | jq -e '.gates' >/dev/null 2>&1; then
    printf '%s' "$out" | jq -r '"attestation=\(.attestation // "none") same_database=\(.sameDatabase) counts=\(.counts // {} | tostring)"' | sed -E 's/^/p5| /'
    printf '%s' "$out" | jq -r '.gates[] | "\(.verdict)\t\(.name)\t\(del(.name, .verdict, .detail) | tostring)\(if .detail then " " + .detail else "" end)"' | sed -E 's/[0-9]{12}/<A>/g' | cut -c1-420 | sed -E 's/\t/ | /g; s/^/p5| /' | head -40
  else
    { printf '%s\n' "$out"; cat "$EF"; } | sed -E 's/[0-9]{12}/<A>/g' | cut -c1-300 | sed -E 's/^/p5| /' | head -10
  fi
  case "$rc" in 0) echo "parity_p5=PASS exit=0";; 1) echo "parity_p5=FAIL exit=1"; verdict=FAIL;; 3) echo "parity_p5=BLOCKED exit=3"; verdict=FAIL;; *) echo "parity_p5=ERROR exit=$rc"; verdict=FAIL;; esac
fi
echo "parity=$verdict"
[ "$verdict" = PASS ] || exit 1
exit 0
