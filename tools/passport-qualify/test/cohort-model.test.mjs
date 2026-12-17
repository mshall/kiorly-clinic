import test from 'node:test';
import assert from 'node:assert/strict';
import { model, SCENARIOS } from '../cohort-model.mjs';

test('the brief forecast reproduces exactly: 2,340 provider-months, 87,750 activations, 17,550 opt-ins', () => {
  const r = model();
  assert.equal(r.providerMonths, 2340);
  assert.equal(Math.round(r.registrations), 234000);
  assert.equal(Math.round(r.uniquePeople), 175500);
  assert.equal(Math.round(r.activations), 87750);
  assert.equal(Math.round(r.optIns), 17550);
  assert.match(r.label, /MODELLED/);
});

test('each driver moves the result in the right direction and independently', () => {
  const base = model().activations;
  assert.ok(model({ onboardingLagMonths: 2 }).activations < base);
  assert.ok(model({ monthlyProviderChurn: 0.05 }).activations < base);
  assert.ok(model({ unverifiedContactRate: 0.2 }).activations < base);
  assert.equal(Math.round(model({ unverifiedContactRate: 0.2 }).activations), Math.round(base * 0.8));
  assert.equal(model({ invitationsPerActivation: 3 }).activations, base, 'repeated invitations never add people');
  assert.equal(model({ bookingConversionOfOptIns: 0.5 }).firstBookings, model().optIns * 0.5);
});

test('lag of one month is exactly one cohort-month fewer per cohort (hand calculated)', () => {
  // cohorts 1..12 participate from month c+1: (12-c) months each => 30 * (11+10+...+0) = 30*66 = 1980
  assert.equal(model({ onboardingLagMonths: 1 }).providerMonths, 1980);
});

test('scenarios are ordered conservative <= expected <= peak on activations', () => {
  const a = (n) => model(SCENARIOS[n]).activations;
  assert.ok(a('conservative') < a('expected') && a('expected') < a('peak'));
});

test('cost per activation is null without cost inputs being meaningful and positive with them', () => {
  assert.equal(model().costPerActivationMinor, 0);
  assert.ok(model({ costPerInvitationMinor: 50, supportMinorPerActivation: 100 }).costPerActivationMinor > 100);
});
