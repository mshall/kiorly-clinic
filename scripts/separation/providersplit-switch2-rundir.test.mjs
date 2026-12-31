// Q-029: ONE run directory for the temp files of every document that runs behind providersplit-switch2-lib.sh (switch, ops, P5, P5a), same pattern as marketplacesplit-b2-lib.sh.
// The old library appended each temp path to a TMPS list inside `$(mkt)`, a subshell, so the exit trap never saw it and the file (env files holding the flag credentials or the Pay pair secret) stayed in /run.
// Behavioural tests run the REAL document text (library + script, parameters and placeholders filled like SSM and tofu do) under bash with stub docker, flock, date and df on a temp PATH,
// a private KX_RUN and a private TMPDIR, and assert that nothing is left in either afterwards. No AWS, no tofu, no database, no container.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, readdirSync, mkdtempSync, mkdirSync, chmodSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = join(dirname(fileURLToPath(import.meta.url)), '../../infra/tofu/live/staging/frankfurt/agent-roles');
const rd = (n) => readFileSync(join(dir, n), 'utf8');
const lib = rd('providersplit-switch2-lib.sh');
const DOCS = ['providersplit-switch2-freeze.sh', 'providersplit-switch2-write-env.sh', 'providersplit-switch2-remove-env.sh', 'providersplit-switch2-verify.sh', 'providersplit-switch2-preflight.sh',
  'providersplit-ops-parity.sh', 'providersplit-ops-restart.sh', 'providersplit-ops-logs-outbox.sh', 'providersplit-p5a.sh', 'providersplit-p5-run.sh', 'providersplit-p5-mpenv.sh'];
const S = Object.fromEntries(DOCS.map((n) => [n, rd(n)]));
const code = (x) => x.split('\n').filter((l) => !/^\s*#/.test(l)).join('\n');
const sha = (t) => createHash('sha256').update(t).digest('hex');
const b64 = (t) => Buffer.from(t).toString('base64');

test('every document prepended with the switch2 library is one of the listed ones (a new consumer must be added here)', () => {
  const users = readdirSync(dir).filter((f) => f.endsWith('.tf')).flatMap((f) => [...rd(f).matchAll(/\$\{local\.sw2_lib\}\\n\$\{(?:local\.([a-z0-9_]+)|file\("\$\{path\.module\}\/([a-z0-9-]+\.sh)"\))\}/g)].map((m) => `${f}:${m[1] ?? m[2]}`));
  assert.equal(users.length, 11, users.join(' '));
});

test('one run dir: the library makes it in the parent shell, mkt and mkd only write inside it, no document keeps its own list or EXIT trap', () => {
  assert.match(lib, /^WORK="\$\(mktemp -d "\$RUNDIR\/kx-w554\.XXXXXX"\)"; chmod 700 "\$WORK"$/m);
  assert.match(lib, /^trap cleanup EXIT$/m);
  assert.match(lib, /^mkt\(\) \{ local f; f="\$\(mktemp "\$WORK\/f\.XXXXXX"\)"/m);
  assert.match(lib, /^mkd\(\) \{ local f; f="\$\(mktemp -d "\$WORK\/d\.XXXXXX"\)"/m);
  assert.doesNotMatch(lib, /\bTMPS\b/);
  for (const [k, s] of Object.entries(S)) {
    assert.ok(!/\bTMPS\b/.test(s), `${k}: no temp list (a command substitution would lose it)`);
    assert.ok(!/\bmktemp\b/.test(code(s)), `${k}: temp paths come from mkt or mkd`);
    assert.ok(!/\btrap\b/.test(code(s)), `${k}: the library trap is the only one (a second trap would replace it and leak the run dir)`);
    assert.ok(!/^\s*WORK=/m.test(code(s)), `${k}: never reassigns the library run dir`);
  }
  assert.match(S['providersplit-p5-run.sh'], /^on_exit\(\) \{ cleanup_run; return 0; \}/m, 'p5-run hands its undo steps to the library hook');
});

const DATE_SHIM = `if [ "$1" = -u ] && [ "$2" = -d ]; then python3 -c 'import sys,datetime,re
t=sys.argv[1].strip()
t=re.sub(r"\\.[0-9]+","",t).replace("Z","").replace("T"," ")
d=datetime.datetime.strptime(t,"%Y-%m-%d %H:%M:%S").replace(tzinfo=datetime.timezone.utc)
print(int(d.timestamp()))' "$3" 2>/dev/null || exit 1; exit 0; fi
exec /bin/date "$@"`;
const utcText = (d) => d.toISOString().slice(0, 19).replace('T', ' ');

function run(script, { params = {}, placeholders = {}, docker = 'exit 0', state = {}, envFile = false, body } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'q029-'));
  for (const d of ['bin', 'run', 'tmp', 'sw']) mkdirSync(join(root, d));
  const bin = join(root, 'bin');
  const put = (n, b) => { writeFileSync(join(bin, n), `#!/bin/bash\n${b}\n`); chmodSync(join(bin, n), 0o755); };
  put('flock', 'exit 0'); put('date', DATE_SHIM);
  put('df', 'printf "Filesystem 1024-blocks Used Available Capacity Mounted\\n/dev/stub 99999999 1 99999998 1%% /\\n"');
  put('docker', `args="$*"\necho "$args" >> "${root}/docker.log"\n${docker}`);
  writeFileSync(join(root, 'kxlib.sh'), `KX_ENV=test; KX_DB_MODE=host; KX_REGISTRY_URL=registry.invalid
kx_secret_get() { case "$1" in postgres) printf '%s' '{"kiorly_provider_runtime_password":"x","kiorly_provider_migrator_password":"y","kiorly_platform_runtime_password":"z","kiorly_platform_migrator_password":"m"}';; *) printf '%s' '{"KIORLY_FLAGS_SECRET":"s","KIORLY_FLAGS_PRODUCT_KEY":"k"}';; esac; }
kx_registry_login() { :; }
`);
  writeFileSync(join(root, 'platform.env'), `SEPARATION_PORT_SECRET=${'p'.repeat(40)}\n`);
  for (const [f, v] of Object.entries(state)) writeFileSync(join(root, 'sw', f), v);
  const envPath = join(root, 'provider-database.env');
  if (envFile) writeFileSync(envPath, 'DATABASE_URL=stub\n');
  let t = `${lib}\n${body ?? S[script]}`;
  for (const [k, v] of Object.entries(params)) t = t.split(`{{${k}}}`).join(v);
  for (const [k, v] of Object.entries(placeholders)) t = t.split(`@@${k}@@`).join(v);
  writeFileSync(join(root, 'run.sh'), t);
  const r = spawnSync('bash', [join(root, 'run.sh')], { encoding: 'utf8', input: '', env: { PATH: `${bin}:${process.env.PATH}`, TMPDIR: join(root, 'tmp'), KX_LIB: join(root, 'kxlib.sh'), KX_DOCKER: join(bin, 'docker'),
    KX_PG_CONTAINER: 'kx-test-postgres-1', KX_PROVIDER_ENV_FILE: envPath, KX_PLATFORM_ENV: join(root, 'platform.env'), KX_SWITCH_STATE: join(root, 'sw'), KX_LOCK: join(root, 'lock'), KX_RUN: join(root, 'run') } });
  const res = { status: r.status, out: `${r.stdout}${r.stderr}`, log: existsSync(join(root, 'docker.log')) ? readFileSync(join(root, 'docker.log'), 'utf8') : '', runLeft: readdirSync(join(root, 'run')), tmpLeft: readdirSync(join(root, 'tmp')) };
  rmSync(root, { recursive: true, force: true });
  return res;
}
const clean = (r, what) => { assert.deepEqual(r.runLeft, [], `${what}: the run dir and every temp file are removed`); assert.deepEqual(r.tmpLeft, [], `${what}: nothing in TMPDIR`); };

test('one run dir: a temp file made by mkt inside a command substitution is removed on success and on a refusal; the exit code is unchanged', () => {
  const ok = run(null, { body: 'f="$(mkt)"; printf x > "$f"; [ -s "$f" ] && echo made=yes' });
  assert.equal(ok.status, 0, ok.out); assert.match(ok.out, /made=yes/); clean(ok, 'success');
  const bad = run(null, { body: 'f="$(mkt)"; printf x > "$f"; echo "refused: simulated guard"; exit 7' });
  assert.equal(bad.status, 7, bad.out); clean(bad, 'refusal');
});
test('one run dir: a document on_exit hook runs before the run dir is removed and never changes the exit code', () => {
  const r = run(null, { body: 'on_exit() { [ -d "$WORK" ] && echo hook_saw_run_dir=yes; return 0; }; f="$(mkt)"; exit 5' });
  assert.equal(r.status, 5, r.out); assert.match(r.out, /hook_saw_run_dir=yes/); clean(r, 'hook');
});
test('one run dir: a failing on_exit hook turns a success into exit 9 and keeps a failure code; the run dir is still removed', () => {
  const ok = run(null, { body: 'on_exit() { return 1; }; f="$(mkt)"; exit 0' });
  assert.equal(ok.status, 9, ok.out); assert.match(ok.out, /cleanup_failed=yes/); clean(ok, 'failed hook on success');
  const bad = run(null, { body: 'on_exit() { return 1; }; f="$(mkt)"; exit 5' });
  assert.equal(bad.status, 5, bad.out); clean(bad, 'failed hook on failure');
  const noErrexit = run(null, { body: 'set +e; on_exit() { return 1; }; f="$(mkt)"; exit 0' });
  assert.equal(noErrexit.status, 9, `a document under set +e still gets exit 9: ${noErrexit.out}`); clean(noErrexit, 'failed hook under set +e');
});

// write-env and preflight: the helper file, the flag probe env file and the Pay pair env file are all made by mkt inside `$(...)`
const HELPER = '#!/bin/bash\necho "DATABASE_URL KIORLY_FLAGS_SECRET KIORLY_FLAGS_PRODUCT_KEY"\n';
const switchDocker = `case "$1" in
  inspect) case "$args" in *State.Status*) echo exited;; *.Image*) echo sha256:stubimage;; esac; exit 0;;
  network) printf 'NETWORK ID   NAME              DRIVER   SCOPE\\nabc123       kx-test_default   bridge   local\\n'; exit 0;;
  run) cat >/dev/null; case "$args" in *input-type=commonjs*) echo "consumer_meta cacheState=FRESH"; echo "refresh_ms=5 cacheState=FRESH";; *) echo "served=yes ops=8 answering=8";; esac; exit 0;;
  exec) case "$args" in *"select 1"*) echo 1;; esac; exit 0;;
  image) echo "REPOSITORY TAG IMAGE ID"; exit 0;;
esac
exit 0`;
const switchState = () => ({ 'freeze.state': 'freeze_utc=2026-12-28 09:00:00.000\ncontext=switch\n', 'delta-final.pass': `gate=PASS\nasof_utc=2026-12-28 09:30:00.000\nwritten_utc=${utcText(new Date(Date.now() - 60000))}\n` });
const helperPh = { HELPER_B64: b64(HELPER), HELPER_SHA: sha(HELPER) };

test('write-env: dry (both probes run, DRY_READY) and a refused apply (file exists, exit 7) leave no run dir, helper or probe env file', () => {
  const ok = run('providersplit-switch2-write-env.sh', { params: { mode: 'dry', payOwner: 'remote' }, placeholders: helperPh, docker: switchDocker, state: switchState() });
  assert.equal(ok.status, 0, ok.out);
  assert.match(ok.out, /check flag_snapshot: PASS/); assert.match(ok.out, /check pay_owner_port: PASS/);
  assert.match(ok.out, /switch_write_env=DRY_READY/);
  assert.equal((ok.log.match(/--env-file /g) ?? []).length, 2, 'both probes ran with an env file');
  clean(ok, 'dry');
  const bad = run('providersplit-switch2-write-env.sh', { params: { mode: 'apply', payOwner: 'remote' }, placeholders: helperPh, docker: switchDocker, state: switchState(), envFile: true });
  assert.equal(bad.status, 7, bad.out);
  assert.match(bad.out, /switch_write_env=REFUSED/);
  assert.equal((bad.log.match(/--env-file /g) ?? []).length, 2);
  clean(bad, 'refused apply');
});

test('preflight: the report (helper, rolecheck, delta, both probes) leaves no run dir or temp file', () => {
  const r = run('providersplit-switch2-preflight.sh', { params: { tag: 'abcdef12-provider-migrate' }, docker: switchDocker,
    placeholders: { ...helperPh, ROLECHECK: 'echo "SUMMARY failures=0 grants_checked=5 "', DELTA_DRY: `echo script_hashes=match; echo copy_exit=0; echo '{"status":"PLANNED"}'` } });
  assert.equal(r.status, 0, r.out);
  for (const row of ['helper_hash', 'rolecheck_all', 'delta_dry', 'flag_snapshot_fresh', 'pay_owner_port_served']) assert.match(r.out, new RegExp(`^${row}\\s+PASS`, 'm'), row);
  assert.match(r.out, /^switch_preflight=/m);
  clean(r, 'preflight');
});

// ops: logs-outbox and parity used their own parent-shell bookkeeping (no leak); they now take their paths from mkt and mkd
const logsDocker = (pg) => `case "$1" in
  inspect) case "$args" in *State.Status*) echo running;; *) echo 0;; esac; exit 0;;
  exec) case "$args" in *printenv*) echo "postgresql://kiorly_provider_runtime:pw@postgres:5432/kiorly_provider";; *psql*) echo "outbox_status none";; esac; exit 0;;
  logs) echo "2026-12-28 ERROR something failed"; echo "ok line"; exit 0;;
  ps) echo "CONTAINER ID IMAGE NAMES"; ${pg ? 'echo "abc postgres kx-test-postgres-1"' : ':'}; exit 0;;
esac
exit 0`;
test('logs-outbox: DONE and the no-postgres refusal (exit 3, after the log file was made) leave no run dir or temp file', () => {
  const ok = run('providersplit-ops-logs-outbox.sh', { params: { lines: '50', view: 'all' }, docker: logsDocker(true) });
  assert.equal(ok.status, 0, ok.out); assert.match(ok.out, /log_lines_scanned=2 error_pattern_matches=1/); assert.match(ok.out, /provider_logs_outbox=DONE/);
  clean(ok, 'done');
  const bad = run('providersplit-ops-logs-outbox.sh', { params: { lines: '50', view: 'all' }, docker: logsDocker(false) });
  assert.equal(bad.status, 3, bad.out); assert.match(bad.out, /log_lines_scanned=2/); assert.match(bad.out, /no postgres container/);
  clean(bad, 'refusal');
});

const routes = rd('providersplit-ops-routes.mjs');
const parityPh = (p5sha) => ({ ROUTES_B64: b64(routes), ROUTES_SHA: sha(routes), P5_B64: b64('// p5\n'), P5_SHA: p5sha, SHIM_B64: b64('// shim\n'), SHIM_SHA: sha('// shim\n'), SYNC_SHA: 'a'.repeat(64), MIGRATE_SHA: 'b'.repeat(64) });
const parityDocker = `case "$1" in
  inspect) case "$args" in *State.Status*) echo running;; *) echo 0;; esac; exit 0;;
  exec) cat >/dev/null; case "$args" in *ROLE=provider*) echo routes_provider=PASS;; *ROLE=marketplace*) echo routes_marketplace=PASS;; esac; exit 0;;
  run) printf '%s  x\\n%s  y\\n' ${'a'.repeat(64)} ${'b'.repeat(64)}; exit 0;;
  network) printf 'NETWORK ID   NAME              DRIVER   SCOPE\\nabc123       kx-test_default   bridge   local\\n'; exit 0;;
esac
exit 0`;
test('parity: routes PASS and a p5 refusal after the work dir was made (embedded hash differs, exit 6) leave no run dir or temp file', () => {
  assert.match(rd('providersplit-ops.tf'), new RegExp(`ops_routes_sha\\s+=\\s+"${sha(routes)}"`), 'the stub renders the reviewed route checker');
  const ok = run('providersplit-ops-parity.sh', { params: { tag: 'abcdef12-provider-migrate', part: 'routes', identity: 'independent' }, placeholders: parityPh('0'.repeat(64)), docker: parityDocker });
  assert.equal(ok.status, 0, ok.out); assert.match(ok.out, /^parity=PASS$/m);
  clean(ok, 'routes');
  const bad = run('providersplit-ops-parity.sh', { params: { tag: 'abcdef12-provider-migrate', part: 'p5', identity: 'independent' }, placeholders: parityPh('0'.repeat(64)), docker: parityDocker });
  assert.equal(bad.status, 6, bad.out); assert.match(bad.out, /script_hashes=match/); assert.match(bad.out, /refused: embedded file hash differs/);
  clean(bad, 'p5 refusal');
});

test('parity: the retired old login names and unknown identities are refused (exit 2) before any docker call; the bag holds no old-login key', () => {
  for (const identity of ['legacy', 'platform', 'kiorly_platform', 'kiorly_provider', '']) {
    const r = run('providersplit-ops-parity.sh', { params: { tag: 'abcdef12-provider-migrate', part: 'all', identity }, placeholders: parityPh('0'.repeat(64)), docker: parityDocker });
    assert.equal(r.status, 2, `${identity}: ${r.out}`); assert.match(r.out, /refused: identity must be independent or independent-owner/); assert.equal(r.log, '', `${identity}: no docker call`);
    clean(r, `identity ${identity}`);
  }
});

test('p5-run: a refused preflight (Provider not running, exit 3) leaves no run dir or temp file', () => {
  const r = run('providersplit-p5-run.sh', { params: { checks: 'v1', mode: 'dry', scale: 'smoke', run: 'abcd' }, docker: 'case "$1" in inspect) echo exited;; esac\nexit 0' });
  assert.equal(r.status, 3, r.out); assert.match(r.out, /check provider_running: REFUSED/); assert.match(r.out, /p5_run=REFUSED/);
  clean(r, 'p5-run refusal');
});
