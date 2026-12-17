import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPacks, validatePack, activationDecision, marketContext, DIMENSIONS } from '../market-packs.mjs';
import { loadEngine } from '../lib/engine.mjs';

const packs = loadPacks();
test('three packs: EG (Huawei Cairo plan only), AE (AWS plan only), SA (provider pending); all valid and complete', () => {
  assert.deepEqual(packs.map((p) => p.pack.country), ['AE', 'EG', 'SA']);
  for (const { pack } of packs) assert.deepEqual(validatePack(pack), []);
  const by = Object.fromEntries(packs.map((p) => [p.pack.country, p.pack]));
  assert.match(by.EG.hosting.provider, /Huawei/); assert.equal(by.EG.hosting.mode, 'PLAN_ONLY');
  assert.match(by.AE.hosting.provider, /AWS/); assert.equal(by.AE.hosting.mode, 'PLAN_ONLY');
  assert.match(by.SA.hosting.provider, /PENDING/); assert.equal(by.SA.hosting.mode, 'PENDING');
  assert.ok(DIMENSIONS.length >= 19);
});

test('activation is refused for every pack until local decisions are verified; verification needs a named person, source and date', () => {
  for (const { pack } of packs) { const a = activationDecision(pack); assert.equal(a.allowed, false); assert.ok(a.reasons.length > 10); }
  const eg = structuredClone(packs.find((p) => p.pack.country === 'EG').pack);
  for (const d of DIMENSIONS) eg.policy[d].decision = { status: 'VERIFIED_LOCAL', verifiedBy: 'synthetic test', source: 'fixture', date: '2026-12-17' };
  assert.equal(activationDecision(eg).allowed, false, 'hosting PLAN_ONLY still blocks');
  eg.hosting.mode = 'TEST_EMULATION_ONLY';
  assert.equal(activationDecision(eg).allowed, true);
  eg.policy.currency.decision = { status: 'VERIFIED_LOCAL' };
  assert.ok(validatePack(eg).some((e) => e.includes('verifiedBy')));
});

test('the validator rejects policy that is code, a foreign deployment mode and a missing dimension', () => {
  const eg = structuredClone(packs.find((p) => p.pack.country === 'EG').pack);
  eg.policy.currency.value = 'x => 1';
  eg.hosting.mode = 'DEPLOYED';
  delete eg.policy.holidays;
  const errs = validatePack(eg);
  assert.ok(errs.some((e) => e.includes('data, not code')));
  assert.ok(errs.some((e) => e.includes('no foreign cloud deployment')));
  assert.ok(errs.some((e) => e.includes('holidays missing')));
});

test('packs agree with the real engine country config (currency stays outside the engine; version and status match)', async () => {
  const { mod } = await loadEngine();
  for (const { pack } of packs) {
    const cfg = mod.countryConfig(pack.country);
    assert.equal(cfg.configVersion, pack.engineConfigRef.configVersion);
    assert.equal(cfg.adapterStatus, pack.engineConfigRef.adapterStatus);
    if (pack.country !== 'EG') assert.equal(cfg.activation, 'inactive-scaffold');
  }
  assert.equal(mod.isMinorForCountry('2010-01-01', '2026-12-17', 'EG'), true);
});

test('emulated market contexts: money in minor units, time zones, weekend and RTL (synthetic)', () => {
  const ctx = Object.fromEntries(packs.map((p) => [p.pack.country, marketContext(p.pack)]));
  const ascii = (x) => x.replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace('\u066B', '.');
  assert.match(ascii(ctx.EG.formatMoney(12550)), /125[.,]50/, 'ar-EG renders Arabic-Indic digits, normalised here');
  assert.match(ascii(ctx.AE.formatMoney(100)), /1[.,]00/);
  assert.equal(ctx.EG.isRtl, true);
  const t = '2026-12-17T10:00:00Z'; // Thursday
  assert.equal(ctx.EG.localHour(t), 12); assert.equal(ctx.AE.localHour(t), 14); assert.equal(ctx.SA.localHour(t), 13);
  assert.equal(ctx.EG.isWeekend('2026-12-18T10:00:00Z'), true, 'Friday is weekend in EG');
  assert.equal(ctx.AE.isWeekend('2026-12-18T10:00:00Z'), false, 'Friday is a working day in AE');
  assert.equal(ctx.AE.isWeekend('2026-12-20T10:00:00Z'), true, 'Sunday is weekend in AE');
  assert.equal(ctx.SA.isWeekend('2026-12-19T10:00:00Z'), true, 'Saturday is weekend in SA');
});
