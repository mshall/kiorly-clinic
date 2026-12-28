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


// ---------------- Q-502 rev 2: real-Marketplace-schema link map cascade + B2 + residual guards (answers deepseek 1954Z review)
import * as BL2 from './payment-ledger-baseline.mjs';

const PILOT = 'TENANT-PILOT-REALSHAPE-777';
const KEEP = 'TENANT-KEEP-REALSHAPE-888';

/**
 * Fixture shaped like the real money models in mshall/kiorly-marketplace apps/api/prisma/schema.prisma at 93852bf0:
 * columns arrays list EVERY declared link/org column on that model; rows carry string or null values for them.
 */
function realSchemaFixture() {
  const mk = (cols, rows) => ({ columns: cols, rows: rows.map((r) => ({ ...r })) });
  const baseCol = (extra) => [...new Set(['id', ...extra])];
  const input = {};
  for (const n of TABLE_NAMES) {
    const s = MONEY_TABLES[n];
    const cols = [...new Set(['id', ...s.sums, s.status, s.currency, s.tenant, s.idem, 'clinicId', 'organisationId', 'paymentId', 'paymentIntentId', 'paymentRef', 'pspRef', 'pspRefundRef', 'payoutRef', 'txId', 'ownerKind', 'ownerRef', 'paymentRefs'].filter(Boolean))];
    input[n] = mk(cols, []);
  }
  // 1 kept payment on KEEP (pspRef PSP-KEEP-1) and 1 excluded pilot payment on PILOT (pspRef PSP-PILOT-1)
  input.PaymentIntent.rows = [
    { id: 'pay-keep-1', clinicId: KEEP, status: 'CAPTURED', currency: 'EGP', amountMinor: 10000, refundedMinor: 0, feeMinor: 100, rewardMinor: 0, pspRef: 'PSP-KEEP-1' },
    { id: 'pay-pilot-1', clinicId: PILOT, status: 'CAPTURED', currency: 'EGP', amountMinor: 4242, refundedMinor: 0, feeMinor: 42, rewardMinor: 0, pspRef: 'PSP-PILOT-1' },
  ];
  // explicit children of PaymentIntent
  input.PaymentAttempt.rows = [
    { id: 'pa-keep', paymentId: 'pay-keep-1', status: 'OK', amountMinor: 10000, currency: 'EGP' },
    { id: 'pa-pilot-1', paymentId: 'pay-pilot-1', status: 'OK', amountMinor: 4242, currency: 'EGP' },
    { id: 'pa-pilot-2', paymentId: 'pay-pilot-1', status: 'FAIL', amountMinor: 999, currency: 'EGP' },
  ];
  input.PaymentDispute.rows = [
    { id: 'pd-pilot', paymentId: 'pay-pilot-1', status: 'OPEN', amountMinor: 777, currency: 'EGP' },
  ];
  input.PayRoutingDecision.rows = [
    { id: 'prd-pilot', paymentId: 'pay-pilot-1', status: null },
  ];
  input.PayWebhookInbox.rows = [
    { id: 'pwi-keep', paymentRef: 'pay-keep-1', status: 'PROCESSED' },
    { id: 'pwi-pilot', paymentRef: 'pay-pilot-1', status: 'PROCESSED' },
    { id: 'pwi-pilot-pspref', paymentRef: 'PSP-PILOT-1', status: 'RECEIVED' },
  ];
  input.PayLinkIssue.rows = [
    { id: 'pli-keep', organisationId: KEEP, paymentIntentId: 'pay-keep-1', status: null },
    { id: 'pli-pilot-org', organisationId: PILOT, paymentIntentId: null, status: null },
    { id: 'pli-pilot-link', organisationId: KEEP, paymentIntentId: 'pay-pilot-1', status: null },
  ];
  input.PayLink.rows = [
    { token: 'tok-keep', id: 'tok-keep', clinicId: KEEP, paymentIntentId: 'pay-keep-1', status: 'PAID' },
    { token: 'tok-pilot-link', id: 'tok-pilot-link', clinicId: KEEP, paymentIntentId: 'pay-pilot-1', status: 'PAID' }, // null? clinicId KEEP but paymentIntentId pilot -> must be excluded or fail post-check (we exclude via link)
  ];
  input.Refund.rows = [
    { id: 'rf-keep', paymentId: 'pay-keep-1', status: 'SETTLED', amountMinor: 500, idempotencyKey: 'rf-k', pspRefundRef: 'RF-KEEP-1' },
    { id: 'rf-pilot', paymentId: 'pay-pilot-1', status: 'SETTLED', amountMinor: 100, idempotencyKey: 'rf-p', pspRefundRef: 'RF-PILOT-1' },
  ];
  // LedgerTx: one kept on KEEP, one pilot by clinicId, one pilot via paymentId when clinicId is NULL (deepseek probe case)
  input.LedgerTx.rows = [
    { id: 'tx-keep', clinicId: KEEP, paymentId: 'pay-keep-1', kind: 'CAPTURE', idempotencyKey: 'id-k' },
    { id: 'tx-pilot-clinic', clinicId: PILOT, paymentId: null, kind: 'CAPTURE', idempotencyKey: 'id-p1' },
    { id: 'tx-pilot-nullclinic', clinicId: null, paymentId: 'pay-pilot-1', kind: 'REFUND', idempotencyKey: 'id-p2' },
  ];
  const mkEntry = (id, txId, d, c, cur = 'EGP') => ({ id, txId, account: 'a', debitMinor: d, creditMinor: c, currency: cur });
  input.LedgerEntry.rows = [
    mkEntry('e-k-d', 'tx-keep', 10000, 0), mkEntry('e-k-c', 'tx-keep', 0, 10000),
    mkEntry('e-p1-d', 'tx-pilot-clinic', 400, 0), mkEntry('e-p1-c', 'tx-pilot-clinic', 0, 400),
    mkEntry('e-p2-d', 'tx-pilot-nullclinic', 4242, 0), mkEntry('e-p2-c', 'tx-pilot-nullclinic', 0, 4242),
  ];
  // PaymentMethodToken: ORGANISATION ownerRef==PILOT excluded; PATIENT ownerRef==PILOT (patient sub collision string) NOT excluded by org rule; ORGANISATION ownerRef==KEEP kept
  input.PaymentMethodToken.rows = [
    { id: 'pmt-org-pilot', ownerKind: 'ORGANISATION', ownerRef: PILOT, status: 'ACTIVE' },
    { id: 'pmt-pat-same-ref', ownerKind: 'PATIENT', ownerRef: PILOT, status: 'ACTIVE' },
    { id: 'pmt-org-keep', ownerKind: 'ORGANISATION', ownerRef: KEEP, status: 'ACTIVE' },
  ];
  input.Payout.rows = [
    { id: 'po-keep', clinicId: KEEP, payoutRef: 'POUT-KEEP', status: 'SENT', amountMinor: 900, commissionDeductedMinor: 10, paymentRefs: ['pay-keep-1'] },
    { id: 'po-pilot', clinicId: PILOT, payoutRef: 'POUT-PILOT', status: 'SENT', amountMinor: 300, commissionDeductedMinor: 5, paymentRefs: ['pay-pilot-1'] },
  ];
  // PspSettlementLine: kept CAPTURE matches kept pspRef; pilot CAPTURE matches excluded pspRef; pilot REFUND matches excluded pspRefundRef; pilot payout line matches excluded payoutRef
  input.PspSettlementLine.rows = [
    { id: 'sl-keep', pspRef: 'PSP-KEEP-1', payoutRef: null, kind: 'CAPTURE', amountMinor: 10000, feeMinor: 100, currency: 'EGP' },
    { id: 'sl-pilot-cap', pspRef: 'PSP-PILOT-1', payoutRef: null, kind: 'CAPTURE', amountMinor: 4242, feeMinor: 42, currency: 'EGP' },
    { id: 'sl-pilot-rf', pspRef: 'RF-PILOT-1', payoutRef: null, kind: 'REFUND', amountMinor: 100, feeMinor: 5, currency: 'EGP' },
    { id: 'sl-pilot-po', pspRef: 'PSP-PO-MIX', payoutRef: 'POUT-PILOT', kind: 'PAYOUT', amountMinor: 300, feeMinor: 3, currency: 'EGP' },
  ];
  // PspSettlementFile global rows: empty in clean attributable fixture; test adds row to assert fail-closed refusal on unattributable global files
  input.PspSettlementFile.rows = [];
  return input;
}

const loadedScope = { tenantIds: [PILOT], sha256: 'd'.repeat(64) };

test('Q-502 rev2 declared C9_LINK_MAP covers all 14 money tables and is schema-pinned', () => {
  assert.ok(BL2.C9_LINK_MAP && typeof BL2.C9_LINK_MAP === 'object', 'C9_LINK_MAP exported');
  assert.deepEqual(Object.keys(BL2.C9_LINK_MAP).sort(), [...TABLE_NAMES].sort());
  for (const name of TABLE_NAMES) {
    const e = BL2.C9_LINK_MAP[name];
    assert.deepEqual(Object.keys(e).sort(), ['arrayLinks', 'links', 'orgCols', 'ownerRules'].sort());
    assert.ok(Array.isArray(e.orgCols) && Array.isArray(e.ownerRules) && Array.isArray(e.links) && Array.isArray(e.arrayLinks));
  }
});

test('Q-502 rev2 B1: real-schema-shaped fixture cascades ALL children/links so NO excluded-tenant amounts, disputes, attempts, tokens or transactions survive and double-entry has only kept groups', () => {
  const input = realSchemaFixture();
  const before = buildReport(clone(input));
  assert.equal(before.double_entry.transactions, 3);
  const rep = buildReport(input, { tenantExclusion: loadedScope });
  assert.equal(validateReport(rep), true);
  // kept aggregates match exact expected kept-only numbers
  assert.equal(rep.tables.PaymentIntent.count, 1);
  assert.equal(rep.tables.PaymentAttempt.count, 1, 'both canary attempts removed');
  const paSum = rep.tables.PaymentAttempt.groups.reduce((s, g) => s + Number(g.sums.amountMinor), 0);
  assert.equal(paSum, 10000, 'PaymentAttempt kept amountMinor sum is 10000 only');
  assert.equal(rep.tables.PaymentDispute.count, 0, 'canary dispute removed');
  assert.equal(rep.tables.PayRoutingDecision.count, 0, 'canary routing decision removed');
  assert.equal(rep.tables.PayWebhookInbox.count, 1, 'canary webhook inbox rows removed (by id or pspRef link)');
  assert.equal(rep.tables.PayLinkIssue.count, 1, 'pilot organisationId row and pilot paymentIntentId link row removed');
  assert.equal(rep.tables.PayLink.count, 1, 'PayLink linked to excluded paymentIntentId also removed even when clinicId differs');
  assert.equal(rep.tables.LedgerTx.count, 1, 'LedgerTx with clinicId=null paymentId=pilot also removed');
  assert.equal(rep.double_entry.transactions, 1, 'double_entry.transactions counts ONLY kept tx (1 not 2)');
  assert.equal(rep.double_entry.transactions_without_entries, 0);
  assert.equal(rep.double_entry.entries_without_transaction, 0, 'no filter-induced orphan entries');
  assert.equal(rep.tables.LedgerEntry.count, 2, 'only kept tx LedgerEntry rows remain');
  assert.equal(rep.tables.PaymentMethodToken.count, 2, 'ORGANISATION token of pilot removed; PATIENT token with same string NOT wrongly removed');
  assert.equal(rep.tables.Payout.count, 1);
  assert.equal(rep.tables.Refund.count, 1);
  assert.equal(rep.tables.PspSettlementLine.count, 1, 'only kept settlement line (linked to kept pspRef) remains');
  assert.equal(rep.exclusion.keptRowsLinkedToExcluded, 0);
  assert.equal(rep.exclusion.excludedRows, rep.exclusion.rowDeltas.PaymentAttempt !== undefined ? -Object.values(rep.exclusion.rowDeltas).reduce((a, b) => a + b, 0) : 0);
  assert.ok(!JSON.stringify(rep).includes(PILOT), 'pilot tenant id never in output');
});

test('Q-502 rev2 B1 post-check: buildExclusionProof catches EVERY declared link class pointing at excluded parent even when apply filter is bypassed/tampered', () => {
  assert.equal(typeof BL2.buildExclusionProof, 'function');
  const all = realSchemaFixture();
  // Tampered kept: manually keep one excluded-linked row from EACH child table while excluding their parents (build kept via direct org filter only simulation)
  const te = loadedScope;
  const ap = BL2.applyTenantExclusion(all, te.tenantIds);
  const badKept = clone(ap.kept);
  // put back specific excluded child rows across classes:
  badKept.PaymentAttempt.rows.push(clone(all.PaymentAttempt.rows.find((r) => r.paymentId === 'pay-pilot-1')));
  badKept.PaymentDispute.rows.push(clone(all.PaymentDispute.rows[0]));
  badKept.PayRoutingDecision.rows.push(clone(all.PayRoutingDecision.rows[0]));
  badKept.PayWebhookInbox.rows.push(clone(all.PayWebhookInbox.rows.find((r) => r.paymentRef === 'pay-pilot-1')));
  badKept.PayLinkIssue.rows.push(clone(all.PayLinkIssue.rows.find((r) => r.paymentIntentId === 'pay-pilot-1')));
  badKept.LedgerEntry.rows.push(clone(all.LedgerEntry.rows.find((r) => r.txId === 'tx-pilot-nullclinic')));
  assert.throws(() => BL2.buildExclusionProof(all, badKept, te.sha256, te.tenantIds), /keptRowsLinkedToExcluded=[1-9]/, 'post-check must count and refuse all declared link classes');
  // also kept direct org column violation (row carrying excluded organisationId on PayLinkIssue kept in kept)
  const badOrg = clone(ap.kept);
  badOrg.PayLinkIssue.rows.push(clone(all.PayLinkIssue.rows.find((r) => r.organisationId === PILOT)));
  assert.throws(() => BL2.buildExclusionProof(all, badOrg, te.sha256, te.tenantIds), /keptRowsLinkedToExcluded=[1-9]/, 'kept row carrying excluded org column value counted');
});

test('Q-502 rev2 B2: non-empty table missing ANY declared link/org/parent-required column refuses with fixed message and NO value echo', () => {
  const cases = [
    (x) => { x.Payout.columns = x.Payout.columns.filter((c) => c !== 'clinicId'); },
    (x) => { x.PaymentAttempt.columns = x.PaymentAttempt.columns.filter((c) => c !== 'paymentId'); },
    (x) => { x.PayLinkIssue.columns = x.PayLinkIssue.columns.filter((c) => c !== 'organisationId'); },
    (x) => { x.PaymentMethodToken.columns = x.PaymentMethodToken.columns.filter((c) => c !== 'ownerKind' || c !== 'ownerRef'); }, // check below
  ];
  // use explicit single-column removals (avoid || filter trap above)
  const muts = [
    (x) => { x.Payout.columns = x.Payout.columns.filter((c) => c !== 'clinicId'); },
    (x) => { x.PaymentAttempt.columns = x.PaymentAttempt.columns.filter((c) => c !== 'paymentId'); },
    (x) => { x.PayLinkIssue.columns = x.PayLinkIssue.columns.filter((c) => c !== 'organisationId'); },
    (x) => { x.PaymentMethodToken.columns = x.PaymentMethodToken.columns.filter((c) => c !== 'ownerKind'); },
    (x) => { x.PaymentMethodToken.columns = x.PaymentMethodToken.columns.filter((c) => c !== 'ownerRef'); },
    (x) => { x.PspSettlementLine.columns = x.PspSettlementLine.columns.filter((c) => c !== 'pspRef'); },
  ];
  void cases;
  for (const m of muts) {
    const inp = realSchemaFixture(); m(inp);
    let threw = null;
    try { buildReport(inp, { tenantExclusion: loadedScope }); } catch (e) { threw = e; }
    assert.ok(threw, 'missing declared column on non-empty table must refuse');
    assert.ok(!threw.message.includes(PILOT), 'error never echoes tenant id');
  }
});

test('Q-502 rev2 residual guard 4: global PspSettlementFile rows or unattributed kept settlement lines or unattributed both-null LedgerTx refuse rather than imply completeness', () => {
  // 1. global settlement file row present
  const i1 = realSchemaFixture();
  i1.PspSettlementFile.rows.push({ id: 'file-global-1' });
  let t1 = null; try { buildReport(i1, { tenantExclusion: loadedScope }); } catch (e) { t1 = e; }
  assert.ok(t1, 'global PspSettlementFile row without ruling must refuse');
  assert.ok(!t1.message.includes(PILOT));

  // 2. kept settlement line whose pspRef/payoutRef matches NO kept parent and was NOT excluded via excluded parent refs -> unattributed
  const i2 = realSchemaFixture();
  i2.PspSettlementLine.rows.push({ id: 'sl-orphan-unknown', pspRef: 'PSP-UNRESOLVED-REF', payoutRef: null, kind: 'CAPTURE', amountMinor: 55, feeMinor: 1, currency: 'EGP' });
  let t2 = null; try { buildReport(i2, { tenantExclusion: loadedScope }); } catch (e) { t2 = e; }
  assert.ok(t2, 'unattributed kept settlement line must refuse');
  assert.ok(!t2.message.includes('PSP-UNRESOLVED-REF'), 'unattributed ref value never echoed');

  // 3. LedgerTx with BOTH clinicId null and paymentId null -> unattributed journal header
  const i3 = realSchemaFixture();
  i3.LedgerTx.rows.push({ id: 'tx-unattributed-null', clinicId: null, paymentId: null, kind: 'ADJUST', idempotencyKey: 'id-unatt' });
  let t3 = null; try { buildReport(i3, { tenantExclusion: loadedScope }); } catch (e) { t3 = e; }
  assert.ok(t3, 'unattributed both-null LedgerTx must refuse rather than imply completeness');
  assert.ok(!t3.message.includes('tx-unattributed-null'), 'LedgerTx id never echoed');
});

test('Q-502 rev2 CLI end-to-end with real-schema stub psql: full link cascade in snapshot command, exit 2 no file on residual global row, no id echoed', () => {
  const input = realSchemaFixture();
  const emitLines = (obj) => {
    const out = [];
    for (const name of TABLE_NAMES) {
      const t = obj[name];
      out.push(`C|${name}|${JSON.stringify(t.columns)}`);
      if (t.rows.length) out.push(`R|${name}|${JSON.stringify(t.rows)}`);
    }
    return out.join('\n') + '\n';
  };
  const stubDir = mkdtempSync(pathJoin(tmpdir(), 'q502-r2-bin-'));
  writeFileSync(pathJoin(stubDir, 'psql-data.txt'), emitLines(input));
  writeFileSync(pathJoin(stubDir, 'psql'), '#!/bin/sh\ncat "' + pathJoin(stubDir, 'psql-data.txt') + '"\n', { mode: 0o755 });
  chmodSync(pathJoin(stubDir, 'psql'), 0o755);
  const scopeDir = mkdtempSync(pathJoin(tmpdir(), 'q502-r2-scope-'));
  const scopeFile = pathJoin(scopeDir, 'scope.json');
  writeFileSync(scopeFile, JSON.stringify({ tenantIds: [PILOT] }), { mode: 0o600 });
  const outFile = pathJoin(stubDir, 'snap.json');
  const env = { ...process.env, PATH: `${stubDir}:${process.env.PATH}`, Q502_R2_URL: 'postgres://u:p@localhost:5432/scratch' };
  try {
    const r1 = spawnSync('node', [SCRIPT, 'snapshot', '--url-env', 'Q502_R2_URL', '--exclude-tenants-file', scopeFile, '--out', outFile], { encoding: 'utf8', env });
    assert.equal(r1.status, 0, `CLI snapshot failed: ${r1.stderr}`);
    const rep = JSON.parse(readFileSync(outFile, 'utf8'));
    assert.equal(validateReport(rep), true);
    assert.equal(rep.tables.PaymentAttempt.count, 1);
    assert.equal(rep.double_entry.transactions, 1);
    assert.equal(rep.tables.PspSettlementLine.count, 1);
    assert.ok(!JSON.stringify(rep).includes(PILOT));

    // add global PspSettlementFile row -> exit 2 and NO new output file
    const mod = realSchemaFixture();
    mod.PspSettlementFile.rows.push({ id: 'global-f' });
    writeFileSync(pathJoin(stubDir, 'psql-data.txt'), emitLines(mod));
    const out2 = pathJoin(stubDir, 'snap2.json');
    const r2 = spawnSync('node', [SCRIPT, 'snapshot', '--url-env', 'Q502_R2_URL', '--exclude-tenants-file', scopeFile, '--out', out2], { encoding: 'utf8', env });
    assert.equal(r2.status, 2, 'global settlement file row must make CLI exit 2');
    assert.equal(existsSync(out2), false, 'no output file on residual refusal');
  } finally {
    rmSync(stubDir, { recursive: true, force: true });
    rmSync(scopeDir, { recursive: true, force: true });
  }
});
