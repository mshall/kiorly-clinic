// Q-835 (AH-C2 gap map a-6): B4 `b4-verify` document `kiorly-test-marketplace-split-b4-verify`. READ ONLY, TEST host only. Spec: `_docs/separation/B4_VERIFY_DOCUMENT_SPEC_AND_RUN_SHEET_2026-12-31.md` section 3.
// Red-first. Stubbed docker (psql, pg_dump, inspect), flock, df on a temp PATH: no AWS, no tofu, no real database, no container. A real-PostgreSQL mutant run (spec section 3 "Test") stays UNVERIFIED here.
// Automated: views catalog (C1), ledger (C3), hash (C5, C6), outbox (C8), env (C10). Other readings (C2 rolecheck, C4 counts, C7 fk, C9 restore, C11) belong to other documents or are manual:
// they are printed as `manual_pending` and the final line is `b4_verify_automated=PASS|FAIL`, never a bare PASS. Exit: 0 PASS, 1 FAIL, 2 unknown view, 8 a probe could not run.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync, chmodSync, existsSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = join(dirname(fileURLToPath(import.meta.url)), '../../infra/tofu/live/staging/frankfurt/agent-roles');
const rd = (n) => readFileSync(join(dir, n), 'utf8');
const lib = rd('marketplacesplit-switch-lib.sh');
const tf = rd('marketplacesplit-b4-verify.tf');
const sh = rd('marketplacesplit-b4-verify.sh');
const code = (x) => x.split('\n').filter((l) => !/^\s*(#|--)/.test(l)).join('\n');
const sha = (s) => createHash('sha256').update(s).digest('hex');

test('one fixed T-11 document under the b4 prefix, one view parameter with an allowed pattern, no IAM or permission resource, scripts wired by file()', () => {
  assert.deepEqual([...tf.matchAll(/name\s+=\s+"([a-z0-9-]+)"/g)].map((m) => m[1]), ['kiorly-test-marketplace-split-b4-verify']);
  assert.equal((tf.match(/Purpose = "T-11"/g) ?? []).length, 1);
  assert.doesNotMatch(tf, /aws_iam_|aws_ssm_(parameter|association)|aws_ssm_document_permission/);
  assert.match(tf, /allowedPattern\s*=\s*"\^\(catalog\|ledger\|hash\|outbox\|env\|all\)\$"/);
  assert.match(tf, /file\("\$\{path\.module\}\/marketplacesplit-b4-verify\.sh"\)/);
  assert.match(tf, /file\("\$\{path\.module\}\/marketplacesplit-switch-lib\.sh"\)/);
});

test('lib plus script parse with bash -n; the only double-brace word is the view parameter', () => {
  execFileSync('bash', ['-n'], { input: `${lib}\n${sh.replace('{{view}}', 'all')}` });
  const braces = [...code(sh).matchAll(/\{\{[^}]*\}\}/g)].map((m) => m[0]);
  assert.deepEqual(braces, ['{{view}}']);
});

test('read only: no write, stop, start, remove, state marker, lock take, SQL write or restore; no tracing; no secret or account shapes; dumps are hashed through strip_restrict', () => {
  const c = code(sh);
  assert.doesNotMatch(c, /\b(rm|mv|cp|chmod|stop|start|restart|st_put|take_lock|pg_restore|createdb|dropdb|kx_secret_put|tee)\b/);
  assert.doesNotMatch(c, /psql[^\n]*-c "(insert|update|alter|create|drop|delete|truncate)/i);
  assert.doesNotMatch(c, />\s*"?\$(SW|ENVF)/);
  assert.doesNotMatch(sh, /set -x|\b\d{12}\b|arn:aws|(AKIA|ASIA)[A-Z0-9]{12,}/);
  assert.doesNotMatch(c, /printenv DATABASE_URL[^|\n]*(echo|printf)/);
  assert.match(c, /pg_dump[^\n]*\|\s*strip_restrict/, 'a plain dump is hashed only after the random restrict lines are dropped (Q-228 G6)');
});

// ---------------- behaviour ----------------
const MP = 'kx-test-platform-marketplace-1';
const SNAP_DATA = 'dump-kiorly_marketplace-data\n';
const SNAP_SCHEMA = 'dump-platform-schema\n';
function run({
  view = 'all', foreign = '0', tables = '314', snapTables = '314', ledgerOk = '2', ledgerRows = '2', md5 = 'abc123', recordedMd5 = null, snapshot = true,
  schemaDump = SNAP_SCHEMA, dataDump = SNAP_DATA, outboxSrc = 's1\ns2', outboxTgt = 't1', mpState = 'absent', mpDb = 'kiorly_marketplace', envDb = 'kiorly_marketplace', envFile = true,
  psqlFails = null, dockerDown = false,
} = {}) {
  const root = mkdtempSync(join(tmpdir(), 'mpq835-'));
  const bin = join(root, 'bin'); mkdirSync(bin); mkdirSync(join(root, 'run')); mkdirSync(join(root, 'sw')); mkdirSync(join(root, 'tmp'));
  const put = (n, body) => { writeFileSync(join(bin, n), `#!/bin/bash\n${body}\n`); chmodSync(join(bin, n), 0o755); };
  put('flock', 'exit 0'); put('sleep', 'exit 0');
  put('docker', `echo "$@" >> "${root}/docker.log"
${dockerDown ? 'echo "Cannot connect to the Docker daemon" >&2; exit 1' : ''}
if [ "$1" = inspect ]; then
  case "${mpState}" in absent) echo "Error: No such object: ${MP}" >&2; exit 1;; *) echo "${mpState}";; esac; exit 0
fi
if [ "$1" = exec ] && [ "$2" = ${MP} ]; then echo "postgresql://rt_role:S3CRETVALUE@db:5432/${mpDb}"; exit 0; fi
db=""; prev=""; for a in "$@"; do [ "$prev" = "-d" ] && db="$a"; prev="$a"; done
case " $* " in
  *" pg_dump "*)
    printf '\\\\restrict RANDOMTOKEN%s\\n' "$RANDOM"
    case " $* " in *" --schema-only "*) printf '%s' '${schemaDump}';; *) printf '%s' '${dataDump}';; esac
    printf '\\\\unrestrict RANDOMTOKEN%s\\n' "$RANDOM"; exit 0;;
esac
q="\${@: -1}"
${psqlFails ? `case "$q" in *"${psqlFails}"*) echo "psql: connection refused" >&2; exit 2;; esac` : ''}
case "$q" in
  *"pg_database"*) echo 2;;
  *"pg_get_userbyid"*) echo ${foreign};;
  *"information_schema.tables"*) echo ${tables};;
  *"finished_at is not null"*) echo ${ledgerOk};;
  *"md5(string_agg"*) echo ${md5};;
  *"count(*) from _prisma_migrations"*) echo ${ledgerRows};;
  *'"OutboxEvent"'*) if [ "$db" = platform ]; then printf '%s\\n' '${outboxSrc}'; else printf '%s\\n' '${outboxTgt}'; fi;;
  *) echo 0;;
esac`);
  writeFileSync(join(root, 'kxlib.sh'), 'KX_ENV=test; KX_DB_MODE=host\n');
  if (snapshot) writeFileSync(join(root, 'sw', 'snapshot.ok'), `verified_utc=2026-12-30 09:00:00\ndata_only_sha256=${sha(SNAP_DATA)}\nsource_schema_sha256=${sha(SNAP_SCHEMA)}\ntarget_tables=${snapTables}\n`);
  if (recordedMd5) writeFileSync(join(root, 'sw', 'b2-ledger.record'), `ledger_md5=${recordedMd5}\n`);
  const envPath = join(root, 'marketplace-split.env');
  if (envFile) writeFileSync(envPath, `DATABASE_URL=postgresql://rt_role:S3CRETVALUE@db:5432/${envDb}\nJOBS_ENABLED=false\n`);
  writeFileSync(join(root, 'run.sh'), `${lib}\n${sh.replace('{{view}}', view)}`);
  const r = spawnSync('bash', [join(root, 'run.sh')], { encoding: 'utf8', env: { PATH: `${bin}:${process.env.PATH}`, TMPDIR: join(root, 'tmp'), KX_LIB: join(root, 'kxlib.sh'), KX_DOCKER: join(bin, 'docker'), KX_LOCK: join(root, 'lock'), KX_RUN: join(root, 'run'), KX_MARKETPLACE_ENV_FILE: envPath, KX_MARKETPLACE_SWITCH_STATE: join(root, 'sw') } });
  const res = { status: r.status, out: `${r.stdout}${r.stderr}`, log: existsSync(join(root, 'docker.log')) ? readFileSync(join(root, 'docker.log'), 'utf8') : '', sw: readdirSync(join(root, 'sw')), runLeft: readdirSync(join(root, 'run')), envExists: existsSync(envPath) };
  rmSync(root, { recursive: true, force: true });
  return res;
}
const FINAL = /^b4_verify_automated=(PASS|FAIL) view=(\w+) passed=(\d+) failed=(\d+) total=(\d+)/m;
const row = (r, name, verdict) => assert.match(r.out, new RegExp(`^b4_check ${name}: ${verdict}`, 'm'), `${name} ${verdict}\n${r.out}`);

test('control: healthy post-switch state passes every automated row of every view, lists the manual rows as pending, exit 0, never a bare PASS', () => {
  const r = run();
  assert.equal(r.status, 0, r.out);
  const m = r.out.match(FINAL); assert.ok(m, r.out);
  assert.deepEqual([m[1], m[2], m[4]], ['PASS', 'all', '0']);
  assert.equal(Number(m[3]) + Number(m[4]), Number(m[5]));
  for (const n of ['tables_not_owned_by_migrator', 'installed_tables_equal_snapshot', 'ledger_entries_ok', 'ledger_rows', 'source_schema_hash_equals_snapshot', 'outbox_open_on_both_sides', 'env_file_database', 'container_database']) {
    // container is absent in the control, so container_database is INFO there; the others are PASS rows
    if (n === 'container_database') continue;
    row(r, n, 'PASS');
  }
  assert.match(r.out, /^manual_pending=.*rolecheck_all.*b2_verify_counts.*b2_verify_fk.*b2_verify_restore.*other_products_unchanged/m);
  assert.doesNotMatch(r.out, /^b4_verify=PASS/m);
  assert.doesNotMatch(r.out, /S3CRETVALUE|postgresql:\/\//, 'names only, never the URL');
  assert.deepEqual(r.runLeft, [], 'run directory removed');
  assert.deepEqual(r.sw, ['snapshot.ok'], 'nothing written to the switch state directory');
});

test('catalog: a table owned by a foreign role fails; a table count that differs from snapshot.ok fails', () => {
  let r = run({ view: 'catalog', foreign: '1' });
  assert.equal(r.status, 1, r.out); row(r, 'tables_not_owned_by_migrator', 'FAIL'); assert.match(r.out, /^b4_verify_automated=FAIL .*blockers=tables_not_owned_by_migrator/m);
  r = run({ view: 'catalog', tables: '315' });
  assert.equal(r.status, 1, r.out); row(r, 'installed_tables_equal_snapshot', 'FAIL');
  r = run({ view: 'catalog', snapshot: false });
  assert.equal(r.status, 1, r.out); row(r, 'installed_tables_equal_snapshot', 'FAIL'); assert.match(r.out, /snapshot\.ok absent/);
});

test('ledger: exactly two finished entries and two rows; an extra or unfinished entry fails; the md5 is a first value only without a record, a comparison with one', () => {
  let r = run({ view: 'ledger' });
  assert.equal(r.status, 0, r.out); assert.match(r.out, /^b4_info ledger_md5: record_only md5=abc123 /m);
  r = run({ view: 'ledger', ledgerOk: '1' }); assert.equal(r.status, 1); row(r, 'ledger_entries_ok', 'FAIL');
  r = run({ view: 'ledger', ledgerRows: '3' }); assert.equal(r.status, 1); row(r, 'ledger_rows', 'FAIL');
  r = run({ view: 'ledger', recordedMd5: 'abc123' }); assert.equal(r.status, 0, r.out); row(r, 'ledger_md5_equals_b2_record', 'PASS');
  r = run({ view: 'ledger', recordedMd5: 'ffff00' }); assert.equal(r.status, 1, r.out); row(r, 'ledger_md5_equals_b2_record', 'FAIL');
});

test('hash: the shared copy schema hash must equal snapshot.ok (random restrict lines ignored); a changed shared schema fails; the data-only hash is INFO only (equal before the first write, differs after)', () => {
  let r = run({ view: 'hash' });
  assert.equal(r.status, 0, r.out); row(r, 'source_schema_hash_equals_snapshot', 'PASS'); assert.match(r.out, /^b4_info data_only_hash: equal_to_snapshot /m);
  r = run({ view: 'hash', schemaDump: 'dump-platform-schema-ALTERED\n' });
  assert.equal(r.status, 1, r.out); row(r, 'source_schema_hash_equals_snapshot', 'FAIL'); assert.match(r.out, /shared copy altered/);
  r = run({ view: 'hash', dataDump: 'a changed row\n' });
  assert.equal(r.status, 0, r.out); assert.match(r.out, /^b4_info data_only_hash: differs_from_snapshot /m);
  r = run({ view: 'hash', snapshot: false });
  assert.equal(r.status, 1, r.out); row(r, 'source_schema_hash_equals_snapshot', 'FAIL');
});

test('outbox: ids only; the same open id on both databases fails; counts are INFO', () => {
  let r = run({ view: 'outbox' });
  assert.equal(r.status, 0, r.out); row(r, 'outbox_open_on_both_sides', 'PASS'); assert.match(r.out, /^b4_info outbox_open_counts: source=2 target=1/m);
  r = run({ view: 'outbox', outboxSrc: 's1\nx9', outboxTgt: 'x9' });
  assert.equal(r.status, 1, r.out); row(r, 'outbox_open_on_both_sides', 'FAIL'); assert.match(r.out, /open_on_both=1/);
  assert.doesNotMatch(r.out, /\bx9\b/, 'ids are counted, never printed');
});

test('env: the env file and a running container must name kiorly_marketplace; any other name or a missing file fails; names only', () => {
  let r = run({ view: 'env' });
  assert.equal(r.status, 0, r.out); row(r, 'env_file_database', 'PASS');
  r = run({ view: 'env', envDb: 'platform' }); assert.equal(r.status, 1); row(r, 'env_file_database', 'FAIL');
  r = run({ view: 'env', envFile: false }); assert.equal(r.status, 1); row(r, 'env_file_database', 'FAIL');
  r = run({ view: 'env', mpState: 'running', mpDb: 'kiorly_marketplace' }); assert.equal(r.status, 0, r.out); row(r, 'container_database', 'PASS');
  r = run({ view: 'env', mpState: 'running', mpDb: 'platform' }); assert.equal(r.status, 1); row(r, 'container_database', 'FAIL');
  r = run({ view: 'env', mpState: 'unreadable-state' }); assert.equal(r.status, 1, r.out); row(r, 'container_database', 'FAIL');
});

test('fail closed: a probe that cannot run is a FAIL row and exit 8, never a PASS; docker down is exit 8 too', () => {
  let r = run({ view: 'catalog', psqlFails: 'pg_get_userbyid' });
  assert.equal(r.status, 8, r.out); assert.match(r.out, /^b4_check tables_not_owned_by_migrator: FAIL .*probe/m); assert.match(r.out, /^b4_verify_automated=FAIL/m);
  r = run({ view: 'hash', dockerDown: true });
  assert.equal(r.status, 8, r.out); assert.doesNotMatch(r.out, /: PASS/);
});

test('an unknown view is refused with exit 2 before any query', () => {
  const r = run({ view: 'restore' });
  assert.equal(r.status, 2, r.out); assert.match(r.out, /refused: unknown view/); assert.equal(r.log, '');
});
