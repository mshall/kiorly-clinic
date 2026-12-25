// W550 (TEST only, MOCK only): signed end-to-end proof of the `pay-owner` port. Runs INSIDE the Provider container with the Provider's installed platform library, the Provider's own pair secret and its
// caller name, against the Marketplace service (the Pay owner). It never opens a database connection, never sets PAY_OWNER_PORT_REMOTE, and prints only step names, HTTP statuses, error codes and booleans:
// no secret, no URL, no id, no row value. Synthetic tenant references only (`w550-*`, `ph:w550*`); no real person, money or message.
const path = require('path');
const { createRequire } = require('module');
const req = createRequire(process.cwd() + '/');
const root = path.dirname(req.resolve('@kiorly/platform/package.json'));
const L = require(root + '/dist/pay-owner-port/pay-owner-port-public.js');
const S = require(root + '/dist/service-ports/service-ports-public.js');
const D = require(root + '/dist/common/ports/port-definitions.js');
const run = String(process.env.RUN || '').replace(/[^0-9]/g, '');
const withIntents = process.env.W550_INTENTS === 'yes';
if (!run) { console.log('abort no-run-id'); process.exit(2); }
const DEF = D.PORT_DEFS['pay-owner'];
const mk = (over) => new S.HttpPortTransport({ env: Object.assign({}, process.env, over || {}) });
const rp = new L.RemotePayOwnerPort(mk());
const P = 'provider', A = 'w550-a', B = 'w550-b', PA = 'ph:w550a', PB = 'ph:w550b';
let pass = 0, fail = 0;
const say = (step, ok, extra) => { if (ok) pass++; else fail++; console.log('RESULT step=' + step + ' pass=' + (ok ? 'yes' : 'no') + (extra ? ' ' + extra : '')); };
const att = async (f) => { try { return { ok: true, r: await f() }; } catch (e) { return { ok: false, status: e && e.status, code: e && e.code }; } };
const err = (a) => 'status=' + a.status + ' code=' + a.code;
const link = (tenant, token, amount, key) => ({ product: P, tenantRef: tenant, idempotencyKey: key, token: token, amountMinor: amount, currency: 'EGP', externalRef: 'w550-' + run });

async function main() {
  console.log('mode=' + rp.mode + ' lib=' + (typeof L.RemotePayOwnerPort) + ' intents=' + (withIntents ? 'yes' : 'no'));
  // 1 pay link of tenant A, replay with the SAME key and body, same key with another body
  const tokA = 'w550pl' + run + 'a';
  const k1 = 'w550-' + run + '-pl-a1';
  const s1 = await att(() => rp.createPayLink(link(A, tokA, 1000, k1)));
  say('1-create-pay-link', s1.ok && s1.r.token === tokA && s1.r.tenantRef === A, s1.ok ? 'status=' + s1.r.status : err(s1));
  const s2 = await att(() => rp.createPayLink(link(A, tokA, 1000, k1)));
  say('2-replay-same-key-same-body', s2.ok && s1.ok && s2.r.token === s1.r.token && s2.r.expiresAt === s1.r.expiresAt, s2.ok ? 'same_answer=' + (s1.ok && s2.r.expiresAt === s1.r.expiresAt) : err(s2));
  const s3 = await att(() => rp.createPayLink(link(A, tokA, 2000, k1)));
  say('3-same-key-other-body', !s3.ok && s3.status === 409, s3.ok ? 'unexpected-ok' : err(s3));
  // 4 the same token claimed by another tenant under a new key: never revealed, never created
  const s4 = await att(() => rp.createPayLink(link(B, tokA, 1000, 'w550-' + run + '-pl-b1')));
  say('4-other-tenant-same-token', !s4.ok && (s4.status === 404 || s4.status === 409), s4.ok ? 'unexpected-ok' : err(s4));

  if (withIntents) {
    const refO = 'w550ord' + run;
    const ko = 'w550-' + run + '-oi-a1';
    const oi = { product: P, tenantRef: PA, idempotencyKey: ko, kind: 'ORDER', reference: refO, purpose: 'PHARMACY', sub: 'w550sub', amountMinor: 1500, currency: 'EGP' };
    const s5 = await att(() => rp.createIntent(oi));
    say('5-create-order-intent', s5.ok && !!s5.r.paymentId && s5.r.tenantRef === PA && s5.r.amountMinor === 1500, s5.ok ? 'status=' + s5.r.status + ' purpose=' + s5.r.purpose : err(s5));
    const s6 = await att(() => rp.createIntent(oi));
    say('6-replay-intent-one-payment', s6.ok && s5.ok && s6.r.paymentId === s5.r.paymentId, s6.ok ? 'same_payment=' + (s5.ok && s6.r.paymentId === s5.r.paymentId) : err(s6));
    const s7 = await att(() => rp.createIntent(Object.assign({}, oi, { amountMinor: 1600 })));
    say('7-intent-same-key-other-body', !s7.ok && s7.status === 409, s7.ok ? 'unexpected-ok' : err(s7));
    if (s5.ok) {
      const pid = s5.r.paymentId;
      const g1 = await att(() => rp.getIntent({ product: P, tenantRef: PA, paymentId: pid }));
      say('8-owner-tenant-reads-own-payment', g1.ok && !!g1.r && g1.r.paymentId === pid, g1.ok ? 'found=' + !!g1.r : err(g1));
      const g2 = await att(() => rp.getIntent({ product: P, tenantRef: PB, paymentId: pid }));
      say('9-other-tenant-read-answers-as-missing', g2.ok && g2.r === null, g2.ok ? 'null=' + (g2.r === null) : err(g2));
      const r1 = await att(() => rp.refund({ product: P, tenantRef: PB, idempotencyKey: 'w550-' + run + '-rf-b1', paymentId: pid, reason: 'w550 cross tenant probe' }));
      say('10-other-tenant-refund-404', !r1.ok && r1.status === 404 && r1.code === 'PAY_OWNER_NOT_FOUND', r1.ok ? 'unexpected-ok' : err(r1));
      const r2 = await att(() => rp.refund({ product: P, tenantRef: PA, idempotencyKey: 'w550-' + run + '-rf-a1', paymentId: pid, reason: 'w550 synthetic cleanup' }));
      say('11-owner-tenant-refund', r2.ok, r2.ok ? 'outcome=' + r2.r.outcome + ' status=' + r2.r.status : err(r2));
      const r3 = await att(() => rp.refund({ product: P, tenantRef: PA, idempotencyKey: 'w550-' + run + '-rf-a1', paymentId: pid, reason: 'w550 synthetic cleanup' }));
      say('12-refund-replay-same-answer', r3.ok && r2.ok && r3.r.refundId === r2.r.refundId && r3.r.outcome === r2.r.outcome, r3.ok ? 'same_refund=' + (r2.ok && r3.r.refundId === r2.r.refundId) : err(r3));
    }
  } else {
    console.log('SKIP steps=5-12 reason=owner-psp-mode-is-not-sandbox-fake (no payment intent created)');
  }

  // 13 card data: refused on the caller side before any network call, and by the owner when a caller skips its own check
  const clientRefusal = await att(() => rp.createPayLink(Object.assign(link(A, 'w550pc' + run, 1000, 'w550-' + run + '-pc-1'), { cardNumber: 'x' })));
  say('13a-card-key-refused-by-caller', !clientRefusal.ok && clientRefusal.code === 'PAY_OWNER_CARD_DATA_REFUSED', clientRefusal.ok ? 'unexpected-ok' : err(clientRefusal));
  const t = mk();
  const pan = ['4111', '1111', '1111', '1111'].join('');
  const rawKey = await att(() => t.call(DEF, 'createPayLink', Object.assign(link(A, 'w550pk' + run, 1000, 'w550-' + run + '-pk-1'), { cardNumber: 'x' }), 'w550-' + run + '-pk-1'));
  say('13b-card-key-refused-by-owner', !rawKey.ok && rawKey.status === 400 && rawKey.code === 'PAY_OWNER_CARD_DATA_REFUSED', rawKey.ok ? 'unexpected-ok' : err(rawKey));
  const rawPan = await att(() => t.call(DEF, 'createPayLink', Object.assign(link(A, 'w550pn' + run, 1000, 'w550-' + run + '-pn-1'), { externalRef: pan }), 'w550-' + run + '-pn-1'));
  say('13c-card-number-value-refused-by-owner', !rawPan.ok && rawPan.status === 400 && rawPan.code === 'PAY_OWNER_CARD_DATA_REFUSED', rawPan.ok ? 'unexpected-ok' : err(rawPan));

  // 14 the allow-list and the signature
  const other = await att(() => mk({ SEPARATION_PORT_CALLER: 'w550-other' }).call(DEF, 'getIntent', { product: P, tenantRef: A, paymentId: 'w550none' }, undefined));
  say('14-caller-not-on-allow-list', !other.ok && other.status === 403, other.ok ? 'unexpected-ok' : err(other));
  const badSecret = await att(() => mk({ SEPARATION_PORT_SECRET: 'w550'.repeat(10), SEPARATION_PORT_SECRET_PREVIOUS: '' }).call(DEF, 'getIntent', { product: P, tenantRef: A, paymentId: 'w550none' }, undefined));
  say('15-wrong-pair-secret-refused', !badSecret.ok && (badSecret.status === 401 || badSecret.status === 403), badSecret.ok ? 'unexpected-ok' : err(badSecret));
  const miss = await att(() => rp.getIntent({ product: P, tenantRef: A, paymentId: 'w550none' + run }));
  say('16-unknown-payment-reads-as-missing', miss.ok && miss.r === null, miss.ok ? 'null=' + (miss.r === null) : err(miss));
  console.log('NOT_RUN requestPayout reason=owner-wide-sweep-until-the-tenant-scoped-run-exists');
  console.log('SUMMARY pass=' + pass + ' fail=' + fail);
  process.exit(fail ? 1 : 0);
}
main().catch((e) => { console.log('abort ' + (e && e.name) + ' ' + (e && e.code)); process.exit(3); });
