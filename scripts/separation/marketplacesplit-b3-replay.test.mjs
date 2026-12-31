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
import { EXPECTED_ADD, EXPECTED_CHANGE, printTargets, checkAgentRolesPlan } from './agent-roles-plan-check.mjs';
import { fileURLToPath } from 'node:url';

const dir = join(dirname(fileURLToPath(import.meta.url)), '../../infra/tofu/live/staging/frankfurt/agent-roles');
const rd = (n) => readFileSync(join(dir, n), 'utf8');
const lib = rd('marketplacesplit-switch-lib.sh');
const tf = rd('marketplacesplit-switch.tf');
const removeEnv = rd('marketplacesplit-switch-remove-env.sh');
const rep = rd('marketplacesplit-b3-replay.sh');
const ver = rd('marketplacesplit-b3-replay-verify.sh');
// the same text the tf local `mp_sw_remove_lines` builds after the lib
const dispatch = (step) => `STEP="${step}"\nif [ "$STEP" = replay ]; then\n${rep}\nelif [ "$STEP" = replay-verify ]; then\n${ver}\nelse\n${removeEnv}\nfi`;
const code = (x) => x.split('\n').filter((l) => !/^\s*(#|--)/.test(l)).join('\n');

test('no new SSM document: the replay steps ride in the approved switch-remove-env document through the allow-listed `step` parameter; no IAM or permission resource', () => {
  assert.equal(existsSync(join(dir, 'marketplacesplit-b3-replay.tf')), false, 'the standalone .tf is gone');
  const names = [...tf.matchAll(/resource "aws_ssm_document" "([a-z0-9_]+)"/g)].map((m) => m[1]);
  assert.equal(names.length, 5, 'still the five switch documents, no sixth');
  assert.ok(names.every((n) => EXPECTED_ADD.includes(n) || EXPECTED_CHANGE.includes(n)), 'every document is one of the 36');
  assert.doesNotMatch(tf, /aws_iam_|aws_ssm_(parameter|association)|aws_ssm_document_permission/);
  assert.equal((tf.match(/allowedPattern = "\^\(remove-env\|replay\|replay-verify\)\$"/g) ?? []).length, 1, 'step is allow-listed');
  assert.match(tf, /step = \{ type = "String"[^\n]*default = "remove-env"/, 'the default step keeps the old behaviour');
  assert.match(tf, /file\("\$\{path\.module\}\/marketplacesplit-b3-replay\.sh"\)/);
  assert.match(tf, /file\("\$\{path\.module\}\/marketplacesplit-b3-replay-verify\.sh"\)/);
  assert.match(tf, /STEP=\\"\{\{step\}\}\\"\\nif \[ \\"\$STEP\\" = replay \]; then\\n\$\{local\.mp_rp_script\}\\nelif \[ \\"\$STEP\\" = replay-verify \]; then\\n\$\{local\.mp_rp_script_verify\}\\nelse\\n\$\{local\.mp_sw_script_remove_env\}\\nfi/);
  assert.match(tf, /mp_sw_remove_lines = "\$\{local\.mp_sw_lib\}/, 'the lib runs first, so the TEST-host refusal precedes every step');
});

test('B1 proof (same rule as Clinic PR 1053): the G-2 permission set stays at 36 names (includes b4-verify from PR 1056 and the 3 platform switch documents from PR 1115); the full targeted plan passes checkAgentRolesPlan strict and an extra document STOPs', () => {
  assert.equal(printTargets().length, 36);
  assert.equal(printTargets().some((t) => /b3[_-]replay/.test(t)), false);
  const rc = (n, a) => ({ address: `aws_ssm_document.${n}`, type: 'aws_ssm_document', change: { actions: [a], before: {}, after: {} } });
  const plan = JSON.stringify({ resource_changes: [...EXPECTED_ADD.map((n) => rc(n, 'create')), ...EXPECTED_CHANGE.map((n) => rc(n, 'update'))] });
  const ok = checkAgentRolesPlan(plan, { planSha256: 'c'.repeat(64) });
  assert.equal(ok.verdict, 'PASS'); assert.deepEqual(ok.counts, { add: 19, change: 17, destroy: 0, noop: 0, other: 0 });
  const extra = JSON.stringify({ resource_changes: [...JSON.parse(plan).resource_changes, rc('marketplace_split_b3_replay', 'create')] });
  assert.equal(checkAgentRolesPlan(extra, { planSha256: 'c'.repeat(64) }).verdict, 'STOP');
});

test('lib plus each script parse with bash -n; the only double brace is the mode parameter', () => {
  execFileSync('bash', ['-n'], { input: `${lib}\n${rep.replace('{{mode}}', 'dry')}` });
  execFileSync('bash', ['-n'], { input: `${lib}\n${ver}` });
  execFileSync('bash', ['-n'], { input: `${lib}\n${dispatch('replay-verify').replaceAll('{{mode}}', 'dry')}` });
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
  for (const s of [rep, ver]) {
    for (const l of code(s).split('\n')) {
      if (/\bpgq "/.test(l)) assert.match(l, /<\/dev\/null/, `pgq without stdin from /dev/null: ${l.slice(0, 90)}`);
      if (/\bwhile\b.*\bread\b/.test(l)) assert.match(l, /<&3/, `a read loop must read its list on fd 3: ${l.slice(0, 90)}`);
      if (/\$DK exec/.test(l) && !/psql[^\n]*< "\$ses"/.test(l)) assert.match(l, /<\/dev\/null/, `docker exec without stdin from /dev/null: ${l.slice(0, 90)}`);
    }
  }
  assert.match(code(rep), /done 3< "\$sql"/); assert.match(code(ver), /done 3<<< "\$stmts"/);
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
  copyShort: false, writeFail: false, fkStmts: 1, fkExpected: null, orphanAt: 1, lockAfterPrecheck: false, lockFree: true, disk: 50000000, wm: 'stable', badTableName: false,
};
function run(script, mode, o = {}, files = {}) {
  const c = { ...BASE, ...o };
  const root = mkdtempSync(join(tmpdir(), 'mpq834-'));
  const bin = join(root, 'bin'); mkdirSync(bin); for (const d of ['run', 'sw', 'tmp']) mkdirSync(join(root, d));
  const put = (n, body) => { writeFileSync(join(bin, n), `#!/bin/bash\n${body}\n`); chmodSync(join(bin, n), 0o755); };
  put('flock', c.lockAfterPrecheck ? `n=$(cat "${root}/flockn" 2>/dev/null || echo 0); echo $((n+1)) > "${root}/flockn"; [ "$n" = 0 ] && exit 0; exit 1` : c.lockFree ? 'exit 0' : 'exit 1'); put('sleep', 'exit 0'); put('date', DATE_SHIM);
  put('df', `printf 'Filesystem 1024-blocks Used Available Capacity Mounted on\\n/dev/x 100000000 1 ${c.disk} 1%% /\\n'`);
  const allTables = [...c.tables, ...c.noUpdated].sort();
  const cases = (m) => c.tables.map((t) => `${t}) echo $((${m[t] ?? 0}+B));;`).join(' ');
  const srcWin = c.srcWin ?? c.win;
  const copyCase = c.tables.map((t) => `${t}) for i in $(seq 1 $((${c.copyShort ? 0 : c.win[t] ?? 0}+B)));  do printf '%s\\t%s\\t%s\\n' "$i" ROWSECRET "2020-06-01 08:00:00"; done;;`).join(' ');
  const pkCase = c.tables.map((t) => `${t}) echo "${Object.hasOwn(c.pk, t) ? c.pk[t] : 'id'}";;`).join(' ');
  put('docker', `echo "$@" >> "${root}/docker.log"
if [ "$1" = inspect ]; then
  case "$*" in
    *State.Status*) case "${c.state}" in absent) echo "Error: No such object: x" >&2; exit 1;; unreadable) echo "Cannot connect to the Docker daemon" >&2; exit 1;; *) echo "${c.state}";; esac;;
    *StartedAt*) echo "${c.started}";; *FinishedAt*) echo "${c.finished}";; *) echo none;;
  esac; exit 0
fi
db=""; prev=""; hasc=0; for a in "$@"; do [ "$prev" = -d ] && db="$a"; [ "$a" = -c ] && hasc=1; prev="$a"; done
if [ "$hasc" = 1 ] || [ "$4" = pg_dump ]; then cat > /dev/null; fi   # real docker exec -i forwards the caller's stdin: a query inside a read loop would swallow the loop's list
B=0; [[ "\${@: -1}" == *'" >= '* ]] && B=1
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
  *orphan_probe_x${c.orphanAt}*) echo ${c.orphans};;
  *orphan_probe*) echo 0;;
  *"select count(*) from pg_constraint"*) echo ${c.fkExpected ?? c.fkStmts};;
  *pg_constraint*) for k in $(seq 1 ${c.fkStmts}); do echo "select count(*) from orphan_probe_x$k"; done;;
  *"count(*) from public."*"updatedAt"*) if [ "$db" = kiorly_marketplace ]; then case "$T" in ${cases(c.win)} esac; else case "$T" in ${cases(srcWin)} esac; fi;;
  *) echo 0;;
esac`);
  writeFileSync(join(root, 'kxlib.sh'), 'KX_ENV=test; KX_DB_MODE=host\n');
  const st = { 'snapshot.ok': `verified_utc=${SNAP}\nsource_schema_sha256=${SCHEMA_SHA}\n`, 'env.state': 'written_utc=2020-06-01 08:00:00\n', ...files };
  for (const [k, v] of Object.entries(st)) if (v !== null) writeFileSync(join(root, 'sw', k), v);
  const sh = script.replaceAll('{{mode}}', mode);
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
  assert.match(r.stdin, /_rp_s1\b/); assert.match(r.stdin, /_rp_s2\b/, 'EVERY table reaches the write session (a loop whose stdin is swallowed stages only the first)');
  assert.equal((r.stdin.match(/ROWSECRET/g) ?? []).length, 3, 'all 3 window rows of both tables are staged');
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

// ---------------- review fixes (reviewers 58/59 at 06598721) ----------------
test('stdin: the docker stub swallows stdin like the real `docker exec -i`; replay still stages ALL tables and keeps replay.state honest', () => {
  const r = R('apply', { tables: ['Booking', 'Review', 'Visit'], win: { Booking: 2, Review: 1, Visit: 4 } });
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /^b3_replay=APPLIED tables=3 rows=7$/m);
  for (const k of [1, 2, 3]) assert.match(r.stdin, new RegExp(`_rp_s${k}\\b`), `table ${k} staged`);
  assert.equal((r.stdin.match(/ROWSECRET/g) ?? []).length, 7);
  assert.match(r.replayState, /^tables_list=Booking,Review,Visit$/m);
});

test('stdin: verify checks EVERY foreign-key statement (2+ tables, 3 statements, the LAST one has the orphans): FAIL, never a false PASS', () => {
  const r = V({ fkStmts: 3, orphans: 2, orphanAt: 3 }, STATE_OK);
  assert.notEqual(r.status, 0, r.out);
  assert.match(r.out, /^check fk_orphans: FAIL \(orphan_rows=2\)/m);
  assert.equal(r.marker, '');
  const ok = V({ fkStmts: 3, orphans: 0 }, STATE_OK);
  assert.equal(ok.status, 0, ok.out);
  assert.match(ok.marker, /^verified_utc=/m);
});

test('verify fails closed when fewer foreign-key statements ran than the catalog lists (a dropped statement is never a PASS)', () => {
  const r = V({ fkStmts: 2, fkExpected: 3 }, STATE_OK);
  assert.notEqual(r.status, 0, r.out);
  assert.match(r.out, /^check fk_orphans: FAIL \(the foreign-key check could not be read\)/m);
  assert.equal(r.marker, '');
  const bad = V({ fkExpected: 'x' }, STATE_OK);
  assert.notEqual(bad.status, 0); assert.equal(bad.marker, '');
});

test('mutant take_lock (no-op): apply refuses with exit 75 when the host lock is taken AFTER the pre-check; no write session, no replay.state', () => {
  const r = R('apply', { lockAfterPrecheck: true });
  assert.equal(r.status, 75, r.out);
  assert.match(r.out, /refused: a deploy is running/);
  assert.equal(r.stdin, ''); assert.equal(r.replayState, '');
  assert.doesNotMatch(r.out, /b3_replay=APPLIED/);
  assert.ok(/\btake_lock\b/.test(code(rep)), 'apply takes the lock before staging');
});

test('mutant window ordering (`>` to `>=`): every window predicate is strictly later than the snapshot; a boundary row at the snapshot is never counted, copied or hashed', () => {
  for (const mode of ['dry', 'apply']) {
    const r = R(mode);
    assert.equal(r.status, 0, r.out);
    assert.match(r.out, /rows_to_replay=3|rows=3/, 'a >= mutant would count the boundary row (4 per table)');
    assert.doesNotMatch(r.log, /"updatedAt" >= /);
    assert.match(r.log, new RegExp(`"updatedAt" > '${SNAP}'`));
  }
  const v = V({}, STATE_OK);
  assert.doesNotMatch(v.log, /"updatedAt" >= /);
  assert.match(v.log, new RegExp(`"updatedAt" > '${SNAP}'`));
  assert.doesNotMatch(code(rep), /updatedAt\\?" >= /); assert.doesNotMatch(code(ver), /updatedAt\\?" >= /);
  assert.match(code(rep), /updatedAt\\?" > '\$snap'/); assert.match(code(ver), /updatedAt\\?" > '\$snap'/);
});

test('fold: the steps run through the exact dispatch the .tf builds; the default step is still remove-env; replay-verify ignores mode; unknown steps fall to remove-env only via the allow-list', () => {
  const D = (step, mode, o, f) => run(dispatch(step), mode, o, f);
  const a = D('replay', 'dry'); assert.equal(a.status, 0, a.out); assert.match(a.out, /^b3_replay=DRY_READY tables=2 rows_to_replay=3/m);
  const b = D('replay', 'apply'); assert.equal(b.status, 0, b.out); assert.match(b.out, /^b3_replay=APPLIED/m);
  const c = D('replay-verify', 'dry', {}, STATE_OK); assert.equal(c.status, 0, c.out); assert.match(c.out, /^b3_replay_verify=PASS/m); assert.match(c.marker, /^verified_utc=/m);
  const d = D('remove-env', 'dry'); assert.doesNotMatch(d.out, /b3_replay/); assert.match(d.out, /switch_remove_env=NOTHING_TO_DO|mode=dry/);
  assert.match(tf, /allowedPattern = "\^\(remove-env\|replay\|replay-verify\)\$"/);
});
