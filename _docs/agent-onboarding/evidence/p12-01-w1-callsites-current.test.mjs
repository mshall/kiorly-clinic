import test from 'node:test';
import assert from 'node:assert/strict';
import { assignDispositions, renderMarkdown } from './p12-01-w1-callsites-current.mjs';

const raw = (files, other = []) => ({ generatedBy: 'x', pins: { marketplace: 'a', platform: 'b' }, modules: ['m'], totals: { rawSqlSites: 0, rawSqlFiles: 0 }, files, otherSites: other });

test('line-shifted single-coverage group remaps cleanly and deterministically', () => {
  const rules = { 'mp|m/a.ts|direct|MessageLog|findMany|read': [[10, 'gap', 'g1'], [20, 'gap', 'g1']] };
  const r = assignDispositions(raw([{ repo: 'mp', module: 'm', file: 'm/a.ts', sites: [{ line: 30, model: 'MessageLog', op: 'findMany', kind: 'read' }, { line: 15, model: 'MessageLog', op: 'findMany', kind: 'read' }] }]), rules);
  assert.equal(r.ok, true);
  assert.equal(r.totals.uncategorised, 0);
  assert.deepEqual(r.directSites.map((s) => [s.line, s.coverage, s.target]), [[15, 'gap', 'g1'], [30, 'gap', 'g1']]);
});

test('multi-coverage group that shifted lines is refused, never mispaired', () => {
  const rules = { 'mp|m/a.ts|direct|MessageLog|findMany|read': [[10, 'g2', 'opA'], [20, 'gap', 'opB']] };
  const r = assignDispositions(raw([{ repo: 'mp', module: 'm', file: 'm/a.ts', sites: [{ line: 50, model: 'MessageLog', op: 'findMany', kind: 'read' }, { line: 40, model: 'MessageLog', op: 'findMany', kind: 'read' }] }]), rules);
  assert.equal(r.ok, false);
  assert.equal(r.totals.uncategorised, 2);
  assert.equal(r.coverage.direct.UNCATEGORISED, 2);
});

test('multi-coverage group on identical lines keeps exact line pairing', () => {
  const rules = { 'mp|m/a.ts|direct|MessageLog|findMany|read': [[20, 'gap', 'opB'], [10, 'g2', 'opA']] };
  const r = assignDispositions(raw([{ repo: 'mp', module: 'm', file: 'm/a.ts', sites: [{ line: 20, model: 'MessageLog', op: 'findMany', kind: 'read' }, { line: 10, model: 'MessageLog', op: 'findMany', kind: 'read' }] }]), rules);
  assert.equal(r.ok, true);
  assert.deepEqual(r.directSites.map((s) => [s.line, s.coverage]), [[10, 'g2'], [20, 'gap']]);
});

test('stale rule key and missing rule both fail closed', () => {
  const rules = { 'mp|m/a.ts|direct|MessageLog|create|write': [[1, 'owner', 'x']] };
  const missing = assignDispositions(raw([{ repo: 'mp', module: 'm', file: 'm/a.ts', sites: [{ line: 1, model: 'Message', op: 'create', kind: 'write' }] }]), rules);
  assert.equal(missing.ok, false);
  assert.equal(missing.totals.uncategorised, 1);
  assert.equal(missing.staleRules.length, 1);
});

test('coverage rollups, messageLog subset and markdown pipe escaping', () => {
  const rules = {
    'mp|m/a.ts|direct|MessageLog|create|write': [[1, 'owner', 'owner pipe']],
    'mp|m/a.ts|other|send|hub.send': [[5, 'notify', 'notify.send']],
    'mp|m/b.ts|other|send|engagement.notify': [[3, 'notify', 'notify.send']],
  };
  const r = assignDispositions(raw([{ repo: 'mp', module: 'm', file: 'm/a.ts', sites: [{ line: 1, model: 'MessageLog', op: 'create', kind: 'write' }] }], [
    { repo: 'mp', module: 'm', file: 'm/a.ts', line: 5, kind: 'send', detail: 'hub.send' },
    { repo: 'mp', module: 'm', file: 'm/b.ts', line: 3, kind: 'send', detail: 'engagement.notify' },
  ]), rules);
  assert.equal(r.totals.messageLogDirectSites, 1);
  assert.equal(r.coverage.all.notify, 2);
  assert.equal(r.coverage.direct.owner, 1);
  assert.equal(r.totals.sendSites, 2);
  const md = renderMarkdown(r);
  assert.ok(md.includes('Coverage (notify/g2/owner/gap)'));
  assert.ok(!md.includes('owner pipe |'));
});
