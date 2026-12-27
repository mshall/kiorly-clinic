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
  assert.ok(jit.sharedLibraryReaders.some((r) => r.includes('jwt-auth.guard.ts:93')));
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
