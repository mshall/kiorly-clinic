// Q-322 follow-ups (SEPARATION-CRITERION C1/C2/C5): fixture tests for the parts of the database-name parameterisation
// not covered by the kernel-dbname PR (PR 904): the Business-only profile names the real kernel database `platform`,
// and `providersplit-p5a.sh` derives the Marketplace database from the running Marketplace API container instead of
// hard-coding `DBM=platform` (C5 runbook R2: before B3 `platform`, after B3 `kiorly_marketplace`).
// Pure node:test, no database, no docker daemon, no AWS: the shell fixture uses a stubbed docker on a temp PATH.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, chmodSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = join(here, '../..');
const PROFILE_REL = 'infra/business-only/profile.json';
const FIXTURE_PROFILE_REL = 'scripts/business-only/fixtures/negative/marketplace-leak/infra/business-only/profile.json';
const AR = join(ROOT, 'infra/tofu/live/staging/frankfurt/agent-roles');

// ---------------- Business-only profile: kernel database name is `platform` (ruling A7 item 1) ----------------
function profileDbViolations(p) {
  const bad = [];
  for (const s of p.services ?? []) for (const d of s.databases ?? []) if (d === 'kiorly_platform') bad.push(`${s.id}: ${d}`);
  const json = JSON.stringify(p);
  if (json.includes('kiorly_platform')) bad.push('legacy name kiorly_platform still present in the profile');
  const dbs = (id) => p.services?.find((s) => s.id === id)?.databases ?? [];
  if (JSON.stringify(dbs('identity')) !== JSON.stringify(['platform'])) bad.push(`identity databases: ${JSON.stringify(dbs('identity'))}`);
  if (JSON.stringify(dbs('pay')) !== JSON.stringify(['platform'])) bad.push(`pay databases: ${JSON.stringify(dbs('pay'))}`);
  const pg = dbs('postgres');
  if (!pg.includes('platform')) bad.push(`postgres databases missing platform: ${JSON.stringify(pg)}`);
  if (pg.includes('kiorly_platform')) bad.push('postgres databases still include kiorly_platform');
  return bad;
}

test('Q-322 profile: identity, pay and postgres name the kernel database platform and no kiorly_platform remains', () => {
  const p = JSON.parse(readFileSync(join(ROOT, PROFILE_REL), 'utf8'));
  assert.deepEqual(profileDbViolations(p), []);
  assert.deepEqual(p.services.find((s) => s.id === 'postgres').databases, ['kiorly_clinic', 'kiorly_passport', 'kiorly_provider', 'platform']);
});

test('Q-322 profile negative fixture: putting kiorly_platform back is caught (the assertion is not vacuous)', () => {
  const p = JSON.parse(readFileSync(join(ROOT, PROFILE_REL), 'utf8'));
  const mutated = structuredClone(p);
  mutated.services.find((s) => s.id === 'identity').databases = ['kiorly_platform'];
  const bad = profileDbViolations(mutated);
  assert.ok(bad.some((x) => /identity: kiorly_platform/.test(x)), bad.join('; '));
  assert.ok(bad.some((x) => /legacy name/.test(x)), bad.join('; '));
  const mutated2 = structuredClone(p);
  mutated2.services.find((s) => s.id === 'postgres').databases = ['kiorly_clinic', 'kiorly_passport', 'kiorly_provider', 'kiorly_platform'];
  assert.ok(profileDbViolations(mutated2).length > 0);
});

test('Q-322 profile fixture copy stays in sync with the real profile definition', () => {
  const real = JSON.parse(readFileSync(join(ROOT, PROFILE_REL), 'utf8'));
  const fixture = JSON.parse(readFileSync(join(ROOT, FIXTURE_PROFILE_REL), 'utf8'));
  assert.deepEqual(fixture, real);
  assert.deepEqual(profileDbViolations(fixture), []);
});

// ---------------- providersplit-p5a.sh: DBM derived from the Marketplace API container ----------------
const P5A = readFileSync(join(AR, 'providersplit-p5a.sh'), 'utf8');
const P5A_TF = readFileSync(join(AR, 'providersplit-p5a.tf'), 'utf8');
const P5A_LIB = readFileSync(join(AR, 'providersplit-switch2-lib.sh'), 'utf8');
// providersplit-p5a.sh uses bash associative arrays (`declare -A`), so the shell fixture needs bash >= 4 (CI ubuntu: bash 5).
const findBash = () => {
  for (const b of [process.env.Q322_BASH, '/opt/homebrew/bin/bash', '/usr/local/bin/bash', '/bin/bash', 'bash'].filter(Boolean)) {
    const r = spawnSync(b, ['-c', 'printf %s "${BASH_VERSINFO[0]}"'], { encoding: 'utf8' });
    if (r.status === 0 && Number(r.stdout) >= 4) return b;
  }
  return null;
};
const BASH = findBash();
const bashSkip = BASH ? false : 'needs bash >= 4 (the p5a script uses declare -A)';

test('Q-322 p5a static: no hard-coded DBM=platform; the target is derived via eff_db and allowlisted; sha pin matches', () => {
  const code = P5A.split('\n').filter((l) => !l.trim().startsWith('#')).join('\n');
  assert.doesNotMatch(code, /(^|[;\s])DBM=platform\b/, 'no constant DBM=platform');
  assert.doesNotMatch(code, /(^|[;\s])DBM=kiorly_marketplace\b/, 'no constant DBM=kiorly_marketplace either');
  assert.match(code, /^MKT_API=kx-test-platform-api-1$/m);
  assert.match(code, /^MKT_NEW=kx-test-platform-marketplace-1$/m, 'after B3 the Marketplace runs in the dedicated container (marketplacesplit-switch-lib.sh: MP)');
  assert.match(code, /if \[ -n "\$new_st" \]; then MKT="\$MKT_NEW"; else MKT="\$MKT_API"; fi/);
  assert.match(code, /market_db="\$\(eff_db "\$MKT" \| sed -n 's\/\.\*database=\\\(\[\^ \]\*\\\)\.\*\/\\1\/p'\)"/);
  assert.match(code, /case "\$market_db" in platform\|kiorly_marketplace\) ;; \*\) echo "p5a_\$M=REFUSED marketplace_database=\$market_db /);
  assert.match(code, /if \[ "\$MKT" = "\$MKT_NEW" \] && \[ "\$market_db" != "kiorly_marketplace" \]; then echo "p5a_\$M=REFUSED/);
  assert.match(code, /if \[ "\$MKT" = "\$MKT_API" \] && \[ "\$market_db" != "platform" \]; then echo "p5a_\$M=REFUSED/);
  assert.match(code, /^DBM="\$market_db"$/m);
  assert.ok(code.indexOf('eff_db "$MKT"') < code.indexOf('ST="$(state_of)"'), 'DBM is set before the first q() against the target database');
  assert.equal((P5A.match(/\{\{[A-Za-z]+\}\}/g) ?? []).join(','), '{{mode}},{{confirmTarget}},{{rows}}', 'SSM parameters unchanged (three)');
  const sha = createHash('sha256').update(P5A).digest('hex');
  assert.equal(P5A_TF.match(/p5a_sha\s+=\s+"([0-9a-f]{64})"/)?.[1], sha, 'reviewed sha256 pin equals the script');
});

function runP5aFixture({ newStatus = null, newUrl = null, oldUrl = null } = {}) {
  const fx = mkdtempSync(join(tmpdir(), 'q322-p5a-'));
  try {
    const bin = join(fx, 'bin');
    for (const d of [bin, join(fx, 'sw'), join(fx, 'run'), join(fx, 'state')]) mkdirSync(d, { recursive: true });
    const stub = `#!/bin/bash
echo "$@" >> "$FX/docker.log"
case "$1" in
  exec) shift; while [[ "$1" == -* ]]; do shift; done; c="$1"; shift
    if [ "$1" = printenv ]; then
      if [ "$c" = "kx-test-platform-marketplace-1" ]; then
        if [ -n "\${NEW_URL:-}" ]; then printf '%s\\n' "$NEW_URL"; exit 0; fi
        exit 1
      fi
      if [ "$c" = "kx-test-platform-api-1" ]; then
        if [ -n "\${OLD_URL:-}" ]; then printf '%s\\n' "$OLD_URL"; exit 0; fi
        exit 1
      fi
      if [ "$c" = "kx-test-platform-provider-1" ]; then printf 'postgresql://r:p@postgres:5432/kiorly_provider\\n'; exit 0; fi
      exit 1
    fi
    if [ "$1" = psql ]; then
      # Minimal read-only answers so mode=plan reaches its output. No database is touched.
      db=""; sql=""; prev=""
      for a in "$@"; do
        if [ "$prev" = "-d" ]; then db="$a"; fi
        if [ "$prev" = "-c" ]; then sql="$a"; fi
        prev="$a"
      done
      if [[ "$sql" == *'to_regclass'*'VerticalBooking"'* && "$sql" != *p5_retired* ]]; then echo t; exit 0; fi
      if [[ "$sql" == *'to_regclass'*'VerticalBooking_p5_retired'* ]]; then echo f; exit 0; fi
      if [[ "$sql" == *'information_schema.columns where table_schema'*'VerticalBooking'* ]]; then echo 20; exit 0; fi
      if [[ "$sql" == *'select count(*) from public."VerticalBooking"'* ]]; then echo 0; exit 0; fi
      if [[ "$sql" == *'pg_class where relnamespace'*'RegistryFacility'* ]]; then echo 0; exit 0; fi
      echo ""
      exit 0
    fi
    exit 0;;
  inspect)
    if [[ "$*" == *"kx-test-platform-marketplace-1"* ]]; then
      if [ -n "\${NEW_STATUS:-}" ]; then echo "$NEW_STATUS"; exit 0; fi
      exit 1
    fi
    echo running; exit 0;;
  logs) exit 0;;
  *) exit 0;;
esac
`;
    writeFileSync(join(fx, 'bin/docker'), stub); chmodSync(join(fx, 'bin/docker'), 0o755);
    writeFileSync(join(fx, 'kx-lib.sh'), 'export KX_ENV=test KX_DB_MODE=host\nkx_log() { :; }\n');
    let doc = P5A_LIB + '\n' + P5A;
    for (const [k, v] of Object.entries({ mode: 'plan', confirmTarget: 'none', rows: '100' })) doc = doc.split(`{{${k}}}`).join(v);
    writeFileSync(join(fx, 'doc.sh'), doc);
    const r = spawnSync(BASH, [join(fx, 'doc.sh')], {
      encoding: 'utf8', timeout: 30000,
      env: { PATH: process.env.PATH, FX: fx, NEW_STATUS: newStatus ?? '', NEW_URL: newUrl ?? '', OLD_URL: oldUrl ?? '', KX_LIB: join(fx, 'kx-lib.sh'), KX_DOCKER: join(fx, 'bin/docker'), KX_PG_CONTAINER: 'kx-test-postgres-1', KX_SWITCH_STATE: join(fx, 'sw'), KX_LOCK: join(fx, 'lock'), KX_RUN: join(fx, 'run'), KX_P5A_STATE: join(fx, 'state') },
    });
    let log = ''; try { log = readFileSync(join(fx, 'docker.log'), 'utf8'); } catch { /* no call */ }
    return { rc: r.status, out: `${r.stdout ?? ''}${r.stderr ?? ''}`, log };
  } finally { rmSync(fx, { recursive: true, force: true }); }
}

test('Q-322 p5a fixture: before B3 (no dedicated container) the shared API container on platform targets platform', { skip: bashSkip }, () => {
  const r = runP5aFixture({ newStatus: null, oldUrl: 'postgresql://role:pw@postgres:5432/platform?schema=public' });
  assert.equal(r.rc, 0, r.out);
  const lines = r.log.split('\n');
  assert.ok(lines.some((l) => /psql -U postgres -d platform .*to_regclass.*VerticalBooking/.test(l)), r.log);
  assert.ok(!lines.some((l) => /-d kiorly_marketplace /.test(l)), r.log);
});

test('Q-322 p5a fixture: after B3 (dedicated marketplace container on kiorly_marketplace) targets kiorly_marketplace, not the platform-api container on platform', { skip: bashSkip }, () => {
  const r = runP5aFixture({
    newStatus: 'running', newUrl: 'postgresql://role:pw@postgres:5432/kiorly_marketplace?schema=public',
    oldUrl: 'postgresql://role:pw@postgres:5432/platform?schema=public',
  });
  assert.equal(r.rc, 0, r.out);
  const lines = r.log.split('\n');
  assert.ok(lines.some((l) => /psql -U postgres -d kiorly_marketplace .*to_regclass.*VerticalBooking/.test(l)), r.log);
  assert.ok(!lines.some((l) => /psql -U postgres -d platform .*to_regclass.*VerticalBooking/.test(l)), 'the kernel platform database is not the target');
});

test('Q-322 p5a fixture: a post-B3 dedicated container that exists but is not running is refused (exit 3), never falls back to platform', { skip: bashSkip }, () => {
  const r = runP5aFixture({ newStatus: 'exited', newUrl: null, oldUrl: 'postgresql://role:pw@postgres:5432/platform?schema=public' });
  assert.equal(r.rc, 3, r.out);
  assert.match(r.out, /p5a_plan=REFUSED marketplace_database=unknown \(container kx-test-platform-marketplace-1 is not running/);
  assert.ok(!/ psql /.test(r.log), 'no psql call: ' + r.log);
});

test('Q-322 p5a fixture: a post-B3 dedicated container pointing at platform is refused (exit 3), never falls back to platform-api', { skip: bashSkip }, () => {
  const r = runP5aFixture({ newStatus: 'running', newUrl: 'postgresql://role:pw@postgres:5432/platform?schema=public', oldUrl: 'postgresql://role:pw@postgres:5432/platform?schema=public' });
  assert.equal(r.rc, 3, r.out);
  assert.match(r.out, /p5a_plan=REFUSED marketplace_database=platform \(the dedicated Marketplace container kx-test-platform-marketplace-1 must target kiorly_marketplace\)/);
  assert.ok(!/ psql /.test(r.log), 'no psql call: ' + r.log);
});

test('Q-322 p5a fixture: an unknown pre-B3 Marketplace database is refused (exit 3) before any psql call', { skip: bashSkip }, () => {
  const r = runP5aFixture({ newStatus: null, oldUrl: 'postgresql://role:pw@postgres:5432/somewhere_else?schema=public' });
  assert.equal(r.rc, 3, r.out);
  assert.match(r.out, /p5a_plan=REFUSED marketplace_database=somewhere_else \(not in the allowlist platform\|kiorly_marketplace\)/);
  assert.ok(!/ psql /.test(r.log), 'no psql call: ' + r.log);
});

test('Q-322 p5a fixture: a missing pre-B3 Marketplace API container is refused (exit 3, no default database)', { skip: bashSkip }, () => {
  const r = runP5aFixture({ newStatus: null, oldUrl: null });
  assert.equal(r.rc, 3, r.out);
  assert.match(r.out, /p5a_plan=REFUSED marketplace_database=unknown .*there is no default/);
  assert.ok(!/ psql /.test(r.log), 'no psql call: ' + r.log);
});
