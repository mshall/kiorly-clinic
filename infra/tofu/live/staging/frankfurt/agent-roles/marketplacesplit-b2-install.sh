A="{{action}}"; T="{{tag}}"
case "$A" in status|dry|apply|cleanup) ;; *) echo "refused: unknown action"; exit 2;; esac
if [ "$A" != "status" ]; then [[ "$T" =~ ^[0-9a-f]{8}$ ]] || { echo "refused: tag form"; exit 2; }; fi
# B2 step `install` (OPTION Z, A8z; changes DR-1 A3: no dedicated install image or wrapper script): the A3 pair (committed generated baseline pair, then plain `migrate deploy`) on the EMPTY database kiorly_marketplace, as the MIGRATOR role,
# run with the Prisma CLI that the EXISTING Marketplace TEST image already carries (apps/api/Dockerfile, built and pushed by the Marketplace workflow "Deploy to kx-test" on every main push as $KX_REGISTRY_URL/platform:<first 8 hex of the github sha>; release.yml is NOT the source: it is dispatch-only, prod ECR). DRAFT, INERT, TEST only.
# The tag parameter is the FIRST 8 LOWERCASE HEX of the frozen Marketplace head (`git rev-parse --short=8 <frozen head>`, or the first 8 characters of the 40-hex head); anything else is refused (exit 2). A different tag whose baseline files are byte-identical also passes, because the pin is on file content.
# PRE-H0 CHECK (host side, window, no AWS call from this document): the frozen head may have NO platform:<sha8> image (the "Deploy to kx-test" gate skips already-deployed or ancestor shas, and the image is linux/arm64 only), so before the window confirm in ECR that platform:<sha8> exists and is arm64. A failed login or pull exits 3.
# After the pull the tag is resolved ONCE to the local image id (sha256:...) and every later `docker run` uses that id, so the checked image is the image that runs (no tag/check/run window).
# status   read only: ledger rows, table count. dry  runs the same guards, pulls the image, checks the pin and the baseline files, runs NO tool and writes nothing. apply  runs `prisma migrate deploy`. cleanup  removes the pulled image.
# The image config points migrate at the 234-migration history, so the document passes a config of its own (written to the run directory, mounted read-only, no password in it, absolute paths, no import) whose migrations path is the baseline directory
# prisma/split/baseline/marketplace/migrations; the image entrypoint (which would run its own migrate deploy) is bypassed with --entrypoint prisma.
# Guards before dry and apply (any refusal exits non-zero, nothing is changed): database exists; the database is EMPTY (no user relation of any kind, no user type, no user routine, no extension other than plpgsql, no large object,
# no ledger table, no other session, no Marketplace container up or unreadable); the migrator password key exists; 5 GiB free; the install tool inside the image has the reviewed sha256.
# After apply the document PROVES the result from the catalog, not from the tool's output: the ledger holds exactly the two committed entries, both finished and none rolled back, and the user tables of the database equal the
# 309 listed Marketplace-owned tables plus the six replicated kernel tables (315) EXACTLY (DR-1 item 3: the gate reads the manifest-derived list, not a number; GrowthTouchQuarantine is installed like every other table). A mismatch exits 4.
# FAIL-CLOSED PIN: sha256 of prisma/split/baseline/marketplace.manifest.json inside the image (it pins both migration files by sha256; the document ALSO recomputes those two file hashes and the directory listing inside the image and refuses, exit 6, unless they equal the manifest).
# The constant is the value measured on Marketplace main 8a4287bb; it must be re-derived if the Marketplace candidate head changes that file (the check at H0 compares it with the frozen Marketplace head). An all-zero or different value refuses, exit 6. Refusals: 2 bad word, 3 database or image prerequisite, 4 post-install proof failed,
# 5 password key missing, 6 pin, 7 database not empty or in use, 8 a probe could not run, 75 a deploy holds the host lock.
echo "mode=$A target_db=$DB"
n="$(dbn "$DB")" || exit 8; [ "$n" = 1 ] || { echo "refused: database $DB does not exist"; exit 3; }
if [ "$A" = status ]; then
  # Q-228 (G3): the ledger table is probed first and counted only when it exists; one query with a CASE fails at parse time on an empty database (relation does not exist)
  has="$(pgq "$DB" "select to_regclass('public._prisma_migrations') is not null")" || { echo "refused: the ledger probe could not run"; exit 8; }
  case "$has" in t) rows="$(pgq "$DB" "select count(*) from public._prisma_migrations")" || { echo "refused: the ledger count could not run"; exit 8; };; f) rows=absent;; *) echo "refused: the ledger probe returned an unexpected value"; exit 8;; esac
  echo "ledger_rows=$rows"
  ut="$(mkt)"; user_tables "$DB" > "$ut" || { echo "refused: the table list cannot be read"; exit 8; }
  echo "user_tables=$(wc -l < "$ut" | tr -d ' ')"
  exit 0
fi
image="${KX_REGISTRY_URL:-registry.invalid}/platform:$T"   # "Deploy to kx-test" build-push: <registry>/platform:<first 8 hex of the github sha>; that the object still exists in ECR is UNVERIFIED (checked in the window)
if [ "$A" = cleanup ]; then
  irc=0; iout="$("$DK" image inspect "$image" 2>&1)" || irc=$?
  if [ "$irc" = 0 ]; then "$DK" image rm "$image" >/dev/null; echo "image removed"
  else case "$(printf '%s' "$iout" | tr 'A-Z' 'a-z')" in *"no such image"*|*"no such object"*) echo "image not present";; *) echo "refused: the image state cannot be read"; exit 8;; esac; fi
  exit 0
fi
free="$(free_gib)" || { echo "refused: free disk could not be read"; exit 8; }
[ "$free" -ge 5 ] || { echo "refused: root disk free ${free} GiB, need 5"; exit 3; }
need_lock_free
st="$(ctr_status)"; echo "marketplace_container=$st"
case "$st" in absent|exited|created) ;; unreadable) echo "refused: the Marketplace container state cannot be read"; exit 8;; *) echo "refused: the Marketplace container is up"; exit 7;; esac
# emptiness: every kind of object counted from the catalogs (a materialized view, an enum, a function or an extension is invisible to information_schema.tables)
USR="n.nspname not in ('pg_catalog','information_schema') and n.nspname not like 'pg_toast%' and n.nspname not like 'pg_temp%'"
g user_relations "select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace where c.relkind in ('r','p','m','v','S','f') and $USR" 0
g user_types "select count(*) from pg_type t join pg_namespace n on n.oid = t.typnamespace where $USR and t.typcategory <> 'A' and (t.typtype in ('e','d','r','m','b') or (t.typtype = 'c' and exists (select 1 from pg_class k where k.oid = t.typrelid and k.relkind = 'c')))" 0
g user_routines "select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where $USR" 0
g user_extensions "select count(*) from pg_extension where extname <> 'plpgsql'" 0
g large_objects "select count(*) from pg_largeobject_metadata" 0
g ledger_present "select to_regclass('public._prisma_migrations') is not null" f
g other_sessions "select count(*) from pg_stat_activity where datname='$DB' and pid <> pg_backend_pid()" 0 postgres
if [ "$PBAD" != 0 ]; then echo "b2_install=REFUSED (a guard probe could not run)"; exit 8; fi
if [ "$BAD" != 0 ]; then echo "b2_install=REFUSED (the database is not an empty B1 database)"; exit 7; fi
pg="$(kx_secret_get postgres)" || { echo "refused: postgres bag unreadable"; exit 5; }
pwm="$(jq -er '.kiorly_marketplace_migrator_password // empty' <<<"$pg")" || { echo "refused: migrator password key missing (run the B1 rolesplit apply first)"; exit 5; }
[ -n "$pwm" ] || { echo "refused: migrator password key missing"; exit 5; }
# the private TEST registry needs a login first (same helper as platformsplit-migrate.sh and providersplit-ops-parity.sh); a failure is a labelled refusal, before any grant or write
kx_registry_login >/dev/null 2>&1 || { echo "refused: the registry login failed"; exit 3; }
"$DK" pull -q "$image" >/dev/null 2>&1 || { echo "refused: the image could not be pulled"; exit 3; }
iid="$("$DK" image inspect --format '{''{.Id}''}' "$image")" || { echo "refused: the pulled image id could not be read"; exit 8; }
[[ "$iid" =~ ^sha256:[0-9a-f]{64}$ ]] || { echo "refused: the pulled image id has an unexpected form"; exit 8; }
echo "image_id_pinned=yes"
got="$("$DK" run --rm --entrypoint sha256sum "$iid" prisma/split/baseline/marketplace.manifest.json | awk '{print $1}')"
[ -n "$got" ] && [ "$got" = "@@INSTALL_SHA@@" ] || { echo "refused: install tool hash in the image differs from the reviewed constant"; exit 6; }
echo "install_tool_hash=match"
# the two migration files and the directory listing inside the image must equal what the (pinned) manifest says
CHK='const c=require("crypto"),f=require("fs"),d="prisma/split/baseline/",m=JSON.parse(f.readFileSync(d+"marketplace.manifest.json","utf8")),k=Object.keys(m.entries).sort(),w=d+"marketplace/migrations/";let ok=k.join()==="00000000000000_baseline,00000000000001_baseline_supplement";for(const e of k){ok=ok&&c.createHash("sha256").update(f.readFileSync(w+e+"/migration.sql")).digest("hex")===m.entries[e].sha256}ok=ok&&JSON.stringify(f.readdirSync(w).sort())===JSON.stringify(k.concat(["migration_lock.toml"]).sort());console.log(ok?"manifest_files_match":"manifest_files_differ")'
chk="$("$DK" run --rm --entrypoint node "$iid" -e "$CHK")" || { echo "refused: the baseline files in the image could not be checked"; exit 8; }
[ "$chk" = manifest_files_match ] || { echo "refused: the baseline files in the image differ from the manifest"; exit 6; }
echo "baseline_files_match_manifest=yes"
if [ "$A" = dry ]; then echo "action=dry tool_exit=not_run would_apply=00000000000000_baseline,00000000000001_baseline_supplement"; echo "b2_install=DRY_OK"; exit 0; fi
net="$("$DK" network ls --format '{''{.Name}''}' | awk '$1=="kx-test_default"{print $1}')"
[ -n "$net" ] || { echo "refused: compose network not found"; exit 3; }
E="$(mkt)"; O="$(mkt)"; CFG="$(mkt)"
cat > "$CFG" <<'__AHC2MPB2_CFG__'
export default {
  schema: '/repo/apps/api/prisma/schema.prisma',
  migrations: { path: '/repo/apps/api/prisma/split/baseline/marketplace/migrations' },
  datasource: { url: process.env.DATABASE_URL },
};
__AHC2MPB2_CFG__
chmod 644 "$CFG"   # no secret in it; the container user (node) must read it
printf 'KX_ENV=test\nDATABASE_URL=%s\n' "postgresql://kiorly_marketplace_migrator:$pwm@postgres:5432/$DB?schema=public" > "$E"
# Q-228 (G2): B1 gives the migrator CONNECT only, but the committed baseline pair starts with `CREATE SCHEMA IF NOT EXISTS public` and two `CREATE EXTENSION` lines (btree_gist, pg_trgm, both trusted), which need CREATE on the database.
# For apply only, the superuser grants CREATE on this one database to the migrator for the duration of the install and revokes it again as soon as the tool has exited, whatever its exit code (B1 stays as reviewed, least privilege is restored).
# The revoke also runs from on_exit (the library EXIT trap calls it), so an interrupt, an SSM timeout or any failure between the grant and the explicit revoke below still removes the grant. INT and TERM become exits so that the EXIT trap fires.
GRANTED=0
revoke_grant() { pgq postgres "revoke create on database \"$DB\" from kiorly_marketplace_migrator" >/dev/null && GRANTED=0; }
on_exit() { [ "$GRANTED" = 1 ] || return 0; if revoke_grant; then echo "migrator_database_create=revoked_on_exit"; else echo "b2_install=FAILED (the temporary migrator grant could not be revoked on exit: revoke CREATE on $DB from the migrator by hand before anything else)"; return 1; fi; }
trap 'exit 143' TERM; trap 'exit 130' INT; trap 'exit 129' HUP
if [ "$A" = apply ]; then GRANTED=1; pgq postgres "grant create on database \"$DB\" to kiorly_marketplace_migrator" >/dev/null || { echo "refused: the temporary migrator grant could not be made"; exit 8; }; echo "migrator_database_create=granted_for_install"; fi
rc=0
"$DK" run --rm --network "$net" --env-file "$E" -v "$CFG:/tmp/mp-baseline.config.mjs:ro" --entrypoint prisma "$iid" migrate deploy --config /tmp/mp-baseline.config.mjs >"$O" 2>&1 || rc=$?
if [ "$A" = apply ]; then revoke_grant || { echo "b2_install=FAILED (the temporary migrator grant could not be revoked: revoke CREATE on $DB from the migrator by hand before anything else)"; exit 4; }; echo "migrator_database_create=revoked"; fi
sed -E 's/[0-9]{12}/<A>/g; s#postgres(ql)?://[^ ]*#<url>#g' "$O" | cut -c1-2000 | awk 'NR<=200'
echo "action=$A tool_exit=$rc"
[ "$rc" = 0 ] || { echo "b2_install=FAILED (the install tool exited non-zero)"; exit 4; }
# proof from the catalog, never from the tool's words
led="$(pgq "$DB" "$(ledger_ok_sql)")" || { echo "b2_install=FAILED (the ledger cannot be read)"; exit 4; }
tot="$(pgq "$DB" "select count(*) from public._prisma_migrations")" || { echo "b2_install=FAILED (the ledger cannot be read)"; exit 4; }
have="$(mkt)"; user_tables "$DB" > "$have" || { echo "b2_install=FAILED (the table list cannot be read)"; exit 4; }
diffn="$(comm -3 "$have" "$EXPECT" | wc -l | tr -d ' ')"
echo "ledger_finished_expected_entries=$led ledger_rows=$tot installed_tables=$(wc -l < "$have" | tr -d ' ') expected_tables=$(wc -l < "$EXPECT" | tr -d ' ') table_set_differences=$diffn"
if [ "$led" = 2 ] && [ "$tot" = 2 ] && [ "$diffn" = 0 ]; then echo "b2_install=APPLIED"; exit 0; fi
echo "b2_install=FAILED (the installed catalog does not equal the committed pair; stop, do not copy)"; exit 4
