// Q-603 (A0G-03): route-classification disposition checks against the committed A0 inventory and scope rules.
// Offline: reads only committed files and rules data. Run: node --test scripts/admin-separation/q603-help-routes.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { ROUTE_INCLUSION_SCOPE } from './inventory-ops.rules.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..');
const inv = JSON.parse(readFileSync(path.join(root, '_docs/admin-separation/ADMIN_OWNERSHIP_INVENTORY_2026-12-27.json'), 'utf8'));
const dispDoc = readFileSync(path.join(root, '_docs/admin-separation/ADMIN_A0_ROUTE_DISPOSITION_2026-12-29.md'), 'utf8');
const routes = inv.components.filter((c) => c.kind === 'admin-api-route');

const EXPECTED_HELP_ROUTES = [
  'GET admin/internal/help/articles/:id',
  'GET admin/internal/help/articles/:id/media/:file',
  'GET admin/internal/help/catalogue',
  'GET admin/internal/help/context',
  'GET admin/internal/help/export',
  'GET admin/internal/help/governance',
  'GET admin/internal/help/search',
  'POST admin/internal/help/feedback',
  'POST admin/internal/help/governance/articles/:id/archive',
  'POST admin/internal/help/governance/articles/:id/restore',
];

test('Q-603: 0 admin/internal/help* routes are ADMIN_OWNED and all 10 carry the disposition PLATFORM_OWNED class', () => {
  const help = routes.filter((r) => /^admin\/internal\/help(\/|$)/.test(r.route));
  assert.equal(help.filter((r) => r.class === 'ADMIN_OWNED').length, 0);
  assert.equal(help.length, 10);
  assert.deepEqual(help.map((r) => `${r.method} ${r.route}`).sort(), [...EXPECTED_HELP_ROUTES].sort());
  for (const r of help) {
    assert.equal(r.class, 'PLATFORM_OWNED', r.route);
    assert.equal(r.ruleId, 'ROUTE_ADMIN_INTERNAL_HELP_KERNEL', r.route);
  }
  for (const line of EXPECTED_HELP_ROUTES.map((k) => k.replace(/:[A-Za-z_]\w*/g, ':p'))) {
    assert.ok(dispDoc.includes(`\`${line}\` | HelpController | kernel-owner | PLATFORM_OWNED`), `disposition doc row for ${line}`);
  }
});

test('Q-603: explicit route-inclusion scope rule is structured data in rules and mirrored in generated routeScope', () => {
  assert.ok(ROUTE_INCLUSION_SCOPE.notAdminSurfaceRoutePrefixRe instanceof RegExp, 'rules export notAdminSurfaceRoutePrefixRe');
  assert.equal(ROUTE_INCLUSION_SCOPE.notAdminSurfaceRoutePrefixRe.test('me/preferences/dashboards/home'), true);
  assert.equal(ROUTE_INCLUSION_SCOPE.notAdminSurfaceRoutePrefixRe.test('admin/runtime/status'), false);
  assert.equal(ROUTE_INCLUSION_SCOPE.notAdminSurfaceRoutePrefixRe.test('ops/providers'), false);
  assert.equal(ROUTE_INCLUSION_SCOPE.includeCommittedAdminRouteInventory, true);
  assert.equal(ROUTE_INCLUSION_SCOPE.includeSourceScanAdminControllers, true);
  assert.equal(ROUTE_INCLUSION_SCOPE.kernelOwnerClass, 'PLATFORM_OWNED');

  const rs = inv.routeScope;
  assert.ok(rs, 'routeScope block');
  assert.equal(rs.ruleId, ROUTE_INCLUSION_SCOPE.id);
  assert.equal(rs.notAdminSurfaceRoutePrefixRe, String(ROUTE_INCLUSION_SCOPE.notAdminSurfaceRoutePrefixRe));
  assert.equal(rs.includeCommittedAdminRouteInventory, true);
  assert.equal(rs.includeSourceScanAdminControllers, true);

  for (const r of routes) {
    const expectedSurface = ROUTE_INCLUSION_SCOPE.notAdminSurfaceRoutePrefixRe.test(r.route) ? 'NOT_ADMIN_SURFACE' : 'ADMIN_SURFACE';
    assert.equal(r.surface, expectedSurface, r.route);
  }
  assert.equal(rs.surfaces.adminSurfaceOperations + rs.surfaces.notAdminSurfaceOperations, rs.included.total);
  assert.equal(rs.included.total, routes.length);
  assert.equal(rs.surfaces.notAdminSurfaceOperations, 2);
  assert.equal(rs.surfaces.adminSurfaceOperations, 1103);

  const k = rs.kernelOwnerRules;
  assert.equal(k.kernelOwnerClass, 'PLATFORM_OWNED');
  assert.equal(k.inA0RouteRowsNotKernelClass.length, 0);
  assert.equal(k.adminKernelRoutesMissingFromA0RouteRows.length, 0);
  assert.equal(routes.filter((r) => r.class === 'ADMIN_OWNED' && k.patterns.some((p) => r.route === p || r.route.startsWith(`${p}/`))).length, 0);
});

test('Q-603: non-help neighbouring admin routes keep their classification (no over-broad help/scope change)', () => {
  const byRoute = (route) => routes.filter((r) => r.route === route);
  for (const p of ['admin/runtime/status', 'admin/runtime/dependencies']) {
    const rs = byRoute(p);
    assert.equal(rs.length, 1, p);
    assert.equal(rs[0].class, 'ADMIN_OWNED');
    assert.equal(rs[0].ruleId, 'CONTROLLER_FILE:DIR_ADMIN_RUNTIME');
  }
  const supportStatus = routes.filter((r) => /^(admin\/support|admin\/status)(\/|$)/.test(r.route));
  assert.ok(supportStatus.length > 0);
  assert.ok(supportStatus.every((r) => r.class === 'PLATFORM_OWNED'));
  const me = routes.filter((r) => r.route.startsWith('me/'));
  assert.equal(me.length, 2);
  assert.ok(me.every((r) => r.class === 'PASSPORT_OWNED' && r.surface === 'NOT_ADMIN_SURFACE'));
  const opsAdmin = routes.filter((r) => r.route.startsWith('ops/'));
  assert.ok(opsAdmin.length > 0);
  assert.ok(opsAdmin.every((r) => r.class !== 'ADMIN_OWNED'));
});
