// Tests for the offline C6 ledger checker. FIXTURE_TESTED, synthetic data only (temp dirs, no database, no network).
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, symlinkSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkDatabase, parseRows, runCheck, main, sha256Hex, InputError } from './c6-ledger-check.mjs';

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), 'c6-ledger-check.mjs');
const TS = '2027-01-01 10:00:00+00';
const made = [];
function tree(n) {
  const dir = mkdtempSync(join(tmpdir(), 'c6-'));
  made.push(dir);
  const sql = {};
  for (let i = 0; i < n; i++) {
    const name = `2027010100${String(i).padStart(4, '0')}_m${i}`;
    mkdirSync(join(dir, name));
    sql[name] = `-- migration ${i}\nSELECT ${i};\n`;
    writeFileSync(join(dir, name, 'migration.sql'), sql[name]);
  }
  writeFileSync(join(dir, 'migration_lock.toml'), 'provider = "postgresql"\n');
  const names = Object.keys(sql);
  const rows = names.map((k) => `${k}|${sha256Hex(sql[k])}|${TS}|`);
  return { dir, names, rows };
}
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }); });
const input = (t, over = {}, rows = t.rows) => ({ databases: { db: { rows: rows.join('\n'), tree: t.dir, expectRows: t.names.length, notValid: 0, ...over } } });
const run = (inp, flags) => runCheck(inp, '/', flags);
const failsWith = (r, re) => r.databases.db.fails.some((f) => re.test(f));

for (const n of [2, 3, 12]) {
  test(`happy path passes for ${n} rows`, () => {
    const t = tree(n);
    const r = run(input(t));
    assert.equal(r.pass, true);
    assert.deepEqual(r.databases.db.metrics, { ledger_rows: n, unfinished: 0, checksum_mismatches: 0, not_valid: 0, dirs_per_database: 1 });
  });
}
test('empty ledger fails (G8)', () => {
  const t = tree(2);
  const r = run(input(t, {}, []));
  assert.equal(r.pass, false); assert.ok(failsWith(r, /empty/));
  assert.equal(r.databases.db.metrics.dirs_per_database, null);
});
test('short ledger fails', () => {
  const t = tree(3);
  const r = run(input(t, {}, t.rows.slice(0, 2)));
  assert.equal(r.pass, false); assert.ok(failsWith(r, /ledger_rows 2 != expected 3/));
});
test('checksum mismatch fails', () => {
  const t = tree(3);
  const rows = [...t.rows]; rows[1] = rows[1].replace(/\|[0-9a-f]{64}\|/, `|${'0'.repeat(64)}|`);
  const r = run(input(t, {}, rows));
  assert.equal(r.pass, false); assert.equal(r.databases.db.metrics.checksum_mismatches, 1);
});
test('truncated 12-char checksum fails', () => {
  const t = tree(2);
  const rows = t.rows.map((x) => x.replace(/\|([0-9a-f]{12})[0-9a-f]{52}\|/, '|$1|'));
  assert.equal(run(input(t, {}, rows)).pass, false);
});
test('unfinished row fails', () => {
  const t = tree(3);
  const rows = [...t.rows]; rows[0] = rows[0].replace(TS, '');
  const r = run(input(t, {}, rows));
  assert.equal(r.pass, false); assert.equal(r.databases.db.metrics.unfinished, 1);
});
test('rolled-back row fails', () => {
  const t = tree(3);
  const rows = [...t.rows]; rows[2] = `${rows[2]}${TS}`;
  const r = run(input(t, {}, rows));
  assert.equal(r.pass, false); assert.equal(r.databases.db.metrics.unfinished, 1);
});
test('NOT VALID > 0 fails, and flag overrides file', () => {
  const t = tree(2);
  assert.equal(run(input(t, { notValid: 1 })).pass, false);
  const flags = { expectRows: new Map(), notValid: new Map([['db', 2]]), notValidAll: null };
  assert.equal(run(input(t), flags).pass, false);
});
test('duplicate name fails', () => {
  const t = tree(3);
  const r = run(input(t, {}, [...t.rows, t.rows[0]]));
  assert.equal(r.pass, false); assert.ok(failsWith(r, /duplicate/));
});
test('duplicate name cannot hide a missing directory', () => {
  const t = tree(3);
  const r = run(input(t, {}, [t.rows[0], t.rows[0], t.rows[1]]));
  assert.equal(r.pass, false); assert.ok(failsWith(r, /no ledger row/));
});
test('extra unknown row fails', () => {
  const t = tree(2);
  const r = run(input(t, { expectRows: 3 }, [...t.rows, `zz_unknown|${'a'.repeat(64)}|${TS}|`]));
  assert.equal(r.pass, false); assert.ok(failsWith(r, /not in the tree/));
});
test('expected row count must equal the tree size', () => {
  const t = tree(2);
  assert.equal(run(input(t, { expectRows: 5 })).pass, false);
});
test('precomputed name|sha256 pairs work', () => {
  const t = tree(2);
  const expected = t.rows.map((x) => x.split('|').slice(0, 2).join('|'));
  const inp = { databases: { db: { rows: t.rows, expected, expectRows: 2, notValid: 0 } } };
  assert.equal(run(inp).pass, true);
});
test('malformed input throws InputError', () => {
  const t = tree(2);
  assert.throws(() => run({}), InputError);
  assert.throws(() => run(input(t, { notValid: undefined })), InputError);
  assert.throws(() => run(input(t, { expectRows: undefined })), InputError);
  assert.throws(() => parseRows('only|three|fields'), InputError);
  assert.throws(() => run({ databases: { db: { rows: '', tree: t.dir, expected: [], expectRows: 0, notValid: 0 } } }), InputError);
});
test('CLI: exit codes 0, 1 and 2, and no secret-like output', () => {
  const t = tree(3);
  const f = join(t.dir, '..', `c6-in-${process.pid}.json`); made.push(f);
  writeFileSync(f, JSON.stringify(input(t)));
  const ok = spawnSync(process.execPath, [SCRIPT, f], { encoding: 'utf8' });
  assert.equal(ok.status, 0); assert.match(ok.stdout, /PASS/);
  const bad = spawnSync(process.execPath, [SCRIPT, f, '--expect-rows', 'db=4'], { encoding: 'utf8' });
  assert.equal(bad.status, 1); assert.match(bad.stdout, /FAIL/);
  const nv = spawnSync(process.execPath, [SCRIPT, f, '--not-valid', '1'], { encoding: 'utf8' });
  assert.equal(nv.status, 1);
  writeFileSync(f, '{not json');
  const mal = spawnSync(process.execPath, [SCRIPT, f], { encoding: 'utf8' });
  assert.equal(mal.status, 2); assert.match(mal.stderr, /malformed/);
  assert.equal(spawnSync(process.execPath, [SCRIPT], { encoding: 'utf8' }).status, 2);
  assert.equal(spawnSync(process.execPath, [SCRIPT, f, '--bogus'], { encoding: 'utf8' }).status, 2);
});
test('main returns 2 for a missing file', () => {
  assert.equal(main(['/nonexistent/c6.json'], () => {}, () => {}), 2);
});
// M1 (review 363): finished_at must be timestamp-shaped, not merely non-empty.
for (const junk of ['NULL', '(null)', 'null', '\\N', 'x', '-', '2027-01-01', '2027-01-01 ', 'yesterday', '2027-13-01 10:00:00+00x']) {
  test(`finished_at ${JSON.stringify(junk)} counts as unfinished`, () => {
    const t = tree(3);
    const rows = [...t.rows]; rows[0] = rows[0].replace(`|${TS}|`, `|${junk}|`);
    const r = run(input(t, {}, rows));
    assert.equal(r.pass, false); assert.equal(r.databases.db.metrics.unfinished, 1);
  });
}
for (const ok of ['2026-12-01 10:22:33.123+00', '2026-12-01T10:22:33Z', '2026-12-01T10:22:33.123456Z', '2026-12-01 10:22:33+02:00', '2026-12-01 10:22:33.5-0530', '2026-12-01 10:22:33']) {
  test(`finished_at ${JSON.stringify(ok)} counts as finished`, () => {
    const t = tree(3);
    const rows = [...t.rows]; rows[0] = rows[0].replace(`|${TS}|`, `|${ok}|`);
    const r = run(input(t, {}, rows));
    assert.equal(r.pass, true); assert.equal(r.databases.db.metrics.unfinished, 0);
  });
}
// L1 (review 363): an unreadable migration.sql is malformed input (exit 2), not a stack trace.
test('migration.sql that is a directory throws InputError', () => {
  const t = tree(2);
  rmSync(join(t.dir, t.names[0], 'migration.sql'));
  mkdirSync(join(t.dir, t.names[0], 'migration.sql'));
  assert.throws(() => run(input(t)), InputError);
});
// L2 (review 363): a symlinked migration directory must not be silently skipped.
test('symlinked migration directory throws InputError', () => {
  const t = tree(2);
  const other = mkdtempSync(join(tmpdir(), 'c6-link-')); made.push(other);
  mkdirSync(join(other, 'real')); writeFileSync(join(other, 'real', 'migration.sql'), 'SELECT 9;\n');
  symlinkSync(join(other, 'real'), join(t.dir, '20270101009999_link'));
  assert.throws(() => run(input(t)), InputError);
});
// Review 368: symlinked migration.sql and symlinked tree root are refused; impossible dates are not "finished".
test('symlinked migration.sql throws InputError', () => {
  const t = tree(2);
  const other = mkdtempSync(join(tmpdir(), 'c6-flink-')); made.push(other);
  writeFileSync(join(other, 'x.sql'), 'SELECT 1;\n');
  rmSync(join(t.dir, t.names[0], 'migration.sql'));
  symlinkSync(join(other, 'x.sql'), join(t.dir, t.names[0], 'migration.sql'));
  assert.throws(() => run(input(t)), InputError);
});
test('symlinked tree root throws InputError, the real tree still passes', () => {
  const t = tree(2);
  const holder = mkdtempSync(join(tmpdir(), 'c6-root-')); made.push(holder);
  const link = join(holder, 'migrations');
  symlinkSync(t.dir, link);
  assert.throws(() => run(input(t, { tree: link })), InputError);
  assert.equal(run(input(t)).pass, true);
});
for (const bad of ['2026-02-30 10:00:00+00', '2027-02-29T10:00:00Z', '2026-13-01 10:00:00', '2026-00-10 10:00:00', '2026-01-00 10:00:00', '2026-04-31 10:00:00', '2026-01-01 24:00:00', '2026-01-01 10:60:00', '2026-01-01 10:00:60']) {
  test(`impossible finished_at ${bad} counts as unfinished`, () => {
    const t = tree(3);
    const rows = [...t.rows]; rows[0] = rows[0].replace(`|${TS}|`, `|${bad}|`);
    const r = run(input(t, {}, rows));
    assert.equal(r.pass, false); assert.equal(r.databases.db.metrics.unfinished, 1);
  });
}
test('leap day 2028-02-29 counts as finished', () => {
  const t = tree(2);
  const rows = [...t.rows]; rows[0] = rows[0].replace(`|${TS}|`, '|2028-02-29 10:00:00+00|');
  assert.equal(run(input(t, {}, rows)).pass, true);
});

// Review 20270101T0616Z (deepseek) M1: impossible timezone offsets are not "finished"; valid offset forms stay finished.
for (const bad of ['2027-01-01 10:00:00+99:99', '2027-01-01 10:00:00+24:00', '2027-01-01 10:00:00+15:00', '2027-01-01 10:00:00-14:01', '2027-01-01 10:00:00+14:30', '2027-01-01 10:00:00+05:60', '2027-01-01 10:00:00+0560', '2027-01-01 10:00:00-99', '2027-01-01T10:00:00+2400']) {
  test(`impossible offset in finished_at ${bad} counts as unfinished`, () => {
    const t = tree(3);
    const rows = [...t.rows]; rows[0] = rows[0].replace(`|${TS}|`, `|${bad}|`);
    const r = run(input(t, {}, rows));
    assert.equal(r.pass, false); assert.equal(r.databases.db.metrics.unfinished, 1);
  });
}
for (const good of ['2027-01-01 10:00:00+00', '2027-01-01 10:00:00Z', '2027-01-01T10:00:00+0000', '2027-01-01 10:00:00+05:30', '2027-01-01 10:00:00+0530', '2027-01-01 10:00:00-08', '2027-01-01 10:00:00+14:00', '2027-01-01 10:00:00-14:00', '2027-01-01 10:00:00.123456+13:45', '2027-01-01 10:00:00']) {
  test(`valid offset form in finished_at ${good} counts as finished`, () => {
    const t = tree(2);
    const rows = [...t.rows]; rows[0] = rows[0].replace(`|${TS}|`, `|${good}|`);
    assert.equal(run(input(t, {}, rows)).pass, true);
  });
}
// L1: the message must not claim more than the check does; a symlinked ancestor (e.g. macOS /tmp) is not refused.
test('symlinked tree root message says only what it checks', () => {
  const t = tree(2);
  const holder = mkdtempSync(join(tmpdir(), 'c6-root-')); made.push(holder);
  const link = join(holder, 'migrations');
  symlinkSync(t.dir, link);
  assert.throws(() => run(input(t, { tree: link })), (e) => e instanceof InputError && /tree root is a symlink/.test(e.message) && !/behind/.test(e.message));
});
test('tree reached through a symlinked ancestor directory is accepted (documented scope)', () => {
  const t = tree(2);
  const holder = mkdtempSync(join(tmpdir(), 'c6-anc-')); made.push(holder);
  const anc = join(holder, 'anc');
  symlinkSync(dirname(t.dir), anc);
  assert.equal(run(input(t, { tree: join(anc, t.dir.split('/').pop()) })).pass, true);
});
// L2: a symlinked CLI invocation must still run main (not exit 0 silently).
test('CLI invoked through a symlink still runs and reports gates', () => {
  const t = tree(3);
  const holder = mkdtempSync(join(tmpdir(), 'c6-cli-')); made.push(holder);
  const f = join(holder, 'in.json');
  writeFileSync(f, JSON.stringify(input(t)));
  const link = join(holder, 'c6-link.mjs');
  symlinkSync(SCRIPT, link);
  const ok = spawnSync(process.execPath, [link, f], { encoding: 'utf8' });
  assert.equal(ok.status, 0); assert.match(ok.stdout, /PASS/);
  const bad = spawnSync(process.execPath, [link, f, '--expect-rows', 'db=4'], { encoding: 'utf8' });
  assert.equal(bad.status, 1); assert.match(bad.stdout, /FAIL/);
});
