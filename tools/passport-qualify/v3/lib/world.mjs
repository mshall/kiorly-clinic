// Reference model of the single patient app + its server (V3 sections 03-09). One World = one TEST universe with an append-only
// write log, event log, API log and "real side effect" counters that must stay zero. Defects can be injected to prove assertions bite.
import { createHash } from 'node:crypto';
import { FIXTURE, PRODUCTS, NOW, digest, canon } from '../fixture.mjs';
import { parseConfig, evaluate, SAFE_DEFAULT, cohortKey } from './config.mjs';

const clone = (o) => JSON.parse(JSON.stringify(o));
const H = (s) => createHash('sha256').update(String(s)).digest('hex').slice(0, 16);
export const PRIVATE_KEYS = ['diagnosis', 'clinical', 'documentName', 'rawSearch', 'exactLocation', 'phone', 'name', 'token'];
export const ROUTES = Object.freeze({ 'pharmacy-receipt': 'invoice', lab: 'result', imaging: 'report', clinic: 'appointment', dental: 'plan', nursing: 'visit', sharing: 'consent-review', payment: 'verified-checkout', arrival: 'check-in', invitation: 'connection', 'marketplace-invite': 'discover' });
export const STORAGE_SCHEMA = { before: 2, after: 3 };

export class World {
  constructor({ build, defects = [], nowMs = Date.parse(NOW), fixture = FIXTURE } = {}) {
    this.fx = fixture; this.defects = defects; this.nowMs = nowMs;
    this.build = { id: 'v3-after', number: 300, platform: 'ios', storageSchema: STORAGE_SCHEMA.after, canonical: true, ...build };
    this.db = { accounts: {}, links: [], consents: [], drafts: {}, saved: {}, appointments: {}, slots: {}, payments: {}, refunds: {}, orders: {}, holds: {}, waitlist: {}, redeemed: {}, intents: {}, agreements: {}, analytics: [] };
    this.log = { writes: [], events: [], api: [] };
    this.real = { sends: 0, payments: 0, analyticsUploads: 0 };      // must stay 0 (test sinks only)
    this.sinks = { notifications: [], payments: [] };
    this.config = null; this.configHistory = []; this.discoveryUp = true; this.moduleCrash = {};
    this.audience = {}; this.session = {};
    for (const [id, s] of Object.entries(this.fx.slots)) this.db.slots[id] = { ...s, booked: [] };
  }
  now() { return this.nowMs; } advance(ms) { this.nowMs += ms; }
  snapshot() { return clone(this.db); }
  write(kind, key, val) { this.log.writes.push({ kind, key }); return val; }
  event(name, data = {}) { this.log.events.push({ name, ...data, synthetic: true }); }
  api(route, who, status) { this.log.api.push({ route, who, status }); return status; }
  static changed(a, b) { return Object.keys(b).filter((k) => canon(a[k]) !== canon(b[k])); }

  // ---------- accounts and registration (T01, T02)
  seedPrior() { // prior supported install (before build) with session, saved records and pending work
    const p = this.fx.people.existing;
    this.db.accounts[p.id] = { id: p.id, phoneKey: p.phoneKey, contexts: { patient: true }, products: ['clinic'], storageSchema: STORAGE_SCHEMA.before };
    this.db.saved[p.id] = [...p.savedRecords]; this.db.drafts[p.id] = clone(p.drafts);
    this.db.orders[p.inflightBooking] = { id: p.inflightBooking, owner: p.id, status: 'pending' };
    this.db.uploads = { [p.pendingUploads[0]]: { owner: p.id, state: 'queued' } };
    const exp = this.fx.expectedRecords[p.id];
    this.db.appointments = Object.fromEntries(exp.appointments.map((a) => [a.id, { ...a, owner: p.id }]));
    this.db.payments = Object.fromEntries(exp.invoices.map((i) => [i.id, { ...i, owner: p.id, kind: 'invoice' }]));
    this.db.results = Object.fromEntries(exp.results.map((r) => [r.id, { ...r, owner: p.id }]));
    this.session[p.id] = { token: p.session, schema: STORAGE_SCHEMA.before };
  }
  upgrade(personId, { keyChange = false } = {}) { // in-place upgrade to the canonical shell: storage schema migration, no second app, no new identity
    const acc = this.db.accounts[personId]; const before = this.session[personId];
    if (this.defects.includes('dup-identity')) { const nid = `${personId}-2`; this.db.accounts[nid] = { ...acc, id: nid }; this.write('account', nid); }
    if (this.defects.includes('lost-history')) { this.db.appointments = {}; this.write('appointments', 'wipe'); }
    if (this.defects.includes('lost-draft')) this.db.drafts[personId] = [];
    acc.storageSchema = this.build.storageSchema; this.write('account', personId);
    const keyCompatible = !keyChange && !this.defects.includes('key-change-loses-session');
    this.session[personId] = keyCompatible ? { token: before.token, schema: this.build.storageSchema } : null;
    this.event('upgrade.completed', { storageSchema: this.build.storageSchema });
    return { requiresSecondApp: false, reauth: !keyCompatible };
  }
  /** Identity resolution: same phoneKey = same account; never creates a duplicate. */
  register({ phoneKey, product, via }) {
    let acc = Object.values(this.db.accounts).find((a) => a.phoneKey === phoneKey);
    const dup = this.defects.includes('dup-identity') && acc;
    if (!acc || dup) { const id = `ACC-${H(phoneKey + (dup ? 'x' : ''))}`; acc = { id, phoneKey, contexts: { patient: true }, products: [], via }; this.db.accounts[id] = acc; this.write('account', id); this.event('account.created', { via }); }
    if (product && !acc.products.includes(product)) acc.products.push(product);
    return acc;
  }
  /** Linking a second facility needs an explicit consent; no implicit sharing. */
  linkFacility(accountId, facility, { explicit }) {
    if (!explicit && !this.defects.includes('implicit-link')) return { ok: false, reason: 'consent-required' };
    this.db.links.push({ accountId, facility }); this.db.consents.push({ accountId, facility, scope: 'link', at: this.nowMs }); this.write('link', `${accountId}:${facility}`); this.event('link.created', { facility });
    return { ok: true };
  }
  /** Professional and patient contexts are separate: a staff session cannot read patient context and a patient token cannot read staff data. */
  read(context, actorAccount, subjectAccount, resource) {
    const actor = this.db.accounts[actorAccount]; if (!actor) return this.api(`read:${resource}`, actorAccount, 401) && { status: 401 };
    if (context === 'patient') { const ok = actorAccount === subjectAccount || this.guardianOf(actorAccount, subjectAccount); this.api(`patient.${resource}`, actorAccount, ok ? 200 : 403); return { status: ok ? 200 : 403 }; }
    const prof = actor.contexts.professional; const ok = !!prof && (this.defects.includes('context-bleed') || this.db.links.some((l) => l.accountId === subjectAccount && l.facility === prof.facility));
    this.api(`professional.${resource}`, actorAccount, ok ? 200 : 403); return { status: ok ? 200 : 403 };
  }
  guardianOf(g, d) { const gp = this.fx.people; const gk = Object.values(gp).find((p) => this.db.accounts[g]?.phoneKey === p.phoneKey); const dk = Object.values(gp).find((p) => this.db.accounts[d]?.phoneKey === p.phoneKey); return !!(gk && dk && dk.guardian === gk.id && !this.db.consents.some((c) => c.accountId === d && c.scope === 'guardian-revoked')); }

  // ---------- configuration (T04, T06, T09)
  applyConfig(raw) { const r = parseConfig(raw, this.config, this.nowMs); this.api('config.apply', 'device', r.ok ? 200 : 422); if (r.ok) { this.config = r.config; this.configBody = clone(r.body); this.configHistory.push(r.config.version); this.event('config.applied', { version: r.config.version }); } else this.event('config.rejected', { reason: r.reason }); return r; }
  eval(personKey, request = { vertical: 'doctor' }, over = {}) {
    const p = this.fx.people[personKey];
    const subject = { account: p.id, country: p.country, governorate: p.governorate, district: p.district, cohort: p.cohort ?? [], audience: this.audience[p.id] ?? {}, ...over.subject };
    return evaluate({ config: this.config, nowMs: this.nowMs, subject, request, build: { ...this.build, ...over.build }, salt: this.fx.salt, defects: this.defects });
  }
  /** Home/tab screen model. App start and Passport access never await discovery, ranking or marketing. */
  screen(personKey, over = {}) {
    const p = this.fx.people[personKey]; const ev = this.eval(personKey, { vertical: 'doctor' }, over);
    const awaited = this.defects.includes('discovery-blocks-core') ? ['discovery'] : [];
    const discoveryFailed = !this.discoveryUp || this.moduleCrash.discover;
    const coreOk = !(awaited.length && discoveryFailed);
    const tabs = coreOk ? ['home', 'appointments', 'passport', ...(ev.tab ? ['discover'] : []), 'profile'] : [];
    return { coreOk, tabs, activePerson: p.id, discoverCard: coreOk && ev.card, discoverTab: coreOk && ev.tab, discoverState: ev.exposure, bookCta: coreOk && ev.commerce, waitlistCta: ev.waitlistOpen, uncertain: ev.uncertain, discoverError: discoveryFailed ? 'unavailable-recoverable' : null, quickActions: ['scan', 'share', 'check-in', 'pay'], trace: ev.trace };
  }

  // ---------- direct care and marketplace booking (T03, T07, section 08)
  bookDirect(accountId, slotId, { key }) {
    if (this.defects.includes('direct-needs-marketplace') && !this.discoveryUp) return this.api('booking.direct', accountId, 503) && { status: 503 };
    return this.#book(accountId, slotId, key, 'direct');
  }
  bookMarketplace(personKey, slotId, { key, vertical = 'doctor' }) {
    const ev = this.eval(personKey, { vertical }); const id = this.fx.people[personKey].id;
    if (!this.discoveryUp) return this.api('booking.marketplace', id, 503) && { status: 503, reason: 'discovery-down' };
    if (!ev.commerce) { this.api('booking.marketplace', id, 403); return { status: 403, reason: 'not-eligible', trace: ev.trace }; }
    return this.#book(id, slotId, key, 'marketplace');
  }
  #book(accountId, slotId, key, source) {
    const slot = this.db.slots[slotId]; const taken = slot.booked.length >= slot.capacity && !this.defects.includes('double-book');
    const existing = Object.values(this.db.appointments).find((a) => a.idem === key); if (existing) return { status: 200, id: existing.id, replay: true };
    if (taken) { this.api('booking', accountId, 409); return { status: 409, reason: 'slot-taken' }; }
    const id = `APT-${H(accountId + slotId + key)}`; slot.booked.push(id);
    this.db.appointments[id] = { id, owner: accountId, status: 'confirmed', slot: slotId, source, idem: key, facility: slot.facility, agreement: source === 'marketplace' ? 'AGR-MKT-1' : null }; this.write('appointment', id); this.event('booking.confirmed', { source });
    return { status: 201, id };
  }
  pay(accountId, orderId, amount, key) {
    const dup = Object.values(this.db.payments).find((p) => p.idem === key && p.owner === accountId);
    if (dup && !this.defects.includes('dup-payment')) return { status: 200, replay: true, id: dup.id };
    const id = `PAY-${H(orderId + key + Object.keys(this.db.payments).length)}`; this.db.payments[id] = { id, owner: accountId, orderId, amount, status: 'settled', idem: key, kind: 'payment' };
    this.sinks.payments.push({ id, sandbox: true }); this.write('payment', id); this.event('payment.settled'); return { status: 201, id };
  }
  refund(paymentId, amount, status = 'pending') { const id = `RF-${paymentId}`; this.db.refunds[id] = { id, paymentId, amount, status }; this.write('refund', id); return id; }
  /** Pause discovery: new acquisition stops, obligations (confirmed appointments, statements, refunds, results, complaints) preserved. */
  pauseDiscovery() {
    this.applyConfig({ ...this.#cfgRaw(this.config.version + 1, (b) => { b.killSwitch = false; b.scopes = b.scopes.map((s) => ({ ...s, visibility: 'PAUSED', mode: 'PAUSED' })); }) });
    if (this.defects.includes('pause-drops-obligations')) { for (const a of Object.values(this.db.appointments)) if (a.source === 'marketplace') a.status = 'cancelled'; this.write('appointments', 'pause-cancel'); }
    // held slots expire; settled payments and pending refunds remain
    for (const [h, v] of Object.entries(this.db.holds)) { if (v.state === 'held') v.state = 'released'; const sl = this.db.slots[v.slot]; if (sl) sl.heldBy = null; this.write('hold', h); }
  }
  #cfgRaw(version, mut) { const base = clone(this.configBody); mut(base); this.configBody = base; return { schema: 1, version, issuedAt: NOW, expiresAt: '2026-12-31T00:00:00Z', sig: createHash('sha256').update(JSON.stringify(base)).digest('hex'), body: base }; }
  reconcile() { const settled = Object.values(this.db.payments).filter((p) => p.kind === 'payment' && p.status === 'settled').reduce((a, p) => a + p.amount, 0); const refunded = Object.values(this.db.refunds).reduce((a, r) => a + r.amount, 0); const dupKeys = Object.values(this.db.payments).filter((p) => p.idem).map((p) => p.idem); return { settled, refundedOrPending: refunded, net: settled - refunded, duplicatePaymentKeys: dupKeys.length - new Set(dupKeys).size }; }

  /** Offline upload queue: an interrupted sync leaves items queued; resuming sends each exactly once. */
  sync({ interrupt = false } = {}) { for (const [id, u] of Object.entries(this.db.uploads ?? {})) { if (u.state === 'sent') continue; if (interrupt) { u.attempts = (u.attempts ?? 0) + 1; break; } u.sentCount = (u.sentCount ?? 0) + (this.defects.includes('dup-upload') && u.attempts ? 2 : 1); u.state = 'sent'; this.write('upload', id); } }

  // ---------- waitlist and communications (T05, T11)
  joinWaitlist(accountId, scope, { marketing = false, interests = [] } = {}) { const k = `${accountId}|${scope}`; if (this.db.waitlist[k] && !this.defects.includes('dup-waitlist')) return { status: 200, replay: true }; const id = `WL-${H(k + Object.keys(this.db.waitlist).length)}`; this.db.waitlist[this.defects.includes('dup-waitlist') ? id : k] = { id, accountId, scope, state: 'joined', marketing, interests }; this.write('waitlist', k); this.event('waitlist.joined'); return { status: 201 }; }
  withdraw(accountId, scope) { const w = this.db.waitlist[`${accountId}|${scope}`]; if (!w) return { status: 404 }; w.state = 'withdrawn'; w.marketing = false; this.write('waitlist', w.id); this.event('waitlist.withdrawn'); return { status: 200 }; }
  /** Dispatch re-checks suppression immediately before sending; only the TEST sink receives anything. */
  dispatchTest(scope) {
    const sent = []; const skipped = [];
    for (const w of Object.values(this.db.waitlist).filter((x) => x.scope === scope)) {
      const suppressed = w.state === 'withdrawn' && !this.defects.includes('send-after-withdraw');
      if (suppressed) { skipped.push(w.id); continue; }
      this.sinks.notifications.push({ to: w.accountId, sandbox: true, body: 'generic-no-health-detail' }); sent.push(w.id);
    }
    this.event('notification.dispatched', { count: sent.length }); return { sent, skipped };
  }
  declineMarketplace(accountId) { this.db.agreements[accountId] = { marketplace: 'declined', marketing: 'declined' }; this.write('agreement', accountId); }

  // ---------- links (T08)
  issueLink(kind, { subject, owner, ttlMs = 3_600_000, oneTime = false, vertical = 'doctor' }) { if (!ROUTES[kind]) throw new Error(`unregistered route ${kind}`); const t = `LNK-${H(kind + subject + owner + Object.keys(this.db.intents).length)}`; this.db.intents[t] = { t, kind, subject, owner, exp: this.nowMs + ttlMs, oneTime, revoked: false, vertical }; return t; }
  /** Opening a link renders only a confirmation screen; it never executes a payment, grant or check-in. */
  openLink(token, { installed, signedInAs, preview = false, build = this.build.number, platform = this.build.platform, from = null } = {}) {
    const i = this.db.intents[token]; const out = { sideEffect: false, disclosed: [], route: null, state: null };
    const done = (state, route, more = {}) => { this.api(`link.${i?.kind ?? 'unknown'}`, signedInAs ?? 'anon', state === 'ok' ? 200 : 403); return { ...out, state, route, ...more }; };
    if (!i) return done('unknown', 'web-error');
    if (/^https?:/.test(from ?? '')) return done('open-redirect-blocked', 'home');
    if (!installed) return done('web-completion', `web:${i.kind}`, { secureWebCompletion: true, postInstallContinuation: 'unverified-offer-code-route' });
    if (preview) return done('preview-no-redeem', 'none');   // link previews never consume one-time claims
    if (build < (this.minBuildFor?.[i.kind] ?? 0)) return done('unsupported-build', 'update-or-web');
    if (this.nowMs > i.exp) return done('expired', 'safe-error');
    if (i.revoked) return done('revoked', 'safe-error');
    if (!signedInAs) return done('auth-required', 'sign-in', { preservedIntent: i.t, intentCarriesHealthDetail: false });
    if (i.oneTime && this.db.redeemed[i.t] && !this.defects.includes('replay')) return done('already-redeemed', 'safe-error');
    const wrong = i.owner !== signedInAs && !this.guardianOf(signedInAs, i.owner);
    if (wrong && !this.defects.includes('expose-private')) return done('wrong-subject', 'switch-person', { disclosed: [] });
    if (wrong) return done('ok', `confirm:${ROUTES[i.kind]}`, { disclosed: [i.subject] });
    if (this.defects.includes('link-side-effect') && i.kind === 'arrival') { this.write('checkin', i.t); this.event('checkin.done'); return done('ok', 'checkin-done', { sideEffect: true }); }
    if (i.kind === 'marketplace-invite') { const ev = this.eval(this.keyOf(i.owner), { vertical: i.vertical }, { build: { number: build, platform } }); return done('ok', ev.commerce ? 'discover' : (ev.exposure === 'none' ? 'home' : 'discover-teaser'), { disclosed: [] }); }
    return done('ok', `confirm:${ROUTES[i.kind]}`, { disclosed: [], needsExplicitConfirm: true });
  }
  confirmLink(token, signedInAs) { const i = this.db.intents[token]; if (!i || i.owner !== signedInAs) return { status: 403 }; if (i.oneTime) this.db.redeemed[i.t] = signedInAs; this.write('link-action', token); this.event(`${i.kind}.confirmed`); return { status: 200 }; }
  keyOf(accountId) { return Object.keys(this.fx.people).find((k) => this.fx.people[k].id === accountId); }
  logout(accountId) { delete this.session[accountId]; this.pendingIntent = null; this.event('session.cleared'); }

  // ---------- metrics (T11)
  track(name, data, { synthetic = true } = {}) { const bad = Object.keys(data).filter((k) => PRIVATE_KEYS.includes(k)); this.db.analytics.push({ event: name, ...(this.defects.includes('analytics-leak') ? data : Object.fromEntries(Object.entries(data).filter(([k]) => !PRIVATE_KEYS.includes(k)))), synthetic }); return bad; }
}
export { cohortKey, SAFE_DEFAULT, PRODUCTS, digest };
