// Q-410 (SEPARATION-CRITERION C5, R8): fixture tests for the pure checker of the p5a plan row `marketplace_on_target_database`.
// Design: _docs/separation/Q410_C5_R8_SCRIPT_GUARD_DESIGN_2026-12-28.md. No database, no docker, no AWS; plan outputs are synthetic fixtures
// in the exact row format of `row()` in providersplit-switch2-lib.sh (`printf '%-36s %-5s %s\n'`).
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, writeFileSync, readFileSync, rmSync, symlinkSync, copyFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { checkMarketplaceTarget, ROW, TARGETS } from './p5a-marketplace-target-check.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const AR = join(here, '../../infra/tofu/live/staging/frankfurt/agent-roles');
const CLI = join(here, 'p5a-marketplace-target-check.mjs');

const fmt = (name, verdict, detail) => `${name.padEnd(36)} ${verdict.padEnd(5)} ${detail}`;
const plan = (...rows) => [
  'p5a mode=plan provider=running marketplace=running',
  fmt('table_state', 'INFO', 'ACTIVE (VerticalBooking)'),
  'state_before=ACTIVE',
  fmt('provider_not_on_marketplace_db', 'PASS', 'provider_database=kiorly_provider marketplace_database=platform'),
  fmt('provider_on_owner_database', 'PASS', 'kiorly_provider'),
  ...rows,
  fmt('owner_table_present', 'PASS', 'kiorly_provider columns=20 rows=9663'),
  fmt('host_deploy_lock_free', 'PASS', 'no deploy is running'),
  'p5a_plan=READY rows=24 failed=0',
].join('\n') + '\n';
const verdict = (text, opts) => checkMarketplaceTarget(text, opts);

test('PASS platform: the R8 stop does not fire', () => {
  const r = verdict(plan(fmt(ROW, 'PASS', 'platform')));
  assert.deepEqual({ ...r }, { verdict: 'PASS', value: 'platform', reason: 'ok' });
});

test('FAIL kiorly_marketplace: the current script prints PASS kiorly_marketplace after B3 and the checker refuses it', () => {
  const r = verdict(plan(fmt(ROW, 'PASS', 'kiorly_marketplace')));
  assert.equal(r.verdict, 'FAIL'); assert.equal(r.value, 'kiorly_marketplace'); assert.equal(r.reason, 'wrong-database');
});

test('FAIL kiorly_marketplace: the proposed script row FAIL <name> want=platform is a FAIL', () => {
  const r = verdict(plan(fmt(ROW, 'FAIL', 'kiorly_marketplace want=platform')));
  assert.equal(r.verdict, 'FAIL'); assert.equal(r.value, 'kiorly_marketplace'); assert.equal(r.reason, 'row-fail');
});

test('FAIL unknown: the proposed fail-closed row for an underivable database', () => {
  const r = verdict(plan(fmt(ROW, 'FAIL', 'unknown want=platform')));
  assert.equal(r.verdict, 'FAIL'); assert.equal(r.value, 'unknown'); assert.equal(r.reason, 'row-fail');
});

test('missing row: no row, a refused plan, empty text and a similarly named row all FAIL', () => {
  for (const text of [
    plan(),
    'p5a_plan=REFUSED marketplace_database=unknown (container kx-test-platform-api-1 is not running or has no DATABASE_URL; the target is derived from it, there is no default)\n',
    '',
    plan(fmt(`${ROW}_x`, 'PASS', 'platform')),
    plan(fmt(`x_${ROW}`, 'PASS', 'platform')),
  ]) {
    const r = verdict(text);
    assert.equal(r.verdict, 'FAIL', text); assert.equal(r.reason, 'missing', text); assert.equal(r.value, null, text);
  }
});

test('empty value: PASS with no database name FAILs', () => {
  for (const line of [fmt(ROW, 'PASS', ''), `${ROW} PASS`, `${ROW} PASS   `, `${ROW}       PASS  \t`]) {
    const r = verdict(plan(line));
    assert.equal(r.verdict, 'FAIL', JSON.stringify(line)); assert.equal(r.reason, 'empty', JSON.stringify(line));
  }
});

test('duplicate rows FAIL, even when both read PASS platform', () => {
  for (const pair of [[fmt(ROW, 'PASS', 'platform'), fmt(ROW, 'PASS', 'platform')], [fmt(ROW, 'PASS', 'platform'), fmt(ROW, 'FAIL', 'kiorly_marketplace want=platform')]]) {
    const r = verdict(plan(...pair));
    assert.equal(r.verdict, 'FAIL'); assert.equal(r.reason, 'duplicate'); assert.equal(r.value, null);
  }
});

test('malformed rows FAIL', () => {
  for (const line of [
    `${ROW}: PASS platform`,
    `${ROW} PASSED platform`,
    `${ROW} pass platform`,
    `${ROW} platform`,
    `${ROW}`,
    `${ROW} PASS platform kiorly_marketplace`,
    `${ROW} PASS plat form`,
    `${ROW} PASS platform;`,
    `${ROW} PASS "platform"`,
    `  ${ROW} PASS platform`,
    `${ROW}=PASS platform`,
  ]) {
    const r = verdict(plan(line));
    assert.equal(r.verdict, 'FAIL', JSON.stringify(line)); assert.equal(r.reason, 'malformed', JSON.stringify(line));
  }
});

test('INFO is not a PASS (a plan run with confirmTarget=none under the proposal)', () => {
  const r = verdict(plan(fmt(ROW, 'INFO', 'unconfirmed platform')));
  assert.equal(r.verdict, 'FAIL'); assert.equal(r.reason, 'not-pass');
});

test('exact name only: PLATFORM, platform_old and kiorly_platform FAIL', () => {
  for (const v of ['PLATFORM', 'platform_old', 'kiorly_platform']) {
    const r = verdict(plan(fmt(ROW, 'PASS', v)));
    assert.equal(r.verdict, 'FAIL', v); assert.equal(r.reason, 'wrong-database', v); assert.equal(r.value, v);
  }
});

test('the blockers list of a NOT_READY line is not a row', () => {
  const text = plan(fmt(ROW, 'FAIL', 'kiorly_marketplace want=platform')).replace('p5a_plan=READY rows=24 failed=0', `p5a_plan=NOT_READY rows=24 failed=1 blockers= ${ROW}`);
  const r = verdict(text);
  assert.equal(r.reason, 'row-fail'); assert.equal(r.value, 'kiorly_marketplace');
});

test('CRLF output (copied from a console) is read the same', () => {
  const r = verdict(plan(fmt(ROW, 'PASS', 'platform')).replace(/\n/g, '\r\n'));
  assert.equal(r.verdict, 'PASS'); assert.equal(r.value, 'platform');
});

test('bad input and bad expectation fail closed', () => {
  for (const x of [undefined, null, 42, Buffer.from('x'), {}]) assert.equal(verdict(x).reason, 'bad-input');
  for (const expect of ['', 'none', 'kiorly_platform', 'PLATFORM', null, 1]) {
    const r = verdict(plan(fmt(ROW, 'PASS', 'platform')), { expect });
    assert.equal(r.verdict, 'FAIL', String(expect)); assert.equal(r.reason, 'bad-expect', String(expect));
  }
});

test('expect defaults to platform; kiorly_marketplace only when a ruling passes it explicitly', () => {
  assert.deepEqual([...TARGETS], ['platform', 'kiorly_marketplace']);
  assert.equal(verdict(plan(fmt(ROW, 'PASS', 'kiorly_marketplace')), { expect: 'kiorly_marketplace' }).verdict, 'PASS');
  assert.equal(verdict(plan(fmt(ROW, 'PASS', 'platform')), { expect: 'kiorly_marketplace' }).reason, 'wrong-database');
});

test('result is frozen and the checker is deterministic', () => {
  const text = plan(fmt(ROW, 'PASS', 'platform'));
  const a = verdict(text); const b = verdict(text);
  assert.ok(Object.isFrozen(a)); assert.deepEqual(a, b);
});

const findBash = () => {
  for (const b of ['/bin/bash', 'bash']) if (spawnSync(b, ['-c', 'true']).status === 0) return b;
  return null;
};
const BASH = findBash();

test('the real row() of providersplit-switch2-lib.sh produces lines the checker reads', { skip: BASH ? false : 'needs bash' }, () => {
  const lib = readFileSync(join(AR, 'providersplit-switch2-lib.sh'), 'utf8');
  const fn = lib.match(/^NT=0; NF=0; BLOCK=""\nrow\(\) \{[\s\S]*?\n\}\n/m);
  assert.ok(fn, 'row() block found in the library');
  const run = (verdictWord, detail) => {
    const r = spawnSync(BASH, ['-c', `${fn[0]}\nrow ${ROW} ${verdictWord} "$1"`, 'x', detail], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr); return r.stdout;
  };
  assert.equal(verdict(run('PASS', 'platform')).verdict, 'PASS');
  assert.equal(verdict(run('PASS', 'kiorly_marketplace')).reason, 'wrong-database');
  assert.equal(verdict(run('FAIL', 'unknown want=platform')).reason, 'row-fail');
  assert.equal(verdict(run('PASS', '')).reason, 'empty');
});

test('CLI: exit 0 and one result line on PASS, exit 1 on FAIL, exit 2 without a file', () => {
  const d = mkdtempSync(join(tmpdir(), 'q410-'));
  try {
    const ok = join(d, 'ok.txt'); writeFileSync(ok, plan(fmt(ROW, 'PASS', 'platform')));
    const bad = join(d, 'bad.txt'); writeFileSync(bad, plan(fmt(ROW, 'PASS', 'kiorly_marketplace')));
    let r = spawnSync(process.execPath, [CLI, ok], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr); assert.equal(r.stdout, `${ROW}_check=PASS platform reason=ok\n`);
    r = spawnSync(process.execPath, [CLI, bad], { encoding: 'utf8' });
    assert.equal(r.status, 1); assert.equal(r.stdout, `${ROW}_check=FAIL kiorly_marketplace reason=wrong-database\n`);
    r = spawnSync(process.execPath, [CLI], { encoding: 'utf8' });
    assert.equal(r.status, 2);
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test('CLI: bare --expect without a value is a usage error (exit 2), never a silent default', () => {
  const d = mkdtempSync(join(tmpdir(), 'q410-'));
  try {
    const ok = join(d, 'ok.txt'); writeFileSync(ok, plan(fmt(ROW, 'PASS', 'platform')));
    for (const args of [[ok, '--expect'], ['--expect', ok], ['--expect']]) {
      const r = spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8' });
      assert.equal(r.status, 2, JSON.stringify(args)); assert.equal(r.stdout, '', JSON.stringify(args)); assert.match(r.stderr, /usage/, JSON.stringify(args));
    }
  } finally { rmSync(d, { recursive: true, force: true }); }
});

const cliThrough = (script, d) => {
  const good = join(d, 'good.txt'); writeFileSync(good, plan(fmt(ROW, 'PASS', 'platform')));
  const dup = join(d, 'dup.txt'); writeFileSync(dup, plan(fmt(ROW, 'PASS', 'platform'), fmt(ROW, 'PASS', 'platform')));
  let r = spawnSync(process.execPath, [script, dup], { encoding: 'utf8' });
  assert.equal(r.status, 1, `${script}: ${r.stderr}`); assert.equal(r.stdout, `${ROW}_check=FAIL none reason=duplicate\n`, script);
  r = spawnSync(process.execPath, [script, good, '--expect', 'none'], { encoding: 'utf8' });
  assert.equal(r.status, 1, `${script}: ${r.stderr}`); assert.equal(r.stdout, `${ROW}_check=FAIL none reason=bad-expect\n`, script);
  r = spawnSync(process.execPath, [script, good], { encoding: 'utf8' });
  assert.equal(r.status, 0, `${script}: ${r.stderr}`); assert.equal(r.stdout, `${ROW}_check=PASS platform reason=ok\n`, script);
};

test('CLI: a symlinked script path or a symlinked directory still runs the check (never a silent exit 0)', () => {
  const d = mkdtempSync(join(tmpdir(), 'q410-link-'));
  try {
    const link = join(d, 'check.mjs'); symlinkSync(CLI, link);
    cliThrough(link, d);
    const dir = join(d, 'sep'); symlinkSync(here, dir, 'dir');
    cliThrough(join(dir, 'p5a-marketplace-target-check.mjs'), d);
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test('CLI: a copy under /tmp (a symlink to /private/tmp on macOS) still runs the check', { skip: existsSync('/tmp') ? false : 'no /tmp' }, () => {
  const d = mkdtempSync('/tmp/q410-copy-');
  try {
    const copy = join(d, 'p5a-marketplace-target-check.mjs'); copyFileSync(CLI, copy);
    cliThrough(copy, d);
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test('CLI: an unresolvable invoked path fails closed with exit 2 and a message', () => {
  const src = `process.argv[1] = ${JSON.stringify(join(tmpdir(), 'q410-no-such-dir', 'check.mjs'))}; await import(${JSON.stringify(pathToFileURL(CLI).href)});`;
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', src], { encoding: 'utf8' });
  assert.equal(r.status, 2, r.stderr); assert.equal(r.stdout, ''); assert.match(r.stderr, /refused: .*script path/);
});

test('script row (Q-410): providersplit-p5a.sh matches its reviewed sha256 pin, the always-true row is gone and the row comes from target_row()', () => {
  const sh = readFileSync(join(AR, 'providersplit-p5a.sh'), 'utf8');
  const pin = readFileSync(join(AR, 'providersplit-p5a.tf'), 'utf8').match(/p5a_sha\s*=\s*"([0-9a-f]{64})"/)[1];
  assert.equal(createHash('sha256').update(sh).digest('hex'), pin);
  assert.ok(!sh.includes('row marketplace_on_target_database PASS "${market_db:-unknown}"'), 'the old always-true row is replaced');
  assert.match(sh, /^target_row\(\) \{/m); assert.match(sh, /^target_row$/m);
  assert.match(sh, /row marketplace_on_target_database PASS "\$market_db"$/m, 'PASS prints the derived name only, the one-token form this checker accepts');
});
