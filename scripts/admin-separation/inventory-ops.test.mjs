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

test('N1/N2/N3: tables without any decision flag, Help is Admin, corrected writer names, SafetyAlert writer UNVERIFIED', () => {
  assert.equal(inv.counts.models.adminOwnedWithoutAnyDecisionFlag, 24);
  assert.ok(md.includes('24 ADMIN_OWNED tables'));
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
