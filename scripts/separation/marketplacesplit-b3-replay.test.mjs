// Q-834 (AH-C2 gap map a-5): B3 REPLAY and REPLAY-VERIFY executable documents (`kiorly-test-marketplace-split-b3-replay`, `kiorly-test-marketplace-split-b3-replay-verify`).
// Spec: `_docs/separation/B3_REPLAY_AND_REPLAY_VERIFY_PROCEDURE_2026-12-31.md`. Red-first. Pure file reads plus stubbed docker (psql, pg_dump, inspect), flock, sleep and a date shim on a temp PATH:
// no AWS, no tofu, no real PostgreSQL, no container. Evidence class of a green run: FIXTURE_TESTED only. RP-1 (real PostgreSQL and mutants against a database) stays OPEN.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync, chmodSync, existsSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = join(dirname(fileURLToPath(import.meta.url)), '../../infra/tofu/live/staging/frankfurt/agent-roles');
const rd = (n) => readFileSync(join(dir, n), 'utf8');
const lib = rd('marketplacesplit-switch-lib.sh');
const tf = rd('marketplacesplit-b3-replay.tf');
const rep = rd('marketplacesplit-b3-replay.sh');
const ver = rd('marketplacesplit-b3-replay-verify.sh');
const code = (x) => x.split('\n').filter((l) => !/^\s*(#|--)/.test(l)).join('\n');

test('two fixed T-11 documents under the switch prefix; only replay has the mode parameter; scripts wired by file(); no IAM or permission resource', () => {
  assert.deepEqual([...tf.matchAll(/name\s+=\s+"([a-z0-9-]+)"/g)].map((m) => m[1]).filter((n) => n.startsWith('kiorly-')),
    ['kiorly-test-marketplace-split-b3-replay', 'kiorly-test-marketplace-split-b3-replay-verify']);
  assert.equal((tf.match(/Purpose = "T-11"/g) ?? []).length, 2);
  assert.doesNotMatch(tf, /aws_iam_|aws_ssm_(parameter|association)|aws_ssm_document_permission/);
  assert.equal((tf.match(/allowedPattern = "\^\(dry\|apply\)\$"/g) ?? []).length, 1, 'only replay takes a mode, restricted to dry|apply');
  assert.equal((tf.match(/parameters\s*=/g) ?? []).length, 1, 'replay-verify has no parameter');
  assert.match(tf, /file\("\$\{path\.module\}\/marketplacesplit-b3-replay\.sh"\)/);
  assert.match(tf, /file\("\$\{path\.module\}\/marketplacesplit-b3-replay-verify\.sh"\)/);
  assert.match(tf, /file\("\$\{path\.module\}\/marketplacesplit-switch-lib\.sh"\)/);
});

test('lib plus each script parse with bash -n; the only double brace is the mode parameter', () => {
  execFileSync('bash', ['-n'], { input: `${lib}\n${rep.replace('{{mode}}', 'dry')}` });
  execFileSync('bash', ['-n'], { input: `${lib}\n${ver}` });
  assert.deepEqual([...code(rep).matchAll(/\{\{[^}]*\}\}/g)].map((m) => m[0]), ['{{mode}}']);
  assert.doesNotMatch(code(ver), /\{\{[^}]*\}\}/);
});

test('static guard: replay never deletes, truncates, drops, dumps, stops or starts; verify is read only except its one marker; no tracing, no secret shapes', () => {
  for (const s of [rep, ver]) {
    const c = code(s);
    assert.doesNotMatch(c, /(\$DK|docker)\s+(stop|start|restart|kill|rm|run|compose|cp)\b/);
    assert.doesNotMatch(c, /(^|[;&|(]\s*|\n)\s*(rm|mv|cp|chmod|kx_secret_put)\s/);
    assert.doesNotMatch(c.replace(/pg_dump -U postgres -d "\$SRC" --schema-only --no-owner/g, ''), /pg_dump/);
    assert.doesNotMatch(c, /\b(delete\s+from|truncate|drop\s+(table|database|schema))\b/i);
    assert.doesNotMatch(s, /set -x|\b\d{12}\b|arn:aws|(AKIA|ASIA)[A-Z0-9]{12,}/);
  }
  assert.deepEqual([...code(ver).matchAll(/st_put\s+(\S+)/g)].map((m) => m[1]), ['replay-verify.pass']);
  assert.deepEqual([...code(rep).matchAll(/st_put\s+(\S+)/g)].map((m) => m[1]), ['replay.state']);
  assert.doesNotMatch(code(ver), /psql[^\n]*-c "(insert|update|alter|create)/i);
  assert.match(code(rep), /on conflict/i);
  assert.match(code(rep), /-1\b/, 'the write session is ONE transaction');
});

// ---------------- behaviour ----------------
const DATE_SHIM = `if [ "$1" = -u ] && [ "$2" = -d ]; then python3 -c 'import sys,datetime,re
t=sys.argv[1].strip()
t=re.sub(r"\\.[0-9]+","",t).replace("Z","").replace("T"," ")
d=datetime.datetime.strptime(t,"%Y-%m-%d %H:%M:%S").replace(tzinfo=datetime.timezone.utc)
print(int(d.timestamp()))' "$3" 2>/dev/null || exit 1; exit 0; fi
exec /bin/date "$@"`;
const SNAP = '2020-06-01 07:00:00';
const SCHEMA_SHA = createHash('sha256').update('SCHEMA\n').digest('hex');
const BASE = {
  state: 'exited', started: '2020-06-01T10:00:00.123456789Z', finished: '2020-06-01T10:30:00.5Z',
  tables: ['Booking', 'Review'], noUpdated: [], win: { Booking: 2, Review: 1 }, srcWin: null, pk: {}, hashMatch: true, orphans: 0, schemaDrift: false,
  copyShort: false, writeFail: false, lockFree: true, disk: 50000000, wm: 'stable', badTableName: false,
};
function run(script, mode, o = {}, files = {}) {
  const c = { ...BASE, ...o };
  const root = mkdtempSync(join(tmpdir(), 'mpq834-'));
  const bin = join(root, 'bin'); mkdirSync(bin); for (const d of ['run', 'sw', 'tmp']) mkdirSync(join(root, d));
  const put = (n, body) => { writeFileSync(join(bin, n), `#!/bin/bash\n${body}\n`); chmodSync(join(bin, n), 0o755); };
  put('flock', c.lockFree ? 'exit 0' : 'exit 1'); put('sleep', 'exit 0'); put('date', DATE_SHIM);
  put('df', `printf 'Filesystem 1024-blocks Used Available Capacity Mounted on\\n/dev/x 100000000 1 ${c.disk} 1%% /\\n'`);
  const allTables = [...c.tables, ...c.noUpdated].sort();
  const cases = (m) => c.tables.map((t) => `${t}) echo ${m[t] ?? 0};;`).join(' ');
  const srcWin = c.srcWin ?? c.win;
  const copyCase = c.tables.map((t) => `${t}) for i in $(seq 1 ${c.copyShort ? 0 : c.win[t] ?? 0}); do printf '%s\\t%s\\t%s\\n' "$i" ROWSECRET "2020-06-01 08:00:00"; done;;`).join(' ');
  const pkCase = c.tables.map((t) => `${t}) echo "${Object.hasOwn(c.pk, t) ? c.pk[t] : 'id'}";;`).join(' ');
  put('docker', `echo "$@" >> "${root}/docker.log"
if [ "$1" = inspect ]; then
  case "$*" in
    *State.Status*) case "${c.state}" in absent) echo "Error: No such object: x" >&2; exit 1;; unreadable) echo "Cannot connect to the Docker daemon" >&2; exit 1;; *) echo "${c.state}";; esac;;
    *StartedAt*) echo "${c.started}";; *FinishedAt*) echo "${c.finished}";; *) echo none;;
  esac; exit 0
fi
db=""; prev=""; hasc=0; for a in "$@"; do [ "$prev" = -d ] && db="$a"; [ "$a" = -c ] && hasc=1; prev="$a"; done
if [ "$4" = pg_dump ]; then echo ${c.schemaDrift ? 'SCHEMA2' : 'SCHEMA'}; exit 0; fi
if [ "$hasc" = 0 ]; then cat >> "${root}/stdin.log"; ${c.writeFail ? 'echo "ERROR: boom" >&2; exit 1' : 'exit 0'}; fi
q="\${@: -1}"
T=""; [[ "$q" =~ public\\.\\"([A-Za-z0-9_]+)\\" ]] && T="\${BASH_REMATCH[1]}"
case "$q" in
  *"select table_name from information_schema.tables"*) printf '%s\\n' ${allTables.map((t) => (c.badTableName && t === 'Review' ? "'Rev\"iew'" : t)).join(' ')};;
  *"select table_name from information_schema.columns"*) printf '%s\\n' ${c.tables.map((t) => (c.badTableName && t === 'Review' ? "'Rev\"iew'" : t)).join(' ')};;
  *"count(*) from information_schema.columns"*) echo 1;;
  *"max("*) n=$(cat "${root}/n" 2>/dev/null || echo 0); echo $((n+1)) > "${root}/n"; ${c.wm === 'moving' ? 'printf "2020-06-01 10:00:%02d.000\\n" "$((n+1))"' : 'echo "2020-06-01 09:00:00.000"'};;
  *indisprimary*) case "$T" in ${pkCase} esac;;
  *"quote_ident(a.attname)"*) echo "id,note,updatedAt";;
  *"copy (select"*) case "$T" in ${copyCase} esac;;
  *"md5("*) if [ "$db" = kiorly_marketplace ] || ${c.hashMatch ? 'true' : 'false'}; then echo HASHSAME; else echo HASHDIFF; fi;;
  *orphan_probe*) echo ${c.orphans};;
  *pg_constraint*) echo "select count(*) from orphan_probe_x";;
  *"count(*) from public."*"updatedAt"*) if [ "$db" = kiorly_marketplace ]; then case "$T" in ${cases(c.win)} esac; else case "$T" in ${cases(srcWin)} esac; fi;;
  *) echo 0;;
esac`);
  writeFileSync(join(root, 'kxlib.sh'), 'KX_ENV=test; KX_DB_MODE=host\n');
  const st = { 'snapshot.ok': `verified_utc=${SNAP}\nsource_schema_sha256=${SCHEMA_SHA}\n`, 'env.state': 'written_utc=2020-06-01 08:00:00\n', ...files };
  for (const [k, v] of Object.entries(st)) if (v !== null) writeFileSync(join(root, 'sw', k), v);
  const sh = script.replace('{{mode}}', mode);
  writeFileSync(join(root, 'run.sh'), `${lib}\n${sh}`);
  const r = spawnSync('bash', [join(root, 'run.sh')], { encoding: 'utf8', env: { PATH: `${bin}:${process.env.PATH}`, TMPDIR: join(root, 'tmp'), KX_LIB: join(root, 'kxlib.sh'), KX_DOCKER: join(bin, 'docker'), KX_LOCK: join(root, 'lock'), KX_RUN: join(root, 'run'), KX_MARKETPLACE_SWITCH_STATE: join(root, 'sw') } });
  const rf = (n) => (existsSync(join(root, n)) ? readFileSync(join(root, n), 'utf8') : '');
  const res = { status: r.status, out: `${r.stdout}${r.stderr}`, log: rf('docker.log'), stdin: rf('stdin.log'), sw: readdirSync(join(root, 'sw')).sort(), runLeft: readdirSync(join(root, 'run')),
    swFile: (n) => (existsSync(join(root, 'sw', n)) ? readFileSync(join(root, 'sw', n), 'utf8') : '') };
  res.replayState = res.swFile('replay.state'); res.marker = res.swFile('replay-verify.pass');
  rmSync(root, { recursive: true, force: true });
  return res;
}
const R = (mode, o, f) => run(rep, mode, o, f);
const V = (o, f) => run(ver, '', o, f);
const STATE_OK = { 'replay.state': `replayed_utc=2020-06-01 11:00:00\nsnapshot_utc=${SNAP}\ntables_list=Booking,Review\ntables=2\nrows=3\n` };

test('replay dry control: plan only, prints tables and rows, writes nothing, opens no write session', () => {
  const r = R('dry');
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /^b3_replay=DRY_READY tables=2 rows_to_replay=3 refused_tables=0$/m);
  assert.deepEqual(r.sw, ['env.state', 'snapshot.ok']);
  assert.equal(r.stdin, '');
  assert.deepEqual(r.runLeft, []);
});

test('replay apply control: one transaction, upsert by primary key, no delete, no row value printed, replay.state recorded', () => {
  const r = R('apply');
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /^b3_replay=APPLIED tables=2 rows=3$/m);
  assert.match(r.log, /psql .* -d platform .* -1 /, 'write goes to platform in one transaction');
  assert.match(r.stdin, /on conflict \(id\) do update/i);
  assert.match(r.stdin, /copy .* from stdin/i);
  assert.doesNotMatch(r.stdin.replace(/on commit drop/g, ''), /\b(delete|truncate|drop)\b/i, 'only the temp stage table drops itself at commit');
  assert.match(r.stdin, /ROWSECRET/, 'the rows reach the session only through stdin');
  assert.doesNotMatch(r.out, /ROWSECRET/);
  assert.match(r.replayState, /^replayed_utc=20\d\d-\d\d-\d\d \d\d:\d\d:\d\d$/m);
  assert.match(r.replayState, /^tables_list=Booking,Review$/m);
  assert.match(r.replayState, new RegExp(`^snapshot_utc=${SNAP}$`, 'm'));
  assert.deepEqual(r.runLeft, []);
});

test('nothing to replay when the container never ran on the file (created, or started before write-env): NOTHING_TO_DO, exit 0, no write', () => {
  for (const o of [{ state: 'created' }, { started: '2020-06-01T07:30:00Z', finished: '2020-06-01T07:45:00Z' }]) {
    const r = R('apply', o);
    assert.equal(r.status, 0, r.out);
    assert.match(r.out, /^b3_replay=NOTHING_TO_DO/m);
    assert.equal(r.stdin, ''); assert.equal(r.replayState, '');
  }
});

test('refuses an unknown mode before any check', () => {
  const r = R('delete');
  assert.equal(r.status, 2);
  assert.equal(r.log, '');
});

for (const [name, opts, files, row, exit] of [
  ['container running', { state: 'running' }, {}, 'container_stopped', 8],
  ['container restarting', { state: 'restarting' }, {}, 'container_stopped', 8],
  ['container state unreadable (docker down) is never "stopped"', { state: 'unreadable' }, {}, 'container_stopped', 8],
  ['container absent: it cannot be shown whether it ran on the file', { state: 'absent' }, {}, 'replay_needed', 11],
  ['container start or stop time unreadable', { started: 'garbage' }, {}, 'replay_needed', 11],
  ['no env.state', {}, { 'env.state': null }, 'env_state', 11],
  ['env.state time unreadable', {}, { 'env.state': 'written_utc=yesterday\n' }, 'env_state', 11],
  ['no snapshot.ok', {}, { 'snapshot.ok': null }, 'snapshot_present', 9],
  ['snapshot time unreadable', {}, { 'snapshot.ok': 'verified_utc=soon\n' }, 'snapshot_present', 9],
  ['deploy lock held', { lockFree: false }, {}, 'no_deploy_running', 75],
  ['disk at or below 8 GiB', { disk: 8 * 1024 * 1024 }, {}, 'disk_free_root_gib', 7],
  ['shared copy still moving', { wm: 'moving' }, {}, 'shared_copy_quiet', 10],
  ['a Marketplace table without updatedAt (RP-2): REFUSED, never a silent skip', { noUpdated: ['Ledger'] }, {}, 'updated_at_coverage', 11],
  ['a changed table without a primary key', { pk: { Booking: '' } }, {}, 'primary_key_present', 11],
  ['unsafe table name from the catalog', { badTableName: true }, {}, 'table_names_safe', 11],
]) {
  test(`replay FAIL closed (apply): ${name}`, () => {
    const r = R('apply', opts, files);
    assert.equal(r.status, exit, r.out);
    assert.match(r.out, new RegExp(`^b3_replay=REFUSED blockers=.*${row}`, 'm'));
    assert.doesNotMatch(r.out, /b3_replay=APPLIED/);
    assert.equal(r.stdin, '', 'no write session was opened');
    assert.equal(r.replayState, '');
    assert.deepEqual(r.runLeft, []);
  });
  test(`replay dry shows the same blocker: ${name}`, () => {
    const r = R('dry', opts, files);
    assert.match(r.out, new RegExp(`^b3_replay=DRY_NOT_READY blockers=.*${row}`, 'm'));
    assert.notEqual(r.status, 0);
    assert.equal(r.stdin, ''); assert.equal(r.replayState, '');
  });
}

test('dry reports refused_tables for a table without updatedAt', () => {
  const r = R('dry', { noUpdated: ['Ledger', 'Audit'] });
  assert.match(r.out, /refused_tables=2/);
  assert.match(r.out, /Audit/);
});

test('a copy that returns fewer rows than counted aborts before any write (no partial replay)', () => {
  const r = R('apply', { copyShort: true });
  assert.notEqual(r.status, 0, r.out);
  assert.equal(r.stdin, '');
  assert.equal(r.replayState, '');
  assert.doesNotMatch(r.out, /b3_replay=APPLIED/);
});

test('a failed write session leaves no replay.state and never prints APPLIED', () => {
  const r = R('apply', { writeFail: true });
  assert.notEqual(r.status, 0, r.out);
  assert.equal(r.replayState, '');
  assert.match(r.out, /^b3_replay=FAILED/m);
  assert.doesNotMatch(r.out, /b3_replay=APPLIED/);
});

// ---------------- replay-verify ----------------
test('verify control: counts, row hashes, orphans and schema hash agree: PASS and the marker with a time later than the container stop', () => {
  const r = V({}, STATE_OK);
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /^b3_replay_verify=PASS tables=2$/m);
  const m = r.marker.match(/^verified_utc=(20\d\d-\d\d-\d\d \d\d:\d\d:\d\d)$/m);
  assert.ok(m, r.marker);
  assert.ok(Date.parse(`${m[1].replace(' ', 'T')}Z`) > Date.parse('2020-06-01T10:30:00Z'));
  assert.deepEqual(r.runLeft, []);
  assert.equal(r.stdin, '', 'verify never opens a write session');
  assert.doesNotMatch(r.out, /ROWSECRET|HASHSAME/);
});

for (const [name, opts, files, row] of [
  ['a changed row (row hash differs between the sides)', { hashMatch: false }, STATE_OK, 'row_hash'],
  ['rows missing on the shared copy (count differs)', { srcWin: { Booking: 1, Review: 1 } }, STATE_OK, 'row_count'],
  ['foreign-key orphans on the shared copy', { orphans: 2 }, STATE_OK, 'fk_orphans'],
  ['platform schema hash drifted from the snapshot', { schemaDrift: true }, STATE_OK, 'schema_hash'],
  ['no replay.state (replay never applied)', {}, {}, 'replay_state'],
  ['replay.state without a table list', {}, { 'replay.state': `replayed_utc=2020-06-01 11:00:00\nsnapshot_utc=${SNAP}\n` }, 'replay_state'],
  ['container running again', { state: 'running' }, STATE_OK, 'container_stopped'],
  ['container stop time unreadable', { finished: 'garbage' }, STATE_OK, 'container_stopped'],
  ['no snapshot.ok schema hash', {}, { ...STATE_OK, 'snapshot.ok': `verified_utc=${SNAP}\n` }, 'schema_hash'],
]) {
  test(`verify FAIL closed: ${name}`, () => {
    const r = V(opts, files);
    assert.notEqual(r.status, 0, r.out);
    assert.match(r.out, new RegExp(`^check ${row}: (FAIL|REFUSED)`, 'm'));
    assert.match(r.out, /^b3_replay_verify=(FAIL|REFUSED)/m);
    assert.doesNotMatch(r.out, /b3_replay_verify=PASS/);
    assert.equal(r.marker, '', 'no marker without a PASS, so remove-env stays refused');
    assert.equal(r.stdin, '');
  });
}

test('marker contract: remove-env reads replay-verify.pass key verified_utc', () => {
  assert.match(rd('marketplacesplit-switch-remove-env.sh'), /st_get replay-verify\.pass verified_utc/);
  assert.match(code(ver), /st_put replay-verify\.pass "verified_utc=/);
});

test('non-TEST host is refused by the lib before any row runs', () => {
  const root = mkdtempSync(join(tmpdir(), 'mpq834n-'));
  writeFileSync(join(root, 'kxlib.sh'), 'KX_ENV=live; KX_DB_MODE=host\n'); mkdirSync(join(root, 'run'));
  const r = spawnSync('bash', ['-c', `${lib}\n${ver}`], { encoding: 'utf8', env: { PATH: process.env.PATH, KX_LIB: join(root, 'kxlib.sh'), KX_RUN: join(root, 'run') } });
  rmSync(root, { recursive: true, force: true });
  assert.equal(r.status, 2);
  assert.doesNotMatch(r.stdout, /b3_replay_verify/);
});
