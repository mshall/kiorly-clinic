import { clinicDay, clinicDayZone } from "../scheduling/clinic-day.contract";
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { AppointmentStatus, UserRole } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import { buildWorld, cleanup, type World } from "../home-visits/hv-test-kit";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { CommandCenterService } from "./command-center.service";
import { clinicFiAdapter } from "./clinic-fi.adapter";

const prisma = createPrismaClient();
const p = prisma as unknown as PrismaService;
const svc = new CommandCenterService(p, new AuditService(p));
const suffix = `${Date.now()}`.slice(-9);
const now = new Date();
const ago = (days: number) => new Date(now.getTime() - days * 86_400_000);
const status = (e: unknown) => (e as { getStatus: () => number }).getStatus();
const code = (c: string) => (e: unknown) => (e as { getResponse: () => { code: string } }).getResponse().code === c;

describe("Clinic command center and action center on the shared engine (integration)", () => {
  let w: World;
  let other: World;
  before(async () => {
    await prisma.$connect();
    w = await buildWorld(prisma, `${suffix}cc`);
    other = await buildWorld(prisma, `${suffix}cd`);
  });
  after(async () => {
    delete process.env.CLINIC_COMMAND_CENTER_ENABLED;
    // fi_action_event is append-only, so action rows of test organisations stay in the private test database.
    await cleanup(prisma, w.tenantId);
    await cleanup(prisma, other.tenantId);
    await prisma.$disconnect();
  });

  const invoice = (world: World, n: string, issueDate: Date, amount: number, extra: { discountPercent?: number; unitPrice?: number; catalogItemId?: string } = {}) =>
    prisma.invoice.create({
      data: {
        tenantId: world.tenantId, clinicId: world.clinicId, patientId: world.patient.id, invoiceNumber: n, issueDate, currency: "EGP", backgroundColor: "#fff", sectionsSnapshot: {},
        patientName: "Test Patient", clinicNameEn: "B", clinicNameAr: "ف", clinicAddressEn: "S", clinicAddressAr: "ش", clinicPhone: "1", clinicEmail: "a@example.com", clinicLicenseNumber: "L",
        lines: { create: [{ purpose: "Consultation", amountPaid: amount, discountPercent: extra.discountPercent ?? 0, unitPrice: extra.unitPrice, serviceCatalogItemId: extra.catalogItemId }] },
      },
    });
  const metric = (r: Awaited<ReturnType<CommandCenterService["get"]>>, id: string) => r.view.sections.howIsBusiness.find((m) => m.id === id)!;

  it("can be switched off, and only the owner or a group admin may use any route", async () => {
    process.env.CLINIC_COMMAND_CENTER_ENABLED = "false";
    await assert.rejects(svc.get(w.tenantId, w.admin.jwt), (e) => status(e) === 404);
    await assert.rejects(svc.actions(w.tenantId, w.admin.jwt), (e) => status(e) === 404);
    delete process.env.CLINIC_COMMAND_CENTER_ENABLED; // unset = on
    for (const call of [() => svc.get(w.tenantId, w.clinician.jwt), () => svc.detect(w.tenantId, w.clinician.jwt), () => svc.actions(w.tenantId, w.clinician.jwt), () => svc.command(w.tenantId, w.clinician.jwt, "x", { command: { type: "approve" }, expectedVersion: 1 })]) {
      await assert.rejects(call(), (e) => status(e) === 403);
    }
    await assert.rejects(svc.get(w.tenantId, w.admin.jwt, { from: "2026-13-99" }), (e) => status(e) === 400);
  });

  it("metrics reconcile to the source rows, stay inside the organisation, and unsupplied sources are not shown as zero", async () => {
    process.env.CLINIC_COMMAND_CENTER_ENABLED = "true";
    await invoice(w, `A-${suffix}`, ago(5), 90, { unitPrice: 100, discountPercent: 10 });
    await invoice(w, `B-${suffix}`, ago(10), 250.5);
    await invoice(other, `O-${suffix}`, ago(5), 99999);
    await prisma.appointment.create({ data: { tenantId: w.tenantId, clinicId: w.clinicId, patientId: w.patient.id, clinicianId: w.clinician.row.id, appointmentTypeId: w.homeType.id, startsAt: ago(120), endsAt: ago(120), feeAmount: 1, status: AppointmentStatus.COMPLETED } });

    const r = await svc.get(w.tenantId, w.admin.jwt, { locale: "ar" }, now);
    assert.equal(r.view.dir, "rtl");
    assert.equal(metric(r, "FI.REV.BOOKED").valueMinor, 35_050);
    assert.equal(metric(r, "FI.DISCOUNT").valueMinor, 1_000);
    assert.equal(metric(r, "FI.REV.NET").valueMinor, 34_050);
    assert.equal(metric(r, "FI.MARGIN.GROSS").status, "UNSUPPORTED");
    assert.equal(metric(r, "FI.MARGIN.GROSS").valueMinor, null);
    assert.deepEqual(r.services.items, [{ catalogItemId: null, name: "Consultation", count: 2, revenueMinor: 34_050, directCostMinor: null, marginMinor: null }]);
    assert.deepEqual(r.retention, { cohortSize: 1, lapsed: 1 });
    assert.ok(r.view.notChecked.includes("RESOURCE_UNDERUSED"));
    const empty = await svc.get(other.tenantId, other.admin.jwt, { from: day(ago(400)), to: day(ago(370)) }, now);
    assert.deepEqual(empty.services.items, []);
  });

  it("previews a briefing over complete days against the days before, and sends nothing", async () => {
    process.env.CLINIC_COMMAND_CENTER_ENABLED = "true";
    const b = await svc.briefing(w.tenantId, w.admin.jwt, { period: "weekly" }, now);
    assert.equal(b.delivery, "PREVIEW_NOT_SENT");
    assert.ok(b.to < clinicDay(await clinicDayZone(prisma as never, w.tenantId), now).date && b.comparedWith.to < b.from);
    const booked = b.figures.find((f) => f.id === "FI.REV.BOOKED")!;
    assert.equal(booked.changeMinor, booked.valueMinor! - booked.previousMinor!);
    await assert.rejects(svc.briefing(w.tenantId, w.admin.jwt, { period: "monthly" }, now), (e) => status(e) === 400);
    await assert.rejects(svc.briefing(w.tenantId, w.clinician.jwt, {}, now), (e) => status(e) === 403);
  });

  it("simulates only with supplied capacity and cost, and re-checks an action against the records", async () => {
    process.env.CLINIC_COMMAND_CENTER_ENABLED = "true";
    const change = { type: "NO_SHOW", noShowBps: 0 };
    const bare = await svc.simulate(w.tenantId, w.admin.jwt, { change }, now);
    assert.equal(bare.result.status, "UNSUPPORTED");
    assert.ok(bare.result.missing.includes("capacityUnits") && bare.result.missing.includes("fixedCostMinor"));
    await prisma.appointment.create({ data: { tenantId: w.tenantId, clinicId: w.clinicId, patientId: w.patient.id, clinicianId: w.clinician.row.id, appointmentTypeId: w.homeType.id, startsAt: ago(3), endsAt: ago(3), feeAmount: 1, status: AppointmentStatus.NO_SHOW } });
    const full = await svc.simulate(w.tenantId, w.admin.jwt, { change, assumptions: { capacityUnits: 100, variableCostPerUnitMinor: 0, fixedCostMinor: 0 } }, now);
    assert.equal(full.result.status, "OK");
    assert.deepEqual(full.suppliedByUser, ["capacityUnits", "variableCostPerUnitMinor", "fixedCostMinor"]);
    await assert.rejects(svc.simulate(w.tenantId, w.admin.jwt, { change, assumptions: { capacityUnits: -1 } }, now), (e) => status(e) === 400);
    await assert.rejects(svc.simulate(w.tenantId, w.clinician.jwt, { change }, now), (e) => status(e) === 403);
    await assert.rejects(svc.verification(w.tenantId, w.admin.jwt, "missing", now), (e) => status(e) === 404);
  });

  it("shows a service margin only once its direct cost is entered", async () => {
    process.env.CLINIC_COMMAND_CENTER_ENABLED = "true";
    const item = await prisma.serviceCatalogItem.create({ data: { tenantId: w.tenantId, code: `SC-${suffix}`, nameEn: "Costed" } });
    await invoice(w, `SC-${suffix}`, ago(2), 100, { unitPrice: 100, catalogItemId: item.id });
    const row = async () => (await svc.get(w.tenantId, w.admin.jwt, {}, now)).services.items.find((i) => i.catalogItemId === item.id)!;
    assert.equal((await row()).marginMinor, null);
    await svc.setDirectCost(w.tenantId, w.admin.jwt, item.id, 3000);
    const costed = await row();
    assert.equal(costed.marginMinor, costed.revenueMinor - 3000);
    await svc.setDirectCost(w.tenantId, w.admin.jwt, item.id, null);
    assert.equal((await row()).marginMinor, null);
    await prisma.invoice.deleteMany({ where: { tenantId: w.tenantId, invoiceNumber: `SC-${suffix}` } });
  });

  it("checks discounts only once the organisation sets a limit", async () => {
    process.env.CLINIC_COMMAND_CENTER_ENABLED = "true";
    await invoice(w, `D-${suffix}`, ago(2), 60, { unitPrice: 100, discountPercent: 40 });
    const rules = async () => (await svc.get(w.tenantId, w.admin.jwt, {}, now)).view.notChecked;
    assert.ok((await rules()).includes("DISCOUNT_EXCESS"));
    await prisma.orgOperatingSettings.create({ data: { tenantId: w.tenantId, settings: { discountLimitPercent: 20 }, updatedByUserId: w.admin.row.id } });
    const view = (await svc.get(w.tenantId, w.admin.jwt, {}, now)).view;
    assert.ok(!view.notChecked.includes("DISCOUNT_EXCESS"));
    const found = [...view.sections.moneyLost, ...view.sections.waste, ...view.sections.needsAttention].filter((f) => f.ruleId === "DISCOUNT_EXCESS");
    assert.equal(new Set(found.map((f) => f.dedupeKey)).size, 1);
    await prisma.orgOperatingSettings.delete({ where: { tenantId: w.tenantId } });
    await prisma.invoice.deleteMany({ where: { tenantId: w.tenantId, invoiceNumber: `D-${suffix}` } });
  });

  it("FG-10 includes discounted receipt lines (unitPrice null) in FI discount detector input and facts via receipt net amount", async () => {
    process.env.CLINIC_COMMAND_CENTER_ENABLED = "true";
    const created = await invoice(w, `RCPT-${suffix}`, ago(2), 60, { discountPercent: 40 });
    await prisma.orgOperatingSettings.deleteMany({ where: { tenantId: w.tenantId } });
    await prisma.orgOperatingSettings.create({ data: { tenantId: w.tenantId, settings: { discountLimitPercent: 20 }, updatedByUserId: w.admin.row.id } });
    try {
      const l = await prisma.invoiceLine.findFirstOrThrow({ where: { invoiceId: created.id } });
      assert.equal(l.unitPrice, null, "receipt line carries unitPrice null");
      const adapter = clinicFiAdapter(p, {} as never, "clinic");
      const scope = { orgRef: w.tenantId, currency: "EGP", from: "2020-01-01", to: "2099-12-31" };
      const din = await adapter.detectorInput!(scope as never);
      const dRows = (din.discounts ?? []).filter((x) => x.ref.sourceType === "invoice_line" && x.ref.sourceId === l.id);
      assert.equal(dRows.length, 1, "receipt line with discount must not be skipped by detector input");
      assert.equal(dRows[0]!.amountMinor, 4000);
      assert.equal(dRows[0]!.discountBps, 4000);
      const facts = await adapter.facts!(scope as never);
      const dFact = facts.facts.find((f) => f.kind === "DISCOUNT" && f.sourceId === l.id);
      assert.ok(dFact && dFact.amountMinor === 4000, `expected DISCOUNT fact 4000 for receipt line, got ${JSON.stringify(dFact)}`);
    } finally {
      await prisma.orgOperatingSettings.deleteMany({ where: { tenantId: w.tenantId } });
      await prisma.invoice.deleteMany({ where: { tenantId: w.tenantId, invoiceNumber: `RCPT-${suffix}` } });
    }
  });

  it("findings become actions once, follow the workflow with maker-checker and version checks, and stay inside the organisation", async () => {
    process.env.CLINIC_COMMAND_CENTER_ENABLED = "true";
    const item = await prisma.serviceCatalogItem.create({ data: { tenantId: w.tenantId, code: `S${suffix}`, nameEn: "Consultation" } });
    await prisma.servicePrice.create({ data: { tenantId: w.tenantId, catalogItemId: item.id, effectiveFrom: ago(100), amount: 300, currency: "EGP" } });
    await invoice(w, `C-${suffix}`, ago(2), 200, { unitPrice: 200, catalogItemId: item.id });

    const first = await svc.detect(w.tenantId, w.admin.jwt, {}, now);
    assert.ok(first.created >= 1);
    assert.equal((await svc.detect(w.tenantId, w.admin.jwt, {}, now)).created, 0, "the same finding is recorded once");
    for (const a of (await svc.actions(w.tenantId, w.admin.jwt)).items) assert.equal((await svc.verification(w.tenantId, w.admin.jwt, a.id, now)).outcome, "STILL_DETECTED", a.ruleId);
    const action = (await svc.actions(w.tenantId, w.admin.jwt)).items.find((a) => a.ruleId === "PRICE_MISMATCH")!;
    assert.equal(action.status, "DETECTED");
    assert.deepEqual((await svc.actions(other.tenantId, other.admin.jwt)).items, []);
    await assert.rejects(svc.command(other.tenantId, other.admin.jwt, action.id, { command: { type: "investigate" }, expectedVersion: action.version }), (e) => status(e) === 404);
    await assert.rejects(svc.events(other.tenantId, other.admin.jwt, action.id), (e) => status(e) === 404);

    const run = (command: object, version: number, as = w.admin.jwt) => svc.command(w.tenantId, as, action.id, { command, expectedVersion: version });
    await assert.rejects(run({ type: "approve" }, action.version), code("ILLEGAL_TRANSITION"));
    await assert.rejects(run({ type: "nonsense" }, action.version), (e) => status(e) === 400);
    let a = await run({ type: "investigate" }, action.version);
    await assert.rejects(run({ type: "investigate" }, action.version), code("VERSION_CONFLICT"));
    a = await run({ type: "analyze", facts: ["billed below list"], causes: ["manual override"] }, a.version);
    a = await run({ type: "recommend", recommendation: "Review the price list" }, a.version);
    await assert.rejects(run({ type: "approve" }, a.version), code("MAKER_CANNOT_CHECK"));
    const second = await prisma.user.create({ data: { tenantId: w.tenantId, email: `ga.${suffix}@example.com`, passwordHash: "x", displayName: "Group admin", role: UserRole.GROUP_ADMIN } });
    const jwt2 = { ...w.admin.jwt, userId: second.id, role: UserRole.GROUP_ADMIN, isTenantOwner: false };
    a = await run({ type: "approve" }, a.version, jwt2);
    assert.equal(a.status, "APPROVED");
    await assert.rejects(run({ type: "assign", assigneeId: other.admin.row.id }, a.version), (e) => status(e) === 404);
    const history = (await svc.events(w.tenantId, w.admin.jwt, action.id)).items;
    assert.equal(history.length, 5);

    // Completion evidence and measurement sources must be real records of this organisation (V4.3 §36).
    const own = (await prisma.invoice.findFirstOrThrow({ where: { tenantId: w.tenantId } })).id;
    const foreign = (await prisma.invoice.findFirstOrThrow({ where: { tenantId: other.tenantId } })).id;
    a = await run({ type: "assign", assigneeId: w.admin.row.id }, a.version, jwt2);
    a = await run({ type: "start" }, a.version);
    await assert.rejects(run({ type: "complete", evidence: [{ sourceType: "note", sourceId: "done" }] }, a.version), code("EVIDENCE_TYPE_UNSUPPORTED"));
    await assert.rejects(run({ type: "complete", evidence: [{ sourceType: "invoice", sourceId: "made-up" }] }, a.version), code("EVIDENCE_NOT_FOUND"));
    await assert.rejects(run({ type: "complete", evidence: [{ sourceType: "invoice", sourceId: foreign }] }, a.version), code("EVIDENCE_NOT_FOUND"));
    a = await run({ type: "complete", evidence: [{ sourceType: "invoice", sourceId: own }] }, a.version);
    const measurement = { method: "invoice after correction", baselineMinor: 0, observedMinor: 100, currency: "EGP", sources: [{ sourceType: "invoice", sourceId: foreign }] };
    await assert.rejects(run({ type: "measure", measurement }, a.version), code("EVIDENCE_NOT_FOUND"));
    await assert.rejects(prisma.$executeRawUnsafe("delete from fi_action_event where org_id = $1", w.tenantId), /append-only/);
  });
});

function day(d: Date) {
  return d.toISOString().slice(0, 10);
}
