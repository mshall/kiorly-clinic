// AH-C2 A3 (31 Dec 2026): the three rolecheck documents take an explicit `phase` parameter instead of asserting forever that the old login works.
//   bridge  (default, the pre-switch state): output rows identical to before (the old login works, o01 to o03 allow, c22 bridge membership).
//   retired (after the founder-authorized N7 NOLOGIN): the old login must NOT authenticate (SQLSTATE 28000), c22 is information only, a catalog row asserts rolcanlogin = f.
// Static pins and stubbed docker only (pure file reads, no AWS, no database). The platform rows against a real PostgreSQL are in platformsplit-oldlogin.test.mjs (scratch container).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync, chmodSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = join(dirname(fileURLToPath(import.meta.url)), '../../infra/tofu/live/staging/frankfurt/agent-roles');
const rd = (n) => readFileSync(join(dir, n), 'utf8');
const code = (x) => x.split('\n').filter((l) => !/^\s*(#|--)/.test(l)).join('\n');
const DOCS = {
  provider: { sh: 'providersplit-roles-check.sh', tf: 'providersplit-roles.tf', old: 'kiorly_provider', db: 'kiorly_provider', pwKey: 'kiorly_provider_password', bag: { kiorly_provider_migrator_password: 'a', kiorly_provider_runtime_password: 'b', kiorly_provider_jobs_password: 'c', kiorly_provider_password: 'o' } },
  marketplace: { sh: 'marketplacesplit-roles-check.sh', tf: 'marketplacesplit-roles.tf', old: 'kiorly_marketplace', db: 'kiorly_marketplace', pwKey: 'kiorly_marketplace_password', bag: { kiorly_marketplace_migrator_password: 'a', kiorly_marketplace_runtime_password: 'b', kiorly_marketplace_jobs_password: 'c', kiorly_marketplace_password: 'o' } },
  platform: { sh: 'platformsplit-roles-check.sh', tf: 'platformsplit-roles.tf', old: 'platform', db: 'platform', pwKey: 'platform_password', bag: { kiorly_platform_migrator_password: 'a', kiorly_platform_runtime_password: 'b', kiorly_platform_jobs_password: 'c', platform_password: 'o' } },
};

for (const [k, d] of Object.entries(DOCS)) {
  const sh = rd(d.sh); const tf = rd(d.tf);
  test(`${k}: phase parameter in the SSM document (bridge default, allowlist) and the script (refused before any docker call)`, () => {
    assert.match(tf, /phase = \{ type = "String", description = "bridge .*", allowedPattern = "\^\(bridge\|retired\)\$", default = "bridge" \}/);
    assert.match(sh, /^PH="\{\{phase\}\}"$/m);
    assert.match(sh, /case "\$PH" in bridge\|retired\) ;; \*\) echo "refused: unknown phase"; exit 2;; esac/);
    assert.equal((sh.match(/\{\{phase\}\}/g) ?? []).length, 1, 'the placeholder appears exactly once (SSM substitutes every occurrence)');
    assert.ok(code(sh).indexOf('unknown phase') < code(sh).indexOf('docker'), 'before the first docker call');
  });
  test(`${k}: not-permitted-to-log-in classification is SQLSTATE 28000 and sits before the CONNECT rule`, () => {
    assert.match(sh, /grep -q 'is not permitted to log in'; then code=28000/);
    assert.ok(sh.indexOf("code=28000") < sh.indexOf('code=CONNECT_DENIED'));
  });
}

function harness(d, phase, { login = 'ok', bag = d.bag, view = 'all' } = {}) {
  const sh = rd(d.sh);
  const root = mkdtempSync(join(tmpdir(), 'rcphase-')); const bin = join(root, 'bin'); mkdirSync(bin);
  const put = (n, body) => { writeFileSync(join(bin, n), `#!/bin/bash\n${body}\n`); chmodSync(join(bin, n), 0o755); };
  put('docker', `echo "$@" >> "${root}/docker.log"
last="\${@: -1}"
case "$*" in *" -h postgres "*) cat >/dev/null; case "$STUB_LOGIN" in ok) ;; *) echo "$STUB_LOGIN" >&2;; esac; exit 0;; esac
case "$last" in "select 1") echo 1;; *"count(*) from pg_database where datname"*) echo 1;; "select count(*) from pg_roles where rolname in ('kiorly_"*) echo 6;; *"count(*), count(*) filter"*) echo "5|0";; *"show server_version"*) echo 16.0;; *) echo mismatch;; esac`);
  writeFileSync(join(root, 'kxlib.sh'), `KX_ENV=test\nkx_secret_get() { printf '%s' '${JSON.stringify(bag)}'; }\n`);
  writeFileSync(join(root, 'run.sh'), sh.replaceAll('{{view}}', view).replaceAll('{{phase}}', phase));
  const r = spawnSync('bash', [join(root, 'run.sh')], { encoding: 'utf8', env: { PATH: `${bin}:${process.env.PATH}`, KX_LIB: join(root, 'kxlib.sh'), KX_PG_CONTAINER: 'stub', STUB_LOGIN: login } });
  const log = existsSync(join(root, 'docker.log')) ? readFileSync(join(root, 'docker.log'), 'utf8') : '';
  rmSync(root, { recursive: true, force: true });
  return { status: r.status, out: `${r.stdout}${r.stderr}`, log };
}
const row = (out, re) => out.split('\n').filter((l) => re.test(l));
const NOTPERM = (role) => `psql: error: connection to server at "postgres" failed: FATAL:  role "${role}" is not permitted to log in`;

for (const [k, d] of Object.entries(DOCS)) {
  test(`${k}: an unknown phase is refused (exit 2) with no docker call`, () => {
    for (const bad of ['', 'Bridge', 'bridge;drop', 'retire', 'x']) {
      const r = harness(d, bad);
      assert.equal(r.status, 2, `${JSON.stringify(bad)}: ${r.out}`);
      assert.match(r.out, /refused: unknown phase/);
      assert.equal(r.log, '');
    }
  });
}

test('provider bridge (default): o01 to o03 and the x-old rows are allow/CONNECT_DENIED rows exactly as before, c22 asserts the bridge, no retired-only row', () => {
  const r = harness(DOCS.provider, 'bridge');
  for (const id of ['o01', 'o02', 'o03']) assert.match(row(r.out, new RegExp(`^${id} `))[0], new RegExp(`^${id} allow kiorly_provider->kiorly_provider expect=ok PASS$`));
  assert.match(row(r.out, /^x-old-/)[0], /deny kiorly_provider->kiorly_provider\S* expect=CONNECT_DENIED|^x-old-\S+ deny kiorly_provider->\S+ expect=CONNECT_DENIED /);
  assert.equal(row(r.out, /^c22 cat g expect=\[t\]/).length, 1);
  assert.equal(row(r.out, /^c27 |^c22 info/).length, 0);
});

test('provider retired: o01 to o03 and every x-old row deny with 28000 (pass only when the login is refused), c27 and c22 info appear', () => {
  const ok = harness(DOCS.provider, 'retired', { login: NOTPERM('kiorly_provider') });
  for (const id of ['o01', 'o02', 'o03']) assert.match(row(ok.out, new RegExp(`^${id} `))[0], new RegExp(`^${id} deny kiorly_provider->kiorly_provider expect=28000 PASS$`));
  const x = row(ok.out, /^x-old-/); assert.ok(x.length >= 1);
  for (const l of x) assert.match(l, /expect=28000 PASS$/);
  assert.equal(row(ok.out, /^c27 cat d expect=\[f\]/).length, 1);
  assert.match(row(ok.out, /^c22 info phase=retired membership=/)[0], /not asserted/);
  assert.equal(row(ok.out, /^c22 cat/).length, 0);
  // a fixture where the old login still logs in: findings
  const bad = harness(DOCS.provider, 'retired', { login: 'ok' });
  for (const id of ['o01', 'o02', 'o03']) assert.match(row(bad.out, new RegExp(`^${id} `))[0], /expect=28000 FAIL\(got=ok\)$/);
  assert.match(bad.out, /SUMMARY view=all .* failures=([1-9]\d*) /);
  // a login that fails for another reason (wrong password) is NOT a pass
  const wrongpw = harness(DOCS.provider, 'retired', { login: 'psql: error: FATAL:  password authentication failed for user "kiorly_provider"' });
  assert.match(row(wrongpw.out, /^o01 /)[0], /expect=28000 FAIL\(got=28P01\)$/);
});

test('marketplace bridge: unchanged rows (no c32, no o04); retired adds c32 and the o04 probe (28000 passes, a working login fails, no bag password is a labelled skip)', () => {
  const b = harness(DOCS.marketplace, 'bridge');
  assert.equal(row(b.out, /^c32 |^o04 /).length, 0);
  assert.match(row(b.out, /^c18 /)[0], /^c18 cat d expect=\[f\]/);
  const r = harness(DOCS.marketplace, 'retired', { login: NOTPERM('kiorly_marketplace') });
  assert.equal(row(r.out, /^c32 cat d expect=\[f\]/).length, 1);
  assert.match(row(r.out, /^o04 /)[0], /^o04 deny kiorly_marketplace->kiorly_marketplace expect=28000 PASS$/);
  const still = harness(DOCS.marketplace, 'retired', { login: 'ok' });
  assert.match(row(still.out, /^o04 /)[0], /expect=28000 FAIL\(got=ok\)$/);
  const { kiorly_marketplace_password: _omit, ...noOld } = DOCS.marketplace.bag;
  const skip = harness(DOCS.marketplace, 'retired', { bag: noOld, login: NOTPERM('kiorly_marketplace') });
  assert.match(row(skip.out, /^o04 /)[0], /^o04 SKIP_NO_BAG_PASSWORD /);
});

test('platform: bridge keeps c22 as an assertion and adds only c28 (old login exists); retired replaces c22 by information, adds c27 and o04', () => {
  const b = harness(DOCS.platform, 'bridge');
  assert.equal(row(b.out, /^c22 cat g expect=\[t\]/).length, 1);
  assert.equal(row(b.out, /^c28 cat g expect=\[t\]/).length, 1);
  assert.equal(row(b.out, /^c27 |^o04 |^c22 info/).length, 0);
  const r = harness(DOCS.platform, 'retired', { login: NOTPERM('platform') });
  assert.equal(row(r.out, /^c22 cat/).length, 0);
  assert.equal(row(r.out, /^c22 info phase=retired/).length, 1);
  assert.equal(row(r.out, /^c27 cat d expect=\[f\]/).length, 1);
  assert.match(row(r.out, /^o04 /)[0], /^o04 deny platform->platform expect=28000 PASS$/);
  const skip = harness(DOCS.platform, 'retired', { bag: { kiorly_platform_migrator_password: 'a', kiorly_platform_runtime_password: 'b', kiorly_platform_jobs_password: 'c' } });
  assert.match(row(skip.out, /^o04 /)[0], /^o04 SKIP_NO_BAG_PASSWORD /);
});

test('the phase never touches the other rows: bridge and retired differ only by the documented rows (platform, provider)', () => {
  for (const k of ['platform', 'provider']) {
    const norm = (o) => o.split('\n').filter((l) => !/^(c22|c27|o0[1-4]|x-old-|SUMMARY|denials_breakdown)/.test(l)).join('\n');
    const b = harness(DOCS[k], 'bridge'); const r = harness(DOCS[k], 'retired');
    assert.equal(norm(r.out), norm(b.out), k);
  }
});

test('no placeholder, comment or message other than the single PH assignment mentions the phase template (code view)', () => {
  for (const d of Object.values(DOCS)) assert.equal((code(rd(d.sh)).match(/\{\{phase\}\}/g) ?? []).length, 1);
});

// M4 (reviewer 298): a retired deny row must pass on EXACTLY 28000. A refused connection or a docker error is `other:*` and must be a finding, never a pass.
const CONN_ERRORS = {
  'connection refused': 'psql: error: connection to server at "postgres" (172.18.0.2), port 5432 failed: Connection refused',
  'docker error': 'Error response from daemon: container stub is not running',
};
const RETIRED_ROWS = { provider: ['o01', 'o02', 'o03'], marketplace: ['o04'], platform: ['o04'] };
for (const [k, ids] of Object.entries(RETIRED_ROWS)) {
  for (const [label, msg] of Object.entries(CONN_ERRORS)) {
    test(`${k} retired: ${label} on the old-login probe is a finding (FAIL got=other:), RESULT FAIL, not a pass`, () => {
      const r = harness(DOCS[k], 'retired', { login: msg });
      for (const id of ids) assert.match(row(r.out, new RegExp(`^${id} `))[0], /expect=28000 FAIL\(got=other:/, `${id}: ${r.out}`);
      assert.match(r.out, /RESULT FAIL/);
      assert.doesNotMatch(r.out, /RESULT PASS/);
      // platform and marketplace exit 1 on findings; the provider document has always exited 0 and prints RESULT FAIL (unchanged, pre-existing contract)
      if (k !== 'provider') assert.equal(r.status, 1, r.out);
    });
  }
}
