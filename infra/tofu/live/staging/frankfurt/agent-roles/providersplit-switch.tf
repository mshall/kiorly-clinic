# W549 (AH-C2 provider SWITCH PREPARATION on TEST, 26 Dec 2026): four more fixed, parameter-checked, hash-checked SSM documents that T-11 `kiorly-test-provider-split` may run on the one TEST host.
# The role policy already allows every document named `kiorly-test-provider-split-*` (ssm:SendCommand on that pattern and the one instance), so no role or policy changes: only documents are added.
# Public-safe: no secret, no account id, no host id. TEST only (each script refuses unless KX_ENV=test). Still NO switch: nothing here writes provider-database.env or changes what the Provider runs on.
#   delta       the final copy after the write freeze: `provider-group-sync copy` (platform to kiorly_provider) with `--as-of` = the database clock read at the start, then `verify --mode equal --as-of` (group tables equal in
#               count and digest, kernel tables such as KvState covered as of the freeze). Modes: dry (plans only), rehearse (applies while the Provider still runs on platform; refuses once provider-database.env exists),
#               final (applies; refuses unless platform-provider is stopped). Prints the measured seconds, the tool counts and `delta_gate=PASS|FAIL`.
#   replay      the rollback: `provider-group-sync replay --since <cutover>` from kiorly_provider into platform (newer wins on updatedAt, exit 3 and nothing written on any conflict), modes dry | apply | verify (`--mode covered`).
#               Fixed targets (`--confirm-target platform` must be passed as the parameter confirmTarget), the three Provider-only ProviderAvailability tables excluded (they do not exist in platform), TEST only.
#               Refuses when provider-database.env exists AND platform-provider is running (the Provider must be stopped for a real rollback); without that file it is a REHEARSAL (the Provider still runs on platform).
#   rehearsal   synthetic rows only, all keys start with `w549.synth.` : seed (baselines in BOTH databases, then post-cutover style writes in kiorly_provider only), clean (deletes exactly those keys in BOTH databases), state (counts).
#   env         the dry check of the cutover helper kx-provider-split-env.sh (workspace PR 625): the helper is embedded and its sha256 must equal the reviewed constant; `check` runs `--check` (validates the secret sources,
#               prints variable NAMES only, writes nothing), `probe` signs the snapshot request with the bag credentials INSIDE the running Provider container, verifies the snapshot with the Provider's own factory and prints the
#               consumer state word (FRESH expected) from an in-memory store. Never writes provider-database.env; no value is printed.
# There is no free-text parameter: every input is an enumerated word, a regex-checked tag or a regex-checked UTC time.

locals {
  # sha256 of infra/tofu/deploy/host/kx-provider-split-env.sh at kiorly-workspace main 2af4ec0a (PR 625, reviewed, merged, ci-required green).
  psw_env_sha = "8f5a6fd9d09791b413cf549f6680bc36e761a970793de2b1fa8efb3a70100599"
  # Provider-only tables created by the Provider migrations: absent from platform, so excluded from a replay and from a covered verification (rows written there after a cutover have no home in platform).
  psw_exclude = "ProviderAvailabilityAudit,ProviderAvailabilityPolicy,ProviderAvailabilityPolicySet"

  # common start: tag check, TEST host guards, deploy lock, free disk, pull and hash-check the migrate image, credentials into a 0600 file in /run that is deleted on exit
  psw_common = <<-SH
    #!/bin/bash
    set -eu
    T="{{tag}}"
    [[ "$T" =~ ^[0-9a-f]{8}-provider-migrate$ ]] || { echo "refused: tag form"; exit 2; }
    . /usr/local/lib/kx/kx-lib.sh
    [ "$KX_ENV" = "test" ] || { echo "refused: not the TEST host"; exit 2; }
    [ "$KX_DB_MODE" = "host" ] || { echo "refused: not a host-mode database"; exit 2; }
    exec 9>/var/lock/kx-deploy.lock
    flock -n 9 || { echo "refused: a deploy is running (host lock held)"; exit 75; }
    psout="$(docker ps)"; pc="$(awk 'NR>1 && $NF ~ /platform-provider/{print $NF; exit}' <<<"$psout")"
    PGC="kx-test-postgres-1"
    pgq() { docker exec -i "$PGC" psql -U postgres -d "$1" -X -A -t -v ON_ERROR_STOP=1 -c "$2"; }
  SH

  psw_tool_prelude = <<-SH
    image="$KX_REGISTRY_URL/platform:$T"
    free_kb="$(df -Pk / | awk 'NR==2{print $4}')"; [ "$free_kb" -gt 5242880 ] || { echo "refused: less than 5 GiB free on the root disk"; exit 3; }
    kx_registry_login
    docker pull -q "$image" >/dev/null
    got="$(docker run --rm "$image" sha256sum scripts/provider-group-sync.mjs scripts/provider-migrate.mjs | awk '{print $1}' | tr '\n' ' ')"
    want="${local.ps_sync_sha} ${local.ps_migrate_sha} "
    [ "$got" = "$want" ] || { echo "refused: script hashes in the image differ from the reviewed constants"; exit 6; }
    echo "script_hashes=match"
    net="$(docker network ls | awk 'NR>1 && $2=="kx-test_default"{print $2}')"
    [ -n "$net" ] || { echo "refused: compose network not found"; exit 3; }
    pg="$(kx_secret_get postgres)"
    pwp="$(jq -r '.kiorly_provider_password // empty' <<<"$pg")"; pwo="$(jq -r '.platform_password // empty' <<<"$pg")"
    [ -n "$pwp" ] && [ -n "$pwo" ] || { echo "refused: password keys missing"; exit 5; }
    E="$(mktemp /run/kx-w549.XXXXXX)"; chmod 600 "$E"; trap 'rm -f "$E"' EXIT
    UP="postgresql://kiorly_provider:$pwp@postgres:5432/kiorly_provider"; UO="postgresql://platform:$pwo@postgres:5432/platform"
    D() { docker run --rm --network "$net" --env-file "$E" "$image" "$@"; }
    JQ='def clean: if type=="object" then with_entries(select(.value != 0 and .value != null and .value != [] and .value != false) | .value |= clean) elif type=="array" then map(clean) else . end; if type=="object" then with_entries(.value |= (if type=="array" then map(del(.rows) | clean) else . end)) else . end'
    F() { while IFS= read -r l; do case "$l" in "{"*) printf '%s\n' "$l" | jq -c "$JQ" 2>/dev/null || printf '%s\n' "$l";; *) printf '%s\n' "$l";; esac; done | sed -E 's/[0-9]{12}/<A>/g' | cut -c1-23000 | head -200; }
    secs() { awk -v a="$1" -v b="$2" 'BEGIN{printf "%.2f", b-a}'; }
  SH

  psw_delta_script = <<-SH
    M="{{mode}}"
    case "$M" in dry|rehearse|final) ;; *) echo "refused: unknown mode"; exit 2;; esac
    [ ! -e /opt/kx/env/provider-database.env ] || { echo "refused: the Provider is already switched (provider-database.env exists): a delta copy is not valid any more"; exit 7; }
    if [ "$M" = "final" ] && [ -n "$pc" ]; then echo "refused: platform-provider is running; stop it first (the write freeze), then run the final delta"; exit 8; fi
    ASOF="$(pgq platform "select to_char(clock_timestamp() at time zone 'utc','YYYY-MM-DD HH24:MI:SS.MS')")"
    re='^20[0-9]{2}-[01][0-9]-[0-3][0-9] [0-2][0-9]:[0-5][0-9]:[0-5][0-9]\.[0-9]{3}$'; [[ "$ASOF" =~ $re ]] || { echo "refused: database clock text"; exit 9; }
    echo "mode=$M asof_utc=$ASOF provider_running=$([ -n "$pc" ] && echo yes || echo no) kiorly_provider_in_use=no"
    ${local.psw_tool_prelude}
    m="$(D node -p 'require.resolve("@kiorly/platform/model-databases.json")')"
    printf 'KX_ENV=test\nSYNC_SOURCE_URL=%s\nSYNC_TARGET_URL=%s\n' "$UO" "$UP" > "$E"
    set +e
    t0="$(date +%s.%N)"
    if [ "$M" = "dry" ]; then
      D node scripts/provider-group-sync.mjs copy --map "$m" --kernel --as-of "$ASOF" 2>&1 | F; rc1="$${PIPESTATUS[0]}"
    else
      D node scripts/provider-group-sync.mjs copy --map "$m" --kernel --as-of "$ASOF" --apply --confirm-target kiorly_provider 2>&1 | F; rc1="$${PIPESTATUS[0]}"
    fi
    t1="$(date +%s.%N)"
    D node scripts/provider-group-sync.mjs verify --map "$m" --kernel --mode equal --as-of "$ASOF" 2>&1 | F; rc2="$${PIPESTATUS[0]}"
    t2="$(date +%s.%N)"
    echo "copy_exit=$rc1 verify_exit=$rc2 copy_seconds=$(secs "$t0" "$t1") verify_seconds=$(secs "$t1" "$t2") total_seconds=$(secs "$t0" "$t2")"
    if [ "$M" = "dry" ]; then echo "delta_gate=DRY (nothing written)"; elif [ "$rc1" = 0 ] && [ "$rc2" = 0 ]; then echo "delta_gate=PASS"; else echo "delta_gate=FAIL"; fi
    exit 0
  SH

  psw_replay_script = <<-SH
    M="{{mode}}"; S="{{since}}"; C="{{confirmTarget}}"
    case "$M" in dry|apply|verify) ;; *) echo "refused: unknown mode"; exit 2;; esac
    [ "$C" = "platform" ] || { echo "refused: confirmTarget must be platform"; exit 2; }
    re='^20[0-9]{2}-[01][0-9]-[0-3][0-9]T[0-2][0-9]:[0-5][0-9]:[0-5][0-9](\.[0-9]{1,6})?Z$'; [[ "$S" =~ $re ]] || { echo "refused: since must be a UTC time like 2026-12-26T09:00:00Z"; exit 2; }
    if [ -e /opt/kx/env/provider-database.env ]; then
      ctx="rollback"; if [ -n "$pc" ]; then echo "refused: platform-provider is running on kiorly_provider; stop it first (the write freeze)"; exit 8; fi
    else ctx="rehearsal"; fi
    echo "mode=$M context=$ctx since=$S provider_running=$([ -n "$pc" ] && echo yes || echo no)"
    ${local.psw_tool_prelude}
    m="$(D node -p 'require.resolve("@kiorly/platform/model-databases.json")')"
    printf 'KX_ENV=test\nSYNC_SOURCE_URL=%s\nSYNC_TARGET_URL=%s\n' "$UP" "$UO" > "$E"
    X="${local.psw_exclude}"
    set +e
    t0="$(date +%s.%N)"
    case "$M" in
      dry) D node scripts/provider-group-sync.mjs replay --map "$m" --kernel --exclude "$X" --since "$S" 2>&1 | F; rc="$${PIPESTATUS[0]}";;
      apply) D node scripts/provider-group-sync.mjs replay --map "$m" --kernel --exclude "$X" --since "$S" --apply --confirm-target platform 2>&1 | F; rc="$${PIPESTATUS[0]}";;
      verify) D node scripts/provider-group-sync.mjs verify --map "$m" --kernel --exclude "$X" --mode covered --since "$S" 2>&1 | F; rc="$${PIPESTATUS[0]}";;
    esac
    t1="$(date +%s.%N)"
    echo "mode=$M exit=$rc seconds=$(secs "$t0" "$t1")"
    exit 0
  SH

  psw_rehearsal_script = <<-SH
    A="{{action}}"
    case "$A" in seed|clean|state) ;; *) echo "refused: unknown action"; exit 2;; esac
    [ "$KX_ENV" = "test" ] || { echo "refused: not the TEST host"; exit 2; }
    [ "$KX_DB_MODE" = "host" ] || { echo "refused: not a host-mode database"; exit 2; }
    [ ! -e /opt/kx/env/provider-database.env ] || { echo "refused: the Provider is switched; the rehearsal is a pre-switch tool"; exit 7; }
    # exactly two tables and exactly the synthetic key prefix, in exactly two databases; nothing else is ever touched
    cnt() { printf 'db=%s KvState=%s SitePlanSetting=%s\n' "$1" "$(pgq "$1" "select count(*) from \"KvState\" where key like 'w549.synth.%'")" "$(pgq "$1" "select count(*) from \"SitePlanSetting\" where key like 'w549.synth.%'")"; }
    ts() { pgq platform "select to_char((clock_timestamp() at time zone 'utc') - interval '$1','YYYY-MM-DD HH24:MI:SS.MS')"; }
    case "$A" in
      state) cnt platform; cnt kiorly_provider;;
      clean)
        for d in platform kiorly_provider; do
          pgq "$d" "delete from \"KvState\" where key like 'w549.synth.%'" >/dev/null; pgq "$d" "delete from \"SitePlanSetting\" where key like 'w549.synth.%'" >/dev/null
        done
        cnt platform; cnt kiorly_provider;;
      seed)
        n="$(( $(pgq platform "select count(*) from \"KvState\" where key like 'w549.synth.%'") + $(pgq kiorly_provider "select count(*) from \"KvState\" where key like 'w549.synth.%'") + $(pgq platform "select count(*) from \"SitePlanSetting\" where key like 'w549.synth.%'") + $(pgq kiorly_provider "select count(*) from \"SitePlanSetting\" where key like 'w549.synth.%'") ))"
        [ "$n" = 0 ] || { echo "refused: synthetic rows exist; run clean first"; exit 3; }
        B="$(ts '2 hours')"; N="$(ts '1 hour')"
        # baselines that exist in BOTH databases, older than the pretend cutover (as after the copy)
        for d in platform kiorly_provider; do
          pgq "$d" "insert into \"KvState\" (key, value, \"updatedAt\") values ('w549.synth.kv.update', '{\"v\":1}', '$B')" >/dev/null
          pgq "$d" "insert into \"SitePlanSetting\" (key, value, version, \"updatedAt\") values ('w549.synth.plan.update', '{\"v\":1}', 1, '$B'), ('w549.synth.plan.kept', '{\"v\":1}', 1, '$B')" >/dev/null
        done
        # platform keeps changing one row after the pretend cutover: it must win over the older Provider row
        pgq platform "update \"SitePlanSetting\" set value = '{\"v\":9}', \"updatedAt\" = '$N' where key = 'w549.synth.plan.kept'" >/dev/null
        T0="$(pgq platform "select to_char(clock_timestamp() at time zone 'utc', 'YYYY-MM-DD') || 'T' || to_char(clock_timestamp() at time zone 'utc', 'HH24:MI:SS.MS') || 'Z'")"
        sleep 2
        # post-cutover style writes, in kiorly_provider ONLY: two inserts and two updates
        pgq kiorly_provider "insert into \"KvState\" (key, value, \"updatedAt\") values ('w549.synth.kv.new', '{\"v\":1}', now() at time zone 'utc')" >/dev/null
        pgq kiorly_provider "insert into \"SitePlanSetting\" (key, value, version, \"updatedAt\") values ('w549.synth.plan.new', '{\"v\":1}', 1, now() at time zone 'utc')" >/dev/null
        pgq kiorly_provider "update \"KvState\" set value = '{\"v\":2}', \"updatedAt\" = now() at time zone 'utc' where key = 'w549.synth.kv.update'" >/dev/null
        pgq kiorly_provider "update \"SitePlanSetting\" set value = '{\"v\":2}', version = 2, \"updatedAt\" = now() at time zone 'utc' where key = 'w549.synth.plan.update'" >/dev/null
        echo "rehearsal_since=$T0"
        echo "expected_replay: KvState INSERT 1 UPDATE 1, SitePlanSetting INSERT 1 UPDATE 1 KEPT_TARGET_NEWER 1 (rows whose key starts with w549.synth. only)"
        cnt platform; cnt kiorly_provider;;
    esac
  SH

  # the cutover helper, byte for byte (sha256 above), base64 so that no quoting can change it
  psw_env_b64 = "IyEvdXNyL2Jpbi9lbnYgYmFzaAojIEFILUMyIGN1dG92ZXIgaGVscGVyIChXNTQzLCBET1JNQU5UKTogd3JpdGVzIC9vcHQva3gvZW52L3Byb3ZpZGVyLWRhdGFiYXNlLmVudiwgdGhlIG9wdGlvbmFsIHNlY29uZCBlbnYgZmlsZSBvZiBgcGxhdGZvcm0tcHJvdmlkZXJgIChjb21wb3NlLCBXNTM2IFBSIDYyMikuCiMgTk9USElORyBjYWxscyB0aGlzIHNjcmlwdDogbm90IGt4LWRlcGxveS5zaCwgbm90IGt4LXJlbmRlci1lbnYuc2gsIG5vdCBkZXBsb3kuc2gsIG5vdCB0aGUgcmVsZWFzZSB3b3JrZmxvdy4gSXQgcnVucyBvbmx5IGluIHRoZSBleHBsaWNpdCwgZm91bmRlci1nYXRlZCBjdXRvdmVyIHN0ZXAKIyAocGxhbiBkb2NzIGBfZG9jcy9zZXBhcmF0aW9uL0FIX0MyX1RFU1RfREFUQUJBU0VfU1BMSVRfUExBTl8yMDI2LTEyLTI1Lm1kYCBzZWN0aW9uIDUvNiksIGFuZCBkZWxldGluZyB0aGUgZmlsZSBwbHVzIGEgcmVsZWFzZSBpcyB0aGUgcm9sbGJhY2suCiMgVGhlIGZpbGUgY2FycmllcyB3aGF0IHRoZSBQcm92aWRlciBuZWVkcyBvbiBpdHMgT1dOIGRhdGFiYXNlLCBhbmQgbm90aGluZyBpdCBkaWQgbm90IGFscmVhZHkgaGF2ZToKIyAgIERBVEFCQVNFX1VSTCAob3duIGRhdGFiYXNlIGBraW9ybHlfcHJvdmlkZXJgLCByb2xlIGBraW9ybHlfcHJvdmlkZXJgKSwgYW5kIHRoZSBzaWduZWQgZmxhZyBzbmFwc2hvdCBjb25zdW1lciB2YXJpYWJsZXMgKHByb3ZpZGVyLXNlcnZpY2VzIEYzLCBwbGF0Zm9ybSAwLjMwLjApOgojICAgS0lPUkxZX0NPTlRST0xfUExBTkVfVVJMLCBLSU9STFlfRkxBR1NfU0VDUkVULCBLSU9STFlfRkxBR1NfUFJPRFVDVCwgS0lPUkxZX0ZMQUdTX1BST0RVQ1RfS0VZLCBLSU9STFlfRkxBR1NfU05BUFNIT1RfTU9ERT1hbmQsIEtJT1JMWV9GTEFHU19DQUNIRV9GSUxFIChwZXJzaXN0ZW50IHBhdGgpLgojIFdoeSB0aGUgc25hcHNob3QgdmFyaWFibGVzIG11c3QgdHJhdmVsIHdpdGggdGhlIGRhdGFiYXNlIHN3aXRjaDogb24gdGhlIG93biBkYXRhYmFzZSB0aGUgbG9jYWwgZmxhZyByb3dzIChGbGFnVmFsdWUsIC4uLikgYXJlIG5vIGxvbmdlciB0aGUgb3BlcmF0b3Incywgc28gdGhlIFByb3ZpZGVyIG11c3QKIyByZWFkIHRoZSBvcGVyYXRvciBzdGF0ZSBmcm9tIHRoZSBzaWduZWQgY29udHJvbC1wbGFuZSBzbmFwc2hvdCwgcmVzdHJpY3Rpb24gb25seSAobW9kZSBgYW5kYCkuIFdpdGhvdXQgY3JlZGVudGlhbHMgbW9kZSBgYW5kYCB3b3VsZCBjbG9zZSBmbGFncywgc28gdGhpcyBzY3JpcHQgRkFJTFMgQ0xPU0VEOgojIG5vIGNyZWRlbnRpYWxzLCBubyBmaWxlIChleGl0IDY1KSwgdGhlIFByb3ZpZGVyIHN0YXlzIG9uIHRoZSBzaGFyZWQgZGF0YWJhc2UuCiMgU2VjcmV0IHNvdXJjZXMgKE5BTUVTIG9ubHksIHZhbHVlcyBuZXZlciBwcmludGVkKTogYmFnIGBwb3N0Z3Jlc2Aga2V5IGtpb3JseV9wcm92aWRlcl9wYXNzd29yZDsgYmFncyBpbiAkS1hfUFJPVklERVJfRkxBR1NfQkFHUyAoZGVmYXVsdCAia2lvcmx5X3Byb3ZpZGVyIHBsYXRmb3JtIiwgZmlyc3QgYmFnIHRoYXQKIyBob2xkcyB0aGUga2V5IHdpbnMpIGtleXMgS0lPUkxZX0ZMQUdTX1NFQ1JFVCwgS0lPUkxZX0ZMQUdTX1BST0RVQ1RfS0VZLCBvcHRpb25hbCBLSU9STFlfQ09OVFJPTF9QTEFORV9VUkwgKGRlZmF1bHQ6IHRoZSBpbi1uZXR3b3JrIE1hcmtldHBsYWNlIHBlZXIsIHRoZSBjb250cm9sIHBsYW5lIGhvc3QpLgojIFVzYWdlOiAga3gtcHJvdmlkZXItc3BsaXQtZW52LnNoIFstLW91dCBGSUxFXSBbLS1jaGVja10gICAgICAtLWNoZWNrID0gdmFsaWRhdGUgc291cmNlcyBhbmQgcHJpbnQgdmFyaWFibGUgTkFNRVMgb25seSwgd3JpdGUgbm90aGluZy4KLiAiJHtLWF9MSUI6LS91c3IvbG9jYWwvbGliL2t4L2t4LWxpYi5zaH0iCm91dD0vb3B0L2t4L2Vudi9wcm92aWRlci1kYXRhYmFzZS5lbnY7IGNoZWNrPTAKd2hpbGUgWyAkIyAtZ3QgMCBdOyBkbyBjYXNlICIkMSIgaW4gLS1vdXQpIG91dD0iJDIiOyBzaGlmdCAyOzsgLS1jaGVjaykgY2hlY2s9MTsgc2hpZnQ7OyAqKSBlY2hvICJ1bmtub3duIGFyZ3VtZW50ICQxIiA+JjI7IGV4aXQgNjQ7OyBlc2FjOyBkb25lCkNQX0RFRkFVTFQ9IiR7S1hfUFJPVklERVJfQ09OVFJPTF9QTEFORV9ERUZBVUxUOi1odHRwOi8vcGxhdGZvcm0tYXBpOjQwMDB9IgpDQUNIRV9GSUxFPSIke0tYX1BST1ZJREVSX0ZMQUdTX0NBQ0hFX0ZJTEU6LS9kYXRhL3ZhdWx0Ly5mbGFncy9wcm92aWRlci1mbGFnLXNuYXBzaG90Lmpzb259IgpiYWdzPSIke0tYX1BST1ZJREVSX0ZMQUdTX0JBR1M6LWtpb3JseV9wcm92aWRlciBwbGF0Zm9ybX0iCmZhaWwoKSB7IGVjaG8gImt4LXByb3ZpZGVyLXNwbGl0LWVudjogJDEgKG5vdGhpbmcgd3JpdHRlbikiID4mMjsgZXhpdCA2NTsgfQpwZz0iJChreF9zZWNyZXRfZ2V0IHBvc3RncmVzKSI7IHB3PSIkKGpxIC1yICcua2lvcmx5X3Byb3ZpZGVyX3Bhc3N3b3JkIC8vIGVtcHR5JyA8PDwiJHBnIikiClsgLW4gIiRwdyIgXSB8fCBmYWlsICJwb3N0Z3JlcyBiYWcgaGFzIG5vIGtpb3JseV9wcm92aWRlcl9wYXNzd29yZCIKaWYgWyAiJHtLWF9EQl9NT0RFOi1ob3N0fSIgPSAiaG9zdCIgXTsgdGhlbiBob3N0PXBvc3RncmVzOyBwb3J0PTU0MzI7IGVsc2UgYz0iJChreF9zZWNyZXRfZ2V0IGRiY29ubikiOyBob3N0PSIkKGpxIC1yIC5ob3N0IDw8PCIkYyIpIjsgcG9ydD0iJChqcSAtciAucG9ydCA8PDwiJGMiKSI7IGZpCnNlY3JldD0iIjsgcGtleT0iIjsgY3A9IiIKZm9yIGIgaW4gJGJhZ3M7IGRvCiAgYmFnPSIkKGt4X3NlY3JldF9nZXQgIiRiIiAyPi9kZXYvbnVsbCB8fCB0cnVlKSI7IFsgLW4gIiRiYWciIF0gfHwgY29udGludWUKICBbIC1uICIkc2VjcmV0IiBdIHx8IHNlY3JldD0iJChqcSAtciAnLktJT1JMWV9GTEFHU19TRUNSRVQgLy8gZW1wdHknIDw8PCIkYmFnIiAyPi9kZXYvbnVsbCkiCiAgWyAtbiAiJHBrZXkiIF0gfHwgcGtleT0iJChqcSAtciAnLktJT1JMWV9GTEFHU19QUk9EVUNUX0tFWSAvLyBlbXB0eScgPDw8IiRiYWciIDI+L2Rldi9udWxsKSIKICBbIC1uICIkY3AiIF0gfHwgY3A9IiQoanEgLXIgJy5LSU9STFlfQ09OVFJPTF9QTEFORV9VUkwgLy8gZW1wdHknIDw8PCIkYmFnIiAyPi9kZXYvbnVsbCkiCmRvbmUKWyAtbiAiJHNlY3JldCIgXSB8fCBmYWlsICJubyBLSU9STFlfRkxBR1NfU0VDUkVUIGluIGJhZ3M6ICRiYWdzIgpbIC1uICIkcGtleSIgXSB8fCBmYWlsICJubyBLSU9STFlfRkxBR1NfUFJPRFVDVF9LRVkgaW4gYmFnczogJGJhZ3MiCmNwPSIke2NwOi0kQ1BfREVGQVVMVH0iCmNhc2UgIiRjcCIgaW4gaHR0cDovLyp8aHR0cHM6Ly8qKSA7OyAqKSBmYWlsICJjb250cm9sIHBsYW5lIFVSTCBpcyBub3QgaHR0cChzKSI7OyBlc2FjCmNhc2UgIiRwdyRzZWNyZXQkcGtleSRjcCIgaW4gKiQnXG4nKnwqJCdccicqKSBmYWlsICJhIHZhbHVlIGNvbnRhaW5zIGEgbGluZSBicmVhayI7OyBlc2FjCmlmIFsgIiRjaGVjayIgPSAxIF07IHRoZW4gcHJpbnRmICclc1xuJyBEQVRBQkFTRV9VUkwgS0lPUkxZX0NPTlRST0xfUExBTkVfVVJMIEtJT1JMWV9GTEFHU19TRUNSRVQgS0lPUkxZX0ZMQUdTX1BST0RVQ1QgS0lPUkxZX0ZMQUdTX1BST0RVQ1RfS0VZIEtJT1JMWV9GTEFHU19TTkFQU0hPVF9NT0RFIEtJT1JMWV9GTEFHU19DQUNIRV9GSUxFOyBleGl0IDA7IGZpCnVtYXNrIDA3NzsgdG1wPSIkb3V0Lm5ldyI7IDogPiAiJHRtcCIKewogIHByaW50ZiAnREFUQUJBU0VfVVJMPXBvc3RncmVzcWw6Ly8lczolc0Alczolcy8lcz9zY2hlbWE9cHVibGljXG4nIGtpb3JseV9wcm92aWRlciAiJHB3IiAiJGhvc3QiICIkcG9ydCIga2lvcmx5X3Byb3ZpZGVyCiAgcHJpbnRmICdLSU9STFlfQ09OVFJPTF9QTEFORV9VUkw9JXNcbicgIiRjcCIKICBwcmludGYgJ0tJT1JMWV9GTEFHU19TRUNSRVQ9JXNcbicgIiRzZWNyZXQiCiAgcHJpbnRmICdLSU9STFlfRkxBR1NfUFJPRFVDVD0lc1xuJyBraW9ybHkKICBwcmludGYgJ0tJT1JMWV9GTEFHU19QUk9EVUNUX0tFWT0lc1xuJyAiJHBrZXkiCiAgcHJpbnRmICdLSU9STFlfRkxBR1NfU05BUFNIT1RfTU9ERT0lc1xuJyBhbmQKICBwcmludGYgJ0tJT1JMWV9GTEFHU19DQUNIRV9GSUxFPSVzXG4nICIkQ0FDSEVfRklMRSIKfSA+PiAiJHRtcCIKbXYgIiR0bXAiICIkb3V0Ijsga3hfbG9nICJ3cm90ZSAkb3V0IChuYW1lczogREFUQUJBU0VfVVJMIEtJT1JMWV9DT05UUk9MX1BMQU5FX1VSTCBLSU9STFlfRkxBR1NfU0VDUkVUIEtJT1JMWV9GTEFHU19QUk9EVUNUIEtJT1JMWV9GTEFHU19QUk9EVUNUX0tFWSBLSU9STFlfRkxBR1NfU05BUFNIT1RfTU9ERSBLSU9STFlfRkxBR1NfQ0FDSEVfRklMRSkiCg=="

  psw_env_script = <<-SH
    #!/bin/bash
    set -eu
    A="{{action}}"
    case "$A" in check|probe) ;; *) echo "refused: unknown action"; exit 2;; esac
    . /usr/local/lib/kx/kx-lib.sh
    [ "$KX_ENV" = "test" ] || { echo "refused: not the TEST host"; exit 2; }
    [ "$KX_DB_MODE" = "host" ] || { echo "refused: not a host-mode database"; exit 2; }
    S="$(mktemp /run/kx-w549-env.XXXXXX)"; trap 'rm -f "$S" "$S.env"' EXIT
    printf '%s' '${local.psw_env_b64}' | base64 -d > "$S"
    got="$(sha256sum "$S" | awk '{print $1}')"
    [ "$got" = "${local.psw_env_sha}" ] || { echo "refused: helper hash differs from the reviewed constant"; exit 6; }
    echo "helper_hash=match"
    if [ "$A" = "check" ]; then
      [ ! -e /opt/kx/env/provider-database.env ] || echo "note: provider-database.env already exists (not touched here)"
      echo "helper --check (writes nothing, names only):"
      set +e; bash "$S" --check; rc=$?; set -e; echo "check_exit=$rc"
      exit 0
    fi
    # probe: the same credential sources as the helper (bags kiorly_provider then platform, first key wins), used only inside the running Provider container
    psout="$(docker ps)"; pc="$(awk 'NR>1 && $NF ~ /platform-provider/{print $NF; exit}' <<<"$psout")"; [ -n "$pc" ] || { echo "refused: platform-provider is not running"; exit 3; }
    secret=""; pkey=""; cp=""
    for b in kiorly_provider platform; do
      bag="$(kx_secret_get "$b" 2>/dev/null || true)"; [ -n "$bag" ] || continue
      [ -n "$secret" ] || secret="$(jq -r '.KIORLY_FLAGS_SECRET // empty' <<<"$bag" 2>/dev/null)"
      [ -n "$pkey" ] || pkey="$(jq -r '.KIORLY_FLAGS_PRODUCT_KEY // empty' <<<"$bag" 2>/dev/null)"
      [ -n "$cp" ] || cp="$(jq -r '.KIORLY_CONTROL_PLANE_URL // empty' <<<"$bag" 2>/dev/null)"
    done
    [ -n "$secret" ] && [ -n "$pkey" ] || { echo "refused: no flag credentials in the bags"; exit 5; }
    cp="$${cp:-http://platform-api:4000}"
    umask 077; : > "$S.env"
    printf 'KIORLY_CONTROL_PLANE_URL=%s\nKIORLY_FLAGS_SECRET=%s\nKIORLY_FLAGS_PRODUCT=kiorly\nKIORLY_FLAGS_PRODUCT_KEY=%s\nKIORLY_FLAGS_SNAPSHOT_MODE=and\n' "$cp" "$secret" "$pkey" > "$S.env"
    echo "control_plane_host_is_in_network=$([[ "$cp" =~ ^http://platform-api: ]] && echo yes || echo no)"
    set +e
    docker exec -i --env-file "$S.env" "$pc" node --input-type=commonjs - <<'JS'
    (async () => {
      try {
        const { MemoryFlagSnapshotStore } = require('@kiorly/platform/flag-snapshot/flag-snapshot-public');
        const { createProviderFlagSnapshotConsumer } = require('/app/apps/api/dist/provider-flag-snapshot/provider-flag-snapshot.factory.js');
        const c = createProviderFlagSnapshotConsumer(new MemoryFlagSnapshotStore(), process.env);
        const t0 = Date.now(); await c.refresh('manual');
        const m = c.meta();
        const show = Object.entries(m).filter(([k, v]) => typeof v === 'number' || typeof v === 'boolean' || (typeof v === 'string' && /^[A-Za-z0-9_.-]{1,40}$/.test(v)));
        console.log('consumer_meta ' + show.map(([k, v]) => k + '=' + v).join(' '));
        console.log('refresh_ms=' + (Date.now() - t0) + ' cacheState=' + m.cacheState);
        if (typeof c.stop === 'function') c.stop();
        process.exit(0);
      } catch (e) { console.log('probe_error=' + String((e && (e.code || e.name)) || 'error').slice(0, 60) + ' ' + String((e && e.message) || '').replace(/https?:\/\/\S+/g, '<url>').slice(0, 120)); process.exit(1); }
    })();
    JS
    echo "probe_exit=$?"
    exit 0
  SH
}

resource "aws_ssm_document" "provider_split_delta" {
  name            = "kiorly-test-provider-split-delta"
  document_type   = "Command"
  document_format = "JSON"
  tags            = { Purpose = "T-11" }
  content = jsonencode({
    schemaVersion = "2.2"
    description   = "W549 TEST: final delta copy platform to kiorly_provider after the write freeze (provider-group-sync copy --as-of, then verify equal --as-of) from a hash-checked migrate image. Modes dry | rehearse | final. Fixed targets, no URL printed, measured seconds and counts."
    parameters = {
      tag  = { type = "String", description = "image tag <8 hex>-provider-migrate in the TEST platform repository", allowedPattern = "^[0-9a-f]{8}-provider-migrate$" }
      mode = { type = "String", description = "dry | rehearse | final", allowedPattern = "^(dry|rehearse|final)$", default = "dry" }
    }
    mainSteps = [{
      action = "aws:runShellScript"
      name   = "delta"
      inputs = { timeoutSeconds = "1800", runCommand = split("\n", trimspace("${local.psw_common}${local.psw_delta_script}")) }
    }]
  })
}

resource "aws_ssm_document" "provider_split_replay" {
  name            = "kiorly-test-provider-split-replay"
  document_type   = "Command"
  document_format = "JSON"
  tags            = { Purpose = "T-11" }
  content = jsonencode({
    schemaVersion = "2.2"
    description   = "W549 TEST: rollback replay kiorly_provider into platform (provider-group-sync replay --since, newer wins on updatedAt, exit 3 and nothing written on a conflict) from a hash-checked migrate image. Modes dry | apply | verify. confirmTarget must be platform. TEST only."
    parameters = {
      tag           = { type = "String", description = "image tag <8 hex>-provider-migrate in the TEST platform repository", allowedPattern = "^[0-9a-f]{8}-provider-migrate$" }
      mode          = { type = "String", description = "dry | apply | verify", allowedPattern = "^(dry|apply|verify)$", default = "dry" }
      since         = { type = "String", description = "the cutover time, UTC, like 2026-12-26T09:00:00Z", allowedPattern = "^20[0-9]{2}-[01][0-9]-[0-3][0-9]T[0-2][0-9]:[0-5][0-9]:[0-5][0-9](\\.[0-9]{1,6})?Z$" }
      confirmTarget = { type = "String", description = "must be platform (the only database this document writes)", allowedPattern = "^platform$" }
    }
    mainSteps = [{
      action = "aws:runShellScript"
      name   = "replay"
      inputs = { timeoutSeconds = "1800", runCommand = split("\n", trimspace("${local.psw_common}${local.psw_replay_script}")) }
    }]
  })
}

resource "aws_ssm_document" "provider_split_rehearsal" {
  name            = "kiorly-test-provider-split-rehearsal"
  document_type   = "Command"
  document_format = "JSON"
  tags            = { Purpose = "T-11" }
  content = jsonencode({
    schemaVersion = "2.2"
    description   = "W549 TEST: synthetic rows for the rollback rehearsal. seed | clean | state. Only KvState and SitePlanSetting rows whose key starts with w549.synth. in platform and kiorly_provider; refuses once provider-database.env exists."
    parameters = {
      action = { type = "String", description = "seed | clean | state", allowedPattern = "^(seed|clean|state)$", default = "state" }
    }
    mainSteps = [{
      action = "aws:runShellScript"
      name   = "rehearsal"
      inputs = { runCommand = split("\n", trimspace("#!/bin/bash\nset -eu\n. /usr/local/lib/kx/kx-lib.sh\nPGC=\"kx-test-postgres-1\"\npgq() { docker exec -i \"$PGC\" psql -U postgres -d \"$1\" -X -A -t -v ON_ERROR_STOP=1 -c \"$2\"; }\n${local.psw_rehearsal_script}")) }
    }]
  })
}

resource "aws_ssm_document" "provider_split_env" {
  name            = "kiorly-test-provider-split-env"
  document_type   = "Command"
  document_format = "JSON"
  tags            = { Purpose = "T-11" }
  content = jsonencode({
    schemaVersion = "2.2"
    description   = "W549 TEST: dry check of the cutover helper kx-provider-split-env.sh (embedded, sha256-checked, --check only, writes nothing) and a probe that the Provider's own consumer reaches state FRESH with the bag credentials. Never writes provider-database.env."
    parameters = {
      action = { type = "String", description = "check | probe", allowedPattern = "^(check|probe)$", default = "check" }
    }
    mainSteps = [{
      action = "aws:runShellScript"
      name   = "env"
      inputs = { timeoutSeconds = "300", runCommand = split("\n", trimspace(local.psw_env_script)) }
    }]
  })
}
