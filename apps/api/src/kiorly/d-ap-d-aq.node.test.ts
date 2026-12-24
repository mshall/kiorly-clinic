/**
 * D-AP (Option B) and D-AQ (Option A), founder decision of 25 Dec 2026: pure scenario tests (no database). Synthetic data only.
 * The 21 mandatory scenarios are numbered S01..S21; the ones that need a database live in d-ap-d-aq.integration.test.ts under the same numbers.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { AcquisitionOrigin as O, BookingSource as B } from "@prisma/client";
import { MARKETPLACE_TERMS_VERSION } from "../marketplace/kiorly-connect.logic";
import {
  KNOWN_MARKETPLACE_AGREEMENT_VERSIONS, MARKETPLACE_AGREEMENT_ID, EMPTY_COMMERCIAL_POLICY, canonicalJson, integrationRuleFor, resolveCommercialPolicy, sha256Hex, verifyAgreement,
  type AgreementEvidence,
} from "./commercial-policy";
import { buildCommercialEvidence, classifyChannel, classifySource, detectAttributionConflict } from "./commercial-evidence";
import { DECISION_REASON, decideCommissionGate, type GateInput } from "./commission-decision";

const AT = new Date("2027-03-01T10:00:00Z");
const consent = { at: "2027-01-10T09:00:00Z", termsVersion: "2026-11", feeAcknowledged: true, feeSnapshot: { fees: [{ type: "GP", pct: 5 }] } };
const valid: AgreementEvidence = verifyAgreement({ consent, tenantId: "t1", policy: EMPTY_COMMERCIAL_POLICY, at: AT });
const base: GateInput = { origin: O.MARKETPLACE, bookingSource: B.KIORLY_MARKETPLACE, isNewPatient: true, followUpVisit: false, agreementStatus: "VALID" };
const gate = (over: Partial<GateInput>) => decideCommissionGate({ ...base, ...over });
const NEW_AND_OLD = [true, false];

describe("S01 eligible marketplace booking with valid attribution and agreement", () => {
  it("charges, with the marketplace reason, and the evidence names the agreement version, hash, consent reference and acceptance time", () => {
    assert.deepEqual(gate({}), { decision: "CHARGE", reasonCodes: ["KIORLY_NEW_PATIENT", "MARKETPLACE_ORIGIN"] });
    assert.equal(valid.status, "VALID");
    assert.equal(valid.version, "2026-11");
    assert.match(valid.hash!, /^[0-9a-f]{64}$/);
    assert.equal(valid.consentRef, `connect-consent:t1:${consent.at}`);
    assert.equal(valid.acceptedAt, consent.at);
    const ev = buildCommercialEvidence({
      tenantId: "t1", clinicId: "c1", appointmentId: "a1", decisionId: "d1", decision: "CHARGE", reasonCodes: ["KIORLY_NEW_PATIENT", "MARKETPLACE_ORIGIN"], origin: O.MARKETPLACE,
      bookingSource: B.KIORLY_MARKETPLACE, attributionDecisionId: "kx_ad_1", conflicting: false, agreement: valid, commissionPolicyVersion: "CP1@2026-01-01", jurisdiction: "EG",
      rate: { source: "KIORLY_DEFAULT", rateId: null, version: 3, treatment: "BASE" }, calculationBaseMinor: 80000, amount: "40.00", currency: "EGP", calculatedAt: AT,
    });
    assert.deepEqual(
      [ev.attributionSource, ev.bookingChannel, ev.eligibility, ev.agreementVersion, ev.agreementStatus, ev.attributionEvidenceRef, ev.rateSource, ev.rateVersion, ev.calculationBaseMinor, ev.amount, ev.currency, ev.bookingRef, ev.jurisdiction, ev.commissionPolicyVersion, ev.ruleId, ev.ruleVersion],
      ["MARKETPLACE", "MARKETPLACE", "ELIGIBLE", "2026-11", "VALID", "growth-attribution:kx_ad_1", "KIORLY_DEFAULT", 3, 80000, "40.00", "EGP", "a1", "EG", "CP1@2026-01-01", "ELIG", "1"],
    );
    assert.match(ev.evidenceHash, /^[0-9a-f]{64}$/);
  });
});

describe("S02 and S03 missing attribution, new and existing patient", () => {
  for (const origin of [null, O.UNATTRIBUTED] as const) {
    it(`origin ${String(origin)}: new patient is NOT charged (recorded UNKNOWN/UNATTRIBUTED, never auto-reclassified as marketplace)`, () => {
      const g = gate({ origin, isNewPatient: true });
      assert.deepEqual(g, { decision: "NO_CHARGE", reasonCodes: ["ATTRIBUTION_UNKNOWN"] });
      assert.equal(classifySource(origin, false), origin === null ? "UNKNOWN" : "UNATTRIBUTED");
    });
    it(`origin ${String(origin)}: existing patient is NOT charged either (returning-patient reason first)`, () => {
      assert.deepEqual(gate({ origin, isNewPatient: false }), { decision: "NO_CHARGE", reasonCodes: ["RETURNING_PATIENT"] });
    });
  }
  it("being a new patient never makes a booking commissionable on its own", () => {
    for (const source of Object.values(B)) for (const origin of [null, O.UNATTRIBUTED, O.PROVIDER_LED]) {
      assert.equal(gate({ bookingSource: source, origin, isNewPatient: true }).decision, "NO_CHARGE", `${source}/${origin}`);
    }
  });
});

describe("S04 to S08 provider-owned and direct channels never carry a marketplace commission by default", () => {
  const cases: Array<[string, B, unknown, string]> = [
    ["S04 provider website", B.CLINIC_LINK, undefined, "PROVIDER_WEBSITE"],
    ["S05 provider QR", B.CLINIC_LINK, { channel: "PROVIDER_QR" }, "PROVIDER_QR"],
    ["S06 walk-in", B.WALK_IN, undefined, "WALK_IN"],
    ["S07 direct telephone", B.PHONE, undefined, "DIRECT_PHONE"],
    ["S07 direct front desk", B.FRONT_DESK, undefined, "FRONT_DESK"],
    ["S08 Passport-only", B.FRONT_DESK, { channel: "PASSPORT" }, "PASSPORT_ONLY"],
    ["provider-owned WhatsApp", B.PHONE, { channel: "PROVIDER_WHATSAPP" }, "PROVIDER_WHATSAPP"],
  ];
  for (const [name, source, json, channel] of cases) {
    it(`${name}: no charge for every origin and patient type, channel recorded as ${channel}`, () => {
      for (const origin of [null, O.UNATTRIBUTED, O.PROVIDER_LED, O.MARKETPLACE]) for (const isNew of NEW_AND_OLD) {
        // even a (wrong) MARKETPLACE origin on a provider-owned channel is NOT charged: the channel exclusions apply first for CLINIC_LINK; other direct sources are not commissionable sources
        const g = gate({ bookingSource: source, origin, isNewPatient: isNew });
        assert.equal(g.decision, "NO_CHARGE", `${source}/${origin}/${isNew}`);
      }
      assert.equal(classifyChannel(source, json), channel);
    });
  }
  it("a Passport-only interaction recorded on the booking never creates entitlement even with an acquisition hint", () => {
    assert.equal(gate({ bookingSource: B.CLINIC_LINK, origin: null }).decision, "NO_CHARGE");
    assert.equal(classifyChannel(B.CLINIC_LINK, { channel: "PASSPORT" }), "PROVIDER_WEBSITE", "the hint only refines non-link channels");
  });
});

describe("S09 and S10 external integration", () => {
  const integ = { bookingSource: B.INTEGRATION, origin: O.UNATTRIBUTED, isNewPatient: true } as const;
  it("S09 without an explicit contractual rule: no charge, with both reasons", () => {
    assert.deepEqual(gate({ ...integ }), { decision: "NO_CHARGE", reasonCodes: ["ATTRIBUTION_UNKNOWN", "INTEGRATION_NO_CONTRACT_RULE"] });
    assert.deepEqual(gate({ ...integ, origin: null, integrationRuleApplies: false }).reasonCodes, ["ATTRIBUTION_UNKNOWN", "INTEGRATION_NO_CONTRACT_RULE"]);
  });
  it("S10 with an explicit applicable contractual rule: charges with the contract reason and the evidence names the rule id and version", () => {
    const g = gate({ ...integ, integrationRuleApplies: true });
    assert.deepEqual(g, { decision: "CHARGE", reasonCodes: ["KIORLY_NEW_PATIENT", "INTEGRATION_CONTRACT_RULE"] });
    const ev = buildCommercialEvidence({
      tenantId: "t1", clinicId: "c1", appointmentId: "a1", decisionId: "d1", decision: "CHARGE", reasonCodes: g.reasonCodes, origin: O.UNATTRIBUTED, bookingSource: B.INTEGRATION, conflicting: false,
      agreement: valid, integrationRule: { ruleId: "R-PLACEHOLDER", version: "1" }, commissionPolicyVersion: "CP1@base", jurisdiction: "EG", amount: "10.00", currency: "EGP", calculatedAt: AT,
    });
    assert.deepEqual([ev.ruleId, ev.ruleVersion, ev.attributionSource, ev.bookingChannel], ["R-PLACEHOLDER", "1", "UNATTRIBUTED", "EXTERNAL_INTEGRATION"]);
  });
  it("the rule must be explicit, effective and scoped: malformed, future, expired or other-tenant rules never apply (nothing is invented)", () => {
    assert.equal(resolveCommercialPolicy(undefined).integrationRules.length, 0);
    assert.equal(resolveCommercialPolicy({ kiorly: { commercialPolicy: { integrationRules: [{ ruleId: "x" }, { version: 1, effectiveFrom: "2027-01-01" }, "junk", { ruleId: "y", version: 1, effectiveFrom: "not-a-date" }] } } }).integrationRules.length, 0);
    const p = resolveCommercialPolicy({ kiorly: { commercialPolicy: { integrationRules: [
      { ruleId: "R-MARKET", version: 1, effectiveFrom: "2027-01-01" },
      { ruleId: "R-T1", version: 2, effectiveFrom: "2027-02-01", tenantIds: ["t1"] },
      { ruleId: "R-ENDED", version: 1, effectiveFrom: "2026-01-01", effectiveTo: "2027-01-01" },
    ] } } });
    assert.equal(integrationRuleFor(p, "t1", AT)?.ruleId, "R-T1", "a provider-specific rule outranks the market-wide one");
    assert.equal(integrationRuleFor(p, "t2", AT)?.ruleId, "R-MARKET");
    assert.equal(integrationRuleFor(p, "t2", new Date("2026-06-01"))?.ruleId, "R-ENDED", "a rule applies only inside its own effective window");
    assert.equal(integrationRuleFor(p, "t2", new Date("2027-01-01T00:00:00Z"))?.ruleId, "R-MARKET", "effectiveTo is exclusive");
    assert.equal(integrationRuleFor(p, "t2", new Date("2025-06-01")), null);
    assert.equal(integrationRuleFor(EMPTY_COMMERCIAL_POLICY, "t1", AT), null);
  });
  it("a rule never makes a non-integration channel eligible", () => {
    for (const source of [B.CLINIC_LINK, B.WALK_IN, B.PHONE, B.FRONT_DESK, B.IMPORT, B.KIORLY_MARKETPLACE, B.KIORLY_WHATSAPP]) {
      assert.equal(gate({ bookingSource: source, origin: O.UNATTRIBUTED, integrationRuleApplies: true }).decision, "NO_CHARGE", source);
    }
  });
});

describe("S11 missing, expired or invalid agreement", () => {
  it("each non-VALID status blocks the charge with its own reason, whatever the attribution", () => {
    for (const status of ["MISSING", "EXPIRED", "INVALID"] as const) {
      assert.deepEqual(gate({ agreementStatus: status }), { decision: "NO_CHARGE", reasonCodes: [`AGREEMENT_${status}`] });
    }
    assert.equal(gate({ agreementStatus: "VALID" }).decision, "CHARGE");
  });
  it("verifyAgreement: missing consent, malformed time, not acknowledged, unknown or revoked version, expired version and acceptance AFTER the visit", () => {
    const v = (c: Record<string, unknown> | null, policy = EMPTY_COMMERCIAL_POLICY, at = AT) => verifyAgreement({ consent: c, tenantId: "t1", policy, at }).status;
    assert.equal(v(null), "MISSING");
    assert.equal(v({}), "MISSING");
    assert.equal(v({ ...consent, at: "garbage" }), "INVALID");
    assert.equal(v({ ...consent, feeAcknowledged: false }), "INVALID");
    assert.equal(v({ ...consent, termsVersion: "2099-01" }), "INVALID");
    assert.equal(v(consent, { ...EMPTY_COMMERCIAL_POLICY, revokedAgreementVersions: ["2026-11"] }), "INVALID");
    assert.equal(v(consent, { ...EMPTY_COMMERCIAL_POLICY, agreementExpiry: { "2026-11": "2027-02-01T00:00:00Z" } }), "EXPIRED");
    assert.equal(v(consent, { ...EMPTY_COMMERCIAL_POLICY, agreementExpiry: { "2026-11": "2027-04-01T00:00:00Z" } }), "VALID");
    assert.equal(v(consent, EMPTY_COMMERCIAL_POLICY, new Date("2027-01-01T00:00:00Z")), "INVALID", "the current acceptance is never evidence for an earlier transaction (D-AQ)");
    assert.equal(v(consent), "VALID");
  });
  it("the shipped agreement registry equals the version the product asks providers to accept (a new version cannot be accepted without a registry change)", () => {
    assert.deepEqual([...KNOWN_MARKETPLACE_AGREEMENT_VERSIONS], [MARKETPLACE_TERMS_VERSION]);
  });
});

describe("S12 conflicting attribution evidence", () => {
  it("stored origin disagreeing with the evidence, or an explicit conflict flag, is held: no charge, source CONFLICTING", () => {
    assert.equal(detectAttributionConflict(O.MARKETPLACE, { origin: "PROVIDER_LED" }), true);
    assert.equal(detectAttributionConflict(O.MARKETPLACE, { conflict: true }), true);
    assert.equal(detectAttributionConflict(O.MARKETPLACE, { origin: "marketplace" }), false);
    assert.equal(detectAttributionConflict(O.MARKETPLACE, null), false);
    assert.equal(detectAttributionConflict(null, { origin: "MARKETPLACE" }), false, "no stored origin: nothing to disagree with");
    assert.deepEqual(gate({ conflictingEvidence: true }), { decision: "NO_CHARGE", reasonCodes: ["ATTRIBUTION_CONFLICT"] });
    assert.equal(classifySource(O.MARKETPLACE, true), "CONFLICTING");
  });
});

describe("S14 agreement version changes and S15 historical reproducibility", () => {
  it("a new accepted version yields a different agreement hash, and the old evidence record is byte-identical after the change", () => {
    const v1 = verifyAgreement({ consent, tenantId: "t1", policy: EMPTY_COMMERCIAL_POLICY, at: AT });
    const mk = (a: AgreementEvidence) => buildCommercialEvidence({ tenantId: "t1", clinicId: "c1", appointmentId: "a1", decisionId: "d1", decision: "CHARGE", reasonCodes: ["KIORLY_NEW_PATIENT", "MARKETPLACE_ORIGIN"], origin: O.MARKETPLACE, bookingSource: B.KIORLY_MARKETPLACE, conflicting: false, agreement: a, commissionPolicyVersion: "CP1@base", jurisdiction: "EG", amount: "40.00", currency: "EGP", calculatedAt: AT });
    const before = mk(v1);
    const later = verifyAgreement({ consent: { ...consent, termsVersion: "2027-06", at: "2027-06-01T00:00:00Z" }, tenantId: "t1", policy: { ...EMPTY_COMMERCIAL_POLICY }, at: new Date("2027-07-01T00:00:00Z") });
    assert.equal(later.status, "INVALID", "an unknown future version is not applicable until the registry ships it");
    assert.notEqual(later.hash, v1.hash);
    assert.deepEqual(mk(v1), before, "same inputs, same record, same hash: nothing is recomputed from current state");
    assert.equal(JSON.stringify(mk(v1)), JSON.stringify(before));
  });
  it("the evidence hash changes with any evidential input and ignores key order of the fee card", () => {
    const a = verifyAgreement({ consent: { ...consent, feeSnapshot: { b: 1, a: 2 } }, tenantId: "t1", policy: EMPTY_COMMERCIAL_POLICY, at: AT });
    const b = verifyAgreement({ consent: { ...consent, feeSnapshot: { a: 2, b: 1 } }, tenantId: "t1", policy: EMPTY_COMMERCIAL_POLICY, at: AT });
    assert.equal(a.hash, b.hash);
    assert.equal(canonicalJson({ z: 1, a: [1, { y: 2, x: 3 }] }), '{"a":[1,{"x":3,"y":2}],"z":1}');
    assert.equal(sha256Hex("x").length, 64);
    const mk = (over: Partial<Parameters<typeof buildCommercialEvidence>[0]>) => buildCommercialEvidence({ tenantId: "t1", clinicId: "c1", appointmentId: "a1", decisionId: "d1", decision: "CHARGE", reasonCodes: ["KIORLY_NEW_PATIENT", "MARKETPLACE_ORIGIN"], origin: O.MARKETPLACE, bookingSource: B.KIORLY_MARKETPLACE, conflicting: false, agreement: a, commissionPolicyVersion: "CP1@base", jurisdiction: "EG", amount: "40.00", currency: "EGP", calculatedAt: AT, ...over }).evidenceHash;
    const h = mk({});
    for (const over of [{ amount: "41.00" }, { jurisdiction: "AE" }, { commissionPolicyVersion: "CP1@2027-01-01" }, { appointmentId: "a2" }, { calculatedAt: new Date("2027-03-02T00:00:00Z") }, { rate: { source: "KIORLY_OVERRIDE", rateId: null, version: 1, treatment: null } }]) assert.notEqual(mk(over), h);
  });
});

describe("source-level guarantees", () => {
  const SRC = join(__dirname);
  const svc = readFileSync(join(SRC, "commission-charge.service.ts"), "utf8");
  it("the commission write site always passes the agreement status, the contractual rule and the evidence conflict to the gate, and writes evidence with every decision", () => {
    assert.match(svc, /decideCommissionGate\(\{[^}]*agreementStatus: agreement\.status[^}]*integrationRuleApplies: integrationRule != null[^}]*conflictingEvidence: conflicting/s);
    assert.ok(!/\bwriteCommissionDecision\(tx,/.test(svc.replace(/private async writeDecision[\s\S]*?\n  }\n/, "").replace(/adjustToProviderOrWaived[\s\S]*$/, "")), "onCheckIn writes decisions only through writeDecision (decision + evidence in one transaction)");
    assert.match(svc, /kiorlyCommissionEvidence\.createMany\(\{ data: \[ev\], skipDuplicates: true \}\)/);
  });
  it("the historical decision reason is kept for explaining old records but the gate can no longer produce it", () => {
    assert.equal(DECISION_REASON.UNATTRIBUTED_TREATED_AS_MARKETPLACE, "UNATTRIBUTED_TREATED_AS_MARKETPLACE");
    for (const source of Object.values(B)) for (const origin of [null, ...Object.values(O)]) for (const agreementStatus of [undefined, "VALID", "MISSING"] as const) for (const rule of [true, false]) {
      assert.ok(!gate({ bookingSource: source, origin, agreementStatus, integrationRuleApplies: rule }).reasonCodes.includes("UNATTRIBUTED_TREATED_AS_MARKETPLACE"));
    }
  });
  it("exactly one commission charge write site still exists (the no-direct-fee guard) and it is the gated one", () => {
    assert.equal((svc.match(/kiorlyCommissionCharge\.(create|createMany|upsert)\(/g) ?? []).length, 1);
  });
});
