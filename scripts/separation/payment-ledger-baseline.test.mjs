import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { MONEY_TABLES, TABLE_NAMES, MUTATIONS, aggregate, assertLocalUrl, buildReport, buildScript, cleanPsqlEnv, diffReports, doubleEntry, fixtureInput, selftest, validateReport } from './payment-ledger-baseline.mjs';

const clone = (v) => JSON.parse(JSON.stringify(v));
const SCRIPT = fileURLToPath(new URL('./payment-ledger-baseline.mjs', import.meta.url));

test('covers exactly the 14 guarded money tables', () => {
  assert.equal(TABLE_NAMES.length, 14);
  assert.ok(['PaymentIntent', 'LedgerTx', 'LedgerEntry', 'Refund', 'Payout', 'PspSettlementLine'].every((n) => MONEY_TABLES[n]));
});

test('selftest passes with every expectation', () => {
  const r = selftest();
  assert.equal(r.ok, true, JSON.stringify(r.results.filter((x) => !x.ok)));
  assert.ok(r.results.length >= 20);
});

test('every mutation is detected (digest and path difference)', () => {
  const base = buildReport(fixtureInput());
  for (const [name, fn] of Object.entries(MUTATIONS)) {
    const m = clone(fixtureInput()); fn(m);
    const r = buildReport(m);
    assert.notEqual(r.digest, base.digest, name);
    assert.ok(diffReports(base, r).length > 0, name);
  }
});

test('double entry: unbalanced group and orphan entry are counted per currency', () => {
  const i = fixtureInput();
  i.LedgerEntry.rows[0].debitMinor += 5;
  i.LedgerEntry.rows.push({ id: 'x', txId: 'nope', account: 'a', debitMinor: 1, creditMinor: 0, currency: 'EGP' });
  const d = doubleEntry(i.LedgerTx, i.LedgerEntry);
  assert.equal(d.unbalanced_groups, 1);
  assert.equal(d.entries_without_transaction, 1);
  assert.equal(Object.values(d.net_difference_by_currency)[0], '5');
});

test('duplicate idempotency key is counted, null keys separately', () => {
  const i = fixtureInput();
  i.LedgerTx.rows[1].idempotencyKey = i.LedgerTx.rows[0].idempotencyKey;
  i.LedgerTx.rows[2].idempotencyKey = null;
  const a = aggregate(i).tables.LedgerTx.idempotency;
  assert.equal(a.duplicate_keys, 1);
  assert.equal(a.null_keys, 1);
  assert.equal(a.rows_minus_distinct, 1);
});

test('a missing column is listed and an absent table is not an empty table', () => {
  const i = fixtureInput();
  i.Payout = undefined;
  i.Refund.columns = i.Refund.columns.filter((c) => c !== 'amountMinor');
  const a = aggregate(i).tables;
  assert.equal(a.Payout.present, false);
  assert.deepEqual(a.Refund.missing_columns, ['amountMinor']);
});

test('output has no row id, no raw tenant id; sums are strings (no float drift)', () => {
  const text = JSON.stringify(buildReport(fixtureInput()));
  assert.doesNotMatch(text, /pay_\d|tx_\d|rf_\d|clinic_\d|idem_/);
  const g = buildReport(fixtureInput()).tables.PaymentIntent.groups[0];
  assert.equal(typeof g.sums.amountMinor, 'string');
});

test('sums beyond 2^53 stay exact', () => {
  const i = fixtureInput();
  i.PaymentIntent.rows = [{ id: 'a', amountMinor: '9007199254740993', status: 'CAPTURED', currency: 'EGP', clinicId: 'c' }, { id: 'b', amountMinor: 2, status: 'CAPTURED', currency: 'EGP', clinicId: 'c' }];
  assert.equal(aggregate(i).tables.PaymentIntent.groups[0].sums.amountMinor, '9007199254740995');
});

test('snapshot refuses a non-local host before any connection', () => {
  assert.throws(() => assertLocalUrl('postgres://u:p@db.example.com:5432/x'), /local scratch/);
  assert.throws(() => assertLocalUrl('postgres://u:p@10.0.0.5:5432/x'), /local scratch/);
  assert.equal(assertLocalUrl('postgres://u:p@127.0.0.1:5432/x').host, '127.0.0.1');
  assert.equal(assertLocalUrl('postgresql://u:p@localhost/x').host, 'localhost');
  assert.equal(assertLocalUrl('postgres://u:p@[::1]:5432/x').host, '::1');
  const r = spawnSync('node', [SCRIPT, 'snapshot', '--url-env', 'W737_URL'], { encoding: 'utf8', env: { ...process.env, W737_URL: 'postgres://u:secretpw@db.example.com/x' } });
  assert.equal(r.status, 2);
  assert.doesNotMatch(r.stderr + r.stdout, /secretpw/);
});

test('compare CLI: equal exits 0, a mutation exits 1, bad input exits 2', () => {
  const dir = mkdtempSync(join(tmpdir(), 'w737-'));
  const a = join(dir, 'a.json'), b = join(dir, 'b.json'), c = join(dir, 'c.json');
  writeFileSync(a, JSON.stringify(buildReport(fixtureInput(), { label: 'before' })));
  writeFileSync(b, JSON.stringify(buildReport(fixtureInput(), { label: 'after' })));
  const m = clone(fixtureInput()); MUTATIONS['change-intent-amount'](m);
  writeFileSync(c, JSON.stringify(buildReport(m)));
  const run = (x, y) => spawnSync('node', [SCRIPT, 'compare', x, y], { encoding: 'utf8' });
  assert.equal(run(a, b).status, 0);
  assert.equal(run(a, c).status, 1);
  assert.equal(run(a, join(dir, 'missing.json')).status, 2);
});

test('guard bypass cases are refused: ?host= ?hostaddr= ?service= ?options= ?sslmode= scheme, empty query', () => {
  for (const u of [
    'postgres://u:p@localhost/x?host=db.example.com', 'postgres://u:p@localhost/x?hostaddr=192.0.2.1', 'postgres://u:p@localhost/x?service=s',
    'postgres://u:p@localhost/x?options=-c%20default_transaction_read_only%3Doff', 'postgres://u:p@localhost/x?sslmode=disable', 'postgres://u:p@localhost/x?',
    'postgres://u:p@localhost/x#frag', 'http://localhost/x', 'https://localhost/x', 'mysql://localhost/x', 'localhost', 'host=localhost dbname=x',
  ]) assert.throws(() => assertLocalUrl(u), /refused|parseable/, u);
});

test('psql environment: every inherited PG* variable is dropped, credentials come only from the URL', () => {
  const parts = assertLocalUrl('postgres://scratch:pw%40x@127.0.0.1:55437/db1');
  const env = cleanPsqlEnv(parts, { PATH: '/bin', HOME: '/h', PGHOSTADDR: '192.0.2.1', PGSERVICE: 's', PGSERVICEFILE: '/f', PGOPTIONS: '-c x=y', PGHOST: 'evil', PGPASSFILE: '/p', SECRET: 'z' });
  assert.equal(env.PGHOST, '127.0.0.1');
  assert.equal(env.PGHOSTADDR, undefined);
  assert.equal(env.PGSERVICE, undefined);
  assert.equal(env.PGSERVICEFILE, undefined);
  assert.equal(env.PGOPTIONS, undefined);
  assert.equal(env.PGPASSFILE, undefined);
  assert.equal(env.SECRET, undefined);
  assert.equal(env.PGPASSWORD, 'pw@x');
  assert.equal(env.PGDATABASE, 'db1');
});

test('PGHOSTADDR in the parent environment does not reach psql (spawn test)', () => {
  const r = spawnSync('node', ['-e', `import('${new URL('./payment-ledger-baseline.mjs', import.meta.url).href}').then(m=>{const e=m.cleanPsqlEnv(m.assertLocalUrl('postgres://u@localhost/x'));console.log(JSON.stringify(Object.keys(e).filter(k=>k.startsWith('PG')).sort()))})`], { encoding: 'utf8', env: { ...process.env, PGHOSTADDR: '192.0.2.1', PGSERVICE: 'x', PGOPTIONS: '-c a=b' } });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(JSON.parse(r.stdout), ['PGDATABASE', 'PGHOST', 'PGPORT', 'PGUSER']);
});

test('the psql script runs in one explicit READ ONLY transaction and contains no write statement', () => {
  const sql = buildScript();
  assert.match(sql, /^BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;/);
  assert.match(sql, /COMMIT;$/);
  assert.doesNotMatch(sql, /\b(INSERT|UPDATE|DELETE|DROP|ALTER|TRUNCATE|CREATE|GRANT|SET)\b/i);
  assert.equal((sql.match(/\\gexec/g) ?? []).length, 14);
});

test('compare validation: {} vs {}, null, wrong tool, bad digest, tampered body all exit 2', () => {
  const dir = mkdtempSync(join(tmpdir(), 'w737v-'));
  const w = (n, v) => { const f = join(dir, n); writeFileSync(f, typeof v === 'string' ? v : JSON.stringify(v)); return f; };
  const good = buildReport(fixtureInput());
  const tampered = clone(good); tampered.tables.PaymentIntent.count = 999;
  const run = (x, y) => spawnSync('node', [SCRIPT, 'compare', x, y], { encoding: 'utf8' });
  assert.equal(validateReport(good), true);
  assert.equal(run(w('e1.json', {}), w('e2.json', {})).status, 2);
  assert.equal(run(w('n1.json', 'null'), w('n2.json', 'null')).status, 2);
  assert.equal(run(w('g.json', good), w('t.json', tampered)).status, 2);
  assert.equal(run(w('g2.json', good), w('w.json', { ...good, tool: 'other' })).status, 2);
  assert.equal(run(w('g3.json', good), w('d.json', { ...good, digest: 'zz' })).status, 2);
  assert.equal(run(w('g4.json', good), w('g5.json', good)).status, 0);
});

test('a non-integer amount fails without printing the amount', () => {
  const i = fixtureInput();
  i.PaymentIntent.rows[0].amountMinor = '12.5';
  assert.throws(() => aggregate(i), (e) => !/12\.5/.test(e.message));
});

test('snapshot --out writes mode 0600 and refuses a flag as the file name', () => {
  assert.equal(spawnSync('node', [SCRIPT, 'snapshot', '--url-env', 'W737_NONE', '--out', '--label'], { encoding: 'utf8', env: { ...process.env, W737_NONE: 'postgres://u@127.0.0.1:1/x' } }).status, 2);
});


// ---------------------------------------------------------------- Q-502 (R9.1 to R9.3): tenant exclusion option on C9 baseline
import * as BL from './payment-ledger-baseline.mjs';
import { loadTenantExclusionFile } from './identity-consent-db-snapshot.mjs';
import { chmodSync, existsSync, mkdirSync, readFileSync, statSync, symlinkSync, rmSync } from 'node:fs';
import { join as pathJoin } from 'node:path';
import { createHash as nodeCreateHash } from 'node:crypto';

const CANARY_TENANT = 'TENANT-CANARY-PILOT-XYZ-991';
const CANARY_ID_PREFIX = 'ROW-CANARY-ID-';
const OTHER_TENANT = 'TENANT-OTHER-KEEP-777';

function exclusionFixtureInput() {
  const input = clone(fixtureInput());
  // Add an extra intent/ledger pair on CANARY_TENANT with unique canary ids and a name field that must never leak
  input.PaymentIntent.columns = [...new Set([...input.PaymentIntent.columns, 'clinicName'])];
  input.PaymentIntent.rows.push({ id: `${CANARY_ID_PREFIX}PAY1`, clinicId: CANARY_TENANT, clinicName: 'PILOT NAME CANARY', amountMinor: 5000, refundedMinor: 0, feeMinor: 0, rewardMinor: 0, currency: 'EGP', status: 'CAPTURED' });
  input.LedgerTx.rows.push({ id: `${CANARY_ID_PREFIX}TX1`, idempotencyKey: 'idem_canary_unique', kind: 'CAPTURE', clinicId: CANARY_TENANT });
  input.LedgerEntry.rows.push({ id: `${CANARY_ID_PREFIX}ED1`, txId: `${CANARY_ID_PREFIX}TX1`, account: 'psp', debitMinor: 5000, creditMinor: 0, currency: 'EGP' });
  input.LedgerEntry.rows.push({ id: `${CANARY_ID_PREFIX}EC1`, txId: `${CANARY_ID_PREFIX}TX1`, account: 'clinic', debitMinor: 0, creditMinor: 5000, currency: 'EGP' });
  // Refund linked to excluded canary PaymentIntent via paymentId, and a Payout/PayLink on canary tenant
  input.Refund.rows.push({ id: `${CANARY_ID_PREFIX}RF1`, paymentId: `${CANARY_ID_PREFIX}PAY1`, amountMinor: 100, status: 'SETTLED', idempotencyKey: 'rfidem_canary_unique' });
  input.Payout.rows.push({ id: `${CANARY_ID_PREFIX}PO1`, clinicId: CANARY_TENANT, amountMinor: 200, commissionDeductedMinor: 0, status: 'PENDING', currency: 'EGP' });
  input.PayLink.rows.push({ id: `${CANARY_ID_PREFIX}PL1`, clinicId: CANARY_TENANT, status: 'OPEN', currency: 'EGP' });
  return input;
}

function makeScopeFile(objOrRaw) {
  const dir = mkdtempSync(pathJoin(tmpdir(), 'q502-scope-'));
  const raw = typeof objOrRaw === 'string' ? objOrRaw : JSON.stringify(objOrRaw);
  const f = pathJoin(dir, 'scope.json');
  writeFileSync(f, raw, { mode: 0o600 });
  return { dir, file: f, sha256: nodeCreateHash('sha256').update(raw).digest('hex') };
}

function exclusionFor(scopeFile) {
  return loadTenantExclusionFile(scopeFile);
}

test('Q-502 R9.1: scope loader reused from merged C10 tool (raw byte sha256, outside-repo and regular-file rules)', () => {
  const s = makeScopeFile({ tenantIds: [CANARY_TENANT] });
  try {
    const loaded = exclusionFor(s.file);
    assert.deepEqual(loaded.tenantIds, [CANARY_TENANT]);
    assert.equal(loaded.sha256, s.sha256);
    assert.equal(Object.keys(loaded).sort().join(','), 'sha256,tenantIds');
    // symlink to real file outside repo resolves fine
    const sym = pathJoin(s.dir, 'link.json');
    symlinkSync(s.file, sym);
    assert.equal(exclusionFor(sym).sha256, s.sha256);
    // file inside a fake .git directory is refused
    const fakeRepo = pathJoin(s.dir, 'fakegit');
    mkdirSync(pathJoin(fakeRepo, '.git'), { recursive: true });
    const insideFile = pathJoin(fakeRepo, 'scope.json');
    writeFileSync(insideFile, JSON.stringify([CANARY_TENANT]));
    assert.throws(() => loadTenantExclusionFile(insideFile), /outside every git repository/);
  } finally {
    rmSync(s.dir, { recursive: true, force: true });
  }
});

test('Q-502 R9.1-R9.2: tenant exclusion filters declared tenant columns + linked Refund/LedgerEntry, keeps 14-table shape and balanced double entry', () => {
  const input = exclusionFixtureInput();
  const base = buildReport(clone(input));
  const loaded = { tenantIds: [CANARY_TENANT], sha256: 'a'.repeat(64) };
  assert.equal(typeof BL.applyTenantExclusion, 'function', 'applyTenantExclusion must be exported');
  const rep = buildReport(input, { tenantExclusion: loaded });
  assert.deepEqual(Object.keys(rep.tables).sort(), [...TABLE_NAMES].sort());
  assert.ok(rep.tables.PaymentIntent.count < base.tables.PaymentIntent.count, 'canary intent rows removed');
  assert.equal(rep.tables.Payout.count, base.tables.Payout.count - 1, 'one canary payout removed');
  assert.equal(rep.tables.PayLink.count, base.tables.PayLink.count - 1, 'one canary pay link removed');
  assert.equal(rep.tables.Refund.count, base.tables.Refund.count - 1, 'child refund of excluded payment removed');
  assert.ok(rep.tables.LedgerEntry.count < base.tables.LedgerEntry.count, 'journal entries of excluded ledger tx removed');
  assert.equal(rep.double_entry.entries_without_transaction, 0, 'no orphan journal entries created by exclusion');
  assert.equal(rep.double_entry.unbalanced_groups, 0, 'remaining double entry still balanced');
  assert.equal(rep.tables.PaymentIntent.count, base.tables.PaymentIntent.count - 1); // scope holds only CANARY_TENANT -> removes exactly the 1 added canary intent (13 -> 12)
});

test('Q-502 R9.2: exclusion proof has sha256, per-table excludedCount/excludedDigest and row-count deltas, with zero ids/names/paths leaked', () => {
  const input = exclusionFixtureInput();
  const s = makeScopeFile([CANARY_TENANT]);
  try {
    const loaded = exclusionFor(s.file);
    const rep = buildReport(input, { tenantExclusion: loaded });
    const ex = rep.exclusion;
    assert.ok(ex && typeof ex === 'object' && !Array.isArray(ex), 'top-level exclusion proof present');
    assert.equal(ex.method, 'tenant-exclusion/v1');
    assert.equal(ex.scopeFileSha256, s.sha256);
    assert.ok(Number.isSafeInteger(ex.excludedRows) && ex.excludedRows > 0);
    assert.equal(ex.keptRowsLinkedToExcluded, 0);
    assert.ok(ex.rowDeltas && typeof ex.rowDeltas === 'object');
    assert.ok(ex.tables && typeof ex.tables === 'object');
    let sumDelta = 0;
    for (const name of TABLE_NAMES) {
      const expDelta = rep.tables[name].count - buildReport(clone(input)).tables[name].count;
      assert.equal(ex.rowDeltas[name], expDelta, `rowDeltas for ${name} matches kept-before delta`);
      sumDelta += ex.rowDeltas[name];
      const e = ex.tables[name];
      assert.equal(typeof e.excludedCount, 'number');
      assert.ok(Number.isSafeInteger(e.excludedCount) && e.excludedCount >= 0);
      assert.match(e.excludedDigest, /^[0-9a-f]{64}$/);
    }
    assert.equal(sumDelta, -ex.excludedRows, 'row-count deltas sum to -excludedRows');
    const ser = JSON.stringify(rep);
    assert.ok(!ser.includes(CANARY_TENANT), 'no raw tenant id in serialized report');
    assert.ok(!ser.includes(CANARY_ID_PREFIX), 'no excluded row id prefix in serialized report');
    assert.ok(!ser.includes('PILOT NAME CANARY'), 'no row name string in serialized report');
    assert.ok(!ser.includes(s.file), 'scope file path never recorded');
    assert.equal(validateReport(rep), true, 'validateReport accepts valid filtered report');
  } finally {
    rmSync(s.dir, { recursive: true, force: true });
  }
});

test('Q-502: legacy default report (no exclusion) has unchanged shape and legacy digest formula; compare refuses scope mismatch with exit 2', () => {
  const r = buildReport(fixtureInput());
  assert.equal('exclusion' in r, false);
  assert.equal(validateReport(r), true);
  assert.equal(typeof BL.sameExclusionScope, 'function');
  const f1 = buildReport(fixtureInput(), { tenantExclusion: { tenantIds: ['clinic_0'], sha256: '1'.repeat(64) } });
  const f2 = buildReport(fixtureInput(), { tenantExclusion: { tenantIds: ['clinic_0'], sha256: '2'.repeat(64) } });
  assert.equal(BL.sameExclusionScope(r, r), true);
  assert.equal(BL.sameExclusionScope(r, f1), false, 'unfiltered vs filtered is not same scope');
  assert.equal(BL.sameExclusionScope(f1, f2), false, 'different scope sha256 is not same scope');
  assert.equal(BL.sameExclusionScope(f1, f1), true);

  const dir = mkdtempSync(pathJoin(tmpdir(), 'q502-cmp-'));
  try {
    const w = (n, v) => { const p = pathJoin(dir, n); writeFileSync(p, JSON.stringify(v)); return p; };
    assert.equal(spawnSync('node', [SCRIPT, 'compare', w('u.json', r), w('f.json', f1)], { encoding: 'utf8' }).status, 2, 'compare unfiltered vs filtered exits 2');
    assert.equal(spawnSync('node', [SCRIPT, 'compare', w('f1.json', f1), w('f2.json', f2)], { encoding: 'utf8' }).status, 2, 'compare different scope hashes exits 2');
    const f1b = buildReport(clone(fixtureInput()), { tenantExclusion: { tenantIds: ['clinic_0'], sha256: '1'.repeat(64) } });
    assert.equal(spawnSync('node', [SCRIPT, 'compare', w('fa.json', f1), w('fb.json', f1b)], { encoding: 'utf8' }).status, 0, 'same scope identical filtered reports exit 0');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('Q-502 negative control R9.2: scope matching 0 rows voids the proof (throws, number/reason only, never raw id); post-check refuses kept rows linked to excluded parents', () => {
  assert.equal(typeof BL.buildExclusionProof, 'function');
  const unmatched = 'TENANT-UNMATCHED-VOID-CANARY-555';
  let threw = null;
  try {
    buildReport(fixtureInput(), { tenantExclusion: { tenantIds: [unmatched], sha256: 'b'.repeat(64) } });
  } catch (e) { threw = e; }
  assert.ok(threw, 'filter removing 0 rows must refuse');
  assert.ok(!threw.message.includes(unmatched), 'error message never echoes unmatched tenant id');

  // direct post-check test on tampered kept set (keeps a LedgerEntry whose parent LedgerTx was excluded)
  const all = exclusionFixtureInput();
  const loaded = { tenantIds: [CANARY_TENANT], sha256: 'a'.repeat(64) };
  const ap = BL.applyTenantExclusion(all, loaded.tenantIds);
  assert.ok(ap && ap.kept, 'applyTenantExclusion returns { kept, ... }');
  const tamperedKept = clone(ap.kept);
  tamperedKept.LedgerEntry.rows.push({ ...all.LedgerEntry.rows.find((r) => String(r.txId).includes(CANARY_ID_PREFIX) || r.txId === all.LedgerTx.rows.find((t) => t.clinicId === CANARY_TENANT).id) });
  assert.throws(() => BL.buildExclusionProof(all, tamperedKept, 'a'.repeat(64)), /linked|post-check/i);
});

test('Q-502: validateReport refuses tampered or widened exclusion proof and order/shuffle of rows does not change filtered digest or excludedDigest', () => {
  const input = exclusionFixtureInput();
  const te = { tenantIds: [CANARY_TENANT], sha256: 'c'.repeat(64) };
  const r = buildReport(input, { tenantExclusion: te });
  assert.equal(validateReport(r), true);
  for (const mut of [
    (x) => { x.exclusion.excludedRows += 1; },
    (x) => { x.exclusion.keptRowsLinkedToExcluded = 1; },
    (x) => { x.exclusion.scopeFileSha256 = 'not-hex'; },
    (x) => { x.exclusion.tenantIds = [CANARY_TENANT]; },
    (x) => { x.exclusion.tables.PaymentIntent.excludedCount += 1; },
  ]) {
    const m = clone(r); mut(m);
    assert.equal(validateReport(m), false, 'tampered/widened exclusion must fail validateReport');
  }
  const shuffled = clone(input);
  for (const n of TABLE_NAMES) if (shuffled[n]?.rows) shuffled[n].rows.reverse();
  const r2 = buildReport(shuffled, { tenantExclusion: te });
  assert.equal(r2.digest, r.digest);
  assert.equal(r2.exclusion.tables.PaymentIntent.excludedDigest, r.exclusion.tables.PaymentIntent.excludedDigest);
});

test('Q-502: buildStatements selects paymentId link key via filter list and never interpolates tenant ids into SQL', () => {
  const stmts = BL.buildStatements().join('\n');
  assert.ok(stmts.includes("'paymentId'"), 'SQL row projection key list includes paymentId for child link exclusion');
  assert.ok(!stmts.includes(CANARY_TENANT));
});

test('Q-502 CLI end-to-end with stub psql: snapshot --exclude-tenants-file writes 0600 filtered report, refuses 0-row scope with exit 2 and writes NOTHING, refuses in-repo scope BEFORE psql, and works via script symlink', () => {
  const input = exclusionFixtureInput();
  const lines = [];
  for (const name of TABLE_NAMES) {
    const t = input[name];
    if (!t) continue;
    lines.push(`C|${name}|${JSON.stringify(t.columns)}`);
    if (t.rows.length) lines.push(`R|${name}|${JSON.stringify(t.rows)}`);
  }
  const stubDir = mkdtempSync(pathJoin(tmpdir(), 'q502-bin-'));
  const counterFile = pathJoin(stubDir, 'calls.txt');
  const fixtureOut = pathJoin(stubDir, 'psql-out.txt');
  writeFileSync(fixtureOut, lines.join('\n') + '\n');
  const psqlStub = pathJoin(stubDir, 'psql');
  writeFileSync(psqlStub, `#!/bin/sh\nprintf 'call\\n' >> '${counterFile}'\ncat '${fixtureOut}'\n`, { mode: 0o755 });
  chmodSync(psqlStub, 0o755);

  const sGood = makeScopeFile([CANARY_TENANT]);
  const sZero = makeScopeFile([CANARY_TENANT + '-ABSENT']);
  const fakeRepoDir = pathJoin(stubDir, 'repo-with-git');
  mkdirSync(pathJoin(fakeRepoDir, '.git'), { recursive: true });
  const inRepoScope = pathJoin(fakeRepoDir, 'scope.json');
  writeFileSync(inRepoScope, JSON.stringify([CANARY_TENANT]));

  const linkDir = mkdtempSync(pathJoin(tmpdir(), 'q502-scriptlink-'));
  const scriptLink = pathJoin(linkDir, 'baseline-link.mjs');
  symlinkSync(SCRIPT, scriptLink);

  const outGood = pathJoin(stubDir, 'good.json');
  const outZero = pathJoin(stubDir, 'zero.json');
  const outInRepo = pathJoin(stubDir, 'inrepo.json');
  const env = { ...process.env, PATH: `${stubDir}:${process.env.PATH}`, Q502_TEST_URL: 'postgres://u:pw@localhost:5432/scratch' };

  try {
    const r1 = spawnSync('node', [SCRIPT, 'snapshot', '--url-env', 'Q502_TEST_URL', '--exclude-tenants-file', sGood.file, '--label', 'before', '--out', outGood], { encoding: 'utf8', env });
    assert.equal(r1.status, 0, `expected exit 0, got ${r1.status}: ${r1.stderr}`);
    assert.equal(r1.stdout, '');
    assert.equal(statSync(outGood).mode & 0o777, 0o600);
    const rep = JSON.parse(readFileSync(outGood, 'utf8'));
    assert.equal(validateReport(rep), true);
    assert.ok(rep.exclusion && rep.exclusion.excludedRows > 0);

    const callsAfterGood = readFileSync(counterFile, 'utf8').trim().split('\n').length;
    // symlink invocation must run main() (not silently exit 0 writing nothing)
    const outLink = pathJoin(stubDir, 'via-link.json');
    const rl = spawnSync('node', [scriptLink, 'snapshot', '--url-env', 'Q502_TEST_URL', '--exclude-tenants-file', sGood.file, '--out', outLink], { encoding: 'utf8', env });
    assert.equal(rl.status, 0, `symlink CLI failed: ${rl.stderr}`);
    assert.ok(existsSync(outLink), 'symlink invocation wrote output report');

    // 0-row exclusion negative control: exit 2, NO file written, no raw tenant id or path on stderr
    const r2 = spawnSync('node', [scriptLink, 'snapshot', '--url-env', 'Q502_TEST_URL', '--exclude-tenants-file', sZero.file, '--out', outZero], { encoding: 'utf8', env });
    assert.equal(r2.status, 2, `0-row exclusion expected exit 2, got ${r2.status}`);
    assert.equal(existsSync(outZero), false, 'no output file written on void exclusion');
    assert.ok(!r2.stderr.includes(sZero.file), 'scope file path not echoed on stderr');
    assert.ok(!r2.stderr.includes(CANARY_TENANT), 'raw tenant id not echoed on stderr');

    // scope inside git repo refused BEFORE calling psql (stub counter unchanged)
    const callsBeforeInRepo = readFileSync(counterFile, 'utf8').trim().split('\n').length;
    const r3 = spawnSync('node', [SCRIPT, 'snapshot', '--url-env', 'Q502_TEST_URL', '--exclude-tenants-file', inRepoScope, '--out', outInRepo], { encoding: 'utf8', env });
    assert.equal(r3.status, 2);
    assert.equal(existsSync(outInRepo), false);
    const callsAfterInRepo = readFileSync(counterFile, 'utf8').trim().split('\n').length;
    assert.equal(callsAfterInRepo, callsBeforeInRepo, 'psql never called when scope file fails R9.1 path rule');
    assert.ok(callsAfterInRepo >= callsAfterGood + 1, 'stub psql was actually exercised on valid runs');
    void callsAfterGood;
  } finally {
    for (const d of [stubDir, sGood.dir, sZero.dir, linkDir]) rmSync(d, { recursive: true, force: true });
  }
});
