import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decide, runGc, scratchLabels, labelArgs } from './docker-scratch-gc.mjs';

const NOW = 1_800_000_000;
const lab = (over = {}) => ({ 'kiorly.owner': 't', 'kiorly.purpose': 'ci-scratch', 'kiorly.created': String(NOW - 7 * 3600), 'kiorly.ttl-hours': '6', ...over });

/** Stubbed docker: never touches a real daemon. */
function stub(volumes, refs = {}) {
  const calls = [];
  const docker = (args) => {
    calls.push(args.join(' '));
    if (args[0] === 'volume' && args[1] === 'ls') {
      return { status: 0, stdout: Object.keys(volumes).filter((n) => volumes[n]?.['kiorly.purpose'] === 'ci-scratch').join('\n') };
    }
    if (args[0] === 'volume' && args[1] === 'inspect') return { status: 0, stdout: JSON.stringify(volumes[args[args.length - 1]]) };
    if (args[0] === 'ps') { const n = args[args.length - 1].replace('volume=', ''); return { status: 0, stdout: refs[n] ? 'abc123\n' : '' }; }
    if (args[0] === 'volume' && args[1] === 'rm') return { status: 0, stdout: '' };
    throw new Error(`unexpected docker call: ${args.join(' ')}`);
  };
  return { docker, calls };
}

test('unlabelled volume is kept', () => {
  assert.equal(decide({ name: 'v', labels: {} }, false, NOW).action, 'keep');
  assert.equal(decide({ name: 'v', labels: { 'kiorly.purpose': 'dev-data', 'kiorly.created': '1', 'kiorly.ttl-hours': '1' } }, false, NOW).action, 'keep');
});
test('labelled but not expired is kept', () => {
  assert.equal(decide({ name: 'v', labels: lab({ 'kiorly.created': String(NOW - 3600) }) }, false, NOW).action, 'keep');
});
test('referenced (running or stopped container) is kept even when expired', () => {
  assert.equal(decide({ name: 'v', labels: lab() }, true, NOW).action, 'keep');
});
test('unknown reference state fails closed', () => {
  assert.equal(decide({ name: 'v', labels: lab() }, null, NOW).action, 'keep');
});
test('invalid created/ttl is kept', () => {
  assert.equal(decide({ name: 'v', labels: lab({ 'kiorly.ttl-hours': 'x' }) }, false, NOW).action, 'keep');
  assert.equal(decide({ name: 'v', labels: lab({ 'kiorly.created': '' }) }, false, NOW).action, 'keep');
});
test('expired and unreferenced is removed', () => {
  assert.equal(decide({ name: 'v', labels: lab() }, false, NOW).action, 'remove');
});

test('runGc dry-run removes nothing; apply removes only the expired unreferenced one', () => {
  const vols = {
    anon: {},
    fresh: lab({ 'kiorly.created': String(NOW - 60) }),
    held: lab(),
    old: lab(),
  };
  const refs = { held: true };
  const dry = stub(vols, refs);
  const lines = [];
  runGc(dry.docker, { apply: false, nowSec: NOW, log: (l) => lines.push(l) });
  assert.ok(!dry.calls.some((c) => c.startsWith('volume rm')));
  assert.ok(lines.some((l) => l.startsWith('WOULD-REMOVE old')));
  const live = stub(vols, refs);
  const r = runGc(live.docker, { apply: true, nowSec: NOW, log: () => {} });
  assert.deepEqual(live.calls.filter((c) => c.startsWith('volume rm')), ['volume rm old']);
  assert.equal(r.removed, 1);
  assert.ok(!live.calls.some((c) => /prune/.test(c)));
});

test('scratchLabels and labelArgs shape', () => {
  const l = scratchLabels('me', 4, 100);
  assert.deepEqual(l, { 'kiorly.owner': 'me', 'kiorly.purpose': 'ci-scratch', 'kiorly.created': '100', 'kiorly.ttl-hours': '4' });
  assert.deepEqual(labelArgs({ a: 'b' }), ['--label', 'a=b']);
});
