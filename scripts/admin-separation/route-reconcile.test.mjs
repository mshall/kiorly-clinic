// Offline tests for route-reconcile.mjs: fixtures only, plus a mutation check that the kernel pattern list is never guessed.
// Run: node --test scripts/admin-separation/route-reconcile.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { HELP_DECISION, normPath, routeKey, kernelPatternsFromSpec, servedByKernel, reconcile, toMarkdown } from './route-reconcile.mjs';

const spec = "expect(MAP.kernelOwnerRules.map((r) => r.pattern)).toEqual(['admin/internal/help', 'status', 'admin/support']);";
const rt = (method, route, cls, controller = 'C', module = 'm') => ({ kind: 'admin-api-route', method, route, class: cls, controller, module });

test('path normalisation collapses parameter styles and the api prefix', () => {
  assert.equal(normPath('/api/v1/admin/x/{id}/y/:other'), 'admin/x/:p/y/:p');
  assert.equal(routeKey('get', 'admin/a/'), 'GET admin/a');
});
test('kernel patterns come from the spec text and fail closed when the list is absent', () => {
  assert.deepEqual(kernelPatternsFromSpec(spec), ['admin/internal/help', 'admin/support', 'status']);
  assert.throws(() => kernelPatternsFromSpec('nothing here'), /refusing to guess/);
  const L = 'expect(MAP.kernelOwnerRules.map((r) => r.pattern)).toEqual(';
  assert.throws(() => kernelPatternsFromSpec(`${L}[]);`), /empty/);
  assert.throws(() => kernelPatternsFromSpec(`${L}['a', "b"]);`), /differently quoted/);
  assert.throws(() => kernelPatternsFromSpec(`${L}['a', ...EXTRA]);`), /non-literal/);
  assert.throws(() => kernelPatternsFromSpec(`// ${L}['old']);\n${L}['a']);`), /exactly one/);
  assert.throws(() => kernelPatternsFromSpec(`${L}['a'`), /not closed/);
});
test('prefix match is segment-wise: statusboard is not served by the status pattern', () => {
  assert.ok(servedByKernel('status/components', ['status']));
  assert.ok(servedByKernel('status', ['status']));
  assert.ok(!servedByKernel('statusboard', ['status']));
});
test('reconcile finds A0-only, MP-only, class counts and the ADMIN_OWNED kernel conflict', () => {
  const inventory = { components: [rt('GET', 'admin/internal/help/search', 'ADMIN_OWNED', 'HelpController', 'help'), rt('GET', 'admin/a/{id}', 'MARKETPLACE_OWNED'), rt('GET', 'admin/only-a0', 'PLATFORM_OWNED'), rt('GET', 'admin/u', 'UNCLASSIFIED'), { kind: 'prisma-model', class: 'ADMIN_OWNED' }] };
  const mpRoutes = { operations: [{ method: 'GET', route: 'admin/a/:id' }, { method: 'GET', route: 'admin/only-mp' }] };
  const r = reconcile({ inventory, mpRoutes, patterns: kernelPatternsFromSpec(spec) });
  assert.deepEqual(r.counts, { a0Routes: 4, mpOperations: 2, a0Only: 3, mpOnly: 1, kernelConflicts: 1, unclassified: 1 });
  assert.deepEqual(r.mpOnly, ['GET admin/only-mp']);
  assert.equal(r.a0OnlyByClass.PLATFORM_OWNED, 1);
  assert.deepEqual(r.conflicts.map((c) => c.key), ['GET admin/internal/help/search']);
  const md = toMarkdown(r, { a0Marketplace: 'a', a0Platform: 'b', mpRef: 'c' });
  assert.ok(md.includes('must be empty after A0G-03') && md.includes(HELP_DECISION));
  assert.ok(/A0G-03/.test(HELP_DECISION) && /PLATFORM_OWNED/.test(HELP_DECISION) && /0950Z/.test(HELP_DECISION));
  assert.ok(!/decision pending|PROPOSAL, not a decision/.test(md));
});
test('a class other than ADMIN_OWNED on a kernel route is not a conflict', () => {
  const r = reconcile({ inventory: { components: [rt('GET', 'admin/support/x', 'PLATFORM_OWNED')] }, mpRoutes: { operations: [] }, patterns: ['admin/support'] });
  assert.equal(r.counts.kernelConflicts, 0);
});
