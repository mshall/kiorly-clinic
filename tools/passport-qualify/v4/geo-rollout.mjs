#!/usr/bin/env node
// V4 lane D (brief section 08): geography, rollout states and rollback model. SPECIFICATION MIRROR over the V3 reference evaluator
// (../../v3/lib/config.mjs). Synthetic subjects only. It never activates anything and reads no real data. Evidence label: FIXTURE_TESTED.
import { evaluate, makeConfig, parseConfig, SAFE_DEFAULT } from '../v3/lib/config.mjs';

/** Six distinct dimensions that must never be conflated (brief 08). */
export const DIMENSIONS = Object.freeze(['language', 'storefront', 'accountHomeRegion', 'currentLocation', 'tenantRegion', 'dataResidency', 'serviceAvailability']);

/** Market ladder: Egypt -> Gulf -> wider Middle East -> Europe -> United States. Hosting is a PLAN label only; nothing is created. */
export const LADDER = Object.freeze([
  { stage: 1, group: 'EG', country: 'EG', languages: ['ar', 'en'], hosting: 'PLAN: Huawei Cloud Cairo (production planning)', residency: 'EG-planned', state: 'teaser' },
  { stage: 2, group: 'GULF', country: 'AE', languages: ['ar', 'en'], hosting: 'PLAN: AWS UAE', residency: 'AE-planned', state: 'hidden' },
  { stage: 2, group: 'GULF', country: 'SA', languages: ['ar', 'en'], hosting: 'UNDECIDED (Saudi provider not chosen)', residency: 'UNDECIDED', state: 'hidden' },
  { stage: 2, group: 'GULF', country: 'KW', languages: ['ar', 'en'], hosting: 'UNDECIDED', residency: 'UNDECIDED', state: 'hidden' },
  { stage: 2, group: 'GULF', country: 'QA', languages: ['ar', 'en'], hosting: 'UNDECIDED', residency: 'UNDECIDED', state: 'hidden' },
  { stage: 3, group: 'MENA', country: 'JO', languages: ['ar', 'en'], hosting: 'UNDECIDED', residency: 'UNDECIDED', state: 'hidden' },
  { stage: 4, group: 'EU', country: 'FR', languages: ['fr', 'en'], hosting: 'UNDECIDED', residency: 'UNDECIDED', state: 'hidden' },
  { stage: 4, group: 'EU', country: 'ES', languages: ['es', 'en'], hosting: 'UNDECIDED', residency: 'UNDECIDED', state: 'hidden' },
  { stage: 5, group: 'US', country: 'US', languages: ['en', 'es'], hosting: 'UNDECIDED', residency: 'UNDECIDED', state: 'hidden' },
]);

/** Seven rollout states -> TEST visibility (V3 VIS_TABLE), copy class, store stage and evidence required before the state may be set. */
export const STATE_MAP = Object.freeze({
  hidden: { visibility: 'HIDDEN', copy: 'none', storeStage: 'A', evidence: ['no promise anywhere (store, in-app, web)'] },
  teaser: { visibility: 'COMING_SOON', copy: 'coming-soon-only', storeStage: 'A', evidence: ['approved teaser text', 'no booking or pay control rendered'] },
  waitlist: { visibility: 'WAITLIST', copy: 'waitlist-join', storeStage: 'A', evidence: ['consent text for waitlist', 'no marketing without opt-in'] },
  'limited-launch': { visibility: 'BETA', copy: 'limited-availability', storeStage: 'A', evidence: ['named cohort', 'min build', 'service really available', 'support path'] },
  active: { visibility: 'ACTIVE', copy: 'full-claims-for-listed-services', storeStage: 'B', evidence: ['every advertised service verified in this market', 'legal and pack decisions VERIFIED_LOCAL', 'hosting not PLAN_ONLY'] },
  paused: { visibility: 'PAUSED', copy: 'paused-notice', storeStage: 'A', evidence: ['active orders and obligations preserved', 'notice text'] },
  rollback: { visibility: null, copy: 'previous-safe-config', storeStage: 'A', evidence: ['previous signed config version', 'direct care open', 'obligations preserved'] },
});

/** Store copy stage B (marketplace, commerce claims) is allowed only for services really active in that market. */
export function eligibleCopy(state, { advertised = [], active = [] } = {}) {
  const m = STATE_MAP[state]; if (!m) return { ok: false, reason: 'unknown-state' };
  if (m.storeStage === 'B') {
    const missing = advertised.filter((s) => !active.includes(s));
    if (!advertised.length) return { ok: false, reason: 'stage-B-without-claims' };
    if (missing.length) return { ok: false, reason: `claims-without-service: ${missing.join(',')}` };
  } else if (advertised.some((s) => !active.includes(s))) return { ok: false, reason: 'stage-A-must-not-advertise-inactive' };
  return { ok: true, copy: m.copy, storeStage: m.storeStage };
}

/** Build a signed TEST config from ladder states. Only the EG row may carry a visible state in the shipped fixture. */
export function configFor(country, state, { version = 1, issuedAt = '2026-12-19T00:00:00Z', expiresAt = '2026-12-19T00:15:00Z', minBuild = 1, platforms = ['ios', 'android'], extra = {} } = {}) {
  const vis = STATE_MAP[state]?.visibility; if (!vis) throw new Error(`state ${state} has no visibility`);
  const body = { ...SAFE_DEFAULT, version, env: 'TEST', country, minBuild, platforms, maxCacheAgeMs: 900000, scopes: [{ country, vertical: '*', visibility: vis, mode: state === 'paused' ? 'PAUSED' : 'PUBLIC', ...extra }] };
  return makeConfig(body, { version, issuedAt, expiresAt });
}

const NOW = Date.parse('2026-12-19T00:05:00Z');
export const defaultSalt = 'v4d-test-salt';

/** One evaluation. `subject.country` is the ACCOUNT HOME REGION: location, language and storefront are carried only to prove they do not matter. */
export function decide({ cfgRaw, prev = null, subject, request = { vertical: 'doctors', service: 'booking' }, build = { platform: 'ios', number: 5 }, nowMs = NOW }) {
  const p = parseConfig(cfgRaw, prev, nowMs);
  const config = p.ok ? p.config : prev;
  const out = evaluate({ config, nowMs, subject: { audience: {}, cohort: [], account: 'syn-1', ...subject, country: subject.accountHomeRegion }, request, build, salt: defaultSalt });
  return { ...out, configAccepted: p.ok, configReason: p.ok ? null : p.reason };
}

/** M08: traveller and language changes. Returns the record-level facts the platform must keep unchanged. */
export function travel({ accountHome = 'EG', location = 'AE', language = 'ar', storefront = 'EG', cfgRaw }) {
  const subject = { accountHomeRegion: accountHome, currentLocation: location, language, storefront };
  const res = decide({ cfgRaw, subject });
  return {
    subject, decision: res,
    identityId: 'identity-syn-1', identityCreated: false, // identity key is account-based, not location or language
    recordsMigrated: false, dataResidency: `${accountHome}-planned`, // residency follows tenant/account region, never GPS
    newEntitlement: false, // viewing a market never grants access
    storefrontFollowsLocation: false,
  };
}

/** M10: roll back to the previous safe config. Direct care stays open; obligations are preserved; installed binaries are NOT changed. */
export function rollback({ bad, previousGood, prev }) {
  const withBad = decide({ cfgRaw: bad, prev, subject: { accountHomeRegion: bad.body.country } });
  const next = { ...previousGood, version: bad.version + 1 }; // rollback is a NEW version with the old body (append-only)
  const restored = makeConfig(previousGood.body, { version: bad.version + 1, issuedAt: '2026-12-19T00:06:00Z', expiresAt: '2026-12-19T00:21:00Z' });
  const after = decide({ cfgRaw: restored, prev: parseConfig(bad, prev, NOW).config ?? prev, subject: { accountHomeRegion: previousGood.body.country }, nowMs: Date.parse('2026-12-19T00:07:00Z') });
  return { withBad, restored, after, binaryRolledBack: false, note: 'a remote flag cannot roll back an installed native binary; a forward-version build is the only recovery for a bad binary' };
}

export const NATIVE_LIMITS = Object.freeze([
  'Remote config cannot rename an installed app, change its icon or bypass store review.',
  'Remote config cannot roll back an installed native binary; recovery is a compatible forward-version build through the store.',
  'minBuild gates new commerce for old binaries; direct care stays available to them.',
]);
