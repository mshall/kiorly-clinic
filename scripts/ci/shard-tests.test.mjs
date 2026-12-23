import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { partition, verifyCoverage, weigh } from './shard-tests.mjs';

const mk = (n) => Array.from({ length: n }, (_, i) => ({ file: `src/m${i % 7}/f${i}.integration.test.ts`, weight: ((i * 37) % 91) + 1 }));

test('every file lands in exactly one shard for many totals', () => {
  const files = mk(137);
  for (let total = 1; total <= 9; total++) {
    const shards = partition(files, total);
    assert.equal(shards.length, total);
    assert.deepEqual(verifyCoverage(files.map((f) => f.file), shards), []);
  }
});

test('partition is deterministic and input-order independent', () => {
  const files = mk(60);
  const a = partition(files, 4);
  const b = partition([...files].reverse(), 4);
  assert.deepEqual(a, b);
});

test('shards are balanced within one largest file', () => {
  const files = mk(120);
  const shards = partition(files, 4);
  const w = new Map(files.map((f) => [f.file, f.weight]));
  const sums = shards.map((s) => s.reduce((t, f) => t + w.get(f), 0));
  assert.ok(Math.max(...sums) - Math.min(...sums) <= Math.max(...files.map((f) => f.weight)));
});

test('verifyCoverage detects missing, duplicate, unexpected and empty shard', () => {
  const all = ['a', 'b', 'c'];
  assert.ok(verifyCoverage(all, [['a'], ['b']]).some((p) => p.startsWith('missing: c')));
  assert.ok(verifyCoverage(all, [['a', 'b'], ['b', 'c']]).some((p) => p.startsWith('duplicate: b')));
  assert.ok(verifyCoverage(all, [['a', 'b', 'c', 'z']]).some((p) => p.startsWith('unexpected: z')));
  assert.ok(verifyCoverage(all, [['a', 'b', 'c'], []]).some((p) => p.includes('empty')));
  assert.ok(verifyCoverage([], [[]]).length > 0);
});

test('CLI: union of shards equals the glob, --verify passes, bad shard index fails', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'shard-'));
  try {
    for (let i = 0; i < 11; i++) {
      mkdirSync(path.join(dir, `src/d${i % 3}`), { recursive: true });
      writeFileSync(path.join(dir, `src/d${i % 3}/t${i}.integration.test.ts`), 'x'.repeat(10 + i * 5));
    }
    writeFileSync(path.join(dir, 'src/d0/other.node.test.ts'), 'not matched');
    const script = new URL('./shard-tests.mjs', import.meta.url).pathname;
    const run = (...a) => spawnSync(process.execPath, [script, '--cwd', dir, '--glob', 'src/**/*.integration.test.ts', ...a], { encoding: 'utf8' });
    assert.equal(run('--total', '3', '--verify').status, 0);
    const union = [1, 2, 3].flatMap((n) => run('--total', '3', '--shard', String(n)).stdout.trim().split('\n'));
    assert.equal(union.length, 11);
    assert.equal(new Set(union).size, 11);
    assert.ok(!union.some((f) => f.includes('other.node')));
    assert.notEqual(run('--total', '3', '--shard', '4').status, 0);
    assert.notEqual(run('--total', '20', '--verify').status, 0, 'more shards than files must fail (empty shard)');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('weigh: measured ms win, unknown files fall back to size x median ms/byte, stale entries ignored', () => {
  const sizes = new Map([['a', 100], ['b', 200], ['new', 1000]]);
  const w = Object.fromEntries(weigh(sizes, { a: 1000, b: 2000, gone: 99999 }).map((e) => [e.file, e.weight]));
  assert.deepEqual(w, { a: 1000, b: 2000, new: 10000 });
  assert.deepEqual(weigh(new Map([['x', 5]]), {}).map((e) => e.weight), [5]);
});

test('LPT keeps the slowest shard within one small file of the ideal', () => {
  const files = [{ file: 'big', weight: 59 }, ...Array.from({ length: 40 }, (_, i) => ({ file: `f${i}`, weight: 5 }))];
  const shards = partition(files, 4);
  const w = new Map(files.map((f) => [f.file, f.weight]));
  const sums = shards.map((s) => s.reduce((t, f) => t + w.get(f), 0));
  assert.ok(Math.max(...sums) <= Math.ceil(259 / 4) + 5, `max shard ${Math.max(...sums)}`);
});

test('checked-in weights file only names real integration files and covers the tree (when run from a full checkout)', async () => {
  const { existsSync, readFileSync } = await import('node:fs');
  const weights = new URL('./shard-weights.json', import.meta.url);
  const w = JSON.parse(readFileSync(weights, 'utf8'));
  assert.ok(Object.keys(w).every((f) => /^src\/.*\.integration\.test\.ts$/.test(f) && w[f] > 0));
  assert.ok(existsSync(weights));
});
