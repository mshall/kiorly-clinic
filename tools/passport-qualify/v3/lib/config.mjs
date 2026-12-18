// Reference model of the remote module-visibility decision (V3 section 07). It is a SPECIFICATION MIRROR used to rehearse behavior,
// not product code. When g3 merges the real evaluator, an adapter in ../adapters/ should replace the MODEL layer for T04/T06/T09.
import { createHash } from 'node:crypto';

export const VISIBILITY = Object.freeze(['HIDDEN', 'COMING_SOON', 'WAITLIST', 'INTERNAL_TEST', 'INVITE_ONLY', 'BETA', 'ACTIVE', 'MAINTENANCE', 'PAUSED']);
// exposure rank: none < teaser < waitlist < full
export const EXPOSURE = Object.freeze(['none', 'teaser', 'waitlist', 'full']);
const expRank = (e) => EXPOSURE.indexOf(e);
const minExp = (a, b) => (expRank(a) <= expRank(b) ? a : b);

// Single documented decision table: V2 market mode -> maximum exposure, whether new commerce is allowed, audience needed.
export const MODE_TABLE = Object.freeze({
  DISABLED: { maxExposure: 'waitlist', commerce: false, audience: null, note: 'approved teaser or waitlist may show; no commerce' },
  SHADOW: { maxExposure: 'teaser', commerce: false, audience: null, note: 'simulated supply never shown to real users' },
  INTERNAL: { maxExposure: 'full', commerce: true, audience: 'internal' },
  INVITE_ONLY: { maxExposure: 'full', commerce: true, audience: 'invited' },
  CLOSED_BETA: { maxExposure: 'full', commerce: true, audience: 'beta' },
  SOFT_LAUNCH: { maxExposure: 'full', commerce: true, audience: null },
  PUBLIC: { maxExposure: 'full', commerce: true, audience: null },
  PAUSED: { maxExposure: 'teaser', commerce: false, audience: null, note: 'new acquisition stops, obligations preserved' },
});
// visibility -> exposure and audience
export const VIS_TABLE = Object.freeze({
  HIDDEN: { exposure: 'none', audience: null, commerce: false },
  COMING_SOON: { exposure: 'teaser', audience: null, commerce: false },
  WAITLIST: { exposure: 'waitlist', audience: null, commerce: false },
  INTERNAL_TEST: { exposure: 'full', audience: 'internal', commerce: true },
  INVITE_ONLY: { exposure: 'full', audience: 'invited', commerce: true },
  BETA: { exposure: 'full', audience: 'beta', commerce: true },
  ACTIVE: { exposure: 'full', audience: null, commerce: true },
  MAINTENANCE: { exposure: 'teaser', audience: null, commerce: false },
  PAUSED: { exposure: 'teaser', audience: null, commerce: false },
});

export const sig = (body) => createHash('sha256').update(JSON.stringify(body)).digest('hex');
export const SAFE_DEFAULT = Object.freeze({ version: 0, env: 'TEST', country: 'EG', maxCacheAgeMs: 0, scopes: [], discoverPlacement: 'home-card', killSwitch: false, minBuild: 0 });
export function makeConfig(body, { version, issuedAt, expiresAt }) { return { schema: 1, version, issuedAt, expiresAt, sig: sig(body), body }; }

/** Validates and applies a raw config. Corrupt, expired, bad signature or out-of-order input is rejected and the last good config is kept. */
export function parseConfig(raw, prev, nowMs) {
  let r = raw;
  if (typeof raw === 'string') { try { r = JSON.parse(raw); } catch { return { ok: false, reason: 'corrupt-json' }; } }
  if (!r || typeof r !== 'object' || r.schema !== 1 || typeof r.version !== 'number' || !r.body || !Array.isArray(r.body.scopes)) return { ok: false, reason: 'corrupt-shape' };
  if (r.sig !== sig(r.body)) return { ok: false, reason: 'bad-signature' };
  if (Date.parse(r.expiresAt) <= nowMs) return { ok: false, reason: 'expired' };
  if (prev && r.version <= prev.version) return { ok: false, reason: r.version === prev.version ? 'duplicate-version' : 'out-of-order' };
  return { ok: true, body: r.body, config: { version: r.version, receivedAtMs: nowMs, expiresAt: r.expiresAt, ...r.body } };
}

export const cohortKey = (salt, accountId) => createHash('sha256').update(`${salt}|cohort|${accountId}`).digest('hex');
export const bucket = (salt, accountId) => createHash('sha256').update(`${salt}|bucket|${accountId}`).digest().readUInt32BE(0) % 100;

const match = (s, subj, req) => (s.country == null || s.country === subj.country) && (s.governorate == null || s.governorate === subj.governorate)
  && (s.district == null || s.district === subj.district) && (s.vertical == null || s.vertical === '*' || s.vertical === req.vertical)
  && (s.service == null || s.service === req.service);

/**
 * evaluate(): strict safety constraints first, then restrictions, then positive rollout. Most restrictive wins.
 * Returns exposure (none|teaser|waitlist|full), tab (fifth Discover tab), commerce (new bookings), core (always true), trace.
 */
export function evaluate({ config, nowMs, subject, request, build, salt, defects = [] }) {
  const cfg = config ?? SAFE_DEFAULT; const trace = []; let exposure = 'full'; let commerce = true; let uncertain = false;
  const cap = (e, why) => { if (expRank(e) < expRank(exposure)) { exposure = e; } trace.push(why); };
  const stop = (why) => { commerce = false; trace.push(why); };
  // 1. strict safety
  if (!config || config.version === 0) { uncertain = true; cap('none', 'safe-default: no confirmed config'); stop('no-config'); }
  if (cfg.killSwitch) { cap('none', 'kill-switch'); stop('kill-switch'); }
  if (cfg.env !== 'TEST') { cap('none', 'wrong-env'); stop('wrong-env'); }
  if (subject.country !== cfg.country) { cap('none', 'cross-market-denied'); stop('cross-market'); }
  if (build.platform && cfg.platforms && !cfg.platforms.includes(build.platform)) { cap('none', 'platform-excluded'); stop('platform'); }
  if (build.number < (cfg.minBuild ?? 0)) { cap('none', 'build-below-min'); stop('min-build'); }
  const age = nowMs - (cfg.receivedAtMs ?? nowMs);
  if (config && (nowMs >= Date.parse(cfg.expiresAt) || (cfg.maxCacheAgeMs > 0 && age > cfg.maxCacheAgeMs))) { uncertain = true; cap('teaser', 'stale-config'); stop('stale-config'); }
  // 2. restrictions: every matching scope applies, most restrictive wins (conflicting entries resolve to the stricter one)
  const scopes = cfg.scopes.filter((s) => match(s, subject, request));
  if (!scopes.length) { cap('none', 'no-matching-scope'); stop('no-scope'); }
  for (const s of scopes) {
    const v = VIS_TABLE[s.visibility]; const m = MODE_TABLE[s.mode ?? 'PUBLIC'];
    if (!v || !m) { cap('none', `unknown-visibility ${s.visibility}/${s.mode}`); stop('unknown'); continue; }
    cap(minExp(v.exposure, m.maxExposure), `scope ${s.vertical ?? '*'}/${s.district ?? '*'} ${s.visibility}/${s.mode ?? 'PUBLIC'}`);
    if (!v.commerce || !m.commerce) stop(`no-commerce ${s.visibility}/${s.mode ?? 'PUBLIC'}`);
    for (const aud of [v.audience, m.audience]) if (aud && !subject.audience?.[aud]) { cap('teaser', `audience-missing ${aud}`); stop(`audience ${aud}`); }
    if (s.cohorts && !s.cohorts.some((c) => subject.cohort?.includes(c))) { cap('teaser', 'cohort-excluded'); stop('cohort'); }
    // 3. positive rollout last
    if (typeof s.rolloutPct === 'number' && bucket(salt, subject.account) >= s.rolloutPct) { cap('teaser', `rollout ${s.rolloutPct}%`); stop('rollout'); }
  }
  // defect: navigation visibility confers entitlement (must never happen)
  if (defects.includes('unenforced-eligibility') && exposure !== 'none') commerce = true;
  const tab = expRank(exposure) >= 1 && cfg.discoverPlacement === 'tab';
  const waitlistOpen = expRank(exposure) >= expRank('waitlist') && expRank(exposure) < expRank('full');
  return { exposure, commerce: exposure === 'none' ? false : commerce, tab, card: expRank(exposure) >= 1 && !tab, waitlistOpen, uncertain, core: true, trace };
}
