import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { CONFIGS, MUTATIONS, buildCatalog, buildMatrix, classify, judge, rolesOf, runMatrix, summarise, verdict } from './rolecheck-matrix.mjs';

const others = (n) => Array.from({ length: n }, (_, i) => `o${i}`);

test('roles and databases are parameters, nothing is shared between the three databases', () => {
  const names = CONFIGS.map((c) => Object.values(rolesOf(c)).join());
  assert.equal(new Set(names).size, 3);
  assert.deepEqual(CONFIGS.map((c) => c.db), ['kiorly_provider', 'kiorly_marketplace', 'kiorly_platform']);
  for (const c of CONFIGS) {
    const m = buildMatrix(c, others(9));
    assert.ok(m.every((x) => x.db === c.db || others(9).includes(x.db)), 'only the own and the foreign databases are touched');
    assert.ok(!JSON.stringify(m).includes('kiorly_provider') || c.key === 'provider', 'no other database role or name leaks in');
  }
});

test('every foreign database is denied for runtime, jobs and migrator (CONNECT_DENIED)', () => {
  for (const c of CONFIGS) {
    const m = buildMatrix(c, others(9));
    for (const role of ['runtime', 'jobs', 'migrator']) {
      assert.equal(m.filter((x) => x.role === role && x.expect === 'CONNECT_DENIED').length, 9, `${c.key} ${role}`);
    }
  }
});

test('matrix sizes are pinned: a silently shrunk matrix fails here', () => {
  const size = (c) => { const m = buildMatrix(c, others(9)); const k = buildCatalog(c); return [m.filter((x) => x.kind === 'allow').length, m.filter((x) => x.kind === 'deny').length + k.filter((x) => x.kind === 'deny').length]; };
  assert.deepEqual(size(CONFIGS[0]), [10, 105]);
  assert.deepEqual(size(CONFIGS[1]), [9, 60]);
  assert.deepEqual(size(CONFIGS[2]), [9, 60]);
});

test('money tables add runtime-write, runtime-delete and guard-trigger denials', () => {
  const m = buildMatrix(CONFIGS[0], []);
  assert.equal(m.filter((x) => x.id.startsWith('m-') && x.id !== 'm-override').length, 14);
  assert.equal(m.filter((x) => x.id.startsWith('mt-') && x.expect === 'P0001').length, 14);
  assert.ok(buildMatrix(CONFIGS[1], []).every((x) => !x.id.startsWith('m-')));
});

test('classify maps psql stderr the way the embedded script does', () => {
  assert.equal(classify(''), 'ok');
  assert.equal(classify('ERROR:  42501'), '42501');
  assert.equal(classify('psql: error: FATAL:  password authentication failed for user "x"'), '28P01');
  assert.equal(classify('FATAL:  permission denied for database "x"\nDETAIL:  User does not have CONNECT privilege.'), 'CONNECT_DENIED');
  assert.match(classify('something odd'), /^other:/);
});

test('judge: an allow needs ok, a deny needs the exact code; an unexpected code never passes', () => {
  assert.equal(judge({ kind: 'allow' }, 'ok'), true);
  assert.equal(judge({ kind: 'allow' }, '42501'), false);
  assert.equal(judge({ kind: 'deny', expect: '42501' }, '42501'), true);
  assert.equal(judge({ kind: 'deny', expect: '42501' }, 'ok'), false);
  assert.equal(judge({ kind: 'deny', expect: '42501' }, '42P01'), false);
  assert.equal(judge({ kind: 'deny', expect: 'CONNECT_DENIED' }, 'other:x'), false);
});

// A fake server that behaves exactly as the matrix expects, with named mutations.
const perfect = (c) => (c.kind === 'allow' ? 'ok' : c.expect);

test('a faithful server passes with 0 failures', () => {
  for (const c of CONFIGS) {
    const s = runMatrix(buildMatrix(c, others(9)), perfect);
    assert.equal(s.failures, 0);
    assert.ok(verdict(s, 0));
  }
});

test('mutation: one denial that is granted turns the run red and names the check', () => {
  const m = buildMatrix(CONFIGS[0], others(9));
  for (const id of ['r14', 'r10', 'j03', 'x-run-o3', 'mt-Refund', 'g04']) {
    const s = runMatrix(m, (c) => (c.id === id ? 'ok' : perfect(c)));
    assert.equal(s.failures, 1, id);
    assert.ok(s.failed[0].startsWith(id));
  }
});

test('mutation: a lost grant (runtime cannot read) and a wrong error class both fail', () => {
  const m = buildMatrix(CONFIGS[1], others(9));
  assert.equal(runMatrix(m, (c) => (c.id === 'r01' ? '42501' : perfect(c))).failures, 1);
  assert.equal(runMatrix(m, (c) => (c.id === 'r11' ? '42P01' : perfect(c))).failures, 1);
});

test('coverage floor: fewer denials than the target fails even with 0 failures; the TEST target is 123', () => {
  const s = summarise([{ kind: 'deny', pass: true }, { kind: 'allow', pass: true }]);
  assert.equal(verdict(s, 1), true);
  assert.equal(verdict(s, 123), false);
  assert.equal(verdict({ ...s, failures: 1 }, 0), false);
});

test('every scratch mutation is defined and targets a distinct weakening', () => {
  const sql = Object.keys(MUTATIONS).map((k) => MUTATIONS[k](CONFIGS[0], CONFIGS[1]));
  assert.equal(new Set(sql).size, sql.length);
  assert.ok(sql.every((s) => /^grant /.test(s)));
});

test('the tool has no target option: only --list or --scratch, otherwise usage exit 2', () => {
  const f = fileURLToPath(new URL('./rolecheck-matrix.mjs', import.meta.url));
  const r = spawnSync('node', [f, '--host', 'db.example.test'], { encoding: 'utf8' });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /usage/);
});

// Scratch container proof (throwaway PostgreSQL 18, synthetic). Opt in: ROLECHECK_SCRATCH=1 (needs docker).
test('scratch: the real roles pass and every mutation is killed', { skip: process.env.ROLECHECK_SCRATCH !== '1' }, () => {
  const f = fileURLToPath(new URL('./rolecheck-matrix.mjs', import.meta.url));
  assert.equal(spawnSync('node', [f, '--scratch'], { encoding: 'utf8' }).status, 0);
  for (const m of Object.keys(MUTATIONS)) {
    const r = spawnSync('node', [f, '--scratch', '--mutate', m], { encoding: 'utf8' });
    assert.equal(r.status, 0, `${m}: ${r.stdout.split('\n').slice(-3).join(' ')}`);
    assert.match(r.stdout, /KILLED/);
  }
});
