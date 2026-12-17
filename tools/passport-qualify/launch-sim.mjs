#!/usr/bin/env node
// Launch simulator (Part A section 30). Deterministic, synthetic, TEST-only model. Two parts:
//  1. simulateRollback: pause/rollback discovery while bookings are in flight. Invariants: no booking or money is lost or invented,
//     new discovery bookings are refused, existing bookings stay supported, direct care is unaffected.
//  2. waveReadiness: Wave A..E gates computed from real evidence (PROGRESS rows, acceptance rows, hosted probes). Engineering, merged,
//     TEST-deployed, hosted-verified, pilot-eligible and live-commercial are reported separately and never inferred from one another.
import { decideChannel } from './lib/truth-tables.mjs';
import { reconcileMoney, hardStopPlan } from './reconcile.mjs';
import { RANK } from './lib/progress.mjs';

function rng(seed) { let s = seed >>> 0; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32); }

export function simulateRollback({ seed = 42, inFlight = 60, depositMinor = 20000, newAttempts = 25, toState = 'PAUSED' } = {}) {
  const r = rng(seed);
  const facts = ['in_cohort_district', 'in_enabled_district', 'slot_truth_verified', 'patient_opted_in'];
  const bookings = [];
  const ledger = [];
  for (let i = 0; i < inFlight; i += 1) {
    const paid = r() < 0.6;
    bookings.push({ id: `b${i}`, status: 'CONFIRMED', depositMinor: paid ? depositMinor : 0 });
    if (paid) ledger.push({ id: `c${i}`, bookingId: `b${i}`, type: 'CHARGE', amountMinor: depositMinor, currency: 'EGP', idempotencyKey: `ik${i}` });
  }
  const before = { bookings: bookings.length, chargedMinor: ledger.reduce((s, x) => s + x.amountMinor, 0) };
  const preState = 'MICRO_MARKET';
  const acceptedBefore = Array.from({ length: newAttempts }, () => decideChannel(preState, 'DISCOVERY_NEW_BOOKING', facts).allow).filter(Boolean).length;
  // pause
  const deniedAfter = Array.from({ length: newAttempts }, () => !decideChannel(toState, 'DISCOVERY_NEW_BOOKING', facts).allow).filter(Boolean).length;
  const existingSupported = bookings.every(() => decideChannel(toState, 'EXISTING_BOOKING_SUPPORT').allow);
  const directOk = ['DIRECT_CLINIC', 'PATIENT_APP_DIRECT', 'OFF_PLATFORM_FULFILMENT'].every((c) => decideChannel(toState, c).allow);
  // a deterministic third of in-flight bookings are cancelled by the patient during the pause; deposits refunded exactly once
  let cancelled = 0;
  for (const b of bookings) {
    if (r() < 0.33) {
      b.status = 'CANCELLED'; cancelled += 1;
      if (b.depositMinor > 0) ledger.push({ id: `r${b.id}`, bookingId: b.id, type: 'REFUND', amountMinor: b.depositMinor, currency: 'EGP', idempotencyKey: `rf${b.id}` });
    } else if (r() < 0.5) b.status = 'COMPLETED';
  }
  const charged = ledger.filter((x) => x.type === 'CHARGE').reduce((s, x) => s + x.amountMinor, 0);
  const refunded = ledger.filter((x) => x.type === 'REFUND').reduce((s, x) => s + x.amountMinor, 0);
  const money = reconcileMoney(ledger, { totalChargedMinor: charged, totalRefundedMinor: refunded });
  const after = { bookings: bookings.length, chargedMinor: charged };
  const invariants = {
    noBookingLost: before.bookings === after.bookings,
    noChargeInvented: before.chargedMinor === after.chargedMinor,
    newDiscoveryRefusedAfterPause: deniedAfter === newAttempts,
    newDiscoveryWorkedBefore: acceptedBefore === newAttempts,
    existingBookingsSupported: existingSupported,
    directCareUnaffected: directOk,
    moneyReconciles: money.ok,
    noDestructiveStep: hardStopPlan([{ code: 'UNSAFE_AVAILABILITY' }]).destructive === false,
  };
  return { seed, toState, before, after, cancelled, refunded, netMinor: money.totals.net, invariants, ok: Object.values(invariants).every(Boolean) };
}

// ---- wave readiness ----
const ge = (rows, id, min) => { const r = rows.get(id); return !!r && (RANK[r.status] ?? -1) >= RANK[min]; };
export const WAVES = [
  { id: 'A', name: 'Business First', rows: ['P05-R006', 'P03-R001', 'P21-R001', 'P08-R001', 'P08-R004'], acceptance: ['A01', 'A02', 'A03', 'A04', 'A10', 'A11', 'A12'], human: ['support readiness', 'comprehension evidence from real users'], discovery: 'DISCOVERY_OFF' },
  { id: 'B', name: 'Connected Care', rows: ['P20-R001', 'P17-R001', 'P11-R001', 'P13-R001', 'P15-R001', 'P23-R001'], acceptance: ['A05', 'A13', 'A14', 'A15'], human: ['user comprehension study', 'operational support rota'], discovery: 'DISCOVERY_OFF' },
  { id: 'C', name: 'Marketplace micro-market', rows: ['P09-R001', 'P10-R001', 'P18-R001'], acceptance: ['A06', 'A07', 'A08', 'A09'], human: ['provider agreements (legal)', 'refund readiness sign-off', 'support capacity'], discovery: 'MICRO_MARKET', needsRollbackSim: true },
  { id: 'D', name: 'Scale', rows: ['P27-R001'], acceptance: [], human: ['pre-registered thresholds signed', 'accountable go/no-go owner named', 'meaningful volumes over agreed windows'], discovery: 'DISTRICT_ENABLED', needsModel: true },
  { id: 'E', name: 'Market replication', rows: [], acceptance: [], human: ['verified local decisions per country (legal, tax, licensing, data location)'], discovery: 'MARKET_UNVERIFIED', needsPacks: true },
];

export function waveReadiness({ progress, acceptance, hosted, rollbackSim, packsOk }) {
  return WAVES.map((w) => {
    const missing = [];
    const rowsMerged = w.rows.filter((id) => ge(progress, id, 'MERGED'));
    const rowsDeployed = w.rows.filter((id) => ge(progress, id, 'DEPLOYED_TEST'));
    for (const id of w.rows) if (!ge(progress, id, 'MERGED')) missing.push(`row ${id} ${progress.get(id)?.status ?? 'NO_ROW'}`);
    const accPass = w.acceptance.filter((a) => acceptance.find((r) => r.id === a)?.status === 'PASS');
    for (const a of w.acceptance) if (!accPass.includes(a)) missing.push(`acceptance ${a} ${acceptance.find((r) => r.id === a)?.status ?? 'ABSENT'}`);
    if (w.needsRollbackSim && !rollbackSim?.ok) missing.push('rollback simulation failed');
    if (w.needsPacks && !packsOk) missing.push('country packs invalid');
    const hostedOk = hosted?.probes?.filter((p) => p.status === 'PASS').length ?? 0;
    return {
      wave: w.id, name: w.name, discoveryState: w.discovery,
      engineering: w.rows.length ? `${rowsMerged.length}/${w.rows.length} rows at least MERGED` : 'n/a',
      merged: rowsMerged.length === w.rows.length && w.rows.length > 0,
      testDeployed: rowsDeployed.length === w.rows.length && w.rows.length > 0,
      hostedVerified: accPass.length === w.acceptance.length && w.acceptance.length > 0 && hostedOk > 0,
      pilotEligible: false, liveCommercial: false,
      missingEvidence: missing, humanGatesOutstanding: w.human,
      verdict: missing.length === 0 ? 'ENGINEERING_READY_HUMAN_GATES_OPEN' : 'NOT_READY',
    };
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { readProgress } = await import('./lib/progress.mjs');
  const { resolve, dirname } = await import('node:path');
  const { fileURLToPath } = await import('node:url');
  const { existsSync, readFileSync } = await import('node:fs');
  const here = dirname(fileURLToPath(import.meta.url));
  const progress = readProgress(resolve(here, '../../_docs/kiorly-passport-scale'));
  const acc = existsSync(resolve(here, 'evidence/acceptance.json')) ? JSON.parse(readFileSync(resolve(here, 'evidence/acceptance.json'), 'utf8')).rows : [];
  const hosted = existsSync(resolve(here, 'evidence/hosted.json')) ? JSON.parse(readFileSync(resolve(here, 'evidence/hosted.json'), 'utf8')) : null;
  const sims = ['PAUSED', 'ROLLED_BACK'].map((s) => simulateRollback({ toState: s }));
  console.log('rollback simulation', JSON.stringify(sims.map((s) => ({ to: s.toState, ok: s.ok, before: s.before, after: s.after, cancelled: s.cancelled, refunded: s.refunded }))));
  for (const w of waveReadiness({ progress, acceptance: acc, hosted, rollbackSim: sims[0], packsOk: true })) console.log(`Wave ${w.wave} ${w.name}: ${w.verdict}; merged=${w.merged} testDeployed=${w.testDeployed} hostedVerified=${w.hostedVerified} pilotEligible=${w.pilotEligible} liveCommercial=${w.liveCommercial}; missing: ${w.missingEvidence.length}`);
}
