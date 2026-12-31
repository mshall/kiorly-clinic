// A4 (pre-N7): the Provider cutover and ROLLBACK tooling must connect only as independent per-service logins. After N7 the old logins `platform` and `kiorly_provider` cannot authenticate, so a rollback
// document that still used them would be dead exactly when it is needed. These tests render the REAL document text (providersplit.tf `run`, providersplit-switch.tf `delta` and `replay`, providersplit-ops-parity.sh)
// and run it under bash with stub docker, flock, df and a private kx-lib on a temp PATH. No AWS, no tofu, no database, no container, no real credential (the bag holds fake values).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync, chmodSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = join(dirname(fileURLToPath(import.meta.url)), '../../infra/tofu/live/staging/frankfurt/agent-roles');
const rd = (n) => readFileSync(join(dir, n), 'utf8');
const TF = rd('providersplit.tf');
const SW = rd('providersplit-switch.tf');
const SW2 = rd('providersplit-switch2.tf');
const OPS = rd('providersplit-ops.tf');
const PARITY = rd('providersplit-ops-parity.sh');

// the retired shared logins (and the legacy spelling the brief used) and every connection form that would use them
const OLD_LOGINS = ['platform', 'kiorly_provider', 'kiorly_platform', 'legacy', ''];
const code = (x) => x.split('\n').filter((l) => !/^\s*#/.test(l)).join('\n');

// ---- minimal renderer for the `<<-SH ... SH` locals (HCL: strip the common indent, ${local.x} interpolation, $${ escape) ----
function heredoc(text, name) {
  const m = text.match(new RegExp(`^\\s*${name}\\s*=\\s*<<-SH\\n([\\s\\S]*?)\\n\\s*SH\\n`, 'm'));
  assert.ok(m, `local ${name} found`);
  const lines = m[1].split('\n');
  const ind = Math.min(...lines.filter((l) => l.trim()).map((l) => l.match(/^ */)[0].length));
  return lines.map((l) => l.slice(ind)).join('\n') + '\n';
}
const strVal = (text, name) => text.match(new RegExp(`^\\s*${name}\\s*=\\s*"([^"]*)"`, 'm'))[1];
const SYNC = strVal(TF, 'ps_sync_sha'), MIG = strVal(TF, 'ps_migrate_sha'), EXCL = strVal(SW, 'psw_exclude');
const locals = {};
locals.ps_identity_snippet = heredoc(TF, 'ps_identity_snippet');
locals.psw_tool_prelude = heredoc(SW, 'psw_tool_prelude');
locals.psw_common = heredoc(SW, 'psw_common');
const interp = (t) => t.replace(/\$\{local\.([a-z_]+)\}/g, (_, k) => {
  if (k === 'ps_sync_sha') return SYNC;
  if (k === 'ps_migrate_sha') return MIG;
  if (k === 'psw_exclude') return EXCL;
  assert.ok(k in locals, `local ${k}`);
  return interp(locals[k]);
}).replace(/\$\$\{/g, '${');
const SCRIPTS = {
  run: interp(heredoc(TF, 'ps_run_script')),
  delta: interp(locals.psw_common + heredoc(SW, 'psw_delta_script')),
  replay: interp(locals.psw_common + heredoc(SW, 'psw_replay_script')),
};

// ---- harness ----
const BAG_INDEPENDENT = { kiorly_platform_runtime_password: 'fakeKR', kiorly_platform_migrator_password: 'fakeKM', kiorly_provider_runtime_password: 'fakePR', kiorly_provider_migrator_password: 'fakePM' };
const BAG_OLD_ONLY = { platform_password: 'oldKP', kiorly_provider_password: 'oldPP' };
function run(name, params, { bag = BAG_INDEPENDENT, switched = false } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'a4-'));
  const bin = join(root, 'bin'); for (const d of ['bin', 'run', 'sw']) mkdirSync(join(root, d));
  const put = (n, b) => { writeFileSync(join(bin, n), `#!/bin/bash\n${b}\n`); chmodSync(join(bin, n), 0o755); };
  put('flock', 'exit 0');
  put('df', 'printf "Filesystem 1024-blocks Used Available Capacity Mounted\\n/dev/stub 99999999 1 99999998 1%% /\\n"');
  // the stub logs every call; for `docker run --env-file F` it also logs the connection strings of F with the password part masked
  put('docker', `args="$*"; echo "$args" >> "${root}/docker.log"
case "$1" in
  pull) exit 0;;
  network) printf 'NETWORK ID   NAME\\nabc123       kx-test_default\\n'; exit 0;;
  ps) printf 'CONTAINER ID   IMAGE   NAMES\\n'; exit 0;;
  exec) case "$args" in *"clock_timestamp"*) echo "2026-12-31 10:00:00.000";; esac; exit 0;;
  run)
    prev=""; for a in "$@"; do if [ "$prev" = "--env-file" ]; then sed -E 's#(://[^:]+):[^@]*@#\\1:***@#' "$a" >> "${root}/env.log"; fi; prev="$a"; done
    case "$args" in
      *sha256sum*) printf '%s  scripts/provider-group-sync.mjs\\n%s  scripts/provider-migrate.mjs\\n' ${SYNC} ${MIG};;
      *require.resolve*) echo /app/map.json;;
      *) echo '{"status":"OK"}';;
    esac; exit 0;;
esac
exit 0`);
  const bagJson = JSON.stringify(bag);
  writeFileSync(join(root, 'kxlib.sh'), `KX_ENV=test; KX_DB_MODE=host; KX_REGISTRY_URL=registry.invalid
kx_secret_get() { printf '%s' '${bagJson}'; }
kx_registry_login() { :; }
`);
  const envFile = join(root, 'provider-database.env'); if (switched) writeFileSync(envFile, 'x\n');
  let t = SCRIPTS[name]
    .replace('. /usr/local/lib/kx/kx-lib.sh', `. ${join(root, 'kxlib.sh')}`)
    .replaceAll('/var/lock/kx-deploy.lock', join(root, 'lock')).replaceAll('/run/kx-w547', join(root, 'run/kx-w547')).replaceAll('/run/kx-w549', join(root, 'run/kx-w549'))
    .replaceAll('/var/lib/kx-provider-switch', join(root, 'sw')).replaceAll('/opt/kx/env/provider-database.env', envFile);
  for (const [k, v] of Object.entries(params)) t = t.split(`{{${k}}}`).join(v);
  writeFileSync(join(root, 'run.sh'), t);
  const r = spawnSync('bash', [join(root, 'run.sh')], { encoding: 'utf8', input: '', env: { PATH: `${bin}:${process.env.PATH}`, TMPDIR: root } });
  const rf = (f) => (existsSync(join(root, f)) ? readFileSync(join(root, f), 'utf8') : '');
  const res = { status: r.status, out: `${r.stdout}${r.stderr}`, log: rf('docker.log'), env: rf('env.log') };
  rmSync(root, { recursive: true, force: true });
  return res;
}
const TAG = 'abcdef12-provider-migrate';
const CASES = {
  run: (identity, action = 'copy-apply') => ({ action, tag: TAG, identity }),
  delta: (identity, mode = 'rehearse') => ({ tag: TAG, mode, identity }),
  replay: (identity, mode = 'apply') => ({ tag: TAG, mode, since: '2026-12-31T09:00:00Z', confirmTarget: 'platform', identity }),
};

// ---- static: no old login anywhere in the code of the rollback and snapshot tooling ----
test('no connection of the run, delta, replay or parity documents uses an old login or an old-login password key', () => {
  const bodies = { run: SCRIPTS.run, delta: SCRIPTS.delta, replay: SCRIPTS.replay, parity: PARITY };
  for (const [n, b] of Object.entries(bodies)) {
    const c = code(b);
    assert.doesNotMatch(c, /\bplatform_password\b/, `${n}: no platform_password key`);
    assert.doesNotMatch(c, /\bkiorly_provider_password\b/, `${n}: no kiorly_provider_password key`);
    assert.doesNotMatch(c, /postgresql:\/\/(platform|kiorly_provider|kiorly_platform):/, `${n}: no URL as an old login`);
    assert.doesNotMatch(c, /psql -U (platform|kiorly_provider|kiorly_platform)\b/, `${n}: no psql as an old login`);
    assert.match(c, /postgresql:\/\/\$(KR|PR):/, `${n}: the URLs take the identity-selected login`);
  }
});

test('the three document families declare identity with an allowedPattern that refuses every old login name, default independent', () => {
  const decls = [TF, SW, SW2, OPS].flatMap((t) => [...t.matchAll(/identity\s*=\s*\{[^}]*allowedPattern = "([^"]+)"[^}]*default = "([^"]+)"/g)]);
  assert.equal(decls.length, 5, 'run, delta, replay, switch-preflight, parity');
  for (const [, pat, def] of decls) {
    const re = new RegExp(pat);
    assert.equal(def, 'independent');
    for (const ok of ['independent', 'independent-owner']) assert.ok(re.test(ok), `${pat} accepts ${ok}`);
    for (const old of [...OLD_LOGINS, 'Independent', 'independent ', 'independent-owner;x']) assert.ok(!re.test(old), `${pat} refuses "${old}"`);
  }
  assert.match(SW2, /replace\("\$\{local\.psw_common\}\$\{local\.psw_delta_script\}", "\{\{mode\}\}", "dry"\)/, 'the preflight embeds the delta and SSM fills identity from its own parameter');
});

// ---- behavioural: negative ----
for (const name of ['run', 'delta', 'replay']) {
  test(`${name}: the retired old logins and any unknown identity are refused with exit 2 before any docker call, lock or credential read`, () => {
    for (const identity of OLD_LOGINS) {
      const r = run(name, CASES[name](identity));
      assert.equal(r.status, 2, `${identity}: ${r.out}`);
      assert.match(r.out, /refused: identity must be independent or independent-owner/);
      assert.equal(r.log, '', `${identity}: no docker call`);
      assert.equal(r.env, '', `${identity}: no env file written`);
    }
  });
}

test('a bag that holds only the old login passwords is refused fail closed (exit 5): no code path falls back to them', () => {
  for (const name of ['run', 'delta', 'replay']) {
    const r = run(name, CASES[name]('independent'), { bag: BAG_OLD_ONLY });
    assert.equal(r.status, 5, `${name}: ${r.out}`); assert.match(r.out, /refused: password keys missing/); assert.equal(r.env, '', `${name}: nothing was connected`);
  }
});

// ---- behavioural: positive (same flow, independent logins) ----
test('run copy-apply, verify-equal and verify-covered connect as the independent runtime logins; verify-covered swaps source and target like before', () => {
  const copy = run('run', CASES.run('independent', 'copy-apply'));
  assert.equal(copy.status, 0, copy.out); assert.match(copy.out, /identity=independent kernel_role=kiorly_platform_runtime provider_role=kiorly_provider_runtime/); assert.match(copy.out, /action=copy-apply exit=0/);
  assert.match(copy.env, /SYNC_SOURCE_URL=postgresql:\/\/kiorly_platform_runtime:\*\*\*@postgres:5432\/platform/);
  assert.match(copy.env, /SYNC_TARGET_URL=postgresql:\/\/kiorly_provider_runtime:\*\*\*@postgres:5432\/kiorly_provider/);
  assert.match(copy.log, /--confirm-target kiorly_provider/);
  const cov = run('run', CASES.run('independent', 'verify-covered'));
  assert.match(cov.env, /SYNC_SOURCE_URL=postgresql:\/\/kiorly_provider_runtime:/); assert.match(cov.env, /SYNC_TARGET_URL=postgresql:\/\/kiorly_platform_runtime:/);
  assert.equal(run('run', CASES.run('independent', 'verify-equal')).status, 0);
});

test('run migrate-dry and migrate-apply use only the migrator and need no other password key; a missing migrator key keeps exit 5 and its message', () => {
  const ok = run('run', CASES.run('independent', 'migrate-apply'), { bag: { kiorly_provider_migrator_password: 'fakePM' } });
  assert.equal(ok.status, 0, ok.out); assert.match(ok.env, /DATABASE_URL=postgresql:\/\/kiorly_provider_migrator:\*\*\*@postgres:5432\/kiorly_provider\?schema=public/); assert.match(ok.log, /provider-migrate\.mjs --apply/);
  const no = run('run', CASES.run('independent', 'migrate-dry'), { bag: BAG_OLD_ONLY });
  assert.equal(no.status, 5); assert.match(no.out, /refused: migrator password key missing \(run the role split first\)/);
});

test('run independent-owner uses the table-owner logins on both sides (explicit, never the default)', () => {
  const r = run('run', CASES.run('independent-owner', 'copy-dry'));
  assert.equal(r.status, 0, r.out); assert.match(r.out, /kernel_role=kiorly_platform_migrator provider_role=kiorly_provider_migrator/);
  assert.match(r.env, /SYNC_SOURCE_URL=postgresql:\/\/kiorly_platform_migrator:/); assert.match(r.env, /SYNC_TARGET_URL=postgresql:\/\/kiorly_provider_migrator:/);
});

test('delta: dry, rehearse and final keep their gates and exit codes and connect as the independent logins', () => {
  const dry = run('delta', CASES.delta('independent', 'dry'));
  assert.equal(dry.status, 0, dry.out); assert.match(dry.out, /identity=independent kernel_role=kiorly_platform_runtime provider_role=kiorly_provider_runtime/); assert.match(dry.out, /delta_gate=DRY/);
  assert.match(dry.env, /SYNC_SOURCE_URL=postgresql:\/\/kiorly_platform_runtime:/); assert.match(dry.env, /SYNC_TARGET_URL=postgresql:\/\/kiorly_provider_runtime:/);
  const reh = run('delta', CASES.delta('independent', 'rehearse'));
  assert.equal(reh.status, 0, reh.out); assert.match(reh.out, /delta_gate=PASS/);
  assert.equal(run('delta', CASES.delta('independent', 'rehearse'), { switched: true }).status, 7, 'switched Provider: still refused (exit 7)');
  assert.equal(run('delta', CASES.delta('independent', 'bogus')).status, 2, 'unknown mode: still refused (exit 2)');
});

test('replay (the rollback): source is the Provider runtime login, the write into platform is the kernel runtime login (DML only), confirm-target is unchanged', () => {
  const dry = run('replay', CASES.replay('independent', 'dry'));
  assert.equal(dry.status, 0, dry.out); assert.match(dry.out, /context=rehearsal/);
  const ap = run('replay', CASES.replay('independent', 'apply'));
  assert.equal(ap.status, 0, ap.out); assert.match(ap.log, /--confirm-target platform/);
  assert.match(ap.env, /SYNC_SOURCE_URL=postgresql:\/\/kiorly_provider_runtime:\*\*\*@postgres:5432\/kiorly_provider/);
  assert.match(ap.env, /SYNC_TARGET_URL=postgresql:\/\/kiorly_platform_runtime:\*\*\*@postgres:5432\/platform/);
  const roll = run('replay', CASES.replay('independent', 'verify'), { switched: true });
  assert.equal(roll.status, 0, roll.out); assert.match(roll.out, /context=rollback/); assert.match(roll.out, /replay_marker=written/);
  const bad = run('replay', { ...CASES.replay('independent', 'apply'), confirmTarget: 'kiorly_provider' });
  assert.equal(bad.status, 2, 'a wrong confirmTarget is still refused (exit 2)');
});
