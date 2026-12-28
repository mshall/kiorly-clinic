M="{{mode}}"
case "$M" in dry|apply|verify) ;; *) echo "refused: unknown mode"; exit 2;; esac
# B3 switch step `snapshot`: the PRE-SWITCH restore point and dump hash. DRAFT, INERT, TEST only.
# dry     checks and plan only. apply  writes one custom-format dump of kiorly_marketplace (0600, in the switch state directory), and records in snapshot.ok: dump sha256, data-only dump sha256 of kiorly_marketplace,
#         schema-only sha256 of the shared database `platform` (so the rollback can show the shared copy was never altered), table and row counts, UTC time. verify re-hashes the stored dump and prints MATCH or MISMATCH.
# The shared database is only read (pg_dump --schema-only into a pipe, never stored). Nothing is dropped. The freeze refuses without a snapshot.ok younger than 4 hours. Refusals: 7 root disk under 8 GiB, 9 verify mismatch or no marker, 75 deploy running.
echo "mode=$M target_db=$DB"
# Q-228 (G5): `df -P --output` is rejected by GNU df (the two options are mutually exclusive); POSIX `df -Pk` works on GNU and BSD
kb="$(df -Pk / | awk 'NR==2{print $4}')"; [[ "$kb" =~ ^[0-9]+$ ]] || { echo "refused: free disk could not be read"; exit 8; }
free_gib=$(( kb / 1048576 ))
[ "$(pgq postgres "select count(*) from pg_database where datname='$DB'")" = 1 ] || { echo "refused: database $DB does not exist"; exit 2; }
if [ "$M" = verify ]; then
  f="$(st_get snapshot.ok file)"; want="$(st_get snapshot.ok dump_sha256)"
  [ -n "$f" ] && [ -r "$f" ] && [ -n "$want" ] || { echo "snapshot_verify=NO_MARKER"; exit 9; }
  got="$(sha256sum "$f" | awk '{print $1}')"
  if [ "$got" = "$want" ]; then echo "dump_sha256_recorded=$want"; echo "dump_sha256_now=$got"; echo "snapshot_verify=MATCH"; exit 0; fi
  echo "snapshot_verify=MISMATCH"; exit 9
fi
[ "$free_gib" -ge 8 ] || { echo "refused: root disk free ${free_gib} GiB, need 8"; exit 7; }
lock_free || { echo "refused: a deploy is running (host lock held)"; exit 75; }
tables="$(pgq "$DB" "select count(*) from information_schema.tables where table_schema='public'")"
rows="$(pgq "$DB" "select coalesce(sum(n_live_tup),0) from pg_stat_user_tables")"
echo "target_tables=$tables approx_rows=$rows free_gib=$free_gib"
if [ "$M" = dry ]; then echo "would_write=$SW/dumps/$DB-<utc>.dump (0600) and $SW/snapshot.ok"; echo "switch_snapshot=DRY_READY"; exit 0; fi
take_lock
mkdir -p "$SW/dumps"; chmod 700 "$SW" "$SW/dumps"
ts="$(date -u +%Y%m%dT%H%M%SZ)"; f="$SW/dumps/$DB-$ts.dump"
( umask 077; "$DK" exec -i "$PGC" pg_dump -U postgres -d "$DB" -Fc --no-owner > "$f" )
dsha="$(sha256sum "$f" | awk '{print $1}')"
datasha="$("$DK" exec -i "$PGC" pg_dump -U postgres -d "$DB" --data-only --no-owner | strip_restrict | sha256sum | awk '{print $1}')"
srcschema="$("$DK" exec -i "$PGC" pg_dump -U postgres -d "$SRC" --schema-only --no-owner | strip_restrict | sha256sum | awk '{print $1}')"
st_put snapshot.ok "verified_utc=$(date -u '+%Y-%m-%d %H:%M:%S')" "file=$f" "key=$f" "dump_sha256=$dsha" "data_only_sha256=$datasha" "source_schema_sha256=$srcschema" "target_tables=$tables" "approx_rows=$rows"
echo "dump_bytes=$(stat -c %s "$f") dump_sha256=$dsha"
echo "data_only_sha256=$datasha source_schema_sha256=$srcschema"
echo "switch_snapshot=APPLIED"
