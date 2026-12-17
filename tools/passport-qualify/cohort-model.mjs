#!/usr/bin/env node
// Editable sensitivity model for the Part A illustrative forecast (section 27). Everything here is MODELLED, never observed growth.
// Baseline (the brief): 30 new providers per month, 100 registrations per active provider-month, 25% duplicates, 50% activation, 20% opt-in,
// immediate full-month participation, no attrition, twelve months  =>  2,340 provider-months, 87,750 activations, 17,550 potential opt-ins.
// Onboarding lag, churn, repeated invitations, unverified contacts and booking conversion are separate parameters, each defaulting to
// "off" in the baseline so the brief's number is reproduced exactly.
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const BASELINE = Object.freeze({
  months: 12, newProvidersPerMonth: 30, registrationsPerProviderMonth: 100,
  duplicateRate: 0.25, activationRate: 0.5, optInRate: 0.2,
  onboardingLagMonths: 0, monthlyProviderChurn: 0,        // separate drivers
  unverifiedContactRate: 0,                                  // share of activations lost to unverified contacts
  invitationsPerActivation: 1,                               // repeated invitations (messaging cost driver, does not add people)
  bookingConversionOfOptIns: 0,                              // first completed marketplace booking per opted-in person
  costPerInvitationMinor: 0, supportMinorPerActivation: 0,   // minor units (e.g. piastres)
});

export function model(params = {}) {
  const p = { ...BASELINE, ...params };
  let providerMonths = 0;
  const monthly = [];
  for (let m = 1; m <= p.months; m += 1) {
    let active = 0;
    for (let c = 1; c <= m; c += 1) {
      const start = c + p.onboardingLagMonths;           // first participating month of cohort c
      if (m < start) continue;
      const age = m - start;                              // 0 in the first participating month
      active += p.newProvidersPerMonth * (1 - p.monthlyProviderChurn) ** age;
    }
    providerMonths += active;
    monthly.push({ month: m, activeProviders: active });
  }
  const registrations = providerMonths * p.registrationsPerProviderMonth;
  const unique = registrations * (1 - p.duplicateRate);
  const activations = unique * p.activationRate * (1 - p.unverifiedContactRate);
  const optIns = activations * p.optInRate;
  const firstBookings = optIns * p.bookingConversionOfOptIns;
  const invitations = unique * p.invitationsPerActivation;
  const messagingMinor = invitations * p.costPerInvitationMinor;
  const costMinor = messagingMinor + activations * p.supportMinorPerActivation;
  return {
    label: 'MODELLED: not observed growth', params: p, providerMonths, registrations, uniquePeople: unique, activations, optIns, firstBookings,
    invitations, costPerActivationMinor: activations > 0 ? costMinor / activations : null, monthly,
  };
}

export const SCENARIOS = {
  brief: {},
  conservative: { onboardingLagMonths: 2, monthlyProviderChurn: 0.04, unverifiedContactRate: 0.2, activationRate: 0.4, optInRate: 0.1, duplicateRate: 0.3, invitationsPerActivation: 2.5, bookingConversionOfOptIns: 0.15 },
  expected: { onboardingLagMonths: 1, monthlyProviderChurn: 0.02, unverifiedContactRate: 0.1, activationRate: 0.5, optInRate: 0.2, duplicateRate: 0.25, invitationsPerActivation: 1.8, bookingConversionOfOptIns: 0.3 },
  peak: { onboardingLagMonths: 0, monthlyProviderChurn: 0, unverifiedContactRate: 0.05, activationRate: 0.6, optInRate: 0.3, duplicateRate: 0.2, invitationsPerActivation: 1.2, bookingConversionOfOptIns: 0.45, newProvidersPerMonth: 45 },
};

export const fmt = (n) => Math.round(n).toLocaleString('en-US');
export function table() {
  return Object.entries(SCENARIOS).map(([name, o]) => { const r = model(o); return { scenario: name, providerMonths: Math.round(r.providerMonths * 10) / 10, registrations: Math.round(r.registrations), uniquePeople: Math.round(r.uniquePeople), activations: Math.round(r.activations), optIns: Math.round(r.optIns), firstBookings: Math.round(r.firstBookings) }; });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const rows = table();
  console.log('MODELLED, not observed growth. Parameters are editable in tools/passport-qualify/cohort-model.mjs (BASELINE, SCENARIOS).');
  console.table(rows);
  const dir = resolve(dirname(fileURLToPath(import.meta.url)), 'evidence');
  mkdirSync(dir, { recursive: true });
  writeFileSync(resolve(dir, 'cohort-model.csv'), ['scenario,providerMonths,registrations,uniquePeople,activations,optIns,firstBookings', ...rows.map((r) => Object.values(r).join(','))].join('\n') + '\n');
}
