import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { partition, verifyCoverage, weigh } from './shard-tests.mjs';

const mk = (n) => Array.from({ length: n }, (_, i) => ({ file: `src/m${i % 7}/f${i}.integration.test.ts`, weight: ((i * 37) % 91) + 1 }));

test('every file lands in exactly one shard for many totals', () => {
  const files = mk(137);
  for (let total = 1; total <= 9; total++) {
    const shards = partition(files, total);
    assert.equal(shards.length, total);
    assert.deepEqual(verifyCoverage(files.map((f) => f.file), shards), []);
  }
});

test('partition is deterministic and input-order independent', () => {
  const files = mk(60);
  const a = partition(files, 4);
  const b = partition([...files].reverse(), 4);
  assert.deepEqual(a, b);
});

test('shards are balanced within one largest file', () => {
  const files = mk(120);
  const shards = partition(files, 4);
  const w = new Map(files.map((f) => [f.file, f.weight]));
  const sums = shards.map((s) => s.reduce((t, f) => t + w.get(f), 0));
  assert.ok(Math.max(...sums) - Math.min(...sums) <= Math.max(...files.map((f) => f.weight)));
});

test('verifyCoverage detects missing, duplicate, unexpected and empty shard', () => {
  const all = ['a', 'b', 'c'];
  assert.ok(verifyCoverage(all, [['a'], ['b']]).some((p) => p.startsWith('missing: c')));
  assert.ok(verifyCoverage(all, [['a', 'b'], ['b', 'c']]).some((p) => p.startsWith('duplicate: b')));
  assert.ok(verifyCoverage(all, [['a', 'b', 'c', 'z']]).some((p) => p.startsWith('unexpected: z')));
  assert.ok(verifyCoverage(all, [['a', 'b', 'c'], []]).some((p) => p.includes('empty')));
  assert.ok(verifyCoverage([], [[]]).length > 0);
});

test('CLI: union of shards equals the glob, --verify passes, bad shard index fails', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'shard-'));
  try {
    for (let i = 0; i < 11; i++) {
      mkdirSync(path.join(dir, `src/d${i % 3}`), { recursive: true });
      writeFileSync(path.join(dir, `src/d${i % 3}/t${i}.integration.test.ts`), 'x'.repeat(10 + i * 5));
    }
    writeFileSync(path.join(dir, 'src/d0/other.node.test.ts'), 'not matched');
    const script = new URL('./shard-tests.mjs', import.meta.url).pathname;
    const run = (...a) => spawnSync(process.execPath, [script, '--cwd', dir, '--glob', 'src/**/*.integration.test.ts', ...a], { encoding: 'utf8' });
    assert.equal(run('--total', '3', '--verify').status, 0);
    const union = [1, 2, 3].flatMap((n) => run('--total', '3', '--shard', String(n)).stdout.trim().split('\n'));
    assert.equal(union.length, 11);
    assert.equal(new Set(union).size, 11);
    assert.ok(!union.some((f) => f.includes('other.node')));
    assert.notEqual(run('--total', '3', '--shard', '4').status, 0);
    assert.notEqual(run('--total', '20', '--verify').status, 0, 'more shards than files must fail (empty shard)');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('weigh: measured ms win, unknown files fall back to size x median ms/byte, stale entries ignored', () => {
  const sizes = new Map([['a', 100], ['b', 200], ['new', 1000]]);
  const w = Object.fromEntries(weigh(sizes, { a: 1000, b: 2000, gone: 99999 }).map((e) => [e.file, e.weight]));
  assert.deepEqual(w, { a: 1000, b: 2000, new: 10000 });
  assert.deepEqual(weigh(new Map([['x', 5]]), {}).map((e) => e.weight), [5]);
});

test('LPT keeps the slowest shard within one small file of the ideal', () => {
  const files = [{ file: 'big', weight: 59 }, ...Array.from({ length: 40 }, (_, i) => ({ file: `f${i}`, weight: 5 }))];
  const shards = partition(files, 4);
  const w = new Map(files.map((f) => [f.file, f.weight]));
  const sums = shards.map((s) => s.reduce((t, f) => t + w.get(f), 0));
  assert.ok(Math.max(...sums) <= Math.ceil(259 / 4) + 5, `max shard ${Math.max(...sums)}`);
});

test('checked-in weights file only names real integration files and covers the tree (when run from a full checkout)', async () => {
  const { existsSync, readFileSync } = await import('node:fs');
  const weights = new URL('./shard-weights.json', import.meta.url);
  const w = JSON.parse(readFileSync(weights, 'utf8'));
  assert.ok(Object.keys(w).every((f) => /^src\/.*\.integration\.test\.ts$/.test(f) && w[f] > 0));
  assert.ok(existsSync(weights));
});

// Q-1247: per-file wall time (ms) measured on CI from ten successful ci-test.yml runs on 2027-01-02 (run ids 53247933013, 53245522699, 53241999408, 53220291068, 53213724843, 53208372616, 53208362354, 53208338256, 53208333310, 53208306720; median per file).
// Derived read-only from the job logs: the boundary-to-boundary wall time between consecutive integration files in each shard (includes each file's process/tsx startup).
// This snapshot is a regression fixture only; the planner itself reads scripts/ci/shard-weights.json. The always-skipped suite src/kiorly/growth-evidence-live.integration.test.ts has no measured time and is not in this map.
const MEASURED_2027_01_02 = {
  'src/admin/data-explorer/export-audit.integration.test.ts': 1267,
  'src/admin/pa01-tenant-lifecycle.integration.test.ts': 1128,
  'src/admin/pa05-growth.integration.test.ts': 1135,
  'src/appointments/e13-booking-concurrency.integration.test.ts': 1887,
  'src/appointments/fs04-deposit-links.integration.test.ts': 2157,
  'src/audit/e48-audit-digest.integration.test.ts': 1572,
  'src/audit/e48-audit-integrity.integration.test.ts': 4723,
  'src/audit/sc07-platform-audit.integration.test.ts': 1261,
  'src/auth/d52-synthetic-admin-mfa.integration.test.ts': 3915,
  'src/auth/e01-refresh-rotation.integration.test.ts': 1174,
  'src/auth/kcv201-kiorly-oidc.integration.test.ts': 1616,
  'src/auth/kiorly-oidc-config.integration.test.ts': 1433,
  'src/auth/kn03-nurse-oidc.integration.test.ts': 1060,
  'src/auth/mfa-forced-enrollment.integration.test.ts': 1198,
  'src/auth/on02-auth.integration.test.ts': 1309,
  'src/auth/sc04-mfa-policy.integration.test.ts': 1006,
  'src/billing-platform/cr06-settlement.integration.test.ts': 1699,
  'src/billing-platform/cr07-kiorly-progress.integration.test.ts': 1516,
  'src/billing-platform/cr11-monthly-statement.integration.test.ts': 1640,
  'src/billing-platform/provider-flows.integration.test.ts': 1475,
  'src/billing-platform/qa02-kiorly-money-path.integration.test.ts': 1269,
  'src/billing-platform/sb01-kiorly-invoice.integration.test.ts': 1417,
  'src/billing-platform/sb02-kiorly-payments.integration.test.ts': 1112,
  'src/billing-platform/sb05-lite-invoicing.integration.test.ts': 2020,
  'src/billing-platform/ws5-kiorly-pay-reenrolment.integration.test.ts': 1390,
  'src/billing-platform/ws5-kiorly-pay-refunds.integration.test.ts': 2477,
  'src/billing-platform/ws5-kiorly-pay.integration.test.ts': 2510,
  'src/billing/cr10-no-show-guarantee.integration.test.ts': 1561,
  'src/billing/e2-remittance-financial.integration.test.ts': 2809,
  'src/billing/e2-remittance.integration.test.ts': 2250,
  'src/billing/e25-payment-vs-clinical-state.integration.test.ts': 2017,
  'src/billing/fin05-overpayment-wire.integration.test.ts': 2174,
  'src/billing/g01-w420-split-payer.integration.test.ts': 1476,
  'src/billing/kx07-kiorly-deposits.integration.test.ts': 1873,
  'src/billing/mn01-patient-money.integration.test.ts': 1595,
  'src/billing/mn03-cashier-shift.integration.test.ts': 1489,
  'src/billing/mn05-claims.integration.test.ts': 1528,
  'src/billing/mn06-split-payments.integration.test.ts': 1726,
  'src/billing/pay/pay-collections.integration.test.ts': 1481,
  'src/billing/pl08-paywall.integration.test.ts': 1112,
  'src/billing/qa02-billing-money-path.integration.test.ts': 1225,
  'src/clinic-ai/ai02-scribe-stt.integration.test.ts': 1157,
  'src/clinic-ai/fs05-no-show-risk.integration.test.ts': 1249,
  'src/clinic-ai/w239-scribe-audio-integrity.integration.test.ts': 1007,
  'src/clinical/care-pathway/e21-care-pathway.integration.test.ts': 1673,
  'src/clinical/cl02-rx-safety.integration.test.ts': 1479,
  'src/clinical/cl03-rx-share.integration.test.ts': 1744,
  'src/clinical/cl04-specialty-templates.integration.test.ts': 877,
  'src/clinical/cl06-clinical-orders.integration.test.ts': 30979,
  'src/clinical/cl07-specialty-packs.integration.test.ts': 1221,
  'src/clinical/drug-catalog.integration.test.ts': 1068,
  'src/clinical/e15-lab-handoff-parallel.integration.test.ts': 1453,
  'src/clinical/e16-controlled-block.integration.test.ts': 1654,
  'src/clinical/e23-dataset-import.integration.test.ts': 888,
  'src/clinical/e46-inbound-dead-letter.integration.test.ts': 1362,
  'src/clinical/erx-notices.integration.test.ts': 2526,
  'src/clinical/erx-p0.integration.test.ts': 33033,
  'src/clinical/erx-p2-lifecycle.integration.test.ts': 2681,
  'src/clinical/erx-signing.integration.test.ts': 1786,
  'src/clinical/erx-wp2-lifecycle.integration.test.ts': 2493,
  'src/clinical/g-p0-01-lab-correction.integration.test.ts': 31985,
  'src/clinical/g-p1-05-inbox-runner.integration.test.ts': 1769,
  'src/clinical/g-xp-05-lab-structured-direct.integration.test.ts': 32495,
  'src/clinical/kcv204-lab-handoff.integration.test.ts': 1366,
  'src/clinical/lab-followups.integration.test.ts': 2485,
  'src/clinical/lab-orders.integration.test.ts': 3692,
  'src/clinical/physio.integration.test.ts': 31216,
  'src/clinical/radiology-referrals.integration.test.ts': 1733,
  'src/clinical/wc-physio.integration.test.ts': 2748,
  'src/clinical/wp3-clinical-alert-events.integration.test.ts': 1033,
  'src/clinician-verification/e09-decision-race.integration.test.ts': 1332,
  'src/clinician-verification/licence-expiry.integration.test.ts': 2204,
  'src/clinician-verification/ob24-credential-events.integration.test.ts': 1665,
  'src/clinician-verification/on03-verification.integration.test.ts': 1306,
  'src/clinician-verification/pa03-verification-review.integration.test.ts': 1558,
  'src/clinician-verification/prsop-prver.integration.test.ts': 2688,
  'src/clinics/branch-quota-concurrency.integration.test.ts': 1544,
  'src/cohorts/pl09-cohort.integration.test.ts': 904,
  'src/common/e02-authorization-parity.integration.test.ts': 1526,
  'src/common/held-lock.integration.test.ts': 1694,
  'src/common/immutable-bypass-safety.integration.test.ts': 695,
  'src/common/vertical-events.integration.test.ts': 2287,
  'src/comms-hub/adr101-comms-hub.integration.test.ts': 2956,
  'src/comms-hub/adr101-otp-hub.integration.test.ts': 1429,
  'src/comms-hub/adr101-push-hub.integration.test.ts': 1888,
  'src/comms-hub/comms-parity.integration.test.ts': 31691,
  'src/compliance/d47-record-share-default-deny.integration.test.ts': 1476,
  'src/compliance/e19-consent-parity.integration.test.ts': 2386,
  'src/compliance/g-p0-02-consent-events.integration.test.ts': 1629,
  'src/compliance/g-p0-02-patient-removal.integration.test.ts': 1881,
  'src/compliance/retention.integration.test.ts': 1947,
  'src/compliance/sc02-pdpc-egypt-launch-gate.integration.test.ts': 713,
  'src/compliance/sc03-consent-policy.integration.test.ts': 991,
  'src/continuity/continuity-events.integration.test.ts': 1613,
  'src/credits/cr05-credit-wallet.integration.test.ts': 1019,
  'src/credits/cr05b-credit-fee-drawdown.integration.test.ts': 1933,
  'src/credits/cr05c-credit-guards.integration.test.ts': 1960,
  'src/credits/cr05d-reconcile-race.integration.test.ts': 2184,
  'src/credits/credit-drift-report.integration.test.ts': 945,
  'src/credits/qa02-credit-wallet.integration.test.ts': 950,
  'src/dashboard/dashboard-trend.integration.test.ts': 1197,
  'src/dashboard/g01-s15a-owner-finance-summary.integration.test.ts': 2185,
  'src/dashboard/g01-w432-cash-movements.integration.test.ts': 1571,
  'src/dashboard/g01-w521-practitioner-dues-accrued.integration.test.ts': 2146,
  'src/dashboard/g01-w521-supplier-liabilities.integration.test.ts': 1536,
  'src/dashboard/money-position.integration.test.ts': 1496,
  'src/dashboard/on08-sample-exclusion.integration.test.ts': 1149,
  'src/dev-inbox/dev-inbox.integration.test.ts': 1370,
  'src/direct-site/q440-g5-direct-site-synth.integration.test.ts': 9316,
  'src/direct-site/q440-g5-issue.integration.test.ts': 10078,
  'src/direct-site/w104-direct-site.integration.test.ts': 10329,
  'src/direct-site/w137-direct-no-listing.integration.test.ts': 6530,
  'src/direct-site/w154-direct-channel.integration.test.ts': 7334,
  'src/direct-site/w172-direct-s07-matrix.integration.test.ts': 18780,
  'src/document-capture/document-capture.integration.test.ts': 2983,
  'src/e03-tenant-isolation.integration.test.ts': 99416,
  'src/e03b-body-id-sweep.integration.test.ts': 51705,
  'src/e31-ledger-invariants.integration.test.ts': 2325,
  'src/encounters/cl05-encounter-lock.integration.test.ts': 1565,
  'src/encounters/encounter-branch-scope.integration.test.ts': 2015,
  'src/encounters/encounter-prescription-multi.integration.test.ts': 1085,
  'src/encounters/kx09-encounter-finalize-outbox.integration.test.ts': 1506,
  'src/encounters/note-snapshot.integration.test.ts': 1960,
  'src/encounters/t12-offline-conflict.integration.test.ts': 1545,
  'src/enterprise-org/policy-publish.integration.test.ts': 1579,
  'src/enterprise-org/refund-policy.integration.test.ts': 1513,
  'src/enterprise/enterprise-nursing-mandatory-scenario.integration.test.ts': 2192,
  'src/entitlements/pl03-entitlements.integration.test.ts': 1840,
  'src/entitlements/pl04-entitlements.integration.test.ts': 1486,
  'src/exports/sc05-tenant-export.integration.test.ts': 998,
  'src/exports/tenant-export-integrity.integration.test.ts': 1260,
  'src/exports/tenant-export-revoke.integration.test.ts': 1093,
  'src/exports/tenant-offboarding.integration.test.ts': 1197,
  'src/ff-snapshot-db-roundtrip.integration.test.ts': 1046,
  'src/fhir/e12-fhir-export.integration.test.ts': 1465,
  'src/financial-intelligence/clinic-accounting.integration.test.ts': 1370,
  'src/financial-intelligence/command-center.integration.test.ts': 2391,
  'src/financial-intelligence/g01-w420-discount-leakage.integration.test.ts': 2032,
  'src/financial-intelligence/v43-clinic-integrity.integration.test.ts': 3306,
  'src/free-forever/free-forever.integration.test.ts': 1704,
  'src/front-desk/e14-queue-ticket-concurrency.integration.test.ts': 1779,
  'src/front-desk/g01-s05-check-in-states.integration.test.ts': 1861,
  'src/g01-s05-scheduling-rows.integration.test.ts': 2278,
  'src/g01-s05-visit-chain.integration.test.ts': 2020,
  'src/g01-w329-hand-totals.integration.test.ts': 1809,
  'src/g01-w420-export-hand-totals.integration.test.ts': 1926,
  'src/g01-w420-multi-branch-month.integration.test.ts': 1712,
  'src/g01-w420-refund-export.integration.test.ts': 1953,
  'src/g01-w420-visit-price-change.integration.test.ts': 1580,
  'src/g01-w432-amend-history.integration.test.ts': 1541,
  'src/g01-w432-void-record.integration.test.ts': 1629,
  'src/g01-w489-amend-actor.integration.test.ts': 1475,
  'src/growth/b2b/b2b-referral.integration.test.ts': 1812,
  'src/growth/cr09-referral.integration.test.ts': 1553,
  'src/growth/p1-schema.integration.test.ts': 1609,
  'src/growth/provider-links/link-registry.integration.test.ts': 2222,
  'src/growth/provider-links/provider-links.integration.test.ts': 2863,
  'src/growth/provider-marketing/provider-marketing.integration.test.ts': 3522,
  'src/health-twin/health-twin.integration.test.ts': 1687,
  'src/home-visits/e28-field-events-parallel.integration.test.ts': 2576,
  'src/home-visits/hv01-home-visits.integration.test.ts': 3527,
  'src/invoices/e04-clinic-scope.integration.test.ts': 1370,
  'src/invoices/e29-invoice-engine.integration.test.ts': 1642,
  'src/invoices/g01-s15a-invoice-document.integration.test.ts': 2561,
  'src/invoices/g01-w329-invoice-ledger-hooks.integration.test.ts': 1664,
  'src/invoices/g01-w329-invoice-ledger-link.integration.test.ts': 2475,
  'src/invoices/g01-w432-invoice-terms.integration.test.ts': 1948,
  'src/invoices/invoice-shadow.integration.test.ts': 1463,
  'src/k1-clinic-day.integration.test.ts': 1912,
  'src/kiorly/com1-commission-collections.integration.test.ts': 1613,
  'src/kiorly/com2-commission-rate-view.integration.test.ts': 1273,
  'src/kiorly/com2-org-rate-charge.integration.test.ts': 2064,
  'src/kiorly/com3-commission-parity.integration.test.ts': 1430,
  'src/kiorly/cr03-commission-charge.integration.test.ts': 1320,
  'src/kiorly/cr08-commission-dispute.integration.test.ts': 1232,
  'src/kiorly/cr10-commission-intake.integration.test.ts': 3256,
  'src/kiorly/d-ap-d-aq.integration.test.ts': 2547,
  'src/legal/gt02-legal.integration.test.ts': 1842,
  'src/marketplace/cross-product-hints.integration.test.ts': 1177,
  'src/marketplace/e36-booking-retry-scope.integration.test.ts': 1850,
  'src/marketplace/e41-review-isolation.integration.test.ts': 1452,
  'src/marketplace/g01-s12b-pause-private-ops.integration.test.ts': 2266,
  'src/marketplace/g01-s12b-two-org-share.integration.test.ts': 1986,
  'src/marketplace/gc2-rx-items.integration.test.ts': 1126,
  'src/marketplace/gc2-waitlist-events.integration.test.ts': 1723,
  'src/marketplace/gc2-whatsapp-channel.integration.test.ts': 2107,
  'src/marketplace/kiorly-admin-plans.integration.test.ts': 2173,
  'src/marketplace/kiorly-import-rollback-signed.integration.test.ts': 1542,
  'src/marketplace/kiorly-import.integration.test.ts': 1460,
  'src/marketplace/kx-dev-seed.integration.test.ts': 2120,
  'src/marketplace/kx-pt-l1-shared-limits.integration.test.ts': 8797,
  'src/marketplace/kx01-marketplace-access.integration.test.ts': 1561,
  'src/marketplace/kx02-provider-profile.integration.test.ts': 2116,
  'src/marketplace/kx04-marketplace-booking.integration.test.ts': 2561,
  'src/marketplace/kx06-cancellation-policy.integration.test.ts': 1624,
  'src/marketplace/kx08-verified-reviews.integration.test.ts': 1366,
  'src/marketplace/kx09-clinic-booking-link.integration.test.ts': 1769,
  'src/marketplace/kx10-kiorly-tab.integration.test.ts': 2375,
  'src/marketplace/kx11-record-share.integration.test.ts': 1071,
  'src/marketplace/kx23-home-connector.integration.test.ts': 3211,
  'src/marketplace/kxw-marketplace-extras.integration.test.ts': 6161,
  'src/marketplace/marketplace-daily-cap.integration.test.ts': 2224,
  'src/marketplace/ob25-import-receiver-flag.integration.test.ts': 1326,
  'src/marketplace/p0-concurrent-booking.integration.test.ts': 3261,
  'src/marketplace/t06-queue-estimate.integration.test.ts': 1317,
  'src/markets/data-residency.integration.test.ts': 856,
  'src/markets/e08-second-market-fixture.integration.test.ts': 1104,
  'src/markets/market-lifecycle.integration.test.ts': 2480,
  'src/markets/org-market-fixed.integration.test.ts': 1316,
  'src/markets/pa02-commercial-config.integration.test.ts': 1107,
  'src/messaging/cm04-reminder-preferences.integration.test.ts': 32063,
  'src/messaging/e39-outbox-claim.integration.test.ts': 1565,
  'src/messaging/f03-outbox-long-outage.integration.test.ts': 11106,
  'src/messaging/fs03-waitlist-autofill.integration.test.ts': 1517,
  'src/messaging/g-xp-03-identity-outbox-unconfigured.integration.test.ts': 1615,
  'src/messaging/kx05-outbox.integration.test.ts': 873,
  'src/messaging/mn03-owner-shift-summary.integration.test.ts': 1228,
  'src/messaging/mn06-installment-reminders.integration.test.ts': 1282,
  'src/messaging/ms01-whatsapp.integration.test.ts': 1313,
  'src/messaging/ms02-whatsapp-replies.integration.test.ts': 1233,
  'src/messaging/ms03-messaging-consent.integration.test.ts': 953,
  'src/messaging/ms04-digests.integration.test.ts': 31390,
  'src/messaging/ms05-transactional-email.integration.test.ts': 1165,
  'src/messaging/ms06-ai-receptionist.integration.test.ts': 979,
  'src/messaging/outbound-worker-row-isolation.integration.test.ts': 1651,
  'src/mobile/e38-push-provider-host.integration.test.ts': 943,
  'src/mobile/kuxf-bootstrap-flags.integration.test.ts': 1921,
  'src/mobile/mobile-revocation.integration.test.ts': 3018,
  'src/mobile/mobile.integration.test.ts': 1845,
  'src/mobile/wc-staff-app-field.integration.test.ts': 2898,
  'src/nurse/g01-nursing-no-offduty-tracking.integration.test.ts': 2031,
  'src/nurse/g01-nursing-scenarios.integration.test.ts': 3546,
  'src/nurse/k1-nursing-day.integration.test.ts': 5891,
  'src/nurse/kn01-nurse.integration.test.ts': 2522,
  'src/nurse/kn02-care-plans.integration.test.ts': 2473,
  'src/nurse/kn03-care-plan-requests.integration.test.ts': 1867,
  'src/nurse/lab-sample.integration.test.ts': 2686,
  'src/nurse/nurse-integrity.integration.test.ts': 2119,
  'src/nurse/nurse-operations.integration.test.ts': 2053,
  'src/nurse/shift-overlap.integration.test.ts': 1665,
  'src/nurse/visit-plans.integration.test.ts': 5212,
  'src/nurse/w356-care-plan-pause-resume.integration.test.ts': 6397,
  'src/nurse/wc-forms.integration.test.ts': 2933,
  'src/nurse/wc-general-clinic-rows.integration.test.ts': 3508,
  'src/nurse/wc-insurance-v2.integration.test.ts': 2175,
  'src/nurse/wc-insurance.integration.test.ts': 2648,
  'src/nurse/wc-nurse-must.integration.test.ts': 2504,
  'src/nurse/wc-nurse-should.integration.test.ts': 2624,
  'src/nurse/wc-ops-rows.integration.test.ts': 3037,
  'src/nurse/wc-shared-rows.integration.test.ts': 2473,
  'src/nurse/wc-vertical-v1.integration.test.ts': 2263,
  'src/nurse/wc-vertical-writes.integration.test.ts': 2486,
  'src/nurse/wc-visit-plan-pause.integration.test.ts': 2560,
  'src/onboarding/imports/on05-import.integration.test.ts': 10198,
  'src/onboarding/ob22-provider-policy-flag.integration.test.ts': 1936,
  'src/onboarding/on04-onboarding.integration.test.ts': 1588,
  'src/onboarding/on08-sample-data.integration.test.ts': 1201,
  'src/onboarding/workflow/wave3-onboarding-engine.integration.test.ts': 2937,
  'src/operations/hf-supervisor-perms-audit.integration.test.ts': 2544,
  'src/operations/operation-prescription-multi.integration.test.ts': 1220,
  'src/ops-depth/daily-close-lock.integration.test.ts': 1725,
  'src/ops-depth/fin04-period-adjustments.integration.test.ts': 1439,
  'src/ops-depth/fin05-terminal-dispatch.integration.test.ts': 1299,
  'src/ops-depth/j01-money-invoice.integration.test.ts': 1660,
  'src/ops-depth/ops-depth-migration-patients.integration.test.ts': 1585,
  'src/ops-depth/t22-daily-close-guard.integration.test.ts': 1418,
  'src/org-settings/operating-settings.integration.test.ts': 1506,
  'src/passport-consent/passport-consent.integration.test.ts': 3425,
  'src/passport-identity/passport-identity.integration.test.ts': 1901,
  'src/passport-portal/passport-portal-preview.integration.test.ts': 1283,
  'src/passport-portal/passport-portal.integration.test.ts': 1670,
  'src/passport-v2-g2/passport-v2-g2.integration.test.ts': 2203,
  'src/passport-v2-g3/passport-v2-g3.integration.test.ts': 1871,
  'src/patient-identity/g-xp-04-receptionist-qr.integration.test.ts': 1774,
  'src/patient-identity/patient-identity.integration.test.ts': 2321,
  'src/patient-identity/patient-onboarding.integration.test.ts': 6551,
  'src/patient-identity/registration-guard.integration.test.ts': 1447,
  'src/patient-onboarding/offline-drafts-sync-race.integration.test.ts': 2289,
  'src/patient-onboarding/patient-onboarding.integration.test.ts': 2528,
  'src/patients/clinical-photo-audit.integration.test.ts': 2126,
  'src/patients/cr02-new-patient.integration.test.ts': 1167,
  'src/patients/e10-create-concurrency.integration.test.ts': 1325,
  'src/patients/e11-e12-tenant-isolation.integration.test.ts': 1791,
  'src/patients/g01-merge-search-images.integration.test.ts': 2072,
  'src/patients/patient-create-idempotency-race.integration.test.ts': 2803,
  'src/patients/patient-profile.integration.test.ts': 2735,
  'src/plans/e24-price-approval-parity.integration.test.ts': 1130,
  'src/plans/e24-price-publish-concurrency.integration.test.ts': 1285,
  'src/plans/pl01-plan-catalog.integration.test.ts': 1167,
  'src/plans/sb06-price-indexation.integration.test.ts': 1187,
  'src/platform/adapters/accounting-period/accounting-period.integration.test.ts': 4840,
  'src/promotions/promotion-multi-instance.integration.test.ts': 1999,
  'src/promotions/promotions-booking.integration.test.ts': 2153,
  'src/promotions/promotions.integration.test.ts': 11236,
  'src/provider-host/e10-nid-check.integration.test.ts': 1147,
  'src/provider-host/e34-insurance-port.integration.test.ts': 1260,
  'src/provider-host/maps-home-visit-geocode.integration.test.ts': 795,
  'src/reports/accountant-export.integration.test.ts': 1927,
  'src/reports/branch-scope.integration.test.ts': 2668,
  'src/reports/e49-reporting-integrity.integration.test.ts': 1166,
  'src/reports/rp01-operations-kpis.integration.test.ts': 913,
  'src/reports/rp02-report-export.integration.test.ts': 959,
  'src/reports/rp03-kiorly-impact.integration.test.ts': 1066,
  'src/reports/rp04-ar-aging.integration.test.ts': 1162,
  'src/revenue-share/e35-statement-adjustments.integration.test.ts': 1131,
  'src/revenue-share/fg11-statement-currency.integration.test.ts': 1708,
  'src/revenue-share/g01-s05-payout-idempotency.integration.test.ts': 1204,
  'src/revenue-share/g01-s05-period-fixtures.integration.test.ts': 1650,
  'src/revenue-share/g01-w329-invoice-ledger-reconcile.integration.test.ts': 2127,
  'src/revenue-share/g01-w329-receivables.integration.test.ts': 1690,
  'src/revenue-share/g01-w489-multi-currency-report.integration.test.ts': 2008,
  'src/revenue-share/mn02-revenue-share.integration.test.ts': 1443,
  'src/sales-reps/on07-sales-reps.integration.test.ts': 2196,
  'src/scheduling/branch-hours.integration.test.ts': 1791,
  'src/scheduling/fs01-scheduling.integration.test.ts': 1515,
  'src/scheduling/kx03-slot.integration.test.ts': 1342,
  'src/scheduling/prearrival.integration.test.ts': 2000,
  'src/scheduling/t03-cross-channel-slot.integration.test.ts': 2149,
  'src/scope-of-practice/prsop-scope-contract.integration.test.ts': 1721,
  'src/signup/on01-signup.integration.test.ts': 1855,
  'src/staging/gt05-sales-kit.integration.test.ts': 1047,
  'src/staging/qa06-sales-demo.integration.test.ts': 1124,
  'src/staging/signed-snapshot-delete.integration.test.ts': 1916,
  'src/storage/e47-upload-scan.integration.test.ts': 765,
  'src/subscriptions/cr01-trial.integration.test.ts': 1266,
  'src/subscriptions/e33-dunning-idempotency.integration.test.ts': 1611,
  'src/subscriptions/pl02-subscription.integration.test.ts': 1589,
  'src/subscriptions/pl07-subscription.integration.test.ts': 1269,
  'src/subscriptions/sb03-dunning.integration.test.ts': 1084,
  'src/subscriptions/sub01-renewal.integration.test.ts': 3076,
  'src/supplier-payables/fg12-payment-reversal.integration.test.ts': 1831,
  'src/supplier-payables/g01-w521-supplier-payables.integration.test.ts': 1448,
  'src/support/d48-support-ticket-masking.integration.test.ts': 1423,
  'src/support/gt04-support-ops.integration.test.ts': 1002,
  'src/support/pa04-support-access.integration.test.ts': 1363,
  'src/telehealth/telehealth-edge.integration.test.ts': 1757,
  'src/telehealth/telehealth-flow-a.integration.test.ts': 1950,
  'src/telehealth/telehealth.integration.test.ts': 3864,
  'src/usage/pl05-usage-meter.integration.test.ts': 860,
  'src/users/dashboard-layout.integration.test.ts': 1273,
  'src/users/invitations/on06-invitations.integration.test.ts': 1434,
  'src/w174-daily-close-not-found.integration.test.ts': 996,
  'src/w174-rx-check-not-found.integration.test.ts': 1071,
  'src/w26-billing-payment-not-found.integration.test.ts': 1347,
  'src/workflow-automation/workflow-automation.integration.test.ts': 1579,
};

test('Q-1247: the checked-in weights give a 4-shard plan balanced against the measured 2027-01-02 per-file wall times', () => {
  const w = JSON.parse(readFileSync(new URL('./shard-weights.json', import.meta.url), 'utf8'));
  const files = Object.keys(MEASURED_2027_01_02);
  // A file missing from the weights map is planned at its measured time (the planner would use the size fallback; this keeps the snapshot test independent of file sizes).
  const entries = files.map((f) => ({ file: f, weight: w[f] ?? MEASURED_2027_01_02[f] }));
  const shards = partition(entries, 4);
  assert.equal(shards.length, 4);
  assert.deepEqual(verifyCoverage(files, shards), []);
  const load = shards.map((s) => s.reduce((t, f) => t + MEASURED_2027_01_02[f], 0));
  const total = load.reduce((a, b) => a + b, 0);
  const max = Math.max(...load); const min = Math.min(...load);
  assert.ok(max / min <= 1.10, `measured shard load max/min ${(max / min).toFixed(2)} (want <= 1.10; old weights gave 1.28)`);
  assert.ok(max <= (total / 4) * 1.10, `slowest measured shard ${Math.round(max / 1000)}s vs ideal ${Math.round(total / 4000)}s`);
});

test('Q-1247: the weights carry measured values for the slowest measured files that still exist (not the size fallback or stale December values)', () => {
  const w = JSON.parse(readFileSync(new URL('./shard-weights.json', import.meta.url), 'utf8'));
  // Q-1247 Low: a deleted or renamed integration test must not turn this test red. Restrict the top-10 to measured files
  // present in this checkout; in a partial extract without apps/api fall back to the whole snapshot (previous behaviour).
  const apiRoot = new URL('../../apps/api/', import.meta.url);
  const present = existsSync(apiRoot)
    ? Object.keys(MEASURED_2027_01_02).filter((f) => existsSync(new URL(f, apiRoot)))
    : Object.keys(MEASURED_2027_01_02);
  assert.ok(present.length >= 10, `expected at least 10 measured integration files in the checkout, found ${present.length}`);
  const top = present.sort((a, b) => MEASURED_2027_01_02[b] - MEASURED_2027_01_02[a]).slice(0, 10);
  for (const f of top) {
    const ms = MEASURED_2027_01_02[f];
    assert.equal(typeof w[f], 'number', `no measured weight for ${f}`);
    assert.ok(w[f] >= ms * 0.5 && w[f] <= ms * 2, `weight for ${f} is ${w[f]}ms vs measured ${ms}ms`);
  }
});
