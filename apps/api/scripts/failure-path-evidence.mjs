#!/usr/bin/env node
/**
 * G-P1-06 (Clinic part): REVIEWED test pointers for the failure paths of the six user flows (platform/traceability/user-flow-registry.json),
 * replacing the keyword candidates for the Clinic. Each scenario lists the Clinic test files that really exercise it (relevance reviewed
 * by reading the tests), the verdict, and which product owns any part the Clinic cannot test. `--run` executes every listed file on the
 * private database in DATABASE_URL (must be a test_* / e2e_* database) and writes Docs/evidence/failure-path-evidence.json with the commit,
 * the timestamp and the per-file result. Nothing here touches a shared or live database.
 *
 * Verdicts: COVERED (the Clinic part is fully exercised), PARTIAL (the Clinic part is exercised; the rest belongs to the named owner),
 * NOT_CLINIC (the scenario is another product's; the candidate Clinic pointers were not relevant).
 */
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const api = join(dirname(fileURLToPath(import.meta.url)), "..");
const S = (verdict, files, note = "", owner = null) => ({ verdict, files, note, ...(owner ? { otherOwner: owner } : {}) });

export const REVIEWED = {
  "F1-dup-replay": S("COVERED", ["src/patient-identity/patient-identity.integration.test.ts", "src/onboarding/imports/on05-import.node.test.ts", "src/patient-onboarding/patient-onboarding.integration.test.ts"], "submission idempotency key replay, in-file and existing-patient duplicates, offline replay"),
  "F1-conflict": S("COVERED", ["src/patient-identity/identity-core.node.test.ts", "src/patient-identity/patient-identity.integration.test.ts"], "conflicts go to review; link only to ONE staff-picked patient, never auto-merged"),
  "F1-invalid-token": S("COVERED", ["src/patient-identity/patient-identity.integration.test.ts"], "expired, revoked, used and foreign registration links answer REGISTRATION_LINK_UNAVAILABLE (candidate pointer was a Kiorly OIDC test)"),
  "F1-cross-tenant": S("COVERED", ["src/e03-tenant-isolation.integration.test.ts", "src/patient-identity/patient-identity.integration.test.ts"]),
  "F1-import-dry-run": S("COVERED", ["src/onboarding/imports/import-identity.node.test.ts", "src/patient-identity/patient-onboarding.integration.test.ts"]),
  "F1-offline-draft": S("COVERED", ["src/patient-onboarding/patient-onboarding.integration.test.ts", "src/patient-onboarding/patient-onboarding.node.test.ts"], "plus web e2e onboarding-offline (sign-out wipe fixed 2 Dec)"),
  "F1-guardian": S("COVERED", ["src/patient-identity/onboarding-phase1b.node.test.ts"], "the two identity-event pointers were not relevant and are dropped"),
  "F1-consent-revoked": S("COVERED", ["src/compliance/g-p0-02-consent-events.integration.test.ts", "src/compliance/g-p0-02-patient-removal.integration.test.ts"], "revocation cancels queued shares, dispatcher re-checks, deletion and merge withdraw and publish", "kiorly-marketplace, kiorly-lab, kiorly-radiology, kiorly-pharmacy act on PatientConsentRevoked"),
  "F2-hold-expiry": S("PARTIAL", ["src/marketplace/gc2-waitlist-events.integration.test.ts"], "Clinic waitlist hold expiry", "kiorly-marketplace (marketplace booking holds)"),
  "F2-slot-race": S("COVERED", ["src/appointments/e13-booking-concurrency.integration.test.ts", "src/marketplace/kx04-marketplace-booking.integration.test.ts", "src/messaging/fs03-waitlist-autofill.integration.test.ts"], "candidate pointer (slot performance) replaced by the real race tests"),
  "F2-idempotent-retry": S("COVERED", ["src/kiorly/cr10-commission-intake.integration.test.ts", "src/marketplace/kx04-marketplace-booking.integration.test.ts"], "same idempotency key in parallel creates one booking"),
  "F2-reschedule": S("PARTIAL", ["src/marketplace/edge-policy-boundaries.node.test.ts", "src/marketplace/kx06-cancellation-policy.integration.test.ts"], "window and limit edges; reschedule flow through Kiorly", "kiorly-marketplace (patient-side reschedule)"),
  "F2-cancel-refund": S("COVERED", ["src/marketplace/kx06-booking-policy.node.test.ts", "src/marketplace/kx06-cancellation-policy.integration.test.ts", "src/billing/kx07-kiorly-deposits.integration.test.ts"]),
  "F2-no-show": S("COVERED", ["src/appointments/fs04-deposit-links.integration.test.ts", "src/home-visits/hv01-home-visits.integration.test.ts"], "an unsafe home-visit abort is never a no-show (HVSAF04)"),
  "F2-waitlist": S("COVERED", ["src/marketplace/gc2-waitlist-events.integration.test.ts", "src/messaging/fs03-waitlist-autofill.integration.test.ts"]),
  "F2-timezone": S("COVERED", ["src/growth/provider-marketing/shareable-slots.node.test.ts", "src/scheduling/kx03-slot-engine.node.test.ts"]),
  "F2-resource-conflict": S("COVERED", ["src/scheduling/kx03-slot-engine.node.test.ts", "src/appointments/e13-booking-concurrency.integration.test.ts"]),
  "F2-stale-listing": S("NOT_CLINIC", [], "the promotions pointer was not relevant", "kiorly-marketplace (listing cache)"),
  "F2-standalone": S("COVERED", ["src/feature-flags/ff04-feature-guard.node.test.ts", "src/marketplace/kiorly-connect.node.test.ts", "src/messaging/g-xp-03-identity-outbox-unconfigured.integration.test.ts"], "no Kiorly target: events wait, nothing breaks"),
  "F3-controlled": S("COVERED", ["src/clinical/e16-erx-claims.node.test.ts", "src/clinical/erx-policy.node.test.ts"]),
  "F3-expiry": S("PARTIAL", ["src/clinical/erx-p0.integration.test.ts"], "Clinic: unverified or expired prescriber blocked under ENFORCE", "kiorly-pharmacy / kiorly-marketplace (expired prescription refused at verification)"),
  "F3-replay": S("COVERED", ["src/clinical/rx-snapshot.node.test.ts", "src/clinical/cl03-rx-share.integration.test.ts"]),
  "F3-cancel-race": S("PARTIAL", ["src/clinical/erx-p0.integration.test.ts", "src/clinical/erx-notices.integration.test.ts"], "Clinic: cancel and amend revoke tokens, notices", "kiorly-pharmacy (dispense race)"),
  "F3-privacy": S("COVERED", ["src/clinical/cl03-rx-print.node.test.ts", "src/clinical/cl03-rx-share.integration.test.ts", "src/clinical/e16-erx-claims.node.test.ts"]),
  "F3-standalone": S("COVERED", ["src/clinical/cl03-rx-print.node.test.ts", "src/clinical/cl03-rx-share.integration.test.ts"]),
  "F4-identity-custody": S("COVERED", ["src/clinical/lab-followups.integration.test.ts", "src/nurse/lab-sample.integration.test.ts"]),
  "F4-critical": S("COVERED", ["src/clinical/lab-orders.integration.test.ts", "src/clinical/lab-contract-1170.node.test.ts", "src/comms-hub/adr101-push-hub.integration.test.ts"], "doctor notice; safety push falls back locally when the hub does not accept it"),
  "F4-two-person": S("NOT_CLINIC", [], "validation before release is the Lab's", "kiorly-lab"),
  "F4-correction": S("COVERED", ["src/clinical/g-p0-01-lab-correction.integration.test.ts", "src/clinical/g-xp-05-lab-structured-direct.integration.test.ts"]),
  "F4-revoke": S("COVERED", ["src/clinical/g-p0-01-lab-correction.integration.test.ts", "src/clinical/lab-orders.integration.test.ts"]),
  "F4-consent-vault": S("COVERED", ["src/clinical/kcv204-lab-handoff.integration.test.ts", "src/clinical/g-xp-05-lab-structured-direct.integration.test.ts"]),
  "F4-fhir": S("COVERED", ["src/fhir/e12-fhir-export.integration.test.ts", "src/fhir/e12-fhir-export.node.test.ts"]),
  "F4-payment-release": S("COVERED", ["src/billing/e25-payment-vs-clinical-state.integration.test.ts"]),
  "F4-nurse": S("COVERED", ["src/nurse/lab-sample.integration.test.ts", "src/nurse/kn01-nurse.integration.test.ts"], "the Nurse OIDC pointers were not relevant to custody and are dropped"),
  "F5-referral-lifecycle": S("COVERED", ["src/clinical/radiology-referrals.integration.test.ts", "src/clinical/radiology-referral-contract-1190.node.test.ts"]),
  "F5-consent-revoked": S("PARTIAL", ["src/clinical/radiology-referrals.integration.test.ts", "src/compliance/g-p0-02-consent-events.integration.test.ts"], "Clinic: no issue without consent; revocation published", "kiorly-radiology (tombstones and viewer revocation)"),
  "F5-capacity": S("NOT_CLINIC", [], "", "kiorly-radiology"),
  "F5-screening": S("NOT_CLINIC", [], "", "kiorly-radiology"),
  "F5-study-match": S("NOT_CLINIC", [], "the strings pointer was not relevant", "kiorly-radiology"),
  "F5-report-correction": S("PARTIAL", ["src/clinical/radiology-referral-contract-1190.node.test.ts"], "Clinic: referral versions and digests", "kiorly-radiology (report amendment)"),
  "F5-viewer-access": S("NOT_CLINIC", [], "", "kiorly-radiology, kiorly-marketplace"),
  "F6-webhook-retry-dup": S("COVERED", ["src/billing/e25-payment-vs-clinical-state.integration.test.ts", "src/comms-hub/adr101-comms-hub.integration.test.ts", "src/clinical/g-p1-05-inbox-runner.integration.test.ts"]),
  "F6-out-of-order": S("PARTIAL", ["src/billing/mn06-split-payments.integration.test.ts", "src/clinical/g-xp-05-lab-structured-direct.integration.test.ts"], "late older versions never become live", "kiorly-marketplace (Pay transitions)"),
  "F6-amount-currency": S("COVERED", ["src/billing/pay/pay-collections.integration.test.ts", "src/billing-platform/payment-gateways/vendor-psp.gateways.node.test.ts"]),
  "F6-signature": S("COVERED", ["src/billing/pay/pay-collections.node.test.ts", "src/billing-platform/payment-gateways/vendor-psp.gateways.node.test.ts", "src/comms-hub/adr101-comms-hub.integration.test.ts"]),
  "F6-refund": S("COVERED", ["src/billing/e25-payment-vs-clinical-state.integration.test.ts", "src/billing/kx07-kiorly-deposits.integration.test.ts"]),
  "F6-chargeback": S("COVERED", ["src/kiorly/com1-commission-collections.integration.test.ts", "src/kiorly/com3-commission-parity.integration.test.ts", "src/kiorly/cr03-commission-charge.node.test.ts", "src/credits/cr05b-credit-fee-drawdown.integration.test.ts"]),
  "F6-bank-match": S("COVERED", ["src/billing/pay/pay-collections.integration.test.ts"]),
  "F6-maker-checker": S("COVERED", ["src/marketplace/kiorly-admin-plans.integration.test.ts", "src/plans/e24-price-publish-concurrency.integration.test.ts", "src/plans/price-approval.node.test.ts"]),
  "F6-ledger-invariant": S("COVERED", ["src/e31-ledger-invariants.integration.test.ts", "src/credits/cr05c-credit-guards.integration.test.ts"]),
  "F6-concurrency": S("COVERED", ["src/billing/e25-payment-vs-clinical-state.integration.test.ts", "src/credits/cr05-credit-wallet.integration.test.ts", "src/credits/cr05b-credit-fee-drawdown.integration.test.ts"]),
  "F6-mock-never-real": S("COVERED", ["src/billing-platform/payment-gateways/vendor-psp.gateways.node.test.ts", "src/messaging/providers/providers-real-mode.node.test.ts", "src/messaging/providers/vendors-real-mode.node.test.ts"]),
};

if (process.argv.includes("--run")) {
  const db = process.env.DATABASE_URL ?? "";
  const name = db.split("/").pop()?.split("?")[0] ?? "";
  if (!/^(test_|e2e_)/.test(name)) { console.error("DATABASE_URL must name a private test_* or e2e_* database"); process.exit(2); }
  const commit = execFileSync("git", ["rev-parse", "HEAD"], { cwd: api, encoding: "utf8" }).trim();
  const files = [...new Set(Object.values(REVIEWED).flatMap((s) => s.files))].sort();
  const results = {};
  for (const f of files) {
    const t0 = Date.now();
    const r = spawnSync(process.execPath, ["--import", "tsx", "--test", "--test-concurrency=1", f], { cwd: api, encoding: "utf8", env: process.env, maxBuffer: 64 * 1024 * 1024 });
    const out = `${r.stdout}\n${r.stderr}`;
    const num = (k) => Number(out.match(new RegExp(`^ℹ ${k} (\\d+)`, "m"))?.[1] ?? NaN);
    results[f] = { pass: num("pass"), fail: num("fail"), skipped: num("skipped"), exit: r.status, ms: Date.now() - t0 };
    console.log(`${r.status === 0 ? "ok  " : "FAIL"} ${f} pass=${results[f].pass} fail=${results[f].fail}`);
  }
  const scenarios = Object.fromEntries(Object.entries(REVIEWED).map(([id, s]) => [id, { ...s, run: s.files.length ? (s.files.every((f) => results[f]?.exit === 0) ? "PASSED" : "FAILED") : "NOT_RUN_NOT_CLINIC" }]));
  const out = { product: "kiorly-clinic", gap: "G-P1-06", commit, ranAt: new Date().toISOString(), database: "private test database (name redacted)", relevanceReview: "DONE (Clinic pointers, by reading the tests)", files: results, scenarios };
  const target = join(api, "../../Docs/evidence/failure-path-evidence.json");
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, JSON.stringify(out, null, 2) + "\n");
  console.log(`wrote ${target}: ${Object.values(scenarios).filter((s) => s.run === "PASSED").length} scenarios passed, ${Object.values(scenarios).filter((s) => s.run === "FAILED").length} failed`);
  process.exit(Object.values(scenarios).some((s) => s.run === "FAILED") ? 1 : 0);
}
