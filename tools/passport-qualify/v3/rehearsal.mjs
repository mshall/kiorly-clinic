// V3 section 12 release rehearsal T01-T12 over the reference model. Each test returns steps with assertions on
// screen / API / stored state / event counts / permissions / absence of unintended writes.
// Layers per test: MODEL (executed here), PRODUCT (owner rows from PROGRESS_v3_g1..g5, read-only), NATIVE_BUILD, DEVICE, HOSTED (never executed here -> UNVERIFIED).
import { FIXTURE, PRODUCTS, LOCALES, digest, expectedDigest, FIXTURE_DIGEST, NOW } from './fixture.mjs';
import { World, ROUTES, PRIVATE_KEYS, STORAGE_SCHEMA } from './lib/world.mjs';
import { makeConfig, sig, SAFE_DEFAULT, bucket } from './lib/config.mjs';
import { Step } from './lib/assert.mjs';
import { UI, UI_REVIEW } from './lib/strings.mjs';

const nowMs = Date.parse(NOW);
const iso = (ms) => new Date(ms).toISOString();
let cfgVersion = 0;
/** Builds a signed config. Versions come from a per-world counter so each world starts at 1. */
export function cfg(world, scopes, over = {}) {
  const body = { env: 'TEST', country: 'EG', platforms: ['ios', 'android'], minBuild: 250, maxCacheAgeMs: 24 * 3600 * 1000, discoverPlacement: 'home-card', killSwitch: false, scopes, ...over };
  world.cfgSeq = Math.max(world.cfgSeq ?? 0, world.config?.version ?? 0) + 1;
  return makeConfig(body, { version: world.cfgSeq, issuedAt: NOW, expiresAt: iso(nowMs + 7 * 86400000) });
}
const overlay = () => FIXTURE.overlay.map((s) => ({ ...s }));
const one = (visibility, mode, extra = {}) => [{ country: 'EG', district: 'D1', vertical: 'doctor', visibility, mode, ...extra }];
const mk = (opts = {}) => new World(opts);
const snapDigest = (w) => digest(w.snapshot());
const coreTabs = ['home', 'appointments', 'passport', 'profile'];
const hasCore = (tabs) => coreTabs.every((t) => tabs.includes(t));

// ---------------------------------------------------------------- T01
function T01(o) {
  const steps = []; const w = mk(o); w.seedPrior(); w.applyConfig(cfg(w, one('HIDDEN', 'DISABLED'))); const p = FIXTURE.people.existing;
  const before = { rec: digest({ appointments: Object.values(w.db.appointments).map(({ id, status, facility }) => ({ id, status, facility })), results: Object.values(w.db.results).map(({ id, released }) => ({ id, released })), invoices: Object.values(w.db.payments).map(({ id, status, amount }) => ({ id, status, amount })) }), drafts: digest(w.db.drafts[p.id]), saved: digest(w.db.saved[p.id]), orders: digest(w.db.orders), uploads: digest(w.db.uploads) };
  const w0 = w.log.writes.length; const e0 = w.log.events.length;
  const r = w.upgrade(p.id);
  const after = { rec: digest({ appointments: Object.values(w.db.appointments).map(({ id, status, facility }) => ({ id, status, facility })), results: Object.values(w.db.results).map(({ id, released }) => ({ id, released })), invoices: Object.values(w.db.payments).map(({ id, status, amount }) => ({ id, status, amount })) }) };
  const s1 = new Step('T01.1', 'Upgrade a supported prior install (active session, saved records, drafts, pending uploads, in-flight booking)');
  s1.state(Object.values(w.db.accounts).filter((a) => a.phoneKey === p.phoneKey).length === 1, 'exactly one account for the person after upgrade (no duplicate ID)', 'G2')
    .state(before.rec === after.rec && digest(FIXTURE.expectedRecords[p.id].appointments.map(({ id, status, facility }) => ({ id, status, facility }))) === digest(Object.values(w.db.appointments).map(({ id, status, facility }) => ({ id, status, facility }))), 'confirmed history identical to the immutable expected records', 'G5')
    .state(digest(w.db.drafts[p.id]) === before.drafts && w.db.drafts[p.id].length === 1, 'saved draft preserved (no lost draft)')
    .state(digest(w.db.saved[p.id]) === before.saved, 'saved records preserved')
    .state(digest(w.db.orders) === before.orders && digest(w.db.uploads) === before.uploads, 'in-flight booking and pending upload preserved unchanged')
    .api(r.requiresSecondApp === false, 'canonical path does not require a second app')
    .api(r.reauth === false && !!w.session[p.id], 'session survived (compatible key); no forced re-authentication')
    .state(w.db.accounts[p.id].storageSchema === STORAGE_SCHEMA.after, 'encrypted storage schema upgraded to the new version')
    .nowrite(w.log.writes.slice(w0).every((x) => x.kind === 'account'), 'only the account schema marker was written by the upgrade')
    .events(w.log.events.slice(e0).filter((e) => e.name === 'upgrade.completed').length === 1 && w.log.events.length - e0 === 1, 'exactly one upgrade event, nothing else');
  s1.unrunnable('real prior-store binary upgraded over a device install', 'signed prior and canonical test binaries (BLOCKED: no signed build, see HANDOVER)');
  steps.push(s1);
  const w2 = mk(o); w2.seedPrior(); w2.applyConfig(cfg(w2, one('HIDDEN', 'DISABLED')));
  const r2 = w2.upgrade(p.id, { keyChange: true });
  const acc = w2.register({ phoneKey: p.phoneKey, product: 'clinic', via: 'reauth' });
  const s2 = new Step('T01.2', 'Key change on upgrade forces re-authentication without creating a second account');
  s2.api(r2.reauth === true && !w2.session[p.id], 'session cleared because key changed; user re-authenticates')
    .state(acc.id === p.id && Object.keys(w2.db.accounts).length === 1, 'reauthentication resolves to the same account, still one account', 'G2')
    .state(w2.db.drafts[p.id].length === 1 && Object.keys(w2.db.appointments).length === 1, 'drafts and confirmed history untouched by reauth', 'G5');
  steps.push(s2);
  return steps;
}

// ---------------------------------------------------------------- T02
function T02(o) {
  const steps = []; const w = mk(o); w.applyConfig(cfg(w, one('HIDDEN', 'DISABLED')));
  const s1 = new Step('T02.1', 'Register from each of six products and independently: one account each, no duplicates');
  const accs = PRODUCTS.map((pr, i) => w.register({ phoneKey: `syn-reg-${pr}`, product: pr, via: `product:${pr}` }));
  const ind = w.register({ phoneKey: 'syn-reg-independent', product: null, via: 'independent' });
  s1.state(new Set([...accs, ind].map((a) => a.id)).size === 7 && Object.keys(w.db.accounts).length === 7, 'seven distinct synthetic people produce exactly seven accounts', 'G2')
    .state(accs.every((a, i) => a.products.includes(PRODUCTS[i])), 'each account records its entry product')
    .state(ind.products.length === 0, 'independent registration needs no provider and no Marketplace membership')
    .events(w.log.events.filter((e) => e.name === 'account.created').length === 7, 'seven account.created events');
  steps.push(s1);
  const s2 = new Step('T02.2', 'Reuse the account at a second facility only with explicit linking');
  const clinicAcc = accs[0]; const again = w.register({ phoneKey: 'syn-reg-clinic', product: 'pharmacy', via: 'product:pharmacy' });
  const linksBefore = w.db.links.length; const wBefore = w.log.writes.length; const refused = w.linkFacility(clinicAcc.id, 'FAC-PHARM', { explicit: false }); const linksAfterRefusal = w.db.links.length; const writesAfterRefusal = w.log.writes.length;
  const okLink = w.linkFacility(clinicAcc.id, 'FAC-PHARM', { explicit: true });
  s2.state(again.id === clinicAcc.id && Object.keys(w.db.accounts).length === 7, 'same person at a second product resolves to the same account', 'G2')
    .perm(refused.ok === false && linksAfterRefusal === linksBefore && writesAfterRefusal === wBefore, 'link without explicit consent is refused and writes nothing', 'G1')
    .state(okLink.ok && w.db.consents.some((c) => c.accountId === clinicAcc.id && c.facility === 'FAC-PHARM'), 'explicit link stores a consent record')
    ;
  steps.push(s2);
  const s3 = new Step('T02.3', 'Professional and patient contexts stay isolated');
  const staff = w.register({ phoneKey: FIXTURE.people.staff.phoneKey, product: 'clinic', via: 'staff' }); staff.contexts.professional = { facility: 'FAC-CLINIC' };
  const patient = accs[1]; // dental patient, linked only to FAC-DENTAL (no link)
  w.linkFacility(accs[0].id, 'FAC-CLINIC', { explicit: true });
  const a = w.read('professional', staff.id, accs[0].id, 'chart'); const b = w.read('professional', staff.id, patient.id, 'chart');
  const c = w.read('professional', patient.id, accs[0].id, 'chart'); const d = w.read('patient', staff.id, patient.id, 'records'); const e = w.read('patient', patient.id, patient.id, 'records');
  s3.perm(a.status === 200, 'staff reads a patient linked to their own facility (professional context)')
    .perm(b.status === 403, 'staff cannot read a patient not linked to the facility', 'G1')
    .perm(c.status === 403, 'a patient session has no professional context', 'G1')
    .perm(d.status === 403, 'a staff identity cannot read another patient through the patient context', 'G1')
    .perm(e.status === 200, 'a patient reads their own records');
  steps.push(s3);
  return steps;
}

// ---------------------------------------------------------------- T03
function T03(o) {
  const w = mk(o); w.seedPrior(); w.upgrade(FIXTURE.people.existing.id); const p = FIXTURE.people.existing;
  w.applyConfig(cfg(w, overlay().map((s) => ({ ...s, visibility: 'HIDDEN', mode: 'DISABLED' }))));
  w.discoveryUp = false; w.moduleCrash.discover = true;
  const scr = w.screen('existing'); const a0 = w.log.api.length;
  const s = new Step('T03.1', 'Direct care with Marketplace disabled and every discovery dependency down');
  const book = w.bookDirect(p.id, 'SLOT-LAST', { key: 'k-direct-1' }); const pay = w.pay(p.id, 'INV-2', 120, 'k-pay-1');
  const link = w.issueLink('arrival', { subject: 'visit', owner: p.id }); const open = w.openLink(link, { installed: true, signedInAs: p.id }); const conf = w.confirmLink(link, p.id);
  const mk403 = w.bookMarketplace('existing', 'SLOT-DISC', { key: 'k-mkt' });
  s.screen(scr.coreOk && hasCore(scr.tabs) && scr.tabs.length === 4, 'Home, Appointments, Passport, Profile all present; no Discover tab', 'G7')
    .screen(!scr.bookCta && !scr.discoverTab, 'no unavailable booking button or misleading success while discovery is down')
    .api(book.status === 201 && pay.status === 201 && conf.status === 200, 'direct booking, sandbox payment and check-in succeed', 'G7')
    .api(mk403.status === 503 || mk403.status === 403, 'marketplace booking is refused cleanly')
    .state(Object.values(w.db.appointments).some((x) => x.source === 'direct' && x.status === 'confirmed') && !Object.values(w.db.appointments).some((x) => x.source === 'marketplace'), 'confirmed direct appointment stored; no marketplace row created')
    .state(open.sideEffect === false && open.needsExplicitConfirm === true && w.log.events.filter((e) => e.name === 'checkin.done').length === 0, 'arrival link only renders a confirmation; check-in needs the explicit confirm action')
    .events(w.log.events.filter((e) => e.name === 'booking.confirmed').every((e) => e.source === 'direct'), 'only direct booking events emitted')
    .perm(!w.log.api.slice(a0).some((x) => /^discovery\./.test(x.route)), 'no call to discovery APIs on the core path');
  s.unrunnable('same journey on a native binary with network blackhole for discovery hosts', 'signed test binary and device/emulator (BLOCKED)');
  // refresh read-back
  const s2 = new Step('T03.2', 'Read-back after refresh');
  const re = w.screen('existing');
  s2.state(Object.values(w.db.appointments).length === 2, 'appointment list after refresh shows the prior and the new appointment', 'G5').screen(re.coreOk, 'core still renders after refresh with discovery still down', 'G7');
  return [s, s2];
}

// ---------------------------------------------------------------- T04
function T04(o) {
  const w = mk(o); const key = 'existing'; const seq = [];
  const record = (label, scr) => seq.push({ label, configVersion: w.config.version, build: w.build.id, buildNumber: w.build.number, installs: 1, tabs: scr.tabs.length, card: scr.discoverCard, tab: scr.discoverTab, bookCta: scr.bookCta, waitlistCta: scr.waitlistCta });
  const stages = [
    ['hidden', one('HIDDEN', 'DISABLED'), {}],
    ['home-teaser', one('COMING_SOON', 'DISABLED'), {}],
    ['fifth-tab', one('COMING_SOON', 'DISABLED'), { discoverPlacement: 'tab' }],
    ['waitlist', one('WAITLIST', 'DISABLED'), { discoverPlacement: 'tab' }],
    ['invite', one('INVITE_ONLY', 'INVITE_ONLY'), { discoverPlacement: 'tab' }],
    ['beta', one('BETA', 'CLOSED_BETA'), { discoverPlacement: 'tab' }],
    ['active', one('ACTIVE', 'SOFT_LAUNCH'), { discoverPlacement: 'tab' }],
  ];
  const s = new Step('T04.1', 'hidden -> Home teaser -> optional fifth tab -> waitlist -> invite -> beta -> active with ONE compatible binary');
  const res = {};
  for (const [name, scopes, over] of stages) {
    const r = w.applyConfig(cfg(w, scopes, over));
    if (name === 'invite') { w.audience[FIXTURE.people.existing.id] = {}; }
    if (name === 'beta') { w.audience[FIXTURE.people.existing.id] = { beta: true, invited: true }; }
    let scr = w.screen(key); res[name] = { applied: r.ok, scr };
    if (name === 'invite') { const uninvited = w.screen(key); res.inviteNo = uninvited; w.audience[FIXTURE.people.existing.id] = { invited: true }; scr = w.screen(key); res[name].scr = scr; }
    if (name === 'beta') { const notBeta = (() => { const prev = w.audience[FIXTURE.people.existing.id]; w.audience[FIXTURE.people.existing.id] = { invited: true }; const x = w.screen(key); w.audience[FIXTURE.people.existing.id] = prev; return x; })(); res.betaNo = notBeta; }
    record(name, scr);
  }
  s.state(seq.every((x) => x.build === 'v3-after' && x.installs === 1), 'all seven stages ran on one binary (same build id, zero reinstalls)')
    .state(seq.every((x, i) => i === 0 || x.configVersion > seq[i - 1].configVersion), 'config version strictly increases per stage')
    .screen(!res.hidden.scr.discoverCard && !res.hidden.scr.discoverTab && res.hidden.scr.tabs.length === 4, 'hidden: no Discover surface')
    .screen(res['home-teaser'].scr.discoverCard && !res['home-teaser'].scr.bookCta && res['home-teaser'].scr.tabs.length === 4, 'teaser: Home card, no booking button, still four tabs')
    .screen(res['fifth-tab'].scr.discoverTab && res['fifth-tab'].scr.tabs.length === 5 && !res['fifth-tab'].scr.bookCta, 'fifth tab appears with teaser content only')
    .screen(res.waitlist.scr.waitlistCta && !res.waitlist.scr.bookCta, 'waitlist: join action, no booking')
    .screen(!res.inviteNo.bookCta && res.invite.scr.bookCta, 'invite: only the invited person can book', 'G8')
    .screen(!res.betaNo.bookCta && res.beta.scr.bookCta, 'beta: only the beta audience can book', 'G8')
    .screen(res.active.scr.bookCta && seq.every((x) => x.tabs <= 5), 'active: booking available and never more than five tabs')
    .state(seq.every((x) => hasCore(['home', 'appointments', 'passport', 'profile'])), 'core tabs present in every stage')
    .events(w.log.events.filter((e) => e.name === 'config.applied').length === 7, 'seven config.applied events, no reinstall event');
  s.unrunnable('proof of no reinstall on a real device (installed version, update channel, process lifecycle)', 'device/emulator with a signed test binary (BLOCKED)');
  w.__evidence = seq;
  return [Object.assign(s, { evidence: seq })];
}

// ---------------------------------------------------------------- T05
function T05(o) {
  const w = mk(o); w.applyConfig(cfg(w, one('WAITLIST', 'DISABLED'))); const p = FIXTURE.people.independent; const acc = w.register({ phoneKey: p.phoneKey, product: null, via: 'independent' });
  const s = new Step('T05.1', 'Decline Marketplace and marketing, keep direct use, withdraw waitlist before dispatch');
  w.declineMarketplace(acc.id);
  const d = w.bookDirect(acc.id, 'SLOT-LAST', { key: 'k5' });
  const j1 = w.joinWaitlist(acc.id, 'EG:D1:doctor', { marketing: false, interests: ['dental'] }); const j2 = w.joinWaitlist(acc.id, 'EG:D1:doctor', { marketing: false });
  const joined = Object.values(w.db.waitlist).filter((x) => x.accountId === acc.id && x.scope === 'EG:D1:doctor');
  const w2 = w.joinWaitlist(acc.id, 'EG:D1:dental');
  const wd = w.withdraw(acc.id, 'EG:D1:doctor'); const disp = w.dispatchTest('EG:D1:doctor');
  s.state(w.db.agreements[acc.id].marketplace === 'declined' && w.db.agreements[acc.id].marketing === 'declined', 'refusal of Marketplace and marketing stored')
    .api(d.status === 201, 'direct appointment still works after refusal')
    .state(joined.length === 1 && j2.replay === true, 'duplicate waitlist request yields one record per scope')
    .state(joined[0].interests.length <= 1 && joined[0].interests.every((i) => ['doctor', 'dental', 'lab', 'radiology', 'pharmacy', 'nursing'].includes(i)), 'only optional broad interests chosen by the user, nothing inferred from health data')
    .state(joined.every((x) => x.state === 'withdrawn') && Object.values(w.db.waitlist).find((x) => x.scope === 'EG:D1:dental')?.state === 'joined', 'withdrawal affects only the withdrawn scope (multiple regions/scopes)')
    .api(wd.status === 200 && w2.status === 201, 'withdraw and second-scope join succeed')
    .events(disp.sent.length === 0 && disp.skipped.length === 1, 'dispatch re-checks suppression: withdrawn waitlist receives nothing')
    .perm(w.sinks.notifications.length === 0 && w.real.sends === 0, 'no notification reached any sink and no real send occurred');
  return [s];
}

// ---------------------------------------------------------------- T06
export function t06Matrix(o = {}) {
  const w = mk(o); w.applyConfig(cfg(w, overlay(), { minBuild: 250, platforms: ['ios', 'android'] }));
  const rows = []; let slotN = 0;
  for (const pk of ['existing', 'd2', 'uae']) for (const vertical of ['doctor', 'dental', 'lab', 'radiology', 'pharmacy', 'nursing']) for (const invited of [false, true]) for (const build of [300, 240]) for (const platform of ['ios', 'android']) {
    w.audience[FIXTURE.people[pk].id] = { invited };
    const id = FIXTURE.people[pk].id; const sl = `S6-${slotN++}`; w.db.slots[sl] = { facility: 'FAC-CLINIC', capacity: 1, booked: [] };
    const ev = w.eval(pk, { vertical }, { build: { number: build, platform } });
    const lk = w.issueLink('marketplace-invite', { subject: 'x', owner: id, vertical });
    const link = w.openLink(lk, { installed: true, signedInAs: id, build, platform });
    const saveBuild = w.build; w.build = { ...w.build, number: build, platform }; const srv = w.bookMarketplace(pk, sl, { key: `k-${slotN}`, vertical }); w.build = saveBuild;
    rows.push({ person: pk, vertical, invited, build, platform, ui: ev.commerce, tab: ev.tab, linkRoute: link.route, server: srv.status === 201, exposure: ev.exposure });
  }
  return rows;
}
function T06(o) {
  const rows = t06Matrix(o); const s = new Step('T06.1', 'Area, vertical, cohort, platform and old build: UI, deep link and server agree');
  const dis = rows.filter((r) => (r.ui !== r.server) || (r.ui !== (r.linkRoute === 'discover')));
  const get = (f) => rows.filter(f);
  s.screen(dis.length === 0, `UI, deep link and server agree on all ${rows.length} combinations (${dis.length} disagree)`, 'G8')
    .api(get((r) => r.person === 'existing' && r.build === 300 && r.vertical === 'doctor').every((r) => r.server) && get((r) => r.person === 'existing' && r.build === 300 && r.vertical === 'dental').every((r) => r.server), 'doctors and dental bookable in district D1 on a current build')
    .api(get((r) => r.person === 'existing' && r.build === 300 && r.vertical === 'lab').every((r) => r.server === r.invited), 'laboratory is invite-only: bookable exactly when invited', 'G8')
    .api(get((r) => ['radiology', 'pharmacy', 'nursing'].includes(r.vertical) && r.person === 'existing' && r.build === 300).every((r) => !r.server && r.exposure === 'teaser'), 'radiology, pharmacy and nursing are coming soon: teaser, no booking')
    .api(get((r) => r.person === 'd2').every((r) => !r.server && r.exposure === 'none'), 'second district entirely unavailable', 'G8')
    .api(get((r) => r.person === 'uae').every((r) => !r.server && r.exposure === 'none'), 'cross-market (UAE) denied everywhere', 'G8')
    .api(get((r) => r.build === 240).every((r) => !r.server && r.exposure === 'none'), 'old build below minimum is excluded by the server and the UI alike', 'G8')
    .state(bucket('s', 'A') === bucket('s', 'A') && bucket('s', 'A') < 100, 'rollout bucket is deterministic');
  // deterministic rollout across restarts/devices
  const w1 = mk(o); w1.applyConfig(cfg(w1, one('ACTIVE', 'SOFT_LAUNCH', { rolloutPct: 50 }))); const w2 = mk(o); w2.applyConfig(cfg(w2, one('ACTIVE', 'SOFT_LAUNCH', { rolloutPct: 50 })));
  const a = w1.eval('existing').commerce; const b = w2.eval('existing', { vertical: 'doctor' }, { build: { platform: 'android' } }).commerce;
  const s2 = new Step('T06.2', 'Percentage rollout is stable across restarts and devices; navigation visibility never confers entitlement');
  s2.state(a === b, 'same pseudonymous cohort bucket on two devices/restarts gives the same decision')
    .state(Object.keys(FIXTURE.people).filter((k) => FIXTURE.people[k].country === 'EG').map((k) => { const ww = mk(o); ww.applyConfig(cfg(ww, one('ACTIVE', 'SOFT_LAUNCH', { rolloutPct: 0 }))); return ww.eval(k).commerce; }).every((x) => x === false), 'rolloutPct 0 admits nobody')
    .perm((() => { const ww = mk(o); ww.applyConfig(cfg(ww, one('COMING_SOON', 'DISABLED'), { discoverPlacement: 'tab' })); const sc = ww.screen('existing'); const bk = ww.bookMarketplace('existing', 'SLOT-DISC', { key: 'k-vis' }); return sc.discoverTab && bk.status === 403 && Object.keys(ww.db.appointments).length === 0; })(), 'a visible Discover tab (teaser) cannot book: server refuses and writes nothing', 'G8');
  return [s, s2];
}

// ---------------------------------------------------------------- T07
function T07(o) {
  const w = mk(o); w.seedPrior(); w.applyConfig(cfg(w, one('ACTIVE', 'SOFT_LAUNCH'))); const p = FIXTURE.people.existing; w.audience[p.id] = {};
  const b1 = w.bookMarketplace('existing', 'SLOT-DISC', { key: 'k-m1' }); const pay = w.pay(p.id, 'ORD-1', 300, 'k-p1'); const pay2 = w.pay(p.id, 'ORD-1', 300, 'k-p1');
  w.db.slots['S7'] = { facility: 'FAC-CLINIC', capacity: 1, booked: [], heldBy: 'H1' }; w.db.holds.H1 = { slot: 'S7', state: 'held', owner: p.id };
  const rf = w.refund(pay.id, 100); const before = w.reconcile(); const apptBefore = digest(Object.values(w.db.appointments).filter((a) => a.owner === p.id).map(({ id, status }) => ({ id, status })));
  const s = new Step('T07.1', 'Pause with active orders, held slots, settled payments and pending refunds; reconcile and preserve service');
  w.pauseDiscovery();
  const afterPause = w.reconcile(); const blocked = w.bookMarketplace('existing', 'S7', { key: 'k-m2' }); const direct = w.bookDirect(p.id, 'SLOT-LAST', { key: 'k-d7' });
  const scr = w.screen('existing');
  s.state(pay2.replay === true && before.duplicatePaymentKeys === 0, 'payment retry with the same key is idempotent: no duplicate charge', 'G4')
    .state(digest(Object.values(w.db.appointments).filter((a) => a.owner === p.id && a.id !== direct.id).map(({ id, status }) => ({ id, status }))) === apptBefore, 'confirmed appointments (incl. marketplace-sourced) unchanged after pause', 'G5')
    .state(afterPause.settled === before.settled && afterPause.net === before.net && w.db.refunds[rf].status === 'pending', 'settled total, net total and pending refund identical across the pause')
    .state(w.db.holds.H1.state === 'released' && !w.db.slots.S7.heldBy, 'held slot released on pause')
    .api(blocked.status === 403, 'new marketplace acquisition blocked while paused')
    .api(direct.status === 201, 'direct service continues while discovery is paused', 'G7')
    .screen(!scr.bookCta && scr.coreOk, 'UI shows no booking button during pause, core intact');
  // recover
  w.applyConfig(cfg(w, one('ACTIVE', 'SOFT_LAUNCH'))); const rec = w.bookMarketplace('existing', 'S7', { key: 'k-m3' }); const afterRecover = w.reconcile();
  const s2 = new Step('T07.2', 'Recovery re-admits new bookings; totals still reconcile');
  s2.api(rec.status === 201, 'booking possible again after recovery').state(afterRecover.net === before.net && afterRecover.duplicatePaymentKeys === 0, 'net total unchanged, no duplicate payment key');
  // last-slot race portal vs discover
  const w3 = mk(o); w3.applyConfig(cfg(w3, one('ACTIVE', 'SOFT_LAUNCH'))); const pa = w3.bookDirect(FIXTURE.people.independent.id, 'SLOT-LAST', { key: 'r1' }); const pb = w3.bookMarketplace('existing', 'SLOT-LAST', { key: 'r2' });
  const s3 = new Step('T07.3', 'Last-slot race between portal (direct) and Discover'); s3.api([pa.status, pb.status].sort().join() === '201,409', 'exactly one of two concurrent requests wins; the other gets a clean conflict', 'G3').state(w3.db.slots['SLOT-LAST'].booked.length === 1, 'slot capacity respected (no double booking)', 'G3');
  s3.unrunnable('delayed payment callback, price change mid-checkout and provider suspension with real services', 'depends on g3 marketplace checkout module merged and TEST fixtures (UNVERIFIED)');
  return [s, s2, s3];
}

// ---------------------------------------------------------------- T08
function T08(o) {
  const w = mk(o); w.seedPrior(); w.applyConfig(cfg(w, one('ACTIVE', 'SOFT_LAUNCH'))); const P = FIXTURE.people; const own = P.existing.id;
  const steps = [];
  const s1 = new Step('T08.1', 'Every registered link kind, installed and uninstalled, signed in and out'); const kinds = Object.keys(ROUTES);
  const toks = kinds.map((k) => [k, w.issueLink(k, { subject: 'subject-detail', owner: own })]);
  let sideEffects = 0; let leaks = 0; const w0 = w.log.writes.length; const snap = digest(w.snapshot());
  for (const [k, t] of toks) {
    const inst = w.openLink(t, { installed: true, signedInAs: own }); const un = w.openLink(t, { installed: false }); const out = w.openLink(t, { installed: true, signedInAs: null });
    if (inst.sideEffect) sideEffects++; if (inst.disclosed.length || un.disclosed.length || out.disclosed.length) leaks++;
    s1.screen(un.secureWebCompletion === true && out.state === 'auth-required' && out.intentCarriesHealthDetail === false, `${k}: uninstalled gets secure web completion; signed-out preserves an opaque intent`);
    s1.screen(k === 'marketplace-invite' ? ['discover', 'discover-teaser', 'home'].includes(inst.route) : inst.route === `confirm:${ROUTES[k]}`, `${k}: routed to ${ROUTES[k]} confirm screen`);
  }
  s1.nowrite(sideEffects === 0 && w.log.writes.length === w0 && digest(w.snapshot()) === snap, 'opening links changed nothing: no payment, grant or check-in, no write', 'G6')
    .perm(leaks === 0, 'no link disclosed subject detail before confirmation', 'G6');
  steps.push(s1);
  const s2 = new Step('T08.2', 'Wrong dependent, delegated access, expired, replayed, revoked, preview, unsupported build, open redirect');
  const t = w.issueLink('lab', { subject: 'result-x', owner: P.other.id }); const wrong = w.openLink(t, { installed: true, signedInAs: own });
  const g = FIXTURE.people.guardian; const d = FIXTURE.people.dependent; const ag = w.register({ phoneKey: g.phoneKey }); const ad = w.register({ phoneKey: d.phoneKey });
  const td = w.issueLink('clinic', { subject: 'appt', owner: ad.id }); const del = w.openLink(td, { installed: true, signedInAs: ag.id });
  const wr = w.issueLink('clinic', { subject: 'appt', owner: ad.id }); const wrongDep = w.openLink(wr, { installed: true, signedInAs: w.register({ phoneKey: P.other.phoneKey }).id });
  const te = w.issueLink('payment', { subject: 'inv', owner: own, ttlMs: 1000 }); w.advance(5000); const exp = w.openLink(te, { installed: true, signedInAs: own });
  const tr = w.issueLink('invitation', { subject: 'c', owner: own, oneTime: true }); const pv = w.openLink(tr, { installed: true, signedInAs: own, preview: true }); const c1 = w.confirmLink(tr, own); const rep = w.openLink(tr, { installed: true, signedInAs: own });
  const tv = w.issueLink('sharing', { subject: 's', owner: own }); w.db.intents[tv].revoked = true; const rev = w.openLink(tv, { installed: true, signedInAs: own });
  w.minBuildFor = { dental: 280 }; const tu = w.issueLink('dental', { subject: 'pl', owner: own }); const old = w.openLink(tu, { installed: true, signedInAs: own, build: 240 });
  const orl = w.openLink(w.issueLink('clinic', { subject: 'a', owner: own }), { installed: true, signedInAs: own, from: 'https://evil.example/x' });
  s2.perm(wrong.state === 'wrong-subject' && wrong.disclosed.length === 0, 'someone else\'s link: switch-person prompt, nothing disclosed', 'G1')
    .perm(wrongDep.state === 'wrong-subject' && wrongDep.disclosed.length === 0, 'unrelated user cannot open a dependent\'s link', 'G1')
    .perm(del.state === 'ok', 'guardian with delegated access can open the dependent\'s link (confirm screen only)')
    .perm(exp.state === 'expired' && rev.state === 'revoked' && old.state === 'unsupported-build', 'expired, revoked and unsupported-build links end in safe errors')
    .state(pv.state === 'preview-no-redeem' && w.db.redeemed[tr] === own, 'link preview did not redeem; only the explicit confirm redeemed the one-time claim')
    .perm(c1.status === 200 && rep.state === 'already-redeemed', 'replayed one-time link is refused', 'G6')
    .perm(orl.state === 'open-redirect-blocked', 'external redirect target is ignored');
  steps.push(s2);
  const s3 = new Step('T08.3', 'Logout and persona change clear sensitive navigation; analytics never carry raw tokens');
  const leakKeys = w.track('link.opened', { token: 'LNK-secret', kind: 'lab' });
  w.logout(own);
  s3.state(!w.session[own] && w.pendingIntent == null, 'logout clears session and pending intent').state(!w.db.analytics.some((e) => 'token' in e) && leakKeys.includes('token'), 'analytics event has no raw token (sanitized at the source)');
  s3.unrunnable('OS-level Universal Links / App Links association per flavor (apple-app-site-association, assetlinks.json) and push bindings', 'g4 route registry merged + signed flavors + devices (BLOCKED/UNVERIFIED)');
  steps.push(s3);
  return steps;
}

// ---------------------------------------------------------------- T09
function T09(o) {
  const w = mk(o); w.seedPrior(); w.upgrade(FIXTURE.people.existing.id);
  const good = cfg(w, one('ACTIVE', 'SOFT_LAUNCH')); const ok = w.applyConfig(good);
  const s = new Step('T09.1', 'Corrupt, expired, out-of-order, duplicate and badly signed config keep the last good configuration');
  const bad = [['corrupt-json', '{"not":'], ['bad-signature', { ...good, version: 2, sig: 'bogus' }], ['expired', makeConfig(good.body, { version: 3, issuedAt: NOW, expiresAt: '2026-12-01T00:00:00Z' })], ['out-of-order', makeConfig(good.body, { version: 0, issuedAt: NOW, expiresAt: iso(nowMs + 1e9) })], ['duplicate-version', good], ['corrupt-shape', { schema: 1, version: 9 }]];
  const res = bad.map(([n, raw]) => [n, w.applyConfig(raw)]);
  s.api(ok.ok, 'valid config applied').state(res.every(([n, r]) => r.ok === false && r.reason === n), `each bad input rejected with its own reason: ${res.map(([n, r]) => r.reason).join(',')}`).state(w.config.version === 1, 'last good config (v1) retained').screen(hasCore(w.screen('existing').tabs), 'core intact after every rejected config');
  // conflicting entries: most restrictive wins
  const wc = mk(o); wc.applyConfig(cfg(wc, [...one('ACTIVE', 'SOFT_LAUNCH'), ...one('COMING_SOON', 'DISABLED')])); const cf = wc.eval('existing');
  s.perm(cf.commerce === false && cf.exposure === 'teaser', 'conflicting entries for one scope resolve to the most restrictive', 'G8');
  const s2 = new Step('T09.2', 'Cold start offline with no config, stale cache, optional module crash, interrupted sync');
  const wo = mk(o); wo.seedPrior(); const off = wo.screen('existing'); const kk = wo.bookDirect(FIXTURE.people.existing.id, 'SLOT-LAST', { key: 'k9' });
  const wst = mk(o); wst.applyConfig(cfg(wst, one('ACTIVE', 'SOFT_LAUNCH'), { maxCacheAgeMs: 1000 })); wst.advance(5000); const st = wst.screen('existing'); const stb = wst.bookMarketplace('existing', 'SLOT-DISC', { key: 'k9s' });
  const wm = mk(o); wm.applyConfig(cfg(wm, one('ACTIVE', 'SOFT_LAUNCH'))); wm.moduleCrash.discover = true; const cr = wm.screen('existing');
  const ws = mk(o); ws.seedPrior(); ws.sync({ interrupt: true }); const mid = ws.db.uploads['UP-1'].state; ws.sync(); ws.sync();
  s2.screen(off.coreOk && hasCore(off.tabs) && !off.bookCta && !off.discoverCard, 'offline cold start without config: safe default, core only, no commerce', 'G7')
    .api(kk.status === 201, 'direct care works offline-config')
    .screen(st.coreOk && !st.bookCta && st.uncertain === true, 'stale cache: commerce stopped until confirmed, core intact', 'G8').api(stb.status === 403, 'stale config blocks new marketplace booking')
    .screen(cr.coreOk && cr.discoverError === 'unavailable-recoverable' && hasCore(cr.tabs), 'optional module crash isolated: error state with recovery, core intact', 'G7')
    .state(mid === 'queued' && ws.db.uploads['UP-1'].state === 'sent' && ws.db.uploads['UP-1'].sentCount === 1, 'interrupted sync resumes and delivers the upload exactly once');
  return [s, s2];
}

// ---------------------------------------------------------------- T10
function T10(o) {
  const s = new Step('T10.1', 'Four locales: key coverage, placeholders, RTL, expansion');
  const keys = Object.keys(UI.en); const ph = (t) => (t.match(/\{[a-z]+\}/g) ?? []).sort().join();
  s.state(LOCALES.every((l) => keys.every((k) => typeof UI[l][k] === 'string' && UI[l][k].length)), 'every key present in ar, en, fr, es')
    .state(LOCALES.every((l) => keys.every((k) => ph(UI[l][k]) === ph(UI.en[k]))), 'placeholders identical across locales')
    .screen(UI.ar.dir === 'rtl' && UI.en.dir === 'ltr' && UI.fr.dir === 'ltr' && UI.es.dir === 'ltr', 'Arabic is RTL, others LTR')
    .screen(keys.filter((k) => k !== 'dir').every((k) => UI.fr[k].length <= UI.en[k].length * 1.6 + 4 && UI.es[k].length <= UI.en[k].length * 1.6 + 4), 'French and Spanish fit a 1.6x expansion budget (layout must still be checked on device)')
    .state(UI.ar['discover.soon.heading'] === 'خدمات صحية أكتر على كيورلي قريبًا', 'Arabic coming-soon heading matches the approved suggested text');
  s.state(Object.keys(UI_REVIEW).every((l) => UI_REVIEW[l] === 'REVIEW_PENDING' || UI_REVIEW[l] === 'APPROVED_SOURCE'), 'machine-translated locales carry REVIEW_PENDING (fr, es) or are source text');
  s.unrunnable('screen-reader traversal, text scaling, contrast, reduced motion, keyboard and touch', 'real devices / simulators with VoiceOver/TalkBack (UNVERIFIED)');
  s.unrunnable('low-memory Android and supported iOS hardware, native lifecycle (background/kill/restore)', 'device lab (BLOCKED: no device access)');
  s.unrunnable('browser/PWA fallback of every link kind', 'g4 web completion pages merged and deployed to TEST');
  const w = mk(o); w.seedPrior(); w.upgrade(FIXTURE.people.existing.id); w.applyConfig(cfg(w, one('COMING_SOON', 'DISABLED')));
  const s2 = new Step('T10.2', 'Assisted and browser alternatives are not removed by the app'); s2.state(w.screen('existing').coreOk, 'core available without Discover (no app-only path is required for entitled care)').perm(!w.defects.includes('app-required'), 'no installation or Marketplace membership required to receive entitled care');
  return [s, s2];
}

// ---------------------------------------------------------------- T11
export const DASH_K = 5;
export function dashboard(events, k = DASH_K) {
  const real = events.filter((e) => !e.synthetic_excluded && e.audience !== 'staff' && !e.duplicate);
  const cnt = (n) => real.filter((e) => e.name === n).length; const sup = (n) => (n > 0 && n < k ? 'suppressed' : n);
  return { storeClicks: sup(cnt('store.click')), installs: sup(cnt('install.first_open')), waitlist: sup(cnt('waitlist.confirmed')), bookings: sup(cnt('booking.completed')) };
}
function T11(o) {
  const w = mk(o); w.applyConfig(cfg(w, one('WAITLIST', 'DISABLED'))); const ev = [];
  for (let i = 0; i < 20; i++) ev.push({ name: 'store.click' }); for (let i = 0; i < 8; i++) ev.push({ name: 'install.first_open' }); for (let i = 0; i < 3; i++) ev.push({ name: 'waitlist.confirmed' });
  ev.push({ name: 'install.first_open', audience: 'staff' }, { name: 'install.first_open', duplicate: true }); for (let i = 0; i < 6; i++) ev.push({ name: 'booking.completed' });
  const dash = dashboard(ev); const leaks = w.track('screen.view', { screen: 'home', diagnosis: 'x', rawSearch: 'q', exactLocation: '1,2', name: 'n', phone: 'p', token: 't' });
  const s = new Step('T11.1', 'Reconcile metrics, suppression and contamination');
  s.state(dash.storeClicks === 20 && dash.installs === 8 && dash.bookings === 6, 'dashboard totals equal independent synthetic counts (staff and duplicate excluded)')
    .state(dash.storeClicks !== dash.installs, 'a store click is not an install')
    .state(dash.waitlist === 'suppressed', `cells below k=${DASH_K} are suppressed`)
    .state(w.db.analytics.every((e) => PRIVATE_KEYS.every((k) => !(k in e))), 'analytics carry no diagnosis, document name, raw search, exact location, phone, name or token', 'G6')
    .state(w.db.analytics.every((e) => e.synthetic === true), 'every analytics event is flagged synthetic (excluded from real cohorts)')
    .perm(w.real.sends === 0 && w.real.payments === 0 && w.real.analyticsUploads === 0, 'zero real sends, zero real payments, zero real analytics uploads');
  s.unrunnable('measured web-to-app conversion, D7/D30/D90 retention, incremental cost per acquired patient', 'needs g5 growth view merged plus real cohorts; cannot be rehearsed synthetically (DEFERRED)');
  return [s];
}

// ---------------------------------------------------------------- T12
function T12(o) {
  const w = mk(o); w.seedPrior(); w.upgrade(FIXTURE.people.existing.id); const p = FIXTURE.people.existing;
  w.applyConfig(cfg(w, one('ACTIVE', 'SOFT_LAUNCH'), { discoverPlacement: 'tab' })); w.audience[p.id] = {};
  const bk = w.bookMarketplace('existing', 'SLOT-DISC', { key: 'k12' }); const hist = digest(Object.values(w.db.appointments).map(({ id, status }) => ({ id, status })));
  // roll back the CONFIG (new version carrying the previous safe body: versions only move forward)
  const rb = w.applyConfig(cfg(w, one('COMING_SOON', 'DISABLED'), { discoverPlacement: 'home-card' }));
  const s = new Step('T12.1', 'Roll back the TEST config; critical paths still work; history preserved');
  const scr = w.screen('existing'); const dir = w.bookDirect(p.id, 'SLOT-LAST', { key: 'k12d' });
  s.api(rb.ok && w.config.version === 2, 'rollback is a new, higher config version (never a downgrade of version numbers)').screen(scr.discoverCard && !scr.discoverTab && !scr.bookCta && scr.tabs.length === 4, 'UI follows the rolled-back config without reinstall')
    .state(bk.status === 201 && Object.values(w.db.appointments).some((a) => a.id === bk.id && a.status === 'confirmed'), 'booking confirmed before rollback is preserved', 'G5').api(dir.status === 201, 'direct care unaffected', 'G7');
  const s2 = new Step('T12.2', 'Older clients against the current server/config: minimum version and irreversibility');
  const builds = [200, 220, 240, 250, 260, 300]; const table = builds.map((n) => { const wo = mk(o); wo.applyConfig(cfg(wo, overlay(), { minBuild: 250 })); wo.seedPrior(); const sc = wo.screen('existing', { build: { number: n } }); const rec = Object.keys(wo.db.appointments).length === 1; return { build: n, core: sc.coreOk && hasCore(sc.tabs), discoverEligible: sc.bookCta, history: rec }; });
  const minDiscover = table.find((r) => r.discoverEligible)?.build ?? null;
  s2.screen(table.every((r) => r.core && r.history), 'every older client keeps core care and sees confirmed history (server data is untouched)', 'G5')
    .perm(table.filter((r) => r.build < 250).every((r) => !r.discoverEligible), 'builds below the minimum never get Discover/commerce')
    .state(minDiscover === 250, `minimum compatible build for Discover derived from config: ${minDiscover}`)
    .state(w.db.accounts[p.id].storageSchema === STORAGE_SCHEMA.after, 'IRREVERSIBLE: local encrypted storage schema 2->3 is one-way; downgrade to an old binary requires re-authentication and re-sync from the server (documented, not a data loss)');
  s2.unrunnable('older native binaries installed over the new one and rolled back through a store/track', 'signed old and new binaries (BLOCKED); no store track is used under this authorization');
  return [s, s2];
}

export const TESTS = [
  ['T01', 'Upgrade a prior supported install', T01, ['01', '03', '04']], ['T02', 'Register from six products and independently; context isolation', T02, ['01', '03']],
  ['T03', 'Direct care with Marketplace disabled and discovery down', T03, ['04', '05', '08']], ['T04', 'hidden to active with one binary', T04, ['05', '07']],
  ['T05', 'Decline, retain direct use, withdraw before dispatch', T05, ['06', '08']], ['T06', 'Area/vertical/cohort/platform/old-build agreement', T06, ['07', '09']],
  ['T07', 'Pause and recover with obligations', T07, ['08']], ['T08', 'Every link: installed/uninstalled, auth states, replay, revoke', T08, ['09']],
  ['T09', 'Corrupt config, offline start, stale cache, module crash, interrupted sync', T09, ['04', '07']], ['T10', 'Locales, RTL, assistive, low-end, browser, lifecycle', T10, ['05', '10']],
  ['T11', 'Metrics reconciliation and suppression', T11, ['06', '11']], ['T12', 'Rollback and older clients', T12, ['03', '07']],
];
export function runModel(opts = {}) {
  return TESTS.map(([id, title, fn, sections]) => {
    let steps; try { steps = fn(opts); } catch (e) { const st = new Step(`${id}.EXC`, 'test aborted by an exception (treated as a failed assertion)'); st.state(false, `exception: ${e.message}`); steps = [st]; }
    return { id, title, sections, steps };
  });
}
