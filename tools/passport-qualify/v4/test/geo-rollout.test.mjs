import test from 'node:test';
import assert from 'node:assert/strict';
import { makeConfig } from '../../v3/lib/config.mjs';
import { LADDER, STATE_MAP, DIMENSIONS, eligibleCopy, configFor, decide, travel, rollback, NATIVE_LIMITS } from '../geo-rollout.mjs';

const eg = (s, o) => configFor('EG', s, o);
test('ladder order and hosting plan labels: EG Huawei Cairo, UAE AWS, Saudi undecided; only EG visible', () => {
  assert.deepEqual([...new Set(LADDER.map((m) => m.group))], ['EG', 'GULF', 'MENA', 'EU', 'US']);
  assert.match(LADDER.find((m) => m.country === 'EG').hosting, /Huawei Cloud Cairo/);
  assert.match(LADDER.find((m) => m.country === 'AE').hosting, /AWS UAE/);
  assert.match(LADDER.find((m) => m.country === 'SA').hosting, /UNDECIDED/);
  assert.deepEqual(LADDER.filter((m) => m.state !== 'hidden').map((m) => m.country), ['EG']);
  assert.equal(DIMENSIONS.length, 7);
});
test('every state maps to eligible copy and evidence; rollback has no own visibility', () => {
  for (const [k, v] of Object.entries(STATE_MAP)) { assert.ok(v.copy && v.evidence.length, k); }
  assert.equal(STATE_MAP.rollback.visibility, null);
});
test('M04: stage B copy rejected where services are not active; stage A rejects overclaim', () => {
  assert.equal(eligibleCopy('active', { advertised: ['doctors', 'lab'], active: ['doctors'] }).ok, false);
  assert.equal(eligibleCopy('active', { advertised: [], active: ['doctors'] }).ok, false);
  assert.equal(eligibleCopy('active', { advertised: ['doctors'], active: ['doctors'] }).ok, true);
  assert.equal(eligibleCopy('teaser', { advertised: ['lab'], active: [] }).ok, false);
  assert.equal(eligibleCopy('teaser').ok, true);
});
test('M04 rehearsal: teaser -> waitlist -> limited -> active -> paused -> restored, commerce only where real', () => {
  const sub = { accountHomeRegion: 'EG', audience: { beta: true } };
  const seq = ['teaser', 'waitlist', 'limited-launch', 'active', 'paused', 'active'];
  const commerce = seq.map((s, i) => decide({ cfgRaw: eg(s, { version: i + 1 }), subject: sub }).commerce);
  assert.deepEqual(commerce, [false, false, true, true, false, true]);
  assert.equal(decide({ cfgRaw: eg('paused'), subject: sub }).core, true);
});
test('limited launch needs the cohort audience; others only see a teaser', () => {
  const r = decide({ cfgRaw: eg('limited-launch'), subject: { accountHomeRegion: 'EG', audience: {} } });
  assert.equal(r.commerce, false); assert.equal(r.exposure, 'teaser');
});
test('minimum build and platform gates block commerce for old binaries but keep core', () => {
  const r = decide({ cfgRaw: eg('active', { minBuild: 9 }), subject: { accountHomeRegion: 'EG' }, build: { platform: 'ios', number: 5 } });
  assert.equal(r.commerce, false); assert.equal(r.core, true);
  assert.equal(decide({ cfgRaw: eg('active', { platforms: ['android'] }), subject: { accountHomeRegion: 'EG' } }).commerce, false);
});
test('config safety: missing, corrupt, expired, stale and conflicting keep core and block unverified commerce', () => {
  const sub = { accountHomeRegion: 'EG' };
  for (const raw of [null, '{not json', { ...eg('active'), sig: 'x' }, eg('active', { expiresAt: '2026-12-18T00:00:00Z' })]) {
    const r = decide({ cfgRaw: raw, subject: sub }); assert.equal(r.commerce, false); assert.equal(r.core, true);
  }
  const good = eg('active', { version: 3 });
  const prev = decide({ cfgRaw: good, subject: sub }); assert.equal(prev.commerce, true);
  const conflict = configFor('EG', 'active', { version: 4, extra: {} });
  conflict.body.scopes.push({ country: 'EG', vertical: '*', visibility: 'HIDDEN', mode: 'PUBLIC' }); // sig now stale -> rejected
  assert.equal(decide({ cfgRaw: conflict, subject: sub }).commerce, false);
});
test('conflicting scopes in a valid signed config resolve to the stricter one', () => {
  const body = { ...eg('active').body, scopes: [{ country: 'EG', vertical: '*', visibility: 'ACTIVE' }, { country: 'EG', vertical: '*', visibility: 'HIDDEN' }] };
  const raw = makeConfig(body, { version: 1, issuedAt: '2026-12-19T00:00:00Z', expiresAt: '2026-12-19T00:15:00Z' });
  const r = decide({ cfgRaw: raw, subject: { accountHomeRegion: 'EG' } });
  assert.equal(r.exposure, 'none'); assert.equal(r.commerce, false); assert.equal(r.core, true);
});
test('M08: Egypt user in the UAE: no migration, no new identity, no entitlement, storefront stays', () => {
  const t = travel({ accountHome: 'EG', location: 'AE', cfgRaw: eg('active') });
  assert.equal(t.identityCreated, false); assert.equal(t.recordsMigrated, false); assert.equal(t.newEntitlement, false);
  assert.equal(t.dataResidency, 'EG-planned'); assert.equal(t.storefrontFollowsLocation, false);
  assert.equal(t.decision.core, true);
});
test('M08: language fr/es/ar/en and unsupported locale change nothing about the decision', () => {
  const base = decide({ cfgRaw: eg('active'), subject: { accountHomeRegion: 'EG', language: 'ar' } });
  for (const language of ['en', 'fr', 'es', 'zz']) {
    const r = decide({ cfgRaw: eg('active'), subject: { accountHomeRegion: 'EG', language } });
    assert.equal(r.exposure, base.exposure); assert.equal(r.commerce, base.commerce);
  }
});
test('M08: unavailable regions (AE, SA, FR, US home accounts) get no exposure under the EG config', () => {
  for (const c of ['AE', 'SA', 'FR', 'US']) { const r = decide({ cfgRaw: eg('active'), subject: { accountHomeRegion: c } }); assert.equal(r.exposure, 'none'); assert.equal(r.commerce, false); assert.equal(r.core, true); }
});
test('M10: rollback restores previous safe config as a new version; direct care stays open; binary untouched', () => {
  const good = eg('limited-launch', { version: 1 }); const bad = eg('active', { version: 2 });
  const sub = { audience: { beta: true } };
  const out = rollback({ bad, previousGood: good, prev: parseConfigFor(good) });
  assert.equal(out.restored.version, 3); assert.equal(out.after.core, true);
  assert.equal(out.binaryRolledBack, false);
  assert.match(out.note, /cannot roll back an installed native binary/);
  void sub;
});
function parseConfigFor(raw) { return decide({ cfgRaw: raw, subject: { accountHomeRegion: 'EG' } }) && { version: raw.version, receivedAtMs: Date.parse('2026-12-19T00:05:00Z'), expiresAt: raw.expiresAt, ...raw.body }; }
test('native limits documented', () => { assert.equal(NATIVE_LIMITS.length, 3); assert.match(NATIVE_LIMITS[1], /forward-version/); });
