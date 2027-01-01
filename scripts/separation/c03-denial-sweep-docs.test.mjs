// AH-C2 criterion 3 (C03): the Marketplace and Provider rolecheck documents carry the same R1 per-table catalog sweep as the Platform document, so
// `denials_checked` counts every (role, foreign object) denial deterministically (coordinator ruling A7 item 4, threshold 123 unchanged, never lowered).
// Pure file reads and a stubbed `docker`: no AWS, no tofu, no real database. Nothing here is C03 evidence; C03 stays NOT MET until a MEASURED TEST record exists.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync, chmodSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONFIGS, foreignLoginRoles } from './rolecheck-matrix.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const dir = join(here, '../../infra/tofu/live/staging/frankfurt/agent-roles');
const rd = (n) => readFileSync(join(dir, n), 'utf8');
const code = (x) => x.split('\n').filter((l) => !/^\s*(#|--)/.test(l)).join('\n');
const platform = rd('platformsplit-roles-check.sh');
// a shell function defined as `NAME() { ... }` over consecutive lines, up to the line that ends with `; }`
function fn(src, name) {
  const lines = src.split('\n'); const i = lines.findIndex((l) => l.startsWith(`${name}() {`)); assert.ok(i >= 0, `${name} defined`);
  const out = []; for (let k = i; k < lines.length; k++) { out.push(lines[k]); if (/; \}\s*$/.test(lines[k])) break; } return out.join('\n');
}

const DOCS = [
  { key: 'marketplace', file: 'marketplacesplit-roles-check.sh', bagKeys: ['kiorly_marketplace_migrator_password', 'kiorly_marketplace_runtime_password', 'kiorly_marketplace_jobs_password', 'kiorly_marketplace_password'], db: 'kiorly_marketplace' },
  { key: 'provider', file: 'providersplit-roles-check.sh', bagKeys: ['kiorly_provider_migrator_password', 'kiorly_provider_runtime_password', 'kiorly_provider_jobs_password', 'kiorly_provider_password'], db: 'kiorly_provider' },
];

function harness(script, params, { dockerBody, bag, extraEnv = {} }) {
  const root = mkdtempSync(join(tmpdir(), 'c03sw-'));
  const bin = join(root, 'bin'); mkdirSync(bin);
  const put = (n, body) => { writeFileSync(join(bin, n), `#!/bin/bash\n${body}\n`); chmodSync(join(bin, n), 0o755); };
  put('docker', `echo "$@" >> "${root}/docker.log"\n${dockerBody}`);
  writeFileSync(join(root, 'kxlib.sh'), `KX_ENV=test\nkx_secret_get() { printf '%s' '${bag}'; }\n`);
  let t = script; for (const [k, v] of Object.entries(params)) t = t.replaceAll(`{{${k}}}`, v);
  writeFileSync(join(root, 'run.sh'), t);
  const r = spawnSync('bash', [join(root, 'run.sh')], { encoding: 'utf8', env: { PATH: `${bin}:${process.env.PATH}`, KX_LIB: join(root, 'kxlib.sh'), KX_PG_CONTAINER: 'stub', ...extraEnv } });
  const log = existsSync(join(root, 'docker.log')) ? readFileSync(join(root, 'docker.log'), 'utf8') : '';
  rmSync(root, { recursive: true, force: true });
  return { status: r.status, out: `${r.stdout}${r.stderr}`, log };
}
const row = (out, re) => out.split('\n').filter((l) => re.test(l));

for (const d of DOCS) {
  const src = rd(d.file);
  const cfg = CONFIGS.find((c) => c.key === d.key);
  const foreign = foreignLoginRoles(cfg);
  const bag = JSON.stringify(Object.fromEntries(d.bagKeys.map((k) => [k, 'x'])));
  // canned answers for every read-only query the document makes; the sweep answer, foreign login count, table count and ledger presence come from the environment
  const dockerBody = 'last="${@: -1}"\ncase "$*" in *" -h postgres "*) cat >/dev/null; case "$STUB_LOGIN" in ok) ;; *) echo "ERROR:  $STUB_LOGIN" >&2;; esac; exit 0;; esac\n'
    + `case "$last" in "select 1") echo 1;; *"count(*) from pg_database where datname"*) echo 1;; *"count(*), count(*) filter"*) echo "\${STUB_SWEEP:-5|0}";; *"rolname in ('${foreign[0]}'"*) echo "\${STUB_FOREIGN:-6}";; `
    + '*"string_agg(datname"*) echo "other_db";; "show server_version") echo 18;; *"information_schema.tables"*) echo "${STUB_UT:-3}";; *"to_regclass"*) echo "${STUB_HAS:-t}";; *) echo MISMATCH;; esac';
  const run = (env = {}, view = 'all', phase = 'bridge') => harness(src, { view, phase }, { dockerBody, bag, extraEnv: { STUB_LOGIN: 'ok', ...env } });

  test(`${d.key}: the four R1 sweep cells exist, read from the catalog, and add their cell count to denials_checked (same shape as the Platform document)`, () => {
    const c = code(src);
    for (const id of ['sweepA', 'sweepB', 'sweepC', 'sweepL']) assert.match(c, new RegExp(`SW ${id} `), id);
    assert.match(c, /DN=\$\(\(DN\+cells\)\)/);
    assert.match(c, /SWC=\$\(\(SWC\+cells\)\)/);
    assert.match(c, /FAIL=\$\(\(FAIL\+viol\)\)/);
    // the sweep cell queries are the Platform ones (same four role/privilege rules), with the own-database role names
    for (const id of ['sweepA', 'sweepB', 'sweepC', 'sweepL']) {
      const mine = src.split('\n').find((l) => l.trim().startsWith(`SW ${id} `)); const theirs = platform.split('\n').find((l) => l.trim().startsWith(`SW ${id} `));
      assert.ok(mine && theirs, id); assert.equal(mine.replace(/ (noTables|noLedger)$/, '').replace(/\s+/g, ' ').trim(), theirs.replace(/\s+/g, ' ').trim(), `${id} query identical to the Platform sweep`);
    }
  });

  test(`${d.key}: the foreign login list is the matrix config list (six roles of the other two databases) and their presence is a counted assertion`, () => {
    assert.equal(foreign.length, 6);
    for (const r of foreign) assert.ok(src.includes(r), `foreign login ${r}`);
    assert.match(src, /^FQ="\$\(for f in \$FOREIGN; do printf "'%s'," "\$f"; done \| sed 's\/,\$\/\/'\)"$/m);
    assert.match(src, /^FOREIGN="/m);
    assert.match(src, /CA c33 g 6 "select count\(\*\) from pg_roles where rolname in \(\$FQ\)" postgres/, 'fewer than 6 foreign logins is a finding, so the sweep can never shrink silently');
  });

  test(`${d.key}: evidence wording and the denials_breakdown line say the 123 threshold is met by the per-table catalog sweep, never by refused statements`, () => {
    assert.match(src, /The 123 threshold is met by the per-table catalog sweep, NEVER by refused statements alone/);
    assert.match(src, /per-table catalog sweep", not "negative tests"/);
    assert.match(src, /note "denials_breakdown per_table_catalog_sweep_cells=\$SWC catalog_absence_checks=\$CD refused_statements=\$BD/);
    assert.match(src, /echo "SUMMARY view=\$V grants_checked=\$GR denials_checked=\$DN failures=\$FAIL catalog_checks=\$CAT/, 'the SUMMARY line the verifier reads keeps its counters');
  });

  test(`${d.key}: denials_checked = sweep cells + catalog absence checks + refused statements, and the sweep is the bulk of it`, () => {
    const r = run({ STUB_SWEEP: '7|0' });
    const b = row(r.out, /^denials_breakdown /)[0]; assert.ok(b, r.out);
    const m = Object.fromEntries(b.split(' ').slice(1).map((kv) => kv.split('=')));
    const s = Object.fromEntries(row(r.out, /^SUMMARY /)[0].split(' ').slice(1).map((kv) => kv.split('=')));
    assert.equal(m.per_table_catalog_sweep_cells, '28', '4 sweep cells x 7 stub cells each');
    assert.equal(Number(s.denials_checked), Number(m.per_table_catalog_sweep_cells) + Number(m.catalog_absence_checks) + Number(m.refused_statements));
    assert.ok(Number(m.refused_statements) > 0 && Number(m.catalog_absence_checks) > 0);
  });

  test(`${d.key}: sweep guard: a non-numeric answer and violations are findings, a positive cell count with 0 violations passes`, () => {
    for (const [sw, re] of [['abc|x', /sweep FAIL\(got=abc\|x\)/], ['|', /sweep FAIL\(got=\|\)/], ['5|2', /sweep d cells=5 violations=2 FAIL\(violations=2\)/]]) {
      const r = run({ STUB_SWEEP: sw });
      for (const id of ['sweepA', 'sweepB', 'sweepC', 'sweepL']) assert.match(row(r.out, new RegExp(`^${id} `))[0], re, `${id} with ${sw}`);
      assert.equal(r.status, 1, r.out); assert.match(r.out, /RESULT FAIL/);
    }
    const ok = run({ STUB_SWEEP: '5|0' });
    for (const id of ['sweepA', 'sweepB', 'sweepC', 'sweepL']) assert.match(row(ok.out, new RegExp(`^${id} `))[0], /sweep d cells=5 violations=0 PASS$/);
  });

  test(`${d.key}: fewer than 6 foreign logins present is a finding (exit non-zero), never a shrunken pass`, () => {
    for (const n of [0, 3, 5, 7]) { const r = run({ STUB_FOREIGN: String(n) }); assert.notEqual(r.status, 0, `foreign=${n}`); assert.match(r.out, /^c33 cat g expect=\[6\] FAIL/m); assert.doesNotMatch(r.out, /RESULT PASS/); }
    assert.match(run({ STUB_FOREIGN: '6' }).out, /^c33 cat g expect=\[6\] PASS/m);
  });

  test(`${d.key}: the negative view does not run the sweep and keeps its counters`, () => {
    const r = run({}, 'negative'); assert.doesNotMatch(r.out, /^sweep[ABCL] /m);
    assert.match(r.out, /per_table_catalog_sweep_cells=0 /);
  });
}

test('marketplace: on the empty B1 database (no tables) the sweep is SKIP_TABLE_ABSENT and counted in skipped_table_absent, never a pass; with tables cells=0 is a finding', () => {
  const src = rd('marketplacesplit-roles-check.sh');
  const cfg = CONFIGS.find((c) => c.key === 'marketplace'); const foreign = foreignLoginRoles(cfg);
  const bag = JSON.stringify({ kiorly_marketplace_migrator_password: 'a', kiorly_marketplace_runtime_password: 'b', kiorly_marketplace_jobs_password: 'c' });
  const dockerBody = 'last="${@: -1}"\ncase "$*" in *" -h postgres "*) cat >/dev/null; exit 0;; esac\n'
    + `case "$last" in *"count(*) from pg_database where datname"*) echo 1;; *"count(*), count(*) filter"*) echo "\${STUB_SWEEP:-0|0}";; *"rolname in ('${foreign[0]}'"*) echo 6;; *"string_agg(datname"*) echo other_db;; "show server_version") echo 18;; *"information_schema.tables"*) echo "\${STUB_UT:-0}";; *"to_regclass"*) echo "\${STUB_HAS:-f}";; *) echo MISMATCH;; esac`;
  const run = (env) => harness(src, { view: 'all', phase: 'bridge' }, { dockerBody, bag, extraEnv: env });
  let r = run({ STUB_UT: '0', STUB_SWEEP: '0|0', STUB_HAS: 'f' });
  for (const id of ['sweepA', 'sweepB', 'sweepC', 'sweepL']) assert.match(row(r.out, new RegExp(`^${id} `))[0], /^sweep[ABCL] SKIP_TABLE_ABSENT sweep cells=0$/, id);
  assert.match(r.out, /per_table_catalog_sweep_cells=0 /);
  assert.match(r.out, /skipped_table_absent=(\d+)/); assert.ok(Number(r.out.match(/skipped_table_absent=(\d+)/)[1]) >= 4);
  r = run({ STUB_UT: '3', STUB_SWEEP: '0|0', STUB_HAS: 't' });
  for (const id of ['sweepA', 'sweepB', 'sweepC', 'sweepL']) assert.match(row(r.out, new RegExp(`^${id} `))[0], /sweep FAIL\(got=0\|0\)$/, `${id}: cells=0 with tables present`);
  assert.equal(r.status, 1, r.out);
  r = run({ STUB_UT: '3', STUB_SWEEP: '4|0', STUB_HAS: 'f' });
  assert.match(row(r.out, /^sweepL /)[0], /sweep d cells=4 violations=0 PASS$/, 'the ledger sweep uses the same query rows; its skip applies only when the query itself returns 0 cells and the ledger is absent');
  r = run({ STUB_UT: '3', STUB_SWEEP: '0|1', STUB_HAS: 'f' });
  assert.match(row(r.out, /^sweepA /)[0], /sweep FAIL\(got=0\|1\)$/, 'cells=0 with a violation is never skipped');
});

test('provider: the sweep is the Platform helper byte for byte (SW function), so the two documents count sweep cells the same way', () => {
  const src = rd('providersplit-roles-check.sh');
  assert.equal(fn(src, 'SW'), fn(platform, 'SW'));
  assert.equal(fn(src, 'CA'), fn(platform, 'CA'), 'CA counts catalog absence checks (CD) the same way');
});

test('no secret, account id, tracing or terraform interpolation introduced by the sweep', () => {
  for (const d of DOCS) {
    const s = rd(d.file);
    assert.doesNotMatch(s, /\b\d{12}\b|arn:aws|(AKIA|ASIA)[A-Z0-9]{12,}/);
    assert.doesNotMatch(s, /set -x|echo[^\n]*\$pw[mrjo]\b|echo[^\n]*\$pg\b|note[^\n]*\$pw[mrjo]\b/);
    assert.doesNotMatch(s.replace(/\$\{(KX_(LIB|PG_CONTAINER)):-[^}]*\}/g, ''), /\$\{(var|local|path|data|each|module)\./);
    assert.match(s, /PGOPTIONS='-c default_transaction_read_only=on/);
  }
});

// ---- OPT-IN strict mode (review 349 Low 1): REQUIRE_DENIAL_FLOOR, default OFF, output unchanged when unset ----
const sumOf = (out) => Object.fromEntries(row(out, /^SUMMARY /)[0].split(' ').slice(1).map((kv) => kv.split('=')));
for (const d of DOCS) {
  const src = rd(d.file);
  const cfg = CONFIGS.find((c) => c.key === d.key); const foreign = foreignLoginRoles(cfg);
  const bag = JSON.stringify(Object.fromEntries(d.bagKeys.map((k) => [k, 'x'])));
  const dockerBody = 'last="${@: -1}"\ncase "$*" in *" -h postgres "*) cat >/dev/null; case "$STUB_LOGIN" in ok) ;; *) echo "ERROR:  $STUB_LOGIN" >&2;; esac; exit 0;; esac\n'
    + `case "$last" in "select 1") echo 1;; *"count(*) from pg_database where datname"*) echo 1;; *"count(*), count(*) filter"*) echo "\${STUB_SWEEP:-5|0}";; *"rolname in ('${foreign[0]}'"*) echo "\${STUB_FOREIGN:-6}";; `
    + '*"string_agg(datname"*) echo "other_db";; "show server_version") echo 18;; *"information_schema.tables"*) echo "${STUB_UT:-3}";; *"to_regclass"*) echo "${STUB_HAS:-t}";; *) echo MISMATCH;; esac';
  const run = (env = {}) => harness(src, { view: 'all', phase: 'bridge' }, { dockerBody, bag, extraEnv: { STUB_LOGIN: 'ok', ...env } });

  test(`${d.key}: strict mode is documented in the header and off by default (no REQUIRE_DENIAL_FLOOR output change)`, () => {
    assert.match(src, /OPT-IN strict mode[^\n]*default OFF[^\n]*REQUIRE_DENIAL_FLOOR=123/);
    assert.match(src, /UNVERIFIED until a measured TEST run/);
    const a = run(); const b = run({ REQUIRE_DENIAL_FLOOR: '' });
    assert.equal(a.out, b.out, 'empty value = unset = identical output'); assert.doesNotMatch(a.out, /strict/);
  });

  // The stub answers only the sweep and a few catalog reads (other catalog rows print MISMATCH), so the baseline run already carries failures; strict mode is measured as a DELTA on top of that baseline.
  test(`${d.key}: strict mode adds exactly one finding below the floor and none at or above it (floor taken from a measured stub run)`, () => {
    const base = run(); const bs = sumOf(base.out); const dn = Number(bs.denials_checked); const f0 = Number(bs.failures);
    let r = run({ REQUIRE_DENIAL_FLOOR: String(dn + 1) });
    assert.match(r.out, new RegExp(`^strict FAIL denials_checked=${dn} below REQUIRE_DENIAL_FLOOR=${dn + 1}$`, 'm')); assert.equal(Number(sumOf(r.out).failures), f0 + 1); assert.equal(r.status, 1); assert.match(r.out, /RESULT FAIL/);
    r = run({ REQUIRE_DENIAL_FLOOR: String(dn) }); assert.doesNotMatch(r.out, /strict/); assert.equal(Number(sumOf(r.out).failures), f0, 'at the floor: no extra finding');
    // a big database (about 2594 denials, an estimate): the real floor 123 adds nothing; below-floor logic does not fire
    const big = run({ STUB_SWEEP: '650|0' }); const bigDn = Number(sumOf(big.out).denials_checked); assert.ok(bigDn >= 2594, big.out);
    r = run({ STUB_SWEEP: '650|0', REQUIRE_DENIAL_FLOOR: '123' }); assert.doesNotMatch(r.out, /strict/); assert.equal(Number(sumOf(r.out).failures), Number(sumOf(big.out).failures));
    r = run({ STUB_SWEEP: '650|0', REQUIRE_DENIAL_FLOOR: String(bigDn + 1) }); assert.match(r.out, /^strict FAIL denials_checked=/m);
  });

  test(`${d.key}: a non-numeric REQUIRE_DENIAL_FLOOR is refused (exit 2) before any query`, () => {
    for (const v of ['abc', '12x', '123abc', '-1', '1e3', ' 123', '1.5', '0x10']) { const r = run({ REQUIRE_DENIAL_FLOOR: v }); assert.equal(r.status, 2, `${v}: ${r.out}`); assert.match(r.out, /refused: REQUIRE_DENIAL_FLOOR must be a whole number/); assert.equal(r.log, '', 'no docker call'); }
  });

  test(`${d.key}: an out-of-range REQUIRE_DENIAL_FLOOR is refused (exit 2, no query); 100000 accepted; a floor above the count still fails; 0 and empty stay no-ops`, () => {
    for (const v of ['99999999999999999999999', '9223372036854775808', '1000000000', '100001', '0000000123']) { const r = run({ REQUIRE_DENIAL_FLOOR: v }); assert.equal(r.status, 2, `${v}: ${r.out}`); assert.match(r.out, /refused: REQUIRE_DENIAL_FLOOR must be a whole number of at most 100000/); assert.equal(r.log, '', 'no docker call'); }
    const base = run(); const bs = sumOf(base.out); const dn = Number(bs.denials_checked);
    let r = run({ REQUIRE_DENIAL_FLOOR: '100000' }); assert.notEqual(r.status, 2); assert.match(r.out, new RegExp(`^strict FAIL denials_checked=${dn} below REQUIRE_DENIAL_FLOOR=100000$`, 'm'));
    r = run({ REQUIRE_DENIAL_FLOOR: String(dn + 1) }); assert.match(r.out, /^strict FAIL denials_checked=/m); assert.equal(r.status, 1);
    r = run({ REQUIRE_DENIAL_FLOOR: '0' }); assert.doesNotMatch(r.out, /strict/); assert.equal(Number(sumOf(r.out).failures), Number(bs.failures));
    assert.equal(run({ REQUIRE_DENIAL_FLOOR: '' }).out, base.out);
  });
}

test('marketplace strict mode: the empty B1 database (denials_checked below 123, skipped_table_absent above 0) gets no strict line by default, and FAILS strict (below the floor and skipped_table_absent above 0)', () => {
  const src = rd('marketplacesplit-roles-check.sh');
  const cfg = CONFIGS.find((c) => c.key === 'marketplace'); const foreign = foreignLoginRoles(cfg);
  const bag = JSON.stringify({ kiorly_marketplace_migrator_password: 'a', kiorly_marketplace_runtime_password: 'b', kiorly_marketplace_jobs_password: 'c' });
  const dockerBody = 'last="${@: -1}"\ncase "$*" in *" -h postgres "*) cat >/dev/null; exit 0;; esac\n'
    + `case "$last" in *"count(*) from pg_database where datname"*) echo 1;; *"count(*), count(*) filter"*) echo "0|0";; *"rolname in ('${foreign[0]}'"*) echo 6;; *"string_agg(datname"*) echo other_db;; "show server_version") echo 18;; *"information_schema.tables"*) echo 0;; *"to_regclass"*) echo f;; *) echo MISMATCH;; esac`;
  const run = (env = {}) => harness(src, { view: 'all', phase: 'bridge' }, { dockerBody, bag, extraEnv: env });
  // the stubbed login probes are not part of this test, so the baseline carries their failures; strict mode must add exactly the two strict findings on top
  const base = run(); const bs = sumOf(base.out); const dn = Number(bs.denials_checked); const sk = Number(bs.skipped_table_absent);
  assert.ok(dn < 123 && sk >= 4, `empty DB: denials_checked=${dn} skipped=${sk}`); assert.doesNotMatch(base.out, /strict/, 'default output has no strict line');
  let r = run({ REQUIRE_DENIAL_FLOOR: '123' });
  assert.match(r.out, new RegExp(`^strict FAIL denials_checked=${dn} below REQUIRE_DENIAL_FLOOR=123$`, 'm')); assert.match(r.out, new RegExp(`^strict FAIL skipped_table_absent=${sk} above 0$`, 'm'));
  assert.equal(Number(sumOf(r.out).failures), Number(bs.failures) + 2); assert.equal(r.status, 1); assert.match(r.out, /RESULT FAIL/);
  // skipped alone fails strict even when the floor is met (floor 1)
  r = run({ REQUIRE_DENIAL_FLOOR: '1' }); assert.equal(Number(sumOf(r.out).failures), Number(bs.failures) + 1); assert.doesNotMatch(r.out, /below REQUIRE_DENIAL_FLOOR/); assert.match(r.out, /^strict FAIL skipped_table_absent=/m);
  // HAS note (Low 2) is documented next to the helper
  assert.match(src, /# HAS note[^\n]*failed P[^\n]*table absent[^\n]*SKIPPED, never passed/);
});
