import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, existsSync, statSync, rmSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  TOOL_VERSION, EXIT, canonical, sha256hex, isValidReport,
  stripSqlComments, parseSqlCatalog, parseSchemaCatalog, parseTableListText,
  loadOwners, validateExceptions, runDiff, main,
} from './catalog-ownership-diff.mjs';

const ROOT = mkdtempSync(join(tmpdir(), 'c5-catalog-diff-test-'));
after(() => rmSync(ROOT, { recursive: true, force: true }));
let seq = 0;
const dir = (name) => { const d = join(ROOT, `${String(++seq).padStart(3, '0')}-${name}`); mkdirSync(d, { recursive: true }); return d; };
const writeJson = (p, v) => { writeFileSync(p, JSON.stringify(v, null, 2)); return p; };

const TM = {
  _doc: 'test fixture',
  models: {
    LocalTable: { db: 'MARKETPLACE', zone: 'MARKETPLACE' },
    OtherLocal: { db: 'MARKETPLACE', zone: 'MARKETPLACE' },
    KernelAll: { db: 'ALL', zone: 'SHARED' },
    ForeignPlat: { db: 'PLATFORM', zone: 'SHARED' },
    ForeignProv: { db: 'PROVIDER', zone: 'SHARED' },
    MappedModel: { db: 'PLATFORM', zone: 'SHARED' },
  },
  unmanagedTables: { db: 'PLATFORM', tables: ['UnmanagedEmpi'] },
};
const MD = { LocalTable: 'MARKETPLACE', OtherLocal: 'MARKETPLACE', KernelAll: 'ALL', ForeignPlat: 'PLATFORM', ForeignProv: 'PROVIDER', MappedModel: 'PLATFORM' };
const tmFile = () => writeJson(join(dir('tm'), 'table-map.json'), TM);
const mdFile = () => writeJson(join(dir('md'), 'md.json'), MD);

const GOOD_SQL = [
  'CREATE TABLE "LocalTable" (id text PRIMARY KEY);',
  'CREATE TABLE "OtherLocal" (id text PRIMARY KEY);',
  'CREATE TABLE public."KernelAll" (id text PRIMARY KEY);',
].join('\n');
const goodSqlFile = () => { const d = dir('sql'); writeFileSync(join(d, 'a.sql'), GOOD_SQL); return join(d, 'a.sql'); };
const baseOpts = (extra = {}) => ({ db: 'MARKETPLACE', tableMapPath: tmFile(), sqlFiles: [goodSqlFile()], ...extra });

const fakePsqlFactory = (tables, counts) => {
  const calls = [];
  const fn = (url, statements) => {
    for (const st of statements) if (!st.trim().endsWith(';')) throw new Error('scratch-db-guard readOnlyScript joins statements verbatim: every statement must end with ;');
    calls.push({ url, statements });
    const joined = statements.join('\n');
    if (joined.includes('information_schema.tables')) return 'BEGIN\n' + tables.map((t) => 'tbl:' + t).join('\n') + (tables.length ? '\n' : '') + 'COMMIT\n';
    const lines = [];
    for (const m of joined.matchAll(/SELECT '([^']+)' AS t, count\(\*\)::text AS n FROM public\."([^"]+)"/g)) {
      lines.push(`${m[1]}|${counts[m[1]] ?? 0}`);
    }
    return lines.length ? 'BEGIN\n' + lines.join('\n') + '\nCOMMIT\n' : 'BEGIN\nCOMMIT\n';
  };
  return { fn, calls };
};

describe('SQL and schema catalog parsing (independent of any derive script)', () => {
  test('stripSqlComments handles line, block, single-quoted, double-quoted and dollar-quoted text without exposing fake CREATE TABLE', () => {
    const sql = [
      '-- CREATE TABLE "FakeLine" (id int);',
      '/* CREATE TABLE "FakeBlock" (id int); */',
      'CREATE TABLE "RealOne" ("note" text DEFAULT \'-- not a comment /*\', x text DEFAULT $tag$CREATE TABLE "FakeDollar" (id int)$tag$);',
      'CREATE TABLE public."RealTwo" (id int);',
      'CREATE TABLE PlainThree (id int);',
    ].join('\n');
    const tables = parseSqlCatalog(sql);
    assert.deepEqual(tables, ['RealOne', 'RealTwo', 'plainthree']); // Postgres folds unquoted identifiers to lowercase
    assert.equal(stripSqlComments('-- hi\nSELECT 1').trim(), 'SELECT 1');
  });
  test('parseSqlCatalog rejects DROP TABLE and duplicate CREATE TABLE fail-closed', () => {
    assert.throws(() => parseSqlCatalog('CREATE TABLE "A" (id int); DROP TABLE "B";'), /DROP TABLE/);
    assert.throws(() => parseSqlCatalog('CREATE TABLE "A" (id int); CREATE TABLE "A" (id int);'), /duplicate/i);
  });
  test('parseSchemaCatalog respects @@map and rejects duplicate physical table names', () => {
    const s = 'model ModelA {\n id String @id\n @@map("table_a")\n}\nmodel ModelB {\n id String @id\n}\n';
    assert.deepEqual(parseSchemaCatalog(s), ['ModelB', 'table_a']);
    assert.throws(() => parseSchemaCatalog('model A {\n @@map("same")\n}\nmodel B {\n @@map("same")\n}\n'), /duplicate/i);
  });
  test('parseTableListText accepts exact identifiers and rejects wildcards or whitespace inside names', () => {
    assert.deepEqual(parseTableListText('B\n# comment\nA\n'), ['A', 'B']);
    assert.throws(() => parseTableListText('Pay*\n'));
    assert.throws(() => parseTableListText('Bad Name\n'));
  });
  test('independence: module imports only node builtins and scratch-db-guard.mjs, and never spawns processes itself', () => {
    const src = readFileSync(fileURLToPath(new URL('./catalog-ownership-diff.mjs', import.meta.url)), 'utf8');
    const specs = [...src.matchAll(/from\s+['"]([^'"]+)['"]/g)].map((m) => m[1]);
    assert.ok(specs.length > 0);
    for (const s of specs) assert.ok(s.startsWith('node:') || s === './scratch-db-guard.mjs', `disallowed import ${s}`);
    assert.ok(!/\b(?:spawnSync|spawn|execFileSync|execSync)\b/.test(src), 'tool must not spawn processes directly');
    assert.ok(!/data-split\.mjs|ah-c2-verify|ah-c2-c4-independent/.test(src), 'must not reference derive/verifier scripts');
  });
});

describe('ownership manifest loading and validation', () => {
  test('loadOwners from table-map includes unmanaged tables and model->table mapping from schema', () => {
    const schema = 'model MappedModel {\n id String @id\n @@map("physical_mapped")\n}\n';
    const r = loadOwners({ tableMapPath: tmFile(), schemaText: schema });
    assert.equal(r.owners.get('physical_mapped'), 'PLATFORM');
    assert.equal(r.owners.get('UnmanagedEmpi'), 'PLATFORM');
    assert.equal(r.owners.get('KernelAll'), 'ALL');
    assert.equal(r.ownerSource, 'table-database-map');
  });
  test('wildcard or invalid table names in manifests or exceptions are refused (exit 2 via runDiff)', () => {
    const badTm = writeJson(join(dir('bad'), 'tm.json'), { models: { 'Pay*': { db: 'PLATFORM' } } });
    assert.equal(runDiff(baseOpts({ tableMapPath: badTm })).code, EXIT.USAGE);
  });
  test('validateExceptions enforces exact table, owner match, non-empty reason/expiry, version 1, <=50 entries and no duplicates', () => {
    const owners = new Map([['ForeignPlat', 'PLATFORM']]);
    const good = { version: 1, exceptions: [{ table: 'ForeignPlat', database: 'MARKETPLACE', owner: 'PLATFORM', reason: 'documented residual', expiresWhen: 'when owner cut-over lands', allowPopulated: false }] };
    assert.equal(validateExceptions(JSON.stringify(good), owners, 'MARKETPLACE').length, 1);
    const mk = (mut) => { const c = structuredClone(good); mut(c); return () => validateExceptions(JSON.stringify(c), owners, 'MARKETPLACE'); };
    assert.throws(mk((c) => { c.exceptions[0].table = 'Foreign*'; }), /wildcard|invalid/i);
    assert.throws(mk((c) => { c.exceptions[0].owner = 'MARKETPLACE'; }), /owner/i);
    assert.throws(mk((c) => { c.exceptions[0].expiresWhen = '  '; }), /expiresWhen/);
    assert.throws(mk((c) => { c.exceptions.push(structuredClone(c.exceptions[0])); }), /duplicate/i);
    assert.throws(mk((c) => { c.exceptions[0].unexpected = 1; }), /unknown field|key/i);
    const tooMany = { version: 1, exceptions: Array.from({ length: 51 }, (_, i) => ({ table: `T_${i}`, database: 'MARKETPLACE', owner: 'PLATFORM', reason: 'r', expiresWhen: 'e' })) };
    const bigOwners = new Map(tooMany.exceptions.map((e) => [e.table, 'PLATFORM']));
    assert.throws(() => validateExceptions(JSON.stringify(tooMany), bigOwners, 'MARKETPLACE'), /50/);
  });
});

describe('runDiff pass/fail semantics and required mutations', () => {
  test('clean catalog passes with exit 0, populationMeasured false offline, digest valid and no MET/drop claim', () => {
    const r = runDiff(baseOpts());
    assert.equal(r.code, EXIT.OK, r.error);
    assert.equal(r.report.summary.pass, true);
    assert.equal(r.report.summary.unmappedCount, 0);
    assert.equal(r.report.summary.nonOwnedPresentCount, 0);
    assert.equal(r.report.summary.populationMeasured, false);
    assert.equal(r.report.criterionClaim, 'NONE');
    assert.equal(r.report.dropsProposed, false);
    assert.equal(isValidReport(r.report), true);
  });
  test('REQUIRED MUTATION 1a: adding one known foreign table makes runDiff fail exit 1 and names owner', () => {
    const f = join(dir('m1'), 's.sql');
    writeFileSync(f, `${GOOD_SQL}\nCREATE TABLE "ForeignPlat" (id text PRIMARY KEY);`);
    const r = runDiff(baseOpts({ sqlFiles: [f] }));
    assert.equal(r.code, EXIT.FAIL);
    assert.equal(r.report.summary.pass, false);
    assert.equal(r.report.summary.nonOwnedPresentCount, 1);
    assert.equal(r.report.summary.nonOwnedUnexcusedCount, 1);
    assert.deepEqual(r.report.nonOwned.map((x) => x.table), ['ForeignPlat']);
    assert.equal(r.report.nonOwned[0].owner, 'PLATFORM');
    assert.equal(r.report.nonOwned[0].rowCount, null); // offline population never reported as 0
    assert.equal(r.report.nonOwned[0].expiry, null);
  });
  test('REQUIRED MUTATION 1b: adding one unknown table fails exit 1 via the 0-unmapped rule', () => {
    const f = join(dir('m1u'), 's.sql');
    writeFileSync(f, `${GOOD_SQL}\nCREATE TABLE "MysteryTable" (id text PRIMARY KEY);`);
    const r = runDiff(baseOpts({ sqlFiles: [f] }));
    assert.equal(r.code, EXIT.FAIL);
    assert.equal(r.report.summary.unmappedCount, 1);
    assert.deepEqual(r.report.unmappedTables, ['MysteryTable']);
  });
  test('REQUIRED MUTATION 2: removing an owner row from the manifest makes a present table unmapped and red', () => {
    const bad = structuredClone(TM);
    delete bad.models.LocalTable;
    const tmBad = writeJson(join(dir('m2'), 'tm.json'), bad);
    const r = runDiff(baseOpts({ tableMapPath: tmBad }));
    assert.equal(r.code, EXIT.FAIL);
    assert.deepEqual(r.report.unmappedTables, ['LocalTable']);
    assert.ok(r.report.summary.unmappedCount >= 1);
  });
  test('ALL owner (replicated kernel) is allowed on every target DB and listed explicitly', () => {
    const f = join(dir('plat'), 'p.sql');
    writeFileSync(f, 'CREATE TABLE "ForeignPlat" (id text PRIMARY KEY); CREATE TABLE "KernelAll" (id text PRIMARY KEY);');
    const r = runDiff(baseOpts({ db: 'PLATFORM', sqlFiles: [f] }));
    assert.equal(r.code, EXIT.OK, r.error);
    assert.deepEqual(r.report.replicatedAllTables, ['KernelAll']);
    assert.equal(r.report.summary.ownedDirectCount, 1);
    assert.equal(r.report.summary.replicatedAllCount, 1);
  });
  test('exact exception excuses unmeasured non-owned and reports owner, expiry and null rowCount; wrong-db exception does not apply', () => {
    const f = join(dir('ex'), 's.sql');
    writeFileSync(f, `${GOOD_SQL}\nCREATE TABLE "ForeignPlat" (id text PRIMARY KEY);`);
    const ex = { version: 1, exceptions: [
      { table: 'ForeignPlat', database: 'PROVIDER', owner: 'PLATFORM', reason: 'other db', expiresWhen: 'cond-x', allowPopulated: false },
      { table: 'ForeignPlat', database: 'MARKETPLACE', owner: 'PLATFORM', reason: 'Phase B pre-cutover copy listed', expiresWhen: 'marketplace cut-over B4 measured', allowPopulated: false },
    ] };
    const ep = writeJson(join(dir('ex'), 'ex.json'), ex);
    const r = runDiff(baseOpts({ sqlFiles: [f], exceptionsPath: ep }));
    assert.equal(r.code, EXIT.OK, r.error);
    assert.equal(r.report.nonOwned[0].expiry, 'marketplace cut-over B4 measured');
    assert.equal(r.report.nonOwned[0].rowCount, null);
    assert.equal(r.report.summary.populationMeasured, false);
  });
  test('empty catalog and DROP TABLE input are exit 2 with nothing written to --out', () => {
    const empty = join(dir('empty'), 'e.sql'); writeFileSync(empty, '-- no tables\n');
    const out = join(dir('out'), 'report.json');
    assert.equal(runDiff(baseOpts({ sqlFiles: [empty], outPath: out })).code, EXIT.USAGE);
    assert.equal(existsSync(out), false);
    const drop = join(dir('drop'), 'd.sql'); writeFileSync(drop, 'CREATE TABLE "LocalTable" (id int); DROP TABLE "LocalTable";');
    assert.equal(runDiff(baseOpts({ sqlFiles: [drop] })).code, EXIT.USAGE);
  });
  test('cross-manifest crossCheck reports manifest differences and alternate-source catalog counts when both given', () => {
    const mdExtra = { ...MD, ExtraModelOnlyInMd: 'PROVIDER' }; delete mdExtra.KernelAll; mdExtra.KernelAll = 'PLATFORM'; // disagrees with table-map ALL
    const mdp = writeJson(join(dir('cross'), 'md.json'), mdExtra);
    const r = runDiff(baseOpts({ modelDatabasesPath: mdp }));
    assert.equal(r.code, EXIT.OK, r.error); // primary table-map still clean; alternate discrepancies reported
    assert.ok(r.report.manifestCrossCheck);
    assert.ok(r.report.manifestCrossCheck.ownerDisagreements.some((d) => d.model === 'KernelAll'));
    assert.ok(r.report.manifestCrossCheck.modelsOnlyInModelDatabases.includes('ExtraModelOnlyInMd'));
    assert.equal(typeof r.report.manifestCrossCheck.alternateCatalog.nonOwnedPresentCount, 'number');
  });
});

describe('live scratch catalog mode (injected psql runner), population and failure semantics', () => {
  test('live mode measures rowCount for non-owned tables via batched read-only SQL; populated non-owned fails with count, excused unpopulated passes', () => {
    const url = 'postgresql://postgres:localpw@127.0.0.1:5433/scratch_only_db';
    const psql = fakePsqlFactory(['LocalTable', 'OtherLocal', 'KernelAll', 'ForeignPlat', '_prisma_migrations'], { ForeignPlat: 0 });
    const ex = { version: 1, exceptions: [{ table: 'ForeignPlat', database: 'MARKETPLACE', owner: 'PLATFORM', reason: 'transient pre-cutover copy', expiresWhen: 'B4 verified', allowPopulated: false }] };
    const ep = writeJson(join(dir('live'), 'ex.json'), ex);
    const env = { SCRATCH_DB_URL: url };
    const r1 = runDiff(baseOpts({ urlEnv: 'SCRATCH_DB_URL', sqlFiles: [], exceptionsPath: ep, env }), { runPsql: psql.fn });
    assert.equal(r1.code, EXIT.OK, r1.error);
    assert.equal(r1.report.summary.populationMeasured, true);
    assert.equal(r1.report.nonOwned[0].rowCount, 0);
    assert.deepEqual(r1.report.excludedInfraTables, ['_prisma_migrations']);
    assert.ok(!JSON.stringify(r1.report).includes('localpw'), 'report must never contain the URL password');
    assert.ok(!JSON.stringify(r1.report).includes('127.0.0.1'), 'report must not embed URL host value');

  });
  test('live mode: rowCount > 0 on an excepted table still fails unless allowPopulated true; wrong non-owned always fails', () => {
    const env = { SCRATCH_DB_URL: 'postgres://postgres@localhost:5433/scratch' };
    const ex0 = { version: 1, exceptions: [{ table: 'ForeignPlat', database: 'MARKETPLACE', owner: 'PLATFORM', reason: 'listed copy', expiresWhen: 'cutover', allowPopulated: false }] };
    const ex1 = { version: 1, exceptions: [{ table: 'ForeignPlat', database: 'MARKETPLACE', owner: 'PLATFORM', reason: 'listed copy', expiresWhen: 'cutover', allowPopulated: true }] };
    const r1 = runDiff(baseOpts({ urlEnv: 'SCRATCH_DB_URL', sqlFiles: [], exceptionsPath: writeJson(join(dir('lv'), 'e0.json'), ex0), env }), { runPsql: fakePsqlFactory(['LocalTable', 'OtherLocal', 'KernelAll', 'ForeignPlat'], { ForeignPlat: 3 }).fn });
    assert.equal(r1.code, EXIT.FAIL);
    assert.equal(r1.report.nonOwned[0].rowCount, 3);
    const r2 = runDiff(baseOpts({ urlEnv: 'SCRATCH_DB_URL', sqlFiles: [], exceptionsPath: writeJson(join(dir('lv'), 'e1.json'), ex1), env }), { runPsql: fakePsqlFactory(['LocalTable', 'OtherLocal', 'KernelAll', 'ForeignPlat'], { ForeignPlat: 3 }).fn });
    assert.equal(r2.code, EXIT.OK, r2.error);
    assert.equal(r2.report.nonOwned[0].rowCount, 3);
  });
  test('URL passed via --url CLI flag is refused with exit 2 and never echoed; non-local URL refused with redacted message', () => {
    let errText = '';
    const code = main(['--db', 'MARKETPLACE', '--url', 'postgres://u:supersecretpw@127.0.0.1:5433/x'], { out: () => {}, err: (s) => { errText += s; } });
    assert.equal(code, EXIT.USAGE);
    assert.ok(!errText.includes('supersecretpw'), `stderr leaked secret: ${errText}`);
    const r = runDiff(baseOpts({ urlEnv: 'U', sqlFiles: [], env: { U: 'postgres://user:pw@db.internal.example.com:5432/prod' } }));
    assert.equal(r.code, EXIT.USAGE);
    assert.ok(!String(r.error).includes('db.internal.example.com') && !String(r.error).includes('pw'));
  });
});

describe('output file safety, digest integrity and CLI wiring', () => {
  test('--out never overwrites an input file, writes mode 0600 on both PASS and FAIL, and digest catches tamper', () => {
    const tm = tmFile(); const sql = goodSqlFile();
    const before = readFileSync(tm, 'utf8');
    assert.equal(runDiff(baseOpts({ tableMapPath: tm, sqlFiles: [sql], outPath: tm })).code, EXIT.USAGE);
    assert.equal(readFileSync(tm, 'utf8'), before);
    const out = join(dir('outok'), 'sub', 'report.json');
    const r = runDiff(baseOpts({ outPath: out }));
    assert.equal(r.code, EXIT.OK);
    assert.equal(statSync(out).mode & 0o777, 0o600);
    const saved = JSON.parse(readFileSync(out, 'utf8'));
    assert.equal(saved.digest, sha256hex(canonical(Object.fromEntries(Object.entries(saved).filter(([k]) => k !== 'digest')))));
    const tampered = { ...saved, db: 'PLATFORM' };
    assert.equal(isValidReport(tampered), false);
  });
  test('main() returns 0 on clean args, 1 on non-owned fail, 2 on bad usage and prints valid JSON to stdout', () => {
    let outText = '', errText = '';
    const io = { out: (s) => { outText += s; }, err: (s) => { errText += s; } };
    const tm = tmFile(), sql = goodSqlFile();
    assert.equal(main(['--db', 'MARKETPLACE', '--table-map', tm, '--sql', sql], io), EXIT.OK);
    assert.equal(JSON.parse(outText).verdict, 'PASS');
    const f = join(dir('cli'), 's.sql'); writeFileSync(f, `${GOOD_SQL}\nCREATE TABLE "ForeignPlat" (id int);`);
    outText = ''; errText = '';
    assert.equal(main(['--db', 'MARKETPLACE', '--table-map', tm, '--sql', f], io), EXIT.FAIL);
    assert.equal(JSON.parse(outText).verdict, 'FAIL');
    assert.equal(main(['--sql', sql], { out: () => {}, err: (s) => { errText += s; } }), EXIT.USAGE);
  });
  test('--sql-dir reads only sorted migration.sql files and fails exit 2 on a directory with none', () => {
    const d = dir('sqldir');
    mkdirSync(join(d, '0001_b'), { recursive: true });
    mkdirSync(join(d, '0000_a'), { recursive: true });
    writeFileSync(join(d, '0001_b', 'migration.sql'), 'CREATE TABLE "OtherLocal" (id int);');
    writeFileSync(join(d, '0000_a', 'migration.sql'), 'CREATE TABLE "LocalTable" (id int);');
    writeFileSync(join(d, 'ignore-me.sql'), 'CREATE TABLE "ForeignPlat" (id int);');
    writeFileSync(join(d, '0001_b', 'notes.txt'), 'CREATE TABLE "ForeignPlat" (id int);');
    const r = runDiff(baseOpts({ sqlFiles: [], sqlDirs: [d] }));
    assert.equal(r.code, EXIT.OK, r.error);
    assert.equal(r.report.summary.tablesPresent, 2);
    const emptyD = dir('emptydir');
    assert.equal(runDiff(baseOpts({ sqlFiles: [], sqlDirs: [emptyD] })).code, EXIT.USAGE);
  });
});
