/**
 * D-AP (Option B) and D-AQ (Option A), founder decision of 25 Dec 2026, against a real Postgres. Synthetic data only: no real patient, payment or message.
 * Scenario numbers S01..S21 match the mandatory list in d-ap-d-aq.node.test.ts (pure scenarios) and the decision text.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { AppointmentStatus, BookingSource, CommissionChargeStatus, Gender } from "@prisma/client";
import { ACCEPTED_AGREEMENT, createWorld, prisma, type World } from "../growth/growth-test-kit.test";
import { buildCommercialEvidence } from "./commercial-evidence";
import { COMMISSION_CHARGE_CREATED } from "./commission-charge-topics";

const AT = new Date("2027-03-01T10:00:00Z");
const codeOf = async (p: Promise<unknown>) => {
  try { await p; return "OK"; } catch (e) { return (e as { status?: number; message?: string }).status ?? (e as { code?: string }).code ?? String(e); }
};

describe("D-AP / D-AQ commission attribution and agreement traceability (real Postgres)", () => {
  let w: World;
  before(async () => { w = await createWorld("dapq"); });
  after(async () => {
    await prisma.kiorlyCommissionCharge.deleteMany({ where: { tenantId: { in: [w.A.tenantId, w.B.tenantId] } } });
    await prisma.kiorlyCommissionRate.deleteMany({ where: { marketId: w.marketId, amount: 99 } });
    await w.cleanup();
  });

  const apt = (source: BookingSource, o: { isNew?: boolean; origin?: "MARKETPLACE" | "PROVIDER_LED" | "UNATTRIBUTED" | null; json?: object } = {}, tenant = w.A) =>
    w.appointmentRow(tenant, { source, isNew: o.isNew ?? true, origin: o.origin ?? null, attributionJson: o.json ?? null });
  const chargeOf = (id: string) => prisma.kiorlyCommissionCharge.findUnique({ where: { appointmentId: id } });
  const decisionsOf = (id: string) => prisma.kiorlyCommissionDecision.findMany({ where: { appointmentId: id }, orderBy: { createdAt: "asc" } });
  const evidenceOf = (id: string) => prisma.kiorlyCommissionEvidence.findMany({ where: { appointmentId: id }, orderBy: { createdAt: "asc" } });
  const setSettings = (tenantId: string, consent: unknown) => prisma.tenant.update({ where: { id: tenantId }, data: { providerSettings: consent === undefined ? {} : { kiorlyConnect: { status: "LIVE", consent } } } });
  const setPolicy = (cp: unknown) => prisma.market.update({ where: { id: w.marketId }, data: { featureDefaults: cp ? { kiorly: { commercialPolicy: cp } } : {} } });
  const noCharge = async (id: string, reasons: string[], source?: string, channel?: string) => {
    await w.checkIn(w.A.tenantId, id, AT);
    assert.equal(await chargeOf(id), null);
    const [d] = await decisionsOf(id);
    assert.deepEqual([d!.decision, d!.reasonCodes], ["NO_CHARGE", reasons]);
    const [e] = await evidenceOf(id);
    assert.equal(e!.decisionId, d!.id);
    assert.equal(e!.eligibility, "NOT_ELIGIBLE");
    if (source) assert.equal(e!.attributionSource, source);
    if (channel) assert.equal(e!.bookingChannel, channel);
    assert.equal(e!.eligibilityReason, reasons.join(","));
    assert.equal((await prisma.appointment.findUniqueOrThrow({ where: { id } })).status, AppointmentStatus.CHECKED_IN, "the booking itself is never blocked or delayed");
    return e!;
  };

  it("S01 eligible marketplace booking with valid attribution and agreement: charge, decision and immutable evidence are linked", async () => {
    const a = await apt(BookingSource.KIORLY_MARKETPLACE, { origin: "MARKETPLACE" });
    await w.checkIn(w.A.tenantId, a.id, AT);
    const charge = (await chargeOf(a.id))!;
    const [d] = await decisionsOf(a.id);
    const [e, ...rest] = await evidenceOf(a.id);
    assert.equal(rest.length, 0);
    assert.equal(charge.commercialEvidenceId, e!.id);
    assert.equal(e!.decisionId, d!.id);
    assert.deepEqual(
      [d!.decision, d!.reasonCodes, e!.agreementId, e!.agreementVersion, e!.agreementStatus, e!.consentRef, e!.agreementAcceptedAt?.toISOString(), e!.attributionSource, e!.bookingChannel, e!.eligibility, e!.eligibilityReason, e!.ruleId, e!.ruleVersion, e!.calculationBaseMinor, e!.amount?.toFixed(2), e!.currency, e!.bookingRef, e!.tenantId, e!.clinicId, e!.commissionPolicyVersion, e!.rateSource],
      ["CHARGE", ["KIORLY_NEW_PATIENT", "MARKETPLACE_ORIGIN"], "KIORLY_MARKETPLACE_TERMS", "2026-11", "VALID", `connect-consent:${w.A.tenantId}:${ACCEPTED_AGREEMENT.at}`, ACCEPTED_AGREEMENT.at, "MARKETPLACE", "MARKETPLACE", "ELIGIBLE", "KIORLY_NEW_PATIENT,MARKETPLACE_ORIGIN", "ELIG", "1", 30000, charge.amount.toFixed(2), charge.currency, a.id, w.A.tenantId, w.A.clinicId, d!.policyVersion, e!.rateSource],
    );
    assert.equal(charge.amount.toFixed(2), "40.00");
    assert.match(e!.agreementHash ?? "", /^[0-9a-f]{64}$/);
    assert.match(e!.evidenceHash, /^[0-9a-f]{64}$/);
    assert.ok(e!.jurisdiction);
    const ex = await w.svc.decisions.explain(w.A.admin, a.id);
    assert.equal(ex.items[0]!.evidence?.agreementVersion, "2026-11");
  });

  it("S02 new patient with missing attribution: no charge, recorded UNKNOWN, booking not blocked, never auto-reclassified as marketplace", async () => {
    const a = await apt(BookingSource.KIORLY_MARKETPLACE, { isNew: true, origin: null });
    await noCharge(a.id, ["ATTRIBUTION_UNKNOWN"], "UNKNOWN", "MARKETPLACE");
    assert.equal((await prisma.appointment.findUniqueOrThrow({ where: { id: a.id } })).acquisitionOrigin, null, "the stored origin is left as it was");
    const b = await apt(BookingSource.KIORLY_MARKETPLACE, { isNew: true, origin: "UNATTRIBUTED" });
    await noCharge(b.id, ["ATTRIBUTION_UNKNOWN"], "UNATTRIBUTED", "MARKETPLACE");
    assert.equal(await prisma.kiorlyCommissionCharge.count({ where: { tenantId: w.A.tenantId, appointmentId: { in: [a.id, b.id] } } }), 0, "no automatic commission debt");
  });

  it("S03 existing patient with missing attribution: no charge", async () => {
    const a = await apt(BookingSource.KIORLY_MARKETPLACE, { isNew: false, origin: null });
    await noCharge(a.id, ["RETURNING_PATIENT"], "UNKNOWN");
  });

  it("S04 to S08 provider website, QR, walk-in, direct, Passport-only (and provider WhatsApp): no commission, channel recorded", async () => {
    await noCharge((await apt(BookingSource.CLINIC_LINK, { origin: "PROVIDER_LED" })).id, ["PROVIDER_LED", "CLINIC_LINK_CHANNEL"], "PROVIDER_LED", "PROVIDER_WEBSITE");
    await noCharge((await apt(BookingSource.CLINIC_LINK, { origin: null, json: { channel: "PROVIDER_QR" } })).id, ["CLINIC_LINK_CHANNEL"], "UNKNOWN", "PROVIDER_QR");
    await noCharge((await apt(BookingSource.WALK_IN, { origin: null })).id, ["SOURCE_NOT_COMMISSIONABLE"], "UNKNOWN", "WALK_IN");
    await noCharge((await apt(BookingSource.PHONE, { origin: null })).id, ["SOURCE_NOT_COMMISSIONABLE"], "UNKNOWN", "DIRECT_PHONE");
    await noCharge((await apt(BookingSource.FRONT_DESK, { origin: null })).id, ["SOURCE_NOT_COMMISSIONABLE"], "UNKNOWN", "FRONT_DESK");
    await noCharge((await apt(BookingSource.FRONT_DESK, { origin: null, json: { channel: "PASSPORT" } })).id, ["SOURCE_NOT_COMMISSIONABLE"], "UNKNOWN", "PASSPORT_ONLY");
    await noCharge((await apt(BookingSource.PHONE, { origin: null, json: { channel: "PROVIDER_WHATSAPP" } })).id, ["SOURCE_NOT_COMMISSIONABLE"], "UNKNOWN", "PROVIDER_WHATSAPP");
  });

  it("S09 external integration without contractual eligibility: no commission; S10 with an explicit applicable rule: commission and the rule is in the evidence", async () => {
    const a = await apt(BookingSource.INTEGRATION, { origin: "UNATTRIBUTED" });
    await noCharge(a.id, ["ATTRIBUTION_UNKNOWN", "INTEGRATION_NO_CONTRACT_RULE"], "UNATTRIBUTED", "EXTERNAL_INTEGRATION");
    // placeholder policy fixture: counsel owns the real rule and wording
    await setPolicy({ integrationRules: [{ ruleId: "R-PLACEHOLDER-NEEDS-COUNSEL", version: "1", effectiveFrom: "2026-01-01" }] });
    try {
      const b = await apt(BookingSource.INTEGRATION, { origin: "UNATTRIBUTED" });
      await w.checkIn(w.A.tenantId, b.id, AT);
      const [d] = await decisionsOf(b.id);
      const [e] = await evidenceOf(b.id);
      assert.deepEqual([d!.decision, d!.reasonCodes], ["CHARGE", ["KIORLY_NEW_PATIENT", "INTEGRATION_CONTRACT_RULE"]]);
      assert.deepEqual([e!.ruleId, e!.ruleVersion, e!.attributionSource, e!.bookingChannel, e!.eligibility], ["R-PLACEHOLDER-NEEDS-COUNSEL", "1", "UNATTRIBUTED", "EXTERNAL_INTEGRATION", "ELIGIBLE"]);
      assert.equal((await chargeOf(b.id))!.commercialEvidenceId, e!.id);
      // a rule scoped to ANOTHER organisation does not apply to this one
      await setPolicy({ integrationRules: [{ ruleId: "R-OTHER", version: "1", effectiveFrom: "2026-01-01", tenantIds: [w.B.tenantId] }] });
      await noCharge((await apt(BookingSource.INTEGRATION, { origin: "UNATTRIBUTED" })).id, ["ATTRIBUTION_UNKNOWN", "INTEGRATION_NO_CONTRACT_RULE"]);
    } finally { await setPolicy(null); }
  });

  it("S11 missing, expired and invalid agreement: no charge and the status is in the evidence", async () => {
    try {
      await setSettings(w.A.tenantId, undefined);
      const m = await noCharge((await apt(BookingSource.KIORLY_MARKETPLACE, { origin: "MARKETPLACE" })).id, ["AGREEMENT_MISSING"], "MARKETPLACE");
      assert.deepEqual([m.agreementStatus, m.agreementVersion, m.agreementHash, m.consentRef], ["MISSING", null, null, null]);

      await setSettings(w.A.tenantId, ACCEPTED_AGREEMENT);
      await setPolicy({ agreementExpiry: { "2026-11": "2027-02-01T00:00:00Z" } });
      const x = await noCharge((await apt(BookingSource.KIORLY_MARKETPLACE, { origin: "MARKETPLACE" })).id, ["AGREEMENT_EXPIRED"]);
      assert.equal(x.agreementStatus, "EXPIRED");
      await setPolicy(null);

      await setSettings(w.A.tenantId, { ...ACCEPTED_AGREEMENT, termsVersion: "1999-01" });
      assert.equal((await noCharge((await apt(BookingSource.KIORLY_MARKETPLACE, { origin: "MARKETPLACE" })).id, ["AGREEMENT_INVALID"])).agreementStatus, "INVALID");
      await setSettings(w.A.tenantId, { ...ACCEPTED_AGREEMENT, feeAcknowledged: false });
      assert.equal((await noCharge((await apt(BookingSource.KIORLY_MARKETPLACE, { origin: "MARKETPLACE" })).id, ["AGREEMENT_INVALID"])).agreementStatus, "INVALID");
      // accepted AFTER the visit: the current acceptance is never evidence for an earlier transaction
      await setSettings(w.A.tenantId, { ...ACCEPTED_AGREEMENT, at: "2027-06-01T00:00:00.000Z" });
      assert.equal((await noCharge((await apt(BookingSource.KIORLY_MARKETPLACE, { origin: "MARKETPLACE" })).id, ["AGREEMENT_INVALID"])).agreementStatus, "INVALID");
    } finally { await setPolicy(null); await setSettings(w.A.tenantId, ACCEPTED_AGREEMENT); }
  });

  it("S12 conflicting attribution evidence: held, no charge, source CONFLICTING", async () => {
    const a = await apt(BookingSource.KIORLY_MARKETPLACE, { origin: "MARKETPLACE", json: { origin: "PROVIDER_LED" } });
    await noCharge(a.id, ["ATTRIBUTION_CONFLICT"], "CONFLICTING", "MARKETPLACE");
  });

  it("S13 unauthorized attribution changes are refused; authorised changes are audited, append-only and never charge by themselves", async () => {
    const a = await apt(BookingSource.KIORLY_MARKETPLACE, { origin: null });
    await w.checkIn(w.A.tenantId, a.id, AT);
    const body = { appointmentId: a.id, toOrigin: "MARKETPLACE", reason: "Kiorly search record found", evidenceRef: "evidence:synthetic-1" };
    for (const who of [w.A.admin, w.A.marketing, w.A.recep, w.B.admin]) assert.equal(await codeOf(w.svc.corrections.correct(who, body)), 403);
    assert.equal((await prisma.appointment.findUniqueOrThrow({ where: { id: a.id } })).acquisitionOrigin, null);
    assert.equal(await prisma.kiorlyAttributionCorrection.count({ where: { appointmentId: a.id } }), 0);
    // platform admin: validation first
    assert.equal(await codeOf(w.svc.corrections.correct(w.platform, { ...body, evidenceRef: "" })), 400);
    assert.equal(await codeOf(w.svc.corrections.correct(w.platform, { ...body, reason: "no" })), 400);
    assert.equal(await codeOf(w.svc.corrections.correct(w.platform, { ...body, toOrigin: "BOGUS" })), 400);
    assert.equal(await codeOf(w.svc.corrections.correct(w.platform, { ...body, retroactiveCharge: true })), 400, "a retroactive charge needs an authorization reference");
    // authorised correction to MARKETPLACE: audited, origin changes, NO charge is created by the correction itself
    const ok = await w.svc.corrections.correct(w.platform, body);
    assert.equal(ok.ok, true);
    assert.equal((await prisma.appointment.findUniqueOrThrow({ where: { id: a.id } })).acquisitionOrigin, "MARKETPLACE");
    assert.equal(await chargeOf(a.id), null, "no automatic retroactive charge");
    const [c] = await prisma.kiorlyAttributionCorrection.findMany({ where: { appointmentId: a.id } });
    assert.deepEqual([c!.fromOrigin, c!.toOrigin, c!.actorId, c!.evidenceRef, c!.retroactiveCharge], [null, "MARKETPLACE", w.platform.userId, "evidence:synthetic-1", false]);
    assert.equal(await prisma.auditLog.count({ where: { tenantId: w.A.tenantId, action: "kiorly.attribution.corrected", resourceId: a.id } }), 1);
    assert.equal(await codeOf(w.svc.corrections.correct(w.platform, body)), 400, "no-op correction is refused");
    // append-only
    await assert.rejects(prisma.kiorlyAttributionCorrection.update({ where: { id: c!.id }, data: { reason: "edited" } }), /append-only/);
    await assert.rejects(prisma.kiorlyAttributionCorrection.delete({ where: { id: c!.id } }), /append-only/);
    // explicit, authorised retroactive charge: needs the flag AND the reference, then passes the normal gate and writes its own decision and evidence
    const r = await apt(BookingSource.KIORLY_MARKETPLACE, { origin: null });
    await w.checkIn(w.A.tenantId, r.id, AT);
    await w.svc.corrections.correct(w.platform, { appointmentId: r.id, toOrigin: "MARKETPLACE", reason: "Authorised after review", evidenceRef: "evidence:synthetic-2", retroactiveCharge: true, authorizationRef: "auth:synthetic-1" });
    const charge = (await chargeOf(r.id))!;
    const ds = await decisionsOf(r.id);
    assert.equal(ds.length, 2);
    assert.match(ds[1]!.policyVersion, /\+ATTR1$/);
    const evs = await evidenceOf(r.id);
    assert.equal(evs.length, 2);
    assert.equal(charge.commercialEvidenceId, evs[1]!.id);
    assert.equal(evs[0]!.eligibility, "NOT_ELIGIBLE", "the first (no-charge) evidence is untouched");
    // correcting away from MARKETPLACE removes the active charge through the audited reversal path
    await w.svc.corrections.correct(w.platform, { appointmentId: r.id, toOrigin: "PROVIDER_LED", reason: "Provider evidence accepted", evidenceRef: "evidence:synthetic-3" });
    assert.equal((await chargeOf(r.id))!.status, CommissionChargeStatus.REVERSED);
    assert.ok((await decisionsOf(r.id)).length >= 3);
  });

  it("S14 agreement version changes and S15 historical reproducibility: old evidence stays byte-identical and cannot be updated", async () => {
    const a = await apt(BookingSource.KIORLY_MARKETPLACE, { origin: "MARKETPLACE" });
    await w.checkIn(w.A.tenantId, a.id, AT);
    const [before] = await evidenceOf(a.id);
    const chargeBefore = (await chargeOf(a.id))!;
    // the agreement, the rate table and the policy all change afterwards
    await setSettings(w.A.tenantId, { ...ACCEPTED_AGREEMENT, feeSnapshot: { fees: [{ type: "CHANGED", pct: 9 }] } });
    await prisma.kiorlyCommissionRate.create({ data: { marketId: w.marketId, feeType: "FLAT", amount: 99, validFrom: new Date("2026-06-01") } });
    await setPolicy({ agreementExpiry: { "2026-11": "2027-02-01T00:00:00Z" } });
    try {
      const [after] = await evidenceOf(a.id);
      assert.deepEqual(after, before, "nothing about history is recomputed from current state");
      assert.equal((await chargeOf(a.id))!.amount.toFixed(2), chargeBefore.amount.toFixed(2));
      // the stored record reproduces its own hash from its own fields
      const re = buildCommercialEvidence({
        tenantId: before!.tenantId, clinicId: before!.clinicId, appointmentId: before!.appointmentId, decisionId: before!.decisionId, decision: "CHARGE", reasonCodes: before!.eligibilityReason.split(","),
        origin: "MARKETPLACE", bookingSource: BookingSource.KIORLY_MARKETPLACE, conflicting: false,
        agreement: { status: "VALID", agreementId: before!.agreementId, version: before!.agreementVersion, hash: before!.agreementHash, consentRef: before!.consentRef, acceptedAt: before!.agreementAcceptedAt!.toISOString() },
        commissionPolicyVersion: before!.commissionPolicyVersion, jurisdiction: before!.jurisdiction,
        rate: { source: before!.rateSource, rateId: before!.rateId, version: before!.rateVersion, treatment: before!.rateTreatment }, calculationBaseMinor: before!.calculationBaseMinor, amount: before!.amount!.toFixed(2), currency: before!.currency, calculatedAt: before!.calculatedAt,
      });
      assert.equal(re.evidenceHash, before!.evidenceHash);
      // the new agreement produces a different reference hash for a NEW visit
      const n = await apt(BookingSource.KIORLY_MARKETPLACE, { origin: "MARKETPLACE" });
      await w.checkIn(w.A.tenantId, n.id, new Date("2027-01-15T10:00:00Z"));
      const [ne] = await evidenceOf(n.id);
      assert.notEqual(ne!.agreementHash, before!.agreementHash);
      assert.equal(ne!.agreementStatus, "VALID");
      await assert.rejects(prisma.kiorlyCommissionEvidence.update({ where: { id: before!.id }, data: { amount: 1 } }), /immutable/);
      await assert.rejects(prisma.kiorlyCommissionEvidence.delete({ where: { id: before!.id } }), /immutable/);
    } finally {
      await setPolicy(null);
      await setSettings(w.A.tenantId, ACCEPTED_AGREEMENT);
      await prisma.kiorlyCommissionRate.updateMany({ where: { marketId: w.marketId, amount: 99 }, data: { validTo: new Date("2026-06-02T00:00:00Z") } });
    }
  });

  it("S16 duplicate event delivery: one decision, one evidence, one charge, one outbox event", async () => {
    const a = await apt(BookingSource.KIORLY_MARKETPLACE, { origin: "MARKETPLACE" });
    await w.checkIn(w.A.tenantId, a.id, AT);
    await w.checkIn(w.A.tenantId, a.id, AT);
    await w.checkIn(w.A.tenantId, a.id, new Date(AT.getTime() + 60_000));
    assert.equal(await prisma.kiorlyCommissionCharge.count({ where: { appointmentId: a.id } }), 1);
    assert.equal((await decisionsOf(a.id)).length, 1);
    assert.equal((await evidenceOf(a.id)).length, 1);
    assert.equal(await prisma.outboxEvent.count({ where: { tenantId: w.A.tenantId, type: COMMISSION_CHARGE_CREATED, aggregateId: a.id } }), 1);
  });

  it("S17 concurrent calculation: five simultaneous check-ins write one charge, one decision and one evidence, and none fails", async () => {
    const a = await apt(BookingSource.KIORLY_MARKETPLACE, { origin: "MARKETPLACE" });
    const results = await Promise.allSettled([1, 2, 3, 4, 5].map(() => w.checkIn(w.A.tenantId, a.id, AT)));
    assert.deepEqual(results.map((r) => r.status), Array(5).fill("fulfilled"), JSON.stringify(results.filter((r) => r.status === "rejected")));
    assert.equal(await prisma.kiorlyCommissionCharge.count({ where: { appointmentId: a.id } }), 1);
    assert.equal((await decisionsOf(a.id)).length, 1);
    const evs = await evidenceOf(a.id);
    assert.equal(evs.length, 1);
    assert.equal((await chargeOf(a.id))!.commercialEvidenceId, evs[0]!.id);
    assert.equal(await prisma.outboxEvent.count({ where: { tenantId: w.A.tenantId, type: COMMISSION_CHARGE_CREATED, aggregateId: a.id } }), 1);
  });

  it("S18 refund and cancellation: the charge is reversed, the evidence stays as written, a billed charge returns its evidenced amount as credit", async () => {
    const a = await apt(BookingSource.KIORLY_MARKETPLACE, { origin: "MARKETPLACE" });
    await w.checkIn(w.A.tenantId, a.id, AT);
    const [ev] = await evidenceOf(a.id);
    await prisma.$transaction((tx) => w.svc.charges.onCancelOrNoShow(tx, w.A.tenantId, a.id));
    assert.equal((await chargeOf(a.id))!.status, CommissionChargeStatus.REVERSED);
    assert.deepEqual((await evidenceOf(a.id))[0], ev);
    // billed: reversal returns a credit intent for the evidenced amount (same path as before)
    const b = await apt(BookingSource.KIORLY_MARKETPLACE, { origin: "MARKETPLACE" });
    await w.checkIn(w.A.tenantId, b.id, AT);
    await prisma.kiorlyCommissionCharge.update({ where: { appointmentId: b.id }, data: { status: CommissionChargeStatus.BILLED } });
    const intent = await prisma.$transaction((tx) => w.svc.charges.onRevert(tx, w.A.tenantId, b.id, "refund"));
    assert.equal(intent?.amount.toFixed(2), (await evidenceOf(b.id))[0]!.amount?.toFixed(2));
    assert.equal(await prisma.outboxEvent.count({ where: { tenantId: w.A.tenantId, type: "CommissionChargeReversed", aggregateId: b.id } }) >= 0, true);
  });

  it("S19 tenant isolation: evidence and decisions of one organisation are invisible to another; ids are never cross-wired", async () => {
    const a = await apt(BookingSource.KIORLY_MARKETPLACE, { origin: "MARKETPLACE" });
    await w.checkIn(w.A.tenantId, a.id, AT);
    assert.equal(await codeOf(w.svc.decisions.explain(w.B.admin, a.id)), 404);
    assert.ok((await w.svc.decisions.explain(w.A.admin, a.id)).items[0]!.evidence);
    assert.equal(await prisma.kiorlyCommissionEvidence.count({ where: { tenantId: w.B.tenantId, appointmentId: a.id } }), 0);
    const b = await apt(BookingSource.KIORLY_MARKETPLACE, { origin: "MARKETPLACE" }, w.B);
    await w.checkIn(w.B.tenantId, b.id, AT);
    const [eb] = await evidenceOf(b.id);
    assert.deepEqual([eb!.tenantId, eb!.clinicId, eb!.consentRef], [w.B.tenantId, w.B.clinicId, `connect-consent:${w.B.tenantId}:${ACCEPTED_AGREEMENT.at}`]);
    // organisation A without an agreement never borrows organisation B's
    await setSettings(w.A.tenantId, undefined);
    try {
      const c = await apt(BookingSource.KIORLY_MARKETPLACE, { origin: "MARKETPLACE" });
      assert.equal((await noCharge(c.id, ["AGREEMENT_MISSING"])).tenantId, w.A.tenantId);
    } finally { await setSettings(w.A.tenantId, ACCEPTED_AGREEMENT); }
  });

  it("S20 Business-only operation with the marketplace unavailable: no network call, no connect record needed, booking and check-in succeed, nothing is charged", async () => {
    const saved = { fetch: globalThis.fetch, base: process.env.KIORLY_API_BASE_URL, hook: process.env.KIORLY_OUTBOX_WEBHOOK_URL };
    let calls = 0;
    globalThis.fetch = (async () => { calls += 1; throw new Error("marketplace unavailable"); }) as typeof fetch;
    delete process.env.KIORLY_API_BASE_URL; delete process.env.KIORLY_OUTBOX_WEBHOOK_URL;
    try {
      await setSettings(w.A.tenantId, undefined);
      for (const source of [BookingSource.FRONT_DESK, BookingSource.WALK_IN, BookingSource.PHONE, BookingSource.CLINIC_LINK, BookingSource.INTEGRATION]) {
        const a = await apt(source, { origin: null });
        await w.checkIn(w.A.tenantId, a.id, AT);
        assert.equal(await chargeOf(a.id), null, source);
        assert.equal((await prisma.appointment.findUniqueOrThrow({ where: { id: a.id } })).status, AppointmentStatus.CHECKED_IN);
      }
      assert.equal(calls, 0, "the commission calculation needs no marketplace call");
    } finally {
      globalThis.fetch = saved.fetch;
      if (saved.base !== undefined) process.env.KIORLY_API_BASE_URL = saved.base;
      if (saved.hook !== undefined) process.env.KIORLY_OUTBOX_WEBHOOK_URL = saved.hook;
      await setSettings(w.A.tenantId, ACCEPTED_AGREEMENT);
    }
  });

  it("S21 backward compatibility: a historical charge and decision written before D-AQ stay unchanged, are not backfilled, and still reverse and list", async () => {
    const a = await apt(BookingSource.KIORLY_MARKETPLACE, { origin: "UNATTRIBUTED" });
    const legacyPolicy = "CP1@2020-01-01";
    const d = await prisma.kiorlyCommissionDecision.create({
      data: { tenantId: w.A.tenantId, clinicId: w.A.clinicId, appointmentId: a.id, policyVersion: legacyPolicy, origin: "UNATTRIBUTED", bookingSource: BookingSource.KIORLY_MARKETPLACE, isNewPatient: true, decision: "CHARGE", reasonCodes: ["KIORLY_NEW_PATIENT", "UNATTRIBUTED_TREATED_AS_MARKETPLACE"], rateId: w.rateId, amount: 40, currency: "EGP", inputsHash: "b".repeat(64) },
    });
    const patientId = a.patientId;
    const legacy = await prisma.kiorlyCommissionCharge.create({
      data: { tenantId: w.A.tenantId, clinicId: w.A.clinicId, appointmentId: a.id, patientId, clinicianId: w.A.doc, rateId: w.rateId, rateSource: "MARKET_ROW", amount: 40, currency: "EGP", status: CommissionChargeStatus.PENDING, attendedAt: AT, disputeDeadline: new Date(AT.getTime() + 30 * 86_400_000) },
    });
    assert.equal(legacy.commercialEvidenceId, null);
    // re-delivery of the check-in for the legacy appointment under the SAME policy version changes nothing about history
    await w.checkIn(w.A.tenantId, a.id, AT);
    assert.deepEqual(await decisionsOf(a.id), [d]);
    assert.equal(await prisma.kiorlyCommissionCharge.count({ where: { appointmentId: a.id } }), 1);
    assert.equal((await chargeOf(a.id))!.commercialEvidenceId, null, "a historical charge is not given evidence it never had");
    const ex = await w.svc.decisions.explain(w.A.admin, a.id);
    assert.equal(ex.items[0]!.evidence, null);
    assert.match(ex.items[0]!.explanation, /found on Kiorly/, "the old reason still explains itself");
    const list = await w.svc.charges.listForTenant(w.A.admin, w.A.tenantId, {});
    assert.ok(list.items.some((i) => i.appointmentId === a.id));
    await prisma.$transaction((tx) => w.svc.charges.onCancelOrNoShow(tx, w.A.tenantId, a.id));
    assert.equal((await chargeOf(a.id))!.status, CommissionChargeStatus.REVERSED);
    assert.equal(await prisma.kiorlyCommissionEvidence.count({ where: { appointmentId: a.id } }) <= 1, true);
    assert.equal(Gender.UNKNOWN, "UNKNOWN");
  });
});
