import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { CONFIGS, LEDGER, buildMatrix, MUTATIONS, SWEEP_ALLOW_PRIVS, buildTableSweep, foreignLoginRoles, judgeSweep, parseSweepRows, rolesOf, summarise, sweepCellsSql, sweepPlan, verdict, DEFAULT_MIN_DENIALS, TABLES_SQL } from './rolecheck-matrix.mjs';
import * as RM from './rolecheck-matrix.mjs';

const [PROV, MKT, PLAT] = CONFIGS;
const tablesN = (n) => [LEDGER, 'OutboxEvent', 'InboxEvent', ...Array.from({ length: n }, (_, i) => `Tbl${String(i).padStart(3, '0')}`)];
const T = tablesN(40);
const sha = (x) => createHash('sha256').update(JSON.stringify(x)).digest('hex');
const rowsFor = (cells) => new Map(cells.map((c) => [c.id, c.expect])); // the catalog exactly as the role documents want it

test('threshold constant is untouched at 123', () => { assert.equal(DEFAULT_MIN_DENIALS, 123); });
test('foreign login roles: six, sorted, never the own prefix', () => {
  for (const c of CONFIGS) { const f = foreignLoginRoles(c); assert.equal(f.length, 6); assert.deepEqual(f, [...f].sort()); assert.ok(f.every((r) => !r.startsWith(`${c.prefix}_`))); }
});
test('foreign login roles never include an owner (nologin) role', () => { for (const c of CONFIGS) assert.ok(foreignLoginRoles(c).every((r) => !r.endsWith('_owner'))); });
test('foreign roles of marketplace are exactly the provider and platform logins', () => {
  assert.deepEqual(foreignLoginRoles(MKT), ['kiorly_platform_jobs', 'kiorly_platform_migrator', 'kiorly_platform_runtime', 'kiorly_provider_jobs', 'kiorly_provider_migrator', 'kiorly_provider_runtime']);
});
test('generator is deterministic: same input twice gives the same digest', () => {
  for (const c of CONFIGS) assert.equal(sha(buildTableSweep(c, T)), sha(buildTableSweep(c, T)));
});
test('generator ignores the input order and duplicates of the table list', () => {
  const shuffled = [...T].reverse().concat(T.slice(0, 5));
  assert.equal(sha(buildTableSweep(MKT, shuffled)), sha(buildTableSweep(MKT, T)));
});
test('cell ids are unique across denials and grants', () => {
  for (const c of CONFIGS) { const s = buildTableSweep(c, T); const ids = [...s.denials, ...s.grants].map((x) => x.id); assert.equal(new Set(ids).size, ids.length); }
});
test('every cell is a distinct (role, table, privilege) triple', () => {
  const s = buildTableSweep(PLAT, T); const k = [...s.denials, ...s.grants].map((x) => `${x.role}|${x.table}|${x.priv}`);
  assert.equal(new Set(k).size, k.length);
});
test('denial count formula: 6N foreign + (N - jobs pair) + N truncate + 1 ledger select', () => {
  const N = T.length; const s = buildTableSweep(MKT, T);
  assert.equal(s.denials.length, 6 * N + (N - 2) + N + 1);
});
test('Q-436: provider adds one own-jobs inbox-select denial and six foreign SELECT denials; no jobs write allowance on the pay inbox', () => {
  const withInbox = buildTableSweep(PROV, [...T, 'PayWebhookInbox']); const without = buildTableSweep(PROV, T);
  const old = new Set(without.denials.map((x) => x.id));
  const added = withInbox.denials.filter((d) => !old.has(d.id));
  assert.deepEqual(added.filter((x) => x.role === rolesOf(PROV).jobs).map((x) => [x.table, x.priv, x.rule]), [['PayWebhookInbox', 'SELECT', 'B']]);
  assert.equal(added.length, 8, 'six foreign login roles plus the own jobs role are denied SELECT on PayWebhookInbox; the own runtime loses TRUNCATE (class C)');
  assert.deepEqual(added.filter((x) => x.priv !== 'SELECT').map((x) => [x.role, x.priv, x.rule]), [[rolesOf(PROV).runtime, 'TRUNCATE', 'C']]);
  assert.ok(!withInbox.denials.some((x) => x.role === rolesOf(PROV).jobs && x.table === 'PayWebhookInbox' && x.priv !== 'SELECT'), 'no jobs write allowance cell remains');
});
test('real-size table lists clear 123 on their own, without the 60 behavioural cells', () => {
  assert.ok(buildTableSweep(MKT, tablesN(304)).denials.length >= DEFAULT_MIN_DENIALS);
  assert.ok(buildTableSweep(PLAT, tablesN(184)).denials.length >= DEFAULT_MIN_DENIALS);
  assert.ok(buildTableSweep(PROV, tablesN(120)).denials.length >= DEFAULT_MIN_DENIALS);
});
test('class A: foreign roles are only ever tested for SELECT, each exactly once per table', () => {
  const s = buildTableSweep(MKT, T); const a = s.denials.filter((x) => x.rule === 'A');
  assert.equal(a.length, 6 * T.length); assert.ok(a.every((x) => x.priv === 'SELECT'));
  assert.deepEqual([...new Set(a.map((x) => x.role))].sort(), foreignLoginRoles(MKT));
});
test('class B: own jobs is denied every table except its outbox/inbox pair', () => {
  const b = buildTableSweep(PLAT, T).denials.filter((x) => x.rule === 'B');
  assert.ok(b.every((x) => x.role === rolesOf(PLAT).jobs));
  assert.ok(!b.some((x) => x.table === 'OutboxEvent' || x.table === 'InboxEvent'));
  assert.ok(b.some((x) => x.table === LEDGER));
});
test('class C: own runtime is denied TRUNCATE everywhere and ledger SELECT', () => {
  const c = buildTableSweep(MKT, T).denials.filter((x) => x.rule === 'C');
  assert.equal(c.filter((x) => x.priv === 'TRUNCATE').length, T.length);
  assert.deepEqual(c.filter((x) => x.priv === 'SELECT').map((x) => x.table), [LEDGER]);
});
test('no cell names a role outside the three database prefixes, or any superuser role', () => {
  const s = buildTableSweep(MKT, T);
  for (const x of [...s.denials, ...s.grants]) assert.match(x.role, /^kiorly_(provider|marketplace|platform)_(jobs|migrator|runtime)$/);
});
test('every cell targets the database under test', () => {
  for (const c of CONFIGS) { const s = buildTableSweep(c, T); assert.ok([...s.denials, ...s.grants].every((x) => x.db === c.db)); }
});
test('allow cells: runtime DML on every table but the ledger, jobs DML on its pair; none for the ledger', () => {
  const g = buildTableSweep(MKT, T).grants;
  assert.equal(g.filter((x) => x.role === rolesOf(MKT).runtime).length, (T.length - 1) * SWEEP_ALLOW_PRIVS.length);
  assert.equal(g.filter((x) => x.role === rolesOf(MKT).jobs).length, 2 * SWEEP_ALLOW_PRIVS.length);
  assert.ok(!g.some((x) => x.table === LEDGER));
});
test('provider money tables are read only for runtime in the allow set', () => {
  const g = buildTableSweep(PROV, [...T, 'PaymentIntent']).grants.filter((x) => x.table === 'PaymentIntent');
  assert.deepEqual(g.map((x) => x.priv), ['SELECT']);
});
test('catalog that matches the documents passes every cell', () => {
  for (const c of CONFIGS) { const s = buildTableSweep(c, T); const cells = [...s.denials, ...s.grants]; const r = summarise(judgeSweep(cells, rowsFor(cells))); assert.equal(r.failures, 0); assert.equal(r.denials, s.denials.length); }
});
test('any single extra grant fails exactly that denial cell (all denial cells, one at a time)', () => {
  const s = buildTableSweep(MKT, tablesN(6)); const cells = [...s.denials, ...s.grants];
  for (const d of s.denials) { const rows = rowsFor(cells); rows.set(d.id, 't'); const r = summarise(judgeSweep(cells, rows)); assert.deepEqual(r.failed, [`${d.id}(t)`]); }
});
test('removing any single grant fails exactly that allow cell (all allow cells, one at a time)', () => {
  const s = buildTableSweep(PLAT, tablesN(6)); const cells = [...s.denials, ...s.grants];
  for (const g of s.grants) { const rows = rowsFor(cells); rows.set(g.id, 'f'); const r = summarise(judgeSweep(cells, rows)); assert.deepEqual(r.failed, [`${g.id}(f)`]); }
});
test('a cell with no catalog row is a failure, never a pass', () => {
  const s = buildTableSweep(MKT, T); const cells = s.denials; const rows = rowsFor(cells); rows.delete(cells[0].id);
  assert.deepEqual(summarise(judgeSweep(cells, rows)).failed, [`${cells[0].id}(MISSING)`]);
});
test('a weakened role is caught by the verdict even when the denial count is high', () => {
  const s = buildTableSweep(MKT, tablesN(304)); const rows = rowsFor(s.denials); rows.set(s.denials[0].id, 't');
  const r = summarise(judgeSweep(s.denials, rows)); assert.ok(r.denials >= 123); assert.equal(verdict(r, 123), false);
});
test('a shrunk table list lowers the count below 123 and the verdict fails (no padding)', () => {
  const s = buildTableSweep(MKT, tablesN(10)); const r = summarise(judgeSweep(s.denials, rowsFor(s.denials)));
  assert.ok(r.denials < 123); assert.equal(verdict(r, 123), false);
});
test('sweepCellsSql: one values row per cell, read only, ids escaped', () => {
  const cells = buildTableSweep(MKT, ["O'Brien", LEDGER]).denials; const sql = sweepCellsSql(cells);
  assert.equal(sql.split('\n').filter((l) => l.startsWith("('t:")).length, cells.length);
  assert.ok(sql.includes("O''Brien")); assert.ok(!/\b(insert|update|delete|drop|alter|grant)\b\s/i.test(sql.replace(/'[^']*'/g, '')));
});
test('sweepCellsSql of no cells is an empty select', () => { assert.equal(sweepCellsSql([]), 'select 1 where false'); });
test('parseSweepRows maps true/false output to t/f and keeps ids containing pipes-free names', () => {
  const m = parseSweepRows('t:a:B:SELECT|true\nt:a:C:INSERT|false\n\n');
  assert.equal(m.get('t:a:B:SELECT'), 't'); assert.equal(m.get('t:a:C:INSERT'), 'f'); assert.equal(m.size, 2);
});
test('TABLES_SQL reads the public schema catalog only (tables and partitioned tables)', () => { assert.match(TABLES_SQL, /relnamespace='public'::regnamespace/); assert.match(TABLES_SQL, /relkind in \('r','p'\)/); });
test('sweepPlan counts the ledger and every CREATE TABLE of a fixture baseline', () => {
  const sql = ['A', 'B', 'OutboxEvent', 'InboxEvent'].map((n) => `CREATE TABLE "${n}" (id int);`).join('\n');
  const p = sweepPlan(MKT, [sql]); assert.equal(p.tables, 5); assert.equal(p.sweepDenials, 6 * 5 + 3 + 5 + 1);
});
test('the foreign_reads_sample mutation grants exactly one foreign runtime role on one table (class A catches it)', () => {
  const sql = MUTATIONS.foreign_reads_sample(PROV, MKT); assert.equal(sql, `grant select on public."Provider" to kiorly_marketplace_runtime;`);
  assert.ok(buildTableSweep(PROV, T).denials.some((x) => x.role === 'kiorly_marketplace_runtime' && x.priv === 'SELECT'));
});
// Q-468: run for real (ROLECHECK_SCRATCH=1), `--scratch --mutate foreign_reads_sample` without `--sweep` printed SURVIVED: only class A sees it.
test('a mutation only the sweep can see turns the sweep on (--scratch and --scratch-doc); other runs keep the --sweep flag as given', () => {
  assert.equal(typeof RM.sweepWanted, 'function', 'rolecheck-matrix.mjs exports sweepWanted(argv)');
  assert.equal(RM.sweepWanted(['--scratch', '--mutate', 'foreign_reads_sample']), true);
  assert.equal(RM.sweepWanted(['--scratch-doc', '--db', 'platform', '--baseline-dir', 'b', '--grant-doc', 'g', '--mutate', 'foreign_reads_sample']), true);
  assert.equal(RM.sweepWanted(['--scratch', '--sweep', '--mutate', 'foreign_reads_sample']), true);
  for (const m of Object.keys(MUTATIONS).filter((x) => x !== 'foreign_reads_sample')) assert.equal(RM.sweepWanted(['--scratch', '--mutate', m]), false, m);
  assert.equal(RM.sweepWanted(['--scratch']), false);
  assert.equal(RM.sweepWanted(['--scratch', '--sweep']), true);
});

// Regression (review of 24e7de157): the sweep must never deny a cell the existing matrix deliberately allows.
const VERB = { select: 'SELECT', update: 'UPDATE', delete: 'DELETE', insert: 'INSERT', truncate: 'TRUNCATE' };
const allowedByMatrix = (cfg) => buildMatrix(cfg, []).filter((c) => c.kind === 'allow' && c.role !== 'migrator').map((c) => {
  const m = /^(select|update|delete|insert|truncate)\b.*?public\."([^"]+)"/i.exec(c.sql); return m ? `${rolesOf(cfg)[c.role]}|${m[2]}|${VERB[m[1].toLowerCase()]}` : null;
}).filter(Boolean);
test('the allow-list is derived from the existing matrix and is not empty', () => { for (const c of CONFIGS) assert.ok(allowedByMatrix(c).length >= 4, c.key); });
test('the sweep never denies a cell the existing matrix allows (all three databases)', () => {
  for (const c of CONFIGS) {
    const tables = [...new Set([...T, ...c.sample, ...c.jobs, ...c.money, ...(c.jobsReadDenied ?? []), ...(c.runtimeReadAllowed ?? [])])];
    const denied = new Set(buildTableSweep(c, tables).denials.map((d) => `${d.role}|${d.table}|${d.priv}`));
    for (const a of allowedByMatrix(c)) assert.ok(!denied.has(a), `${c.key}: ${a}`);
  }
});
test('Q-436: provider jobs is denied SELECT on PayWebhookInbox; runtime keeps SELECT and a re-grant turns the sweep red', () => {
  const tables = [...T, 'PayWebhookInbox'];
  const s = buildTableSweep(PROV, tables);
  const id = 't:kiorly_provider_jobs:PayWebhookInbox:SELECT';
  assert.ok(s.denials.some((d) => d.id === id && d.rule === 'B'));
  assert.ok(s.grants.some((g) => g.role === rolesOf(PROV).runtime && g.table === 'PayWebhookInbox' && g.priv === 'SELECT'));
  const rows = rowsFor(s.denials.map((d) => ({ ...d, expect: 'f' })));
  assert.equal(rows.get(id), 'f');
  rows.set(id, 't');
  assert.deepEqual(judgeSweep(s.denials.filter((d) => d.priv === 'SELECT' || d.priv === 'INSERT'), rows).filter((x) => !x.pass).map((x) => x.id), [id]);
  const p = buildTableSweep(PLAT, tables);
  assert.ok(p.denials.some((d) => d.role === rolesOf(PLAT).jobs && d.table === 'PayWebhookInbox' && d.priv === 'SELECT'));
});
