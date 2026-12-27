// Assertions over the committed inventory JSON and summary: one block per defect found in the independent review of PR 788
// (B1 to B5, N1) plus consistency between the numbers in the summary and the JSON. Offline; run: node --test scripts/admin-separation/inventory-ops.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../_docs/admin-separation');
const inv = JSON.parse(readFileSync(path.join(dir, 'ADMIN_OWNERSHIP_INVENTORY_2026-12-27.json'), 'utf8'));
const md = readFileSync(path.join(dir, 'ADMIN_OWNERSHIP_INVENTORY_2026-12-27.md'), 'utf8');
const C = inv.components;
const kind = (k) => C.filter((c) => c.kind === k);
const routes = kind('admin-api-route');
const models = new Map(kind('prisma-model').map((m) => [m.name, m]));
const fmt = (n) => n.toLocaleString('en-US');

test('strict: nothing unclassified, every component has a known class and a one-line justification', () => {
  assert.equal(inv.unclassified.length, 0);
  for (const c of C) { assert.ok(c.class in inv.classes, c.id); assert.ok(c.justification && !c.justification.includes('\n'), c.id); }
});

test('B1: shared-library files are not counted as Admin readers (jwt-auth.guard reads the JIT grant table on every request)', () => {
  const guard = C.find((c) => c.path === 'src/auth/jwt-auth.guard.ts' && c.kind.startsWith('backend-'));
  assert.equal(guard?.class, 'SHARED_LIBRARY');
  const jit = models.get('ControlCenterJitGrant');
  assert.ok(jit.readersOutsideAdmin >= 1, 'JIT grant must have a reader outside Admin');
  assert.ok(jit.sharedLibraryReaders.some((r) => r.includes('jwt-auth.guard.ts:96')));
  assert.ok(models.get('InternalStaffMember').readerModulesOutsideAdmin.includes('platform:control-plane'));
  assert.ok(models.get('CmsContentDocument').readerModulesOutsideAdmin.includes('platform:content-i18n'));
});

test('B2: ServiceHandles injections are foreign couplings and the 29 commercial routes are a facade, not Admin-owned', () => {
  const cm = inv.couplings.find((c) => c.path.endsWith('control-center-commercial-management.service.ts'));
  assert.ok(cm, 'commercial-management service missing from ranked couplings');
  for (const h of ['sitePlans', 'planPriceProposals', 'productPlans', 'offers', 'planInputs', 'commercial']) assert.ok(cm.foreignInjected.some((x) => x.startsWith(`SVC.${h}(`)), h);
  const rs = routes.filter((r) => /CommercialManagement/.test(r.controller));
  assert.equal(rs.length, 29);
  assert.ok(rs.every((r) => r.class === 'TEMPORARY_COMPATIBILITY'));
  assert.ok(inv.couplings.find((c) => c.path.endsWith('enterprise-appliers.service.ts')).foreignInjected.some((x) => x.startsWith('SVC.partnerOnboarding(')));
});

test('B3: patient routes me/preferences/dashboards are not admin-surface and not Admin-owned', () => {
  const me = routes.filter((r) => r.route.startsWith('me/'));
  assert.equal(me.length, 2);
  for (const r of me) { assert.equal(r.surface, 'NOT_ADMIN_SURFACE'); assert.notEqual(r.class, 'ADMIN_OWNED'); }
  assert.equal(inv.counts.adminOwnedAdminSurfaceRoutes, routes.filter((r) => r.class === 'ADMIN_OWNED' && r.surface === 'ADMIN_SURFACE').length);
  assert.equal(inv.counts.adminSurfaceOperations + inv.counts.notAdminSurfaceOperations, routes.length);
});

test('B4: OpsController has 21 routes over 4 owners; the 25 other temporary routes are IdpProviderOpsController; no other temporary routes besides the 29 commercial', () => {
  const ops = routes.filter((r) => r.controller === 'OpsController');
  assert.equal(ops.length, 21);
  assert.equal(new Set(ops.map((r) => r.class)).size, 4);
  assert.equal(routes.filter((r) => r.controller === 'IdpProviderOpsController' && r.class === 'TEMPORARY_COMPATIBILITY').length, 25);
  assert.equal(routes.filter((r) => r.class === 'TEMPORARY_COMPATIBILITY').length, 25 + 29);
  assert.ok(!/serves 25 routes of 5 owners|25 facade routes of `OpsController`/.test(md));
});

test('B5: MarketplaceCommissionAccrual is Pay-owned like its controller; Pay models are 8 payLedger plus CommissionClaim and the accrual', () => {
  const acc = models.get('MarketplaceCommissionAccrual');
  assert.equal(acc.class, 'PAY_OWNED');
  assert.deepEqual(acc.writerModulesOutsideAdmin, ['platform:commissions']);
  assert.ok(routes.filter((r) => /MarketplaceCommission/.test(r.controller)).every((r) => r.class === 'PAY_OWNED'));
  const pay = [...models.values()].filter((m) => m.class === 'PAY_OWNED').map((m) => m.name).sort();
  assert.equal(pay.length, 10);
  assert.ok(pay.includes('CommissionClaim') && pay.includes('MarketplaceCommissionAccrual'));
});

test('N1/N2/N3: tables without any decision flag (1 after the A0G-04 owner table adoption), Help is Admin, corrected writer names, SafetyAlert writer UNVERIFIED', () => {
  assert.equal(inv.counts.models.adminOwnedWithoutAnyDecisionFlag, 1);
  assert.ok(md.includes('1 ADMIN_OWNED model with no decision flag'));
  assert.deepEqual(models.get('ControlCenterSupportTicket').writerModulesOutsideAdmin, []);
  assert.match(models.get('IdentityCredential').justification, /relationships\/credentials/);
  assert.match(models.get('IdentityDispute').justification, /organization-registry\/identity-governance/);
  assert.match(models.get('IdentityDuplicateCandidate').justification, /organization-registry\/identity-governance/);
  assert.equal(models.get('SafetyAlert').label, 'UNVERIFIED');
});

test('coordinator decisions: 13 models decided, classes A or B, JIT not in batch 1, commission models never move', () => {
  const dec = [...models.values()].filter((m) => m.coordinatorDecision);
  assert.equal(dec.length, 13);
  assert.equal(inv.counts.models.pendingOwnerDecision, 0);
  assert.match(models.get('ControlCenterJitGrant').coordinatorDecision.move, /not in batch 1/);
  for (const n of ['CommissionClaim', 'MarketplaceCommissionAccrual']) { assert.equal(models.get(n).coordinatorDecision.decisionClass, 'B'); assert.match(models.get(n).coordinatorDecision.move, /never/); }
  assert.ok(dec.every((m) => ['A', 'B'].includes(m.coordinatorDecision.decisionClass)));
});

test('summary numbers match the JSON', () => {
  const byClass = inv.counts.byClass; const total = C.length;
  assert.ok(md.includes(`${fmt(total)} components`));
  for (const [k, v] of Object.entries(byClass)) assert.ok(md.includes(fmt(v)), `${k} ${v}`);
  const adminRoutes = inv.counts.adminOwnedAdminSurfaceRoutes;
  assert.ok(md.includes(`${adminRoutes} of ${fmt(inv.counts.adminSurfaceOperations)}`), 'headline route share');
  assert.ok(md.includes(`${fmt(routes.length)}`));
});

// ---- A0 recount (follow-up to PR 788): zone-read edge kind, help mount, role recount. Counts are never hand-copied: every number is checked against the JSON the script wrote.
const scriptText = readFileSync(fileURLToPath(new URL('./inventory-ops.mjs', import.meta.url)), 'utf8');
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);

test('Z1: zone-read edge kind counts ZoneReads.of calls; the owner map is read from the Platform source, never hand-copied', () => {
  const z = inv.zoneReads;
  assert.ok(z, 'zoneReads block');
  assert.match(z.ownerMapSource, /owner-port-catalogue\.ts$/);
  assert.ok(z.calls > 0 && z.models > 0 && z.files > 0);
  assert.equal(sum(z.byModel), z.calls);
  assert.equal(Object.keys(z.byModel).length, z.models);
  assert.equal(sum(z.byOwnerZone), z.calls);
  assert.equal(z.byFile.length, z.files);
  assert.equal(sum(Object.fromEntries(z.byFile.map((f) => [f.path, f.calls]))), z.calls);
  for (const m of Object.keys(z.byModel)) assert.ok(['PROVIDER', 'MARKETPLACE', 'PLATFORM'].includes(z.ownerOf[m]), m);
  // the graph carries the same total on edges of kind zone-read, from Admin to the owner class
  const edges = inv.ownerGraph.edges.filter((e) => e.kind === 'zone-read');
  assert.ok(edges.length > 0 && edges.every((e) => e.from === 'ADMIN_OWNED'));
  assert.equal(edges.reduce((a, e) => a + e.count, 0), z.calls);
  // denominator: Admin + every other non-spec caller equals the directly recomputed clean total over all non-spec Platform files (a pre-filter can no longer drop non-admin callers)
  assert.equal(z.cleanTotalPlatform, z.calls + z.outsideAdminOwned.calls);
  assert.equal(sum(Object.fromEntries(z.outsideAdminOwned.files.map((f) => [f.path, f.calls]))), z.outsideAdminOwned.calls);
  assert.ok(z.outsideAdminOwned.files.every((f) => f.calls > 0 && f.path.startsWith('platform:')), 'only Platform callers');
  assert.ok(!z.outsideAdminOwned.files.some((f) => f.path.endsWith('common/ports/owner-reads.port.ts')), 'the commented-out call is not counted');
  // Marketplace side is disclosed apart and never folded into the Admin or Platform totals
  assert.ok(z.marketplaceSide.calls > 0 && z.marketplaceSide.files.length > 0 && z.marketplaceSide.files.every((f) => f.path.startsWith('marketplace:') && f.calls > 0));
  assert.equal(sum(Object.fromEntries(z.marketplaceSide.files.map((f) => [f.path, f.calls]))), z.marketplaceSide.calls);
  assert.equal(z.cleanTotalPlatform, z.calls + z.outsideAdminOwned.calls, 'marketplaceSide must not change the Platform denominator');
  // the script must not carry its own copy of the map or of the seam count
  assert.ok(/owner-port-catalogue\.ts/.test(scriptText) && !/ZONE_READ_OWNER\s*=\s*\{\s*[A-Za-z]/.test(scriptText) && !/\b138\b/.test(scriptText));
});

test('H1: the HelpModule mount is an inbound Marketplace-to-Admin edge (the scan used to see only ops and enterprise-ops)', () => {
  const items = inv.inboundToAdmin.items;
  assert.equal(inv.inboundToAdmin.count, items.length);
  const mounts = items.filter((i) => i.from.startsWith('marketplace:apps/api/src/app.module.ts:'));
  assert.deepEqual(mounts.map((i) => i.target.split('/')[0]).sort(), ['enterprise-ops', 'help', 'ops', 'ops']);
  assert.ok(items.some((i) => i.target.startsWith('help/') && i.names.includes('HelpModule')));
  assert.equal(inv.inboundToAdmin.byAdminModule.help, items.filter((i) => i.target.startsWith('help/')).length);
  assert.equal(sum(inv.inboundToAdmin.byAdminModule), inv.inboundToAdmin.count);
});

test('R1: the console-role recount compares the Platform role table, the SPA role list, the SPA product scope and the literal route roles', () => {
  const r = inv.rolesRecount;
  assert.ok(r, 'rolesRecount block');
  assert.equal(r.spaConsoleRoles.length, 27);
  assert.equal(r.committedConsoleRolesInSpa, 27);
  assert.equal(r.platformInternalRoles.length, r.counts.platformInternalRoles);
  const set = (a) => new Set(a);
  const diff = (a, b) => [...set(a)].filter((x) => !set(b).has(x)).sort();
  assert.deepEqual(r.drift.inSpaNotInPlatform, diff(r.spaConsoleRoles, r.platformInternalRoles));
  assert.deepEqual(r.drift.inPlatformNotInSpa, diff(r.platformInternalRoles, r.spaConsoleRoles));
  assert.deepEqual(r.drift.inSpaNotInProductScope, diff(r.spaConsoleRoles, r.spaProductScopeRoles));
  assert.deepEqual(r.drift.inProductScopeNotInSpa, diff(r.spaProductScopeRoles, r.spaConsoleRoles));
  assert.deepEqual(r.drift.routeLiteralNotInSpa, diff(r.routeLiteralRoles, r.spaConsoleRoles));
  assert.equal(r.drift.vsCommittedInventory.spaConsoleRolesAdded.length + r.drift.vsCommittedInventory.spaConsoleRolesRemoved.length, 0);
});

test('A0G-05: ControlCenterJitGrant is an owner-port model (kernel owner PLATFORM, S1 port, not an Admin table) with N7 and G1 cross-links', () => {
  const jit = models.get('ControlCenterJitGrant');
  assert.equal(jit.class, 'OWNER_PORT');
  assert.notEqual(jit.class, 'ADMIN_OWNED');
  assert.ok(inv.classes.OWNER_PORT, 'OWNER_PORT is a declared class');
  assert.equal(jit.database, 'PLATFORM');
  assert.equal(jit.declaredOwner, 'PLATFORM');
  assert.deepEqual(jit.ownerPort, { canonicalOwner: 'PLATFORM', canonicalDb: 'PLATFORM', accessShape: 'S1', port: 'jit-grant-owner', decision: 'N7', portPlan: '_docs/separation/AH_C2_PHASE_B_PORT_PLAN_2026-12-27.md', design: '_docs/separation/AH_C2_G1_JIT_GRANT_PORT_DESIGN_2026-12-27.md' });
  assert.equal(jit.coordinatorDecision.owner, 'OWNER_PORT');
  for (const text of [jit.justification, jit.coordinatorDecision.text]) {
    assert.match(text, /AH_C2_G1_JIT_GRANT_PORT_DESIGN_2026-12-27\.md/);
    assert.match(text, /AH_C2_PHASE_B_PORT_PLAN_2026-12-27\.md/);
    assert.match(text, /N7/);
    assert.match(text, /S1/);
  }
  assert.equal(jit.coordinatorDecision.decisionClass, 'A');
  assert.equal([...models.values()].filter((m) => m.class === 'OWNER_PORT').length, 1);
  assert.match(md, /AH_C2_G1_JIT_GRANT_PORT_DESIGN_2026-12-27\.md/);
  assert.match(md, /AH_C2_PHASE_B_PORT_PLAN_2026-12-27\.md/);
  assert.match(md, /OWNER_PORT/);
});

test('A0G-03: the 10 admin/internal/help* routes are kernel-owner PLATFORM_OWNED; explicit route scope sums hold and excluded non-admin kernel routes are counted', () => {
  const help = routes.filter((r) => /^admin\/internal\/help(\/|$)/.test(r.route));
  assert.equal(help.length, 10);
  assert.ok(help.every((r) => r.class === 'PLATFORM_OWNED'), 'help routes are PLATFORM_OWNED');
  assert.ok(help.every((r) => r.class !== 'ADMIN_OWNED'));
  assert.ok(help.every((r) => r.ruleId === 'ROUTE_ADMIN_INTERNAL_HELP_KERNEL'));
  const rs = inv.routeScope;
  assert.ok(rs, 'routeScope block');
  assert.equal(rs.ruleId, 'A0_ROUTE_INCLUSION_SCOPE_V1');
  assert.equal(rs.surfaces.adminSurfaceOperations, inv.counts.adminSurfaceOperations);
  assert.equal(rs.surfaces.notAdminSurfaceOperations, inv.counts.notAdminSurfaceOperations);
  assert.equal(rs.surfaces.sum, inv.counts.adminOperations);
  assert.equal(rs.surfaces.sum, routes.length);
  assert.equal(rs.surfaces.equalsRouteRows, true);
  assert.equal(rs.included.committedAdminRouteInventory + rs.included.sourceScanAdminControllers, rs.included.total);
  assert.equal(rs.included.total, routes.length);
  const k = rs.kernelOwnerRules;
  assert.equal(k.inA0RouteRows + k.excludedNonAdminSurface.count, k.platformControllerRoutesMatched);
  assert.deepEqual(k.adminKernelRoutesMissingFromA0RouteRows, []);
  assert.deepEqual(k.inA0RouteRowsNotKernelClass, []);
  assert.equal(k.excludedNonAdminSurface.count, 9);
  assert.deepEqual(k.excludedNonAdminSurface.byPattern, { 'reference/v1': 2, status: 2, 'support/guest-tickets': 2, 'support/policy': 1, 'webhooks/inbox': 2 });
  assert.ok(k.excludedNonAdminSurface.routes.some((x) => x.startsWith('GET support/policy ')));
  assert.ok(k.excludedNonAdminSurface.routes.some((x) => x.startsWith('GET reference/v1/catalogues ')));
  assert.equal(routes.filter((r) => r.class === 'ADMIN_OWNED' && k.patterns.some((p) => r.route === p || r.route.startsWith(p + '/'))).length, 0);
  assert.equal(inv.counts.adminOwnedAdminSurfaceRoutes, 163);
  assert.match(md, /A0_ROUTE_INCLUSION_SCOPE_V1/);
  assert.match(md, /Refresh A0G-03/);
});

test('A0G-04 owner table adopted: declaredOwner set for 32 ADMIN + SPLIT DashboardLayout + PLATFORM JIT; provisional AccessReviewCampaign stays null', () => {
  const jit = models.get('ControlCenterJitGrant');
  assert.equal(jit.declaredOwner, 'PLATFORM');
  assert.equal(jit.decisionType, 'DECIDED');
  assert.equal(models.get('DashboardLayout').declaredOwner, 'SPLIT');
  assert.equal(models.get('ControlCenterAccessReviewCampaign').declaredOwner, null);
  assert.equal(models.get('ControlCenterAccessReviewCampaign').decisionType, null);
  const adminOwned = [...models.values()].filter((m) => m.class === 'ADMIN_OWNED');
  assert.equal(adminOwned.filter((m) => m.declaredOwner === 'ADMIN').length, 32);
  assert.equal(adminOwned.filter((m) => m.declaredOwner === 'SPLIT').length, 1);
  assert.equal(adminOwned.filter((m) => m.declaredOwner === null).length, 1);
  assert.equal(inv.counts.models.adminOwnedWithoutAnyDecisionFlag, 1);
  assert.equal(inv.counts.models.decidedByCoordinator, 36);
  for (const name of ['ControlCenterComplianceItem', 'CmsPublishRun', 'InternalAccessReview', 'CustomerSuccessTask']) {
    const m = models.get(name);
    assert.equal(m.declaredOwner, 'ADMIN', name);
    assert.equal(m.decisionType, 'DECIDED', name);
    assert.match(m.decider, /A0G-04 owner decision table/, name);
  }
  assert.equal(models.get('ControlCenterSupportTicket').declaredOwner, 'ADMIN');
});
