// A11 (N7 review M2): after N7 retires the legacy logins, removing the Provider or Marketplace switch env file would point the next release back at a DEAD login. The platform switch remove-env already refuses (exit 8);
// the Provider and Marketplace remove-env documents now do the same. Stubbed docker (no database, no AWS, no real host). FIXTURE_TESTED only. Mutants killed here: see n7-mutants.mjs (M12, M13).
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, chmodSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { rd } from './n7-harness.mjs';

const DOCS = {
  provider: { lib: rd('providersplit-switch2-lib.sh'), sh: rd('providersplit-switch2-remove-env.sh'), env: 'KX_PROVIDER_ENV_FILE', state: 'KX_SWITCH_STATE', logins: ['platform', 'kiorly_provider'] },
  marketplace: { lib: rd('marketplacesplit-switch-lib.sh'), sh: rd('marketplacesplit-switch-remove-env.sh'), env: 'KX_MARKETPLACE_ENV_FILE', state: 'KX_MARKETPLACE_SWITCH_STATE', logins: ['platform'] },
};

// answers: role name -> t | f | (absent = the query prints nothing, so the state is unreadable)
function run(which, mode, answers) {
  const d = DOCS[which];
  const root = mkdtempSync(join(tmpdir(), 'n7-rb-'));
  try {
    const bin = join(root, 'bin'); mkdirSync(bin); mkdirSync(join(root, 'run')); mkdirSync(join(root, 'sw'));
    const put = (n, b) => { writeFileSync(join(bin, n), `#!/bin/bash\n${b}\n`); chmodSync(join(bin, n), 0o755); };
    put('flock', 'exit 0'); put('sleep', 'exit 0');
    const cases = Object.entries(answers).map(([r, v]) => `  *"rolname = '${r}'"*) echo ${v};;`).join('\n');
    // the container does not exist (inspect prints an error); every other docker call prints nothing
    put('docker', `echo "$@" >> "${root}/docker.log"\nif [ "$1" = inspect ]; then echo "Error: No such object: kx" >&2; exit 1; fi\ncase "$*" in\n${cases}\n  *) ;;\nesac\nexit 0`);
    writeFileSync(join(root, 'kxlib.sh'), 'KX_ENV=test; KX_DB_MODE=host\n');
    const envPath = join(root, 'the.env'); writeFileSync(envPath, 'DATABASE_URL=stub\n');
    writeFileSync(join(root, 'run.sh'), `${d.lib}\n${d.sh}`.replace(/\{\{mode\}\}/g, mode));
    const r = spawnSync('bash', [join(root, 'run.sh')], { encoding: 'utf8', input: '', env: { PATH: `${bin}:${process.env.PATH}`, TMPDIR: root, KX_LIB: join(root, 'kxlib.sh'), KX_DOCKER: join(bin, 'docker'), KX_LOCK: join(root, 'lock'), KX_RUN: join(root, 'run'), [d.env]: envPath, [d.state]: join(root, 'sw') } });
    return { status: r.status, out: `${r.stdout}${r.stderr}`, envExists: existsSync(envPath) };
  } finally { rmSync(root, { recursive: true, force: true }); }
}
const all = (logins, v) => Object.fromEntries(logins.map((l) => [l, v]));

for (const which of ['provider', 'marketplace']) {
  const { logins } = DOCS[which];
  test(`${which} remove-env: an old login that is NOLOGIN refuses the rollback (exit 8), the env file stays, a dry run reports the blocker`, () => {
    for (const nl of logins) {
      const a = { ...all(logins, 't'), [nl]: 'f' };
      const r = run(which, 'apply', a);
      assert.equal(r.status, 8, `${nl}: ${r.out}`);
      assert.match(r.out, new RegExp(`check rollback_target: REFUSED \\(the old login\\(s\\).*${nl}.* are NOLOGIN`));
      assert.match(r.out, /switch_remove_env=REFUSED blockers=.*rollback_target/);
      assert.equal(r.envExists, true, 'nothing was removed');
      const d = run(which, 'dry', a);
      assert.equal(d.status, 0, d.out);
      assert.match(d.out, /switch_remove_env=DRY_NOT_READY blockers=.*rollback_target/);
    }
  });

  test(`${which} remove-env: an unreadable login state refuses (exit 9), a live target passes the check`, () => {
    const r = run(which, 'apply', {});
    assert.equal(r.status, 9, r.out);
    assert.match(r.out, /check rollback_target: REFUSED \(the login state of .* cannot be read/);
    assert.equal(r.envExists, true);
    const ok = run(which, 'dry', all(logins, 't'));
    assert.match(ok.out, /check rollback_target: PASS/);
    assert.doesNotMatch(ok.out, /blockers=.*rollback_target/);
  });
}

test('marketplace remove-env checks only `platform` (the shared copy is its rollback target): a NOLOGIN kiorly_marketplace does not block it; provider checks both its fallbacks', () => {
  const r = run('marketplace', 'dry', { platform: 't', kiorly_marketplace: 'f' });
  assert.match(r.out, /check rollback_target: PASS/);
  const p = run('provider', 'dry', { platform: 't', kiorly_provider: 'f' });
  assert.match(p.out, /check rollback_target: REFUSED/);
});

test('the check is read only and prints names only (no secret, URL or value)', () => {
  for (const which of ['provider', 'marketplace']) {
    const sh = DOCS[which].sh;
    assert.match(sh, /pgq postgres "select rolcanlogin from pg_roles where rolname = '\$lg'"/);
    assert.doesNotMatch(sh.split('\n').filter((l) => /rollback_target|rolcanlogin/.test(l)).join('\n'), /PASSWORD|kx_secret|DATABASE_URL/);
    assert.ok(sh.indexOf('rollback_target') < sh.indexOf('chk replay_needed') || sh.indexOf('rollback_target') < sh.indexOf('replay_needed'), 'the guard runs before the replay check, like the platform switch');
  }
});
