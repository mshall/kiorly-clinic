import test from 'node:test';
import assert from 'node:assert/strict';
import { ACCESS_ACTIONS, ACCESS_TABLE, ACTORS, CHANNELS, LAUNCH_STATES, LAUNCH_TABLE, decideAccess, decideChannel, feeTableRows, grantActive, grantFacts } from '../lib/truth-tables.mjs';
import { loadEngine } from '../lib/engine.mjs';

test('access table is total: every actor x action has a cell', () => {
  for (const a of ACTORS) for (const x of ACCESS_ACTIONS) assert.ok(x in ACCESS_TABLE[a], `${a}/${x}`);
  assert.equal(Object.keys(ACCESS_TABLE).length, ACTORS.length);
});

test('payer never views clinical content and viewer never pays', () => {
  const all = ['released', 'authenticated', 'delegation:PAY', 'delegation:VIEW_RECORDS', 'same_tenant', 'same_branch', 'grant_active', 'grant:REPORT', 'grant:DEMOGRAPHICS', 'named_grantee', 'treating_relationship'];
  assert.equal(decideAccess('DELEGATE_PAY', 'VIEW_RELEASED_REPORT', all).allow, false);
  assert.equal(decideAccess('DELEGATE_PAY', 'VIEW_DEMOGRAPHICS', all).allow, false);
  assert.equal(decideAccess('DELEGATE_VIEW', 'PAY_INVOICE', all).allow, false);
  assert.equal(decideAccess('DELEGATE_PAY', 'PAY_INVOICE', ['delegation:PAY']).allow, true);
});

test('importer creates local records only: never activates, links or views', () => {
  const all = ['same_tenant', 'import_permission', 'own_consent', 'affirmative_confirmation', 'released', 'authenticated'];
  assert.equal(decideAccess('IMPORTER', 'IMPORT_LOCAL_RECORD', ['same_tenant', 'import_permission']).allow, true);
  assert.equal(decideAccess('IMPORTER', 'IMPORT_LOCAL_RECORD', ['same_tenant']).allow, false);
  for (const a of ['ACTIVATE_ACCOUNT', 'LINK_PERSON', 'VIEW_RELEASED_REPORT', 'VIEW_DEMOGRAPHICS']) assert.equal(decideAccess('IMPORTER', a, all).allow, false, a);
});

test('reception never views the report, whatever facts are present (including someone else grant)', () => {
  const everything = ['released', 'authenticated', 'same_tenant', 'same_branch', 'grant_active', 'grant:REPORT', 'named_grantee', 'treating_relationship', 'delegation:VIEW_RECORDS'];
  assert.equal(decideAccess('RECEPTION', 'VIEW_RELEASED_REPORT', everything).allow, false);
  assert.equal(decideAccess('RECEPTION', 'VIEW_DEMOGRAPHICS', ['same_tenant', 'same_branch']).allow, true);
  assert.equal(decideAccess('RECEPTION', 'VIEW_DEMOGRAPHICS', ['same_tenant']).allow, false, 'wrong branch');
});

test('platform operator has no health access at all', () => {
  const everything = ['released', 'authenticated', 'same_tenant', 'same_branch', 'grant_active', 'grant:REPORT', 'grant:DEMOGRAPHICS', 'named_grantee', 'import_permission'];
  for (const x of ACCESS_ACTIONS) assert.equal(decideAccess('PLATFORM_OPERATOR', x, everything).allow, false, x);
});

test('partial approval: demographics approved, report not; temporary grant; revoke removes everywhere', () => {
  const now = '2026-12-17T10:00:00Z';
  const grants = [{ grantee: 'clinicB', scopes: ['DEMOGRAPHICS'], startsAt: '2026-12-17T09:00:00Z', expiresAt: '2026-12-18T09:00:00Z' }];
  let f = grantFacts(grants, 'clinicB', now);
  assert.equal(decideAccess('SECOND_CLINIC_STAFF', 'VIEW_DEMOGRAPHICS', f).allow, true);
  assert.equal(decideAccess('SECOND_CLINIC_STAFF', 'VIEW_RELEASED_REPORT', f).allow, false, 'report not approved');
  grants.push({ grantee: 'drB', scopes: ['REPORT'], startsAt: now, expiresAt: '2026-12-17T12:00:00Z' });
  f = grantFacts(grants, 'drB', now);
  assert.equal(decideAccess('GRANTED_CLINICIAN', 'VIEW_RELEASED_REPORT', f).allow, true);
  assert.equal(decideAccess('GRANTED_CLINICIAN', 'VIEW_RELEASED_REPORT', grantFacts(grants, 'drB', '2026-12-17T12:00:00Z')).allow, false, 'expired exactly at expiry');
  grants[1].revokedAt = '2026-12-17T10:30:00Z';
  assert.equal(grantActive(grants[1], '2026-12-17T10:29:59Z'), true);
  assert.equal(decideAccess('GRANTED_CLINICIAN', 'VIEW_RELEASED_REPORT', grantFacts(grants, 'drB', '2026-12-17T10:30:00Z')).allow, false, 'revoked');
  assert.equal(decideAccess('GRANTED_CLINICIAN', 'VIEW_RELEASED_REPORT', grantFacts(grants, 'drOther', now)).allow, false, 'wrong person');
});

test('launch table is total and direct care never depends on discovery state', () => {
  for (const s of LAUNCH_STATES) for (const c of CHANNELS) assert.ok(c in LAUNCH_TABLE[s], `${s}/${c}`);
  for (const s of LAUNCH_STATES) for (const c of ['DIRECT_CLINIC', 'PATIENT_APP_DIRECT', 'EXISTING_BOOKING_SUPPORT', 'OFF_PLATFORM_FULFILMENT']) assert.equal(decideChannel(s, c).allow, true, `${s}/${c}`);
});

test('discovery new booking needs state, district, slot truth and opt-in; paused/rolled back/off deny', () => {
  const ok = ['in_cohort_district', 'in_enabled_district', 'slot_truth_verified', 'patient_opted_in'];
  for (const s of ['DISCOVERY_OFF', 'MARKET_UNVERIFIED', 'PAUSED', 'ROLLED_BACK']) assert.equal(decideChannel(s, 'DISCOVERY_NEW_BOOKING', ok).allow, false, s);
  assert.equal(decideChannel('MICRO_MARKET', 'DISCOVERY_NEW_BOOKING', ok).allow, true);
  assert.equal(decideChannel('MICRO_MARKET', 'DISCOVERY_NEW_BOOKING', ['slot_truth_verified', 'patient_opted_in']).allow, false, 'outside district');
  assert.equal(decideChannel('DISTRICT_ENABLED', 'DISCOVERY_NEW_BOOKING', ['in_enabled_district', 'patient_opted_in']).allow, false, 'no slot truth');
  assert.equal(decideChannel('DISTRICT_ENABLED', 'DISCOVERY_NEW_BOOKING', ['in_enabled_district', 'slot_truth_verified']).allow, false, 'not opted in');
});

test('fee table has 16 rows and direct is never a commission', () => {
  const rows = feeTableRows();
  assert.equal(rows.length, 16);
  assert.ok(rows.filter((r) => r.source === 'KIORLY_DIRECT').every((r) => r.expected !== 'COMMISSION'));
  assert.equal(rows.filter((r) => r.expected === 'COMMISSION').length, 1);
});

test('delegate rows agree with the real engine canActFor', async () => {
  const { mod } = await loadEngine();
  const now = '2026-12-17T10:00:00Z';
  const rel = (scopes, extra = {}) => ({ type: 'LEGAL_GUARDIAN', patientId: 'p1', relatedPersonId: 'g1', grants: scopes.map((s) => ({ scope: s })), ...extra });
  const view = rel(['VIEW_RECORDS']);
  const pay = rel(['PAY']);
  assert.equal(mod.canActFor(view, 'VIEW_RECORDS', now).allowed, decideAccess('DELEGATE_VIEW', 'VIEW_DEMOGRAPHICS', ['delegation:VIEW_RECORDS']).allow);
  assert.equal(mod.canActFor(view, 'PAY', now).allowed, false);
  assert.equal(mod.canActFor(pay, 'VIEW_RECORDS', now).allowed, decideAccess('DELEGATE_PAY', 'VIEW_DEMOGRAPHICS', []).allow);
  assert.equal(mod.canActFor(pay, 'PAY', now).allowed, decideAccess('DELEGATE_PAY', 'PAY_INVOICE', ['delegation:PAY']).allow);
  assert.equal(mod.canActFor(rel(['VIEW_RECORDS'], { revokedAt: '2026-12-17T09:00:00Z' }), 'VIEW_RECORDS', now).allowed, false);
});
