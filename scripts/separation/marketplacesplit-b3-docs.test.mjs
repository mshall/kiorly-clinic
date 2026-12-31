// AH-C2 Phase B window B3 (Marketplace): static guard for the inert switch documents (snapshot, freeze, write-env, remove-env, verify).
// Pure file reads plus `bash -n`: no AWS, no tofu, no database. Same style as marketplacesplit-b1-docs.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, readdirSync, mkdtempSync, mkdirSync, chmodSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = join(dirname(fileURLToPath(import.meta.url)), '../../infra/tofu/live/staging/frankfurt/agent-roles');
const rd = (n) => readFileSync(join(dir, n), 'utf8');
const tf = rd('marketplacesplit-switch.tf');
const S = Object.fromEntries(['lib', 'snapshot', 'freeze', 'write-env', 'remove-env', 'verify'].map((k) => [k, rd(`marketplacesplit-switch-${k}.sh`)]));
const code = (x) => x.split('\n').filter((l) => !/^\s*(#|--)/.test(l)).join('\n');
const all = [tf, ...Object.values(S)].join('\n');

test('five fixed T-11 documents under the marketplace-split switch prefix, no IAM or permission resource', () => {
  const names = [...tf.matchAll(/name\s+=\s+"(kiorly-test-marketplace-split-[a-z0-9-]+)"/g)].map((m) => m[1]).sort();
  assert.deepEqual(names, ['freeze', 'remove-env', 'snapshot', 'verify', 'write-env'].map((k) => `kiorly-test-marketplace-split-switch-${k}`));
  assert.equal((tf.match(/Purpose = "T-11"/g) ?? []).length, 5);
  assert.doesNotMatch(tf, /aws_iam_|aws_ssm_(parameter|association)|aws_ssm_document_permission/);
  for (const k of ['snapshot', 'freeze', 'write-env', 'remove-env', 'verify']) assert.match(tf, new RegExp(`file\\("\\$\\{path\\.module\\}/marketplacesplit-switch-${k}\\.sh"\\)`));
});

test('every script parses with bash -n (lib + script as SSM concatenates them, parameters filled)', () => {
  for (const k of ['snapshot', 'freeze', 'write-env', 'remove-env', 'verify']) {
    const body = `${S.lib}\n${S[k]}`.replace(/\{\{mode\}\}/g, 'dry');
    execFileSync('bash', ['-n'], { input: body });
  }
});

test('mode parameters are allow-listed and the only double braces are SSM parameters', () => {
  assert.match(tf, /allowedPattern = "\^\(dry\|apply\|verify\)\$"/);
  assert.equal((tf.match(/allowedPattern = "\^\(dry\|apply\)\$"/g) ?? []).length, 3);
  for (const [k, s] of Object.entries(S)) {
    const braces = [...code(s).matchAll(/\{\{[^}]*\}\}/g)].map((m) => m[0]);
    assert.ok(braces.every((b) => b === '{{mode}}'), `${k}: ${braces}`);
  }
  assert.doesNotMatch(tf, /parameters[^}]*\n[^}]*(command|database|name)\s*=\s*\{ type/i, 'no parameter selects a database, command or name');
});

test('fixed targets: one database, one container, port 4010, no DROP, no DELETE, no TRUNCATE anywhere', () => {
  assert.match(S.lib, /^DB=kiorly_marketplace$/m);
  assert.match(S.lib, /^MP=kx-test-platform-marketplace-1/m);
  assert.match(S.lib, /KX_MP_PORT:-4010/);
  assert.doesNotMatch(code(all), /\bDROP\s+(DATABASE|ROLE|SCHEMA|TABLE)\b|\bTRUNCATE\b|\bDELETE\s+FROM\b|docker (rm|kill|compose down)/i);
  assert.doesNotMatch(code(Object.values(S).join('\n')), /psql[^\n]*-c "(insert|update|alter|create)/i);
});

test('host guards: TEST host, host-mode database, deploy lock', () => {
  assert.match(S.lib, /\[ "\$KX_ENV" = "test" \]/);
  assert.match(S.lib, /\[ "\$KX_DB_MODE" = "host" \]/);
  for (const k of ['snapshot', 'freeze', 'write-env', 'remove-env']) { assert.match(S[k], /take_lock|exit 75/); assert.match(S[k], /lock_free/); }
});

test('freeze refuses without a fresh snapshot, proves the shared copy quiet, never stops the Pay owner', () => {
  assert.match(S.freeze, /RESTORE_MAX_AGE_S=14400/);
  assert.match(S.freeze, /snapshot\.ok/);
  assert.match(S.freeze, /shared_copy_quiet/);
  assert.match(S.freeze, /still active on the shared copy\)" 10;/);
  assert.doesNotMatch(code(S.freeze), /stop[^\n]*\$OWNER/);
  assert.match(S.freeze, /docker stop|"\$DK" stop -t 30 "\$MP"/);
  assert.ok(code(S.freeze).indexOf('take_lock') < code(S.freeze).indexOf('stop -t 30'), 'lock before the stop');
});

test('write-env: runtime role only, 0600, atomic, jobs off, Pay owner remote, no start, never prints the password', () => {
  const w = code(S['write-env']);
  assert.match(w, /kiorly_marketplace_runtime/);
  assert.doesNotMatch(w, /kiorly_marketplace_(owner|migrator|jobs)/);
  assert.match(w, /umask 077/);
  assert.match(w, /mv "\$ENVF\.new" "\$ENVF"/);
  assert.match(w, /JOBS_ENABLED=false/);
  assert.match(w, /PAY_OWNER_PORT_REMOTE=true/);
  assert.match(w, /\[ "\$mode" = 600 \]/);
  assert.doesNotMatch(w, /docker (start|run|compose)|"\$DK" (start|run|up)/);
  assert.doesNotMatch(w, /echo[^\n]*\$pwr|printf[^\n]*\$pwr[^\n]*>&?\s*2?\s*$/m);
  assert.match(w, /"\$pwr" "\$DB" "\$MPPORT" > "\$ENVF\.new"/, 'the password only goes into the 0600 file');
});

test('remove-env (rollback): refuses running container, mismatched dump hash and unreplayed writes; never touches a database', () => {
  const r = code(S['remove-env']);
  assert.match(r, /dump_hash/);
  assert.match(r, /replay_needed/);
  assert.match(r, /exit "\$code"|exit 8|8\)/);
  assert.match(r, /rm -f "\$ENVF" "\$SW\/write-env\.pass"/);
  // Q-228 (G8): never writes to a database; the only database access is one read-only data dump into a pipe, for the container-absent case
  // A11 (N7 M2): the one other database access is the READ-ONLY catalog select that guards the rollback target (old login NOLOGIN refuses); it writes nothing
  assert.equal((r.match(/pgq /g) ?? []).length, 1);
  assert.match(r, /pgq postgres "select rolcanlogin from pg_roles where rolname = '\$lg'"/);
  assert.doesNotMatch(r.replace(/pgq postgres "select rolcanlogin[^\n]*/, ''), /pgq|psql|pg_restore|DROP|TRUNCATE|DELETE|INSERT|UPDATE/);
  assert.equal((r.match(/pg_dump/g) ?? []).length, 1);
  assert.match(r, /pg_dump -U postgres -d "\$DB" --data-only --no-owner \| strip_restrict \| sha256sum/);
});

test('snapshot: dump, three hashes, verify mode, disk guard, shared database only read', () => {
  const s = code(S.snapshot);
  for (const x of ['dump_sha256', 'data_only_sha256', 'source_schema_sha256', 'snapshot_verify=MATCH', 'snapshot_verify=MISMATCH']) assert.match(s, new RegExp(x));
  assert.match(s, /pg_dump -U postgres -d "\$SRC" --schema-only/);
  assert.doesNotMatch(s, /pg_dump -U postgres -d "\$SRC"(?! --schema-only)/);
  assert.match(s, /exit 7/);
  assert.match(s, /umask 077/);
});

test('verify is read only', () => {
  const v = code(S.verify);
  assert.doesNotMatch(v, /\b(rm|mv|stop|start|st_put|take_lock|kx_secret_put|pg_dump)\b/);
});

test('no secret value, account id, principal or shell tracing; terraform interpolation not used in scripts', () => {
  assert.doesNotMatch(all, /\b\d{12}\b/);
  assert.doesNotMatch(all, /arn:aws/);
  assert.doesNotMatch(all, /(AKIA|ASIA)[A-Z0-9]{12,}/);
  assert.doesNotMatch(Object.values(S).join('\n'), /set -x/);
  const strip = (s) => s.replace(/\$\{(KX_[A-Z_]+):-[^}]*\}/g, '');
  for (const s of Object.values(S)) assert.doesNotMatch(strip(s), /\$\{[a-z_]+\.|\$\{path|\$\{local/);
});

test('pipefail is on for every switch script (a failed pg_dump or psql in a pipe never yields a hash or a PASS)', () => {
  assert.match(S.lib, /^set -euo pipefail$/m);
  assert.match(code(S.snapshot), /pg_dump[^\n]*\| sha256sum/);
});

// ---- Behavioural fail-closed tests (stubbed docker, date, flock and sleep on a temp PATH; no real database, container or clock wait) ----
const utcText = (d) => d.toISOString().slice(0, 19).replace('T', ' ');
// `date -u -d X +%s` is GNU-only; the shim parses with python and FAILS on text it cannot parse, everything else goes to the real date.
const DATE_SHIM = `if [ "$1" = -u ] && [ "$2" = -d ]; then python3 -c 'import sys,datetime,re
t=sys.argv[1].strip()
t=re.sub(r"\\.[0-9]+","",t).replace("Z","").replace("T"," ")
d=datetime.datetime.strptime(t,"%Y-%m-%d %H:%M:%S").replace(tzinfo=datetime.timezone.utc)
print(int(d.timestamp()))' "$3" 2>/dev/null || exit 1; exit 0; fi
exec /bin/date "$@"`;
function runSwitch(script, { dockerBody, state = {}, files = {}, envFile = false, body: scriptBody, shims = {}, roleAnswer = 't' }) {
  const root = mkdtempSync(join(tmpdir(), 'mpb3-'));
  const bin = join(root, 'bin'); mkdirSync(bin); mkdirSync(join(root, 'run')); mkdirSync(join(root, 'sw')); mkdirSync(join(root, 'tmp'));
  const put = (n, body) => { writeFileSync(join(bin, n), `#!/bin/bash\n${body}\n`); chmodSync(join(bin, n), 0o755); };
  put('flock', 'exit 0'); put('sleep', 'exit 0'); put('date', DATE_SHIM);
  for (const [n, b] of Object.entries(shims)) put(n, b);
  // A11 (N7 M2): remove-env asks the catalog whether the old login can log in (a read-only select); the stub answers that one query (default: the login is live)
  put('docker', `echo "$@" >> "${root}/docker.log"\nif [[ "$*" == *rolcanlogin* ]]; then echo "${roleAnswer}"; exit 0; fi\n${dockerBody}`);
  writeFileSync(join(root, 'kxlib.sh'), 'KX_ENV=test; KX_DB_MODE=host\n');
  for (const [n, v] of Object.entries(state)) writeFileSync(join(root, 'sw', n), v);
  for (const [n, v] of Object.entries(files)) writeFileSync(join(root, n), v);
  const envPath = join(root, 'marketplace-split.env');
  if (envFile) writeFileSync(envPath, 'DATABASE_URL=stub\n');
  const body = `${S.lib}\n${scriptBody ?? S[script]}`.replace(/\{\{mode\}\}/g, 'apply');
  writeFileSync(join(root, 'run.sh'), body);
  const r = spawnSync('bash', [join(root, 'run.sh')], { encoding: 'utf8', env: { PATH: `${bin}:${process.env.PATH}`, TMPDIR: join(root, 'tmp'), KX_LIB: join(root, 'kxlib.sh'), KX_DOCKER: join(bin, 'docker'), KX_LOCK: join(root, 'lock'), KX_RUN: join(root, 'run'), KX_MARKETPLACE_ENV_FILE: envPath, KX_MARKETPLACE_SWITCH_STATE: join(root, 'sw') } });
  const res = { status: r.status, out: `${r.stdout}${r.stderr}`, log: existsSync(join(root, 'docker.log')) ? readFileSync(join(root, 'docker.log'), 'utf8') : '', envExists: existsSync(envPath), freezeState: existsSync(join(root, 'sw', 'freeze.state')), runLeft: readdirSync(join(root, 'run')), tmpLeft: readdirSync(join(root, 'tmp')) };
  rmSync(root, { recursive: true, force: true });
  return res;
}
// docker stub for freeze: inspect reports `running` until `docker stop` flips a flag file; psql -c queries are answered by pattern.
const freezeDocker = (maxBody, inspectBody = '[ -e "$F" ] && echo exited || echo running') => `F="$(dirname "$0")/stopped"
if [ "$1" = inspect ]; then ${inspectBody}; exit 0; fi
if [ "$1" = stop ]; then : > "$F"; exit 0; fi
q="\${@: -1}"
case "$q" in
  *"select table_name from information_schema.columns"*) echo orders; echo items;;
  *"count(*) from information_schema.columns"*) echo 1;;
  *"max("*) ${maxBody};;
  *clock_timestamp*) echo "2026-12-28 10:00:00.000";;
  *) echo 0;;
esac`;
const freshSnapshot = () => ({ 'snapshot.ok': `verified_utc=${utcText(new Date(Date.now() - 60000))}\n` });

test('freeze fails closed: every watermark query failing refuses, never stops the container, never writes freeze.state or switch_freeze=PASS', () => {
  const r = runSwitch('freeze', { dockerBody: freezeDocker('echo "psql: connection refused" >&2; exit 1'), state: freshSnapshot() });
  assert.notEqual(r.status, 0, r.out);
  assert.match(r.out, /check shared_copy_quiet: REFUSED/);
  assert.match(r.out, /switch_freeze=REFUSED/);
  assert.doesNotMatch(r.out, /switch_freeze=PASS/);
  assert.doesNotMatch(r.log, /^stop /m);
  assert.equal(r.freezeState, false);
});
test('freeze fails closed: an unparseable watermark value refuses', () => {
  const r = runSwitch('freeze', { dockerBody: freezeDocker('echo garbage'), state: freshSnapshot() });
  assert.notEqual(r.status, 0, r.out);
  assert.doesNotMatch(r.out, /switch_freeze=PASS/);
  assert.doesNotMatch(r.log, /^stop /m);
});
test('freeze control: with healthy watermark reads it stops the container and records PASS (proves the negative tests are not vacuous)', () => {
  const r = runSwitch('freeze', { dockerBody: freezeDocker('echo "2026-12-28 09:00:00.000"'), state: freshSnapshot() });
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /switch_freeze=PASS/);
  assert.match(r.log, /^stop /m);
  assert.equal(r.freezeState, true);
});

const removeSetup = (status, started, finished, extra = {}) => {
  const dump = 'dump-bytes';
  const sha = createHash('sha256').update(dump).digest('hex');
  return {
    files: { 'dump.sql': dump },
    state: { 'env.state': 'written_utc=2026-12-28 08:00:00\n', ...extra },
    dockerBody: `if [ "$1" = inspect ]; then case "$*" in *State.Status*) echo "${status}";; *StartedAt*) echo "${started}";; *FinishedAt*) echo "${finished}";; esac; exit 0; fi\nexit 0`,
    sha,
  };
};
function runRemove(status, started, finished, extra) {
  const c = removeSetup(status, started, finished, extra);
  // the snapshot marker names the dump file inside the temp root: write it with a placeholder the runner cannot know, so point it at an absolute temp file instead
  const root = mkdtempSync(join(tmpdir(), 'mpb3d-'));
  const dumpPath = join(root, 'dump.sql'); writeFileSync(dumpPath, 'dump-bytes');
  const r = runSwitch('remove-env', { dockerBody: c.dockerBody, envFile: true, state: { ...c.state, 'snapshot.ok': `file=${dumpPath}\ndump_sha256=${c.sha}\nverified_utc=2026-12-28 07:00:00\n` } });
  rmSync(root, { recursive: true, force: true });
  return r;
}
test('remove-env fails closed: an unreadable container start time refuses (exit 11) and leaves the env file in place', () => {
  const r = runRemove('exited', 'NOT-A-DATE', 'NOT-A-DATE');
  assert.equal(r.status, 11, r.out);
  assert.match(r.out, /check replay_needed: REFUSED/);
  assert.doesNotMatch(r.out, /switch_remove_env=APPLIED/);
  assert.equal(r.envExists, true);
});
test('remove-env fails closed: empty inspect output (inspect failed) refuses and leaves the env file', () => {
  const r = runRemove('exited', '', '');
  assert.equal(r.status, 11, r.out);
  assert.equal(r.envExists, true);
});
test('remove-env fails closed: a missing container (state unknown) refuses and leaves the env file', () => {
  const r = runRemove('', '', '');
  assert.equal(r.status, 11, r.out);
  assert.match(r.out, /unknown or missing/);
  assert.equal(r.envExists, true);
});
test('remove-env fails closed: a container that ran after the file was written without a verified replay refuses', () => {
  const r = runRemove('exited', '2026-12-28T09:00:00.000000000Z', '2026-12-28T09:30:00.000000000Z');
  assert.equal(r.status, 11, r.out);
  assert.equal(r.envExists, true);
});
test('remove-env control: a container stopped before the file was written is removed (proves the negative tests are not vacuous)', () => {
  const r = runRemove('exited', '2026-12-28T06:00:00.000000000Z', '2026-12-28T07:30:00.000000000Z');
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /switch_remove_env=APPLIED/);
  assert.equal(r.envExists, false);
});
test('remove-env control: a created-never-started container is removed', () => {
  const r = runRemove('created', '0001-01-01T00:00:00Z', '0001-01-01T00:00:00Z');
  assert.equal(r.status, 0, r.out);
  assert.equal(r.envExists, false);
});

test('freeze fails closed: a failing docker inspect with healthy watermark reads refuses (exit 12), no stop, no freeze.state, no switch_freeze=PASS', () => {
  const r = runSwitch('freeze', { dockerBody: freezeDocker('echo "2026-12-28 09:00:00.000"', 'echo "Cannot connect to the Docker daemon" >&2; exit 1'), state: freshSnapshot() });
  assert.equal(r.status, 12, r.out);
  assert.match(r.out, /check container_status: REFUSED/);
  assert.doesNotMatch(r.out, /switch_freeze=PASS/);
  assert.doesNotMatch(r.log, /^stop /m);
  assert.equal(r.freezeState, false);
});
test('freeze fails closed: inspect succeeding with empty output refuses (exit 12)', () => {
  const r = runSwitch('freeze', { dockerBody: freezeDocker('echo "2026-12-28 09:00:00.000"', 'echo ""'), state: freshSnapshot() });
  assert.equal(r.status, 12, r.out);
  assert.equal(r.freezeState, false);
});
test('freeze control: an explicit "No such object" from inspect is a genuinely absent container and the freeze records PASS without a stop', () => {
  const r = runSwitch('freeze', { dockerBody: freezeDocker('echo "2026-12-28 09:00:00.000"', 'echo "Error: No such object: kx-test-platform-marketplace-1" >&2; exit 1'), state: freshSnapshot() });
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /switch_freeze=PASS/);
  assert.doesNotMatch(r.log, /^stop /m);
});
for (const [label, msg] of [['older docker "Error: No such object"', 'Error: No such object: kx-test-platform-marketplace-1'], ['newer docker lowercase "error: no such object"', 'error: no such object: kx-test-platform-marketplace-1'], ['uppercase "ERROR: NO SUCH CONTAINER"', 'ERROR: NO SUCH CONTAINER: kx-test-platform-marketplace-1']]) {
  test(`freeze: ${label} is absent (case-insensitive), PASS without a stop`, () => {
    const r = runSwitch('freeze', { dockerBody: freezeDocker('echo "2026-12-28 09:00:00.000"', `echo "${msg}" >&2; exit 1`), state: freshSnapshot() });
    assert.equal(r.status, 0, r.out);
    assert.match(r.out, /switch_freeze=PASS/);
    assert.doesNotMatch(r.log, /^stop /m);
  });
}
test('freeze: a genuinely unreadable lowercase error (permission denied) stays unreadable and refuses with exit 12', () => {
  const r = runSwitch('freeze', { dockerBody: freezeDocker('echo "2026-12-28 09:00:00.000"', 'echo "error: permission denied while trying to connect to the docker daemon socket" >&2; exit 1'), state: freshSnapshot() });
  assert.equal(r.status, 12, r.out);
  assert.match(r.out, /check container_status: REFUSED/);
  assert.doesNotMatch(r.out, /switch_freeze=PASS/);
  assert.equal(r.freezeState, false);
});
test('remove-env fails closed: a failing docker inspect (daemon error) refuses and leaves the env file', () => {
  const dumpRoot = mkdtempSync(join(tmpdir(), 'mpb3e-')); const dumpPath = join(dumpRoot, 'dump.sql'); writeFileSync(dumpPath, 'dump-bytes');
  const sha = createHash('sha256').update('dump-bytes').digest('hex');
  const r = runSwitch('remove-env', { envFile: true, dockerBody: 'if [ "$1" = inspect ]; then echo "Cannot connect to the Docker daemon" >&2; exit 1; fi\nexit 0', state: { 'env.state': 'written_utc=2026-12-28 08:00:00\n', 'snapshot.ok': `file=${dumpPath}\ndump_sha256=${sha}\nverified_utc=2026-12-28 07:00:00\n` } });
  rmSync(dumpRoot, { recursive: true, force: true });
  assert.notEqual(r.status, 0, r.out);
  assert.doesNotMatch(r.out, /switch_remove_env=APPLIED/);
  assert.equal(r.envExists, true);
});

// ---- Q-029: one run directory for temp files (same pattern as marketplacesplit-b2-lib.sh) ----
test('one run dir: the library makes it in the parent shell, mkt and mkd only write inside it, no document keeps its own list or EXIT trap', () => {
  assert.match(S.lib, /^WORK="\$\(mktemp -d "\$RUNDIR\/kx-b3\.XXXXXX"\)"; chmod 700 "\$WORK"$/m);
  assert.match(S.lib, /^trap cleanup EXIT$/m);
  assert.match(S.lib, /^mkt\(\) \{ local f; f="\$\(mktemp "\$WORK\/f\.XXXXXX"\)"/m);
  assert.match(S.lib, /^mkd\(\) \{ local f; f="\$\(mktemp -d "\$WORK\/d\.XXXXXX"\)"/m);
  for (const [k, s] of Object.entries(S)) {
    assert.ok(!/\bTMPS\b/.test(s), `${k}: no temp list (a command substitution would lose it)`);
    if (k !== 'lib') { assert.ok(!/\bmktemp\b/.test(code(s)), `${k}: temp paths come from mkt or mkd`); assert.ok(!/\btrap\b/.test(code(s)), `${k}: the library trap is the only one`); }
  }
});
test('one run dir: a temp file made by mkt inside a command substitution is removed on success and on a refusal, nothing is left in the run dir or TMPDIR', () => {
  const ok = runSwitch('lib', { dockerBody: 'exit 0', body: 'f="$(mkt)"; printf x > "$f"; [ -s "$f" ] && echo made=yes' });
  assert.equal(ok.status, 0, ok.out);
  assert.match(ok.out, /made=yes/);
  assert.deepEqual(ok.runLeft, [], 'success: the run dir and every temp file are removed');
  assert.deepEqual(ok.tmpLeft, []);
  const bad = runSwitch('lib', { dockerBody: 'exit 0', body: 'f="$(mkt)"; printf x > "$f"; echo "refused: simulated guard"; exit 7' });
  assert.equal(bad.status, 7, `${bad.out} (the exit code is unchanged by the cleanup)`);
  assert.deepEqual(bad.runLeft, [], 'refusal: the run dir and every temp file are removed');
  assert.deepEqual(bad.tmpLeft, []);
});
test('one run dir: the freeze document leaves no run dir or temp file on PASS and on REFUSED', () => {
  const pass = runSwitch('freeze', { dockerBody: freezeDocker('echo "2026-12-28 09:00:00.000"'), state: freshSnapshot() });
  assert.equal(pass.status, 0, pass.out);
  assert.deepEqual(pass.runLeft, []); assert.deepEqual(pass.tmpLeft, []);
  const refused = runSwitch('freeze', { dockerBody: freezeDocker('echo "psql: connection refused" >&2; exit 1'), state: freshSnapshot() });
  assert.notEqual(refused.status, 0, refused.out);
  assert.deepEqual(refused.runLeft, []); assert.deepEqual(refused.tmpLeft, []);
});

// ---- Q-228: defects found by the Q-147 scratch dry-run (G5 df, G6 restrict token, G8 absent container) ----
// GNU df (coreutils 9) rejects -P together with --output; this shim behaves like it, and like GNU stat for `stat -c %s FILE`.
const GNU_DF = `case " $* " in *" --output"*) case " $* " in *" -P "*|*" -Pk "*) echo "df: options -P and --output are mutually exclusive" >&2; exit 1;; esac;; esac\nprintf 'Filesystem 1024-blocks Used Available Capacity Mounted\\n/dev/x 999999999 1 999999990 1%% /\\n'`;
const GNU_STAT = `if [ "$1" = -c ] && [ "$2" = %s ]; then wc -c < "$3" | tr -d ' '; exit 0; fi\nexec /usr/bin/stat "$@"`;
// pg_dump stub: a random \restrict token on the first and last line, as pg_dump 16.x plain output has, the same data in between
const dumpDocker = `if [[ "$*" == *pg_dump* ]]; then t="$RANDOM$RANDOM$RANDOM"; printf '\\\\restrict %s\\nCOPY t FROM stdin;\\n1\\n\\\\.\\n\\\\unrestrict %s\\n' "$t" "$t"; exit 0; fi\n[ "$1" = inspect ] && { echo "Error: No such object: kx" >&2; exit 1; }\necho 1`;
const CLEAN_DUMP_SHA = createHash('sha256').update('COPY t FROM stdin;\n1\n\\.\n').digest('hex');

test('G5 snapshot: no `df -P --output` pair (GNU df refuses it); dry and verify run against a GNU-like df', () => {
  assert.doesNotMatch(code(S.snapshot), /df [^\n]*--output/);
  const r = runSwitch('snapshot', { dockerBody: dumpDocker, shims: { df: GNU_DF, stat: GNU_STAT }, body: S.snapshot.replace('{{mode}}', 'dry') });
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /switch_snapshot=DRY_READY/);
  assert.doesNotMatch(r.out, /mutually exclusive|syntax error/);
});
test('G5 snapshot: an unreadable df answer is a refusal (exit 8), not an arithmetic error', () => {
  const r = runSwitch('snapshot', { dockerBody: dumpDocker, shims: { df: 'echo garbage' }, body: S.snapshot.replace('{{mode}}', 'dry') });
  assert.equal(r.status, 8, r.out);
  assert.match(r.out, /free disk could not be read/);
});
test('G6 snapshot: the data-only and schema hashes ignore the random pg_dump restrict token (two runs, equal hashes, equal to the hash of the clean content)', () => {
  const hashes = [0, 1].map(() => {
    const r = runSwitch('snapshot', { dockerBody: dumpDocker, shims: { df: GNU_DF, stat: GNU_STAT }, body: S.snapshot.replace('{{mode}}', 'apply') });
    assert.equal(r.status, 0, r.out);
    assert.match(r.out, /switch_snapshot=APPLIED/);
    return r.out.match(/data_only_sha256=([0-9a-f]{64}) source_schema_sha256=([0-9a-f]{64})/).slice(1);
  });
  assert.deepEqual(hashes[0], hashes[1]);
  assert.deepEqual(hashes[0], [CLEAN_DUMP_SHA, CLEAN_DUMP_SHA]);
});
test('G6 library: strip_restrict removes exactly the restrict and unrestrict lines and nothing else', () => {
  const r = runSwitch('lib', { dockerBody: 'exit 0', body: `printf '%s\\n' '\\restrict abc' 'COPY \\restrict_x' 'restrictive row' '\\unrestrict abc' '\\.' | strip_restrict` });
  assert.equal(r.status, 0, r.out);
  assert.equal(r.out.trim(), 'COPY \\restrict_x\nrestrictive row\n\\.');
});

const absentRemove = (stateExtra, dockerBody = dumpDocker) => {
  const root = mkdtempSync(join(tmpdir(), 'mpb3a-')); const dumpPath = join(root, 'dump.sql'); writeFileSync(dumpPath, 'dump-bytes');
  const sha = createHash('sha256').update('dump-bytes').digest('hex');
  const r = runSwitch('remove-env', { envFile: true, dockerBody, state: { 'env.state': 'written_utc=2026-12-28 08:00:00\n', 'snapshot.ok': `file=${dumpPath}\ndump_sha256=${sha}\nverified_utc=2026-12-28 07:00:00\n${stateExtra}` } });
  rmSync(root, { recursive: true, force: true });
  return r;
};
test('G8 remove-env: an absent container is removed when the data of kiorly_marketplace still equals the pre-switch hash (nothing written, nothing to replay)', () => {
  const r = absentRemove(`data_only_sha256=${CLEAN_DUMP_SHA}\n`);
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /check replay_needed: PASS \(the container is absent and the data/);
  assert.match(r.out, /switch_remove_env=APPLIED/);
  assert.equal(r.envExists, false);
});
test('G8 remove-env: an absent container with changed data, no recorded hash or an unreadable dump still refuses (exit 11) and keeps the env file', () => {
  for (const [label, extra, docker] of [['changed data', `data_only_sha256=${'0'.repeat(64)}\n`, dumpDocker], ['no recorded hash', '', dumpDocker], ['unreadable dump', `data_only_sha256=${CLEAN_DUMP_SHA}\n`, `if [[ "$*" == *pg_dump* ]]; then echo "pg_dump: error" >&2; exit 1; fi\n[ "$1" = inspect ] && { echo "Error: No such object: kx" >&2; exit 1; }\nexit 0`]]) {
    const r = absentRemove(extra, docker);
    assert.equal(r.status, 11, `${label}: ${r.out}`);
    assert.match(r.out, /check replay_needed: REFUSED/);
    assert.doesNotMatch(r.out, /switch_remove_env=APPLIED/);
    assert.equal(r.envExists, true, label);
  }
});
test('G8 remove-env: an unreadable container state (not "no such object") is still a refusal even when the data hash matches', () => {
  const r = absentRemove(`data_only_sha256=${CLEAN_DUMP_SHA}\n`, `if [ "$1" = inspect ]; then echo "Cannot connect to the Docker daemon" >&2; exit 1; fi\nif [[ "$*" == *pg_dump* ]]; then echo data; fi\nexit 0`);
  assert.notEqual(r.status, 0, r.out);
  assert.equal(r.envExists, true);
});

// Q-228 round 2: the restrict-token behaviour executed on a real pg_dump. Opt-in like the B1 and B2 tests: KX_TEST_PG_CONTAINER=<private scratch PostgreSQL container, psql as user postgres>.
const pgC = process.env.KX_TEST_PG_CONTAINER;
test('G6 on a real pg_dump: raw plain dumps differ between runs (random restrict token) and the stripped hashes are equal', { skip: !pgC && 'set KX_TEST_PG_CONTAINER to a private scratch PostgreSQL container' }, () => {
  const real = spawnSync('bash', ['-c', 'command -v docker'], { encoding: 'utf8' }).stdout.trim();
  const dump = `"${real}" exec -i ${pgC} pg_dump -U postgres -d postgres --schema-only --no-owner`;
  const r = runSwitch('lib', { dockerBody: 'exit 0', body: `a="$(${dump} | sha256sum)"; b="$(${dump} | sha256sum)"; c="$(${dump} | strip_restrict | sha256sum)"; d="$(${dump} | strip_restrict | sha256sum)"; echo "raw_equal=$([ "$a" = "$b" ] && echo yes || echo no) stripped_equal=$([ "$c" = "$d" ] && echo yes || echo no)"` });
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /stripped_equal=yes/);
  assert.match(r.out, /raw_equal=no/, 'if this ever says yes the server stopped adding the token and the strip is harmless but unproven here');
});
