/**
 * G01 S15 deterministic leakage case "excess discount" on the Clinic's real data path (real Postgres, synthetic organisation, real command-center service).
 * Worked out on paper first, with the organisation discount limit set to 20 %, amounts in cents:
 *   line A  1 x 100.00 at 40 %  -> discount 40.00  -> 4000, above the limit  -> finding, exposure 4000
 *   line B  2 x 200.00 at 25 %  -> discount 100.00 -> 10000, above the limit -> finding, exposure 10000
 *   line C  1 x 100.00 at 20 %  -> exactly at the limit                       -> no finding
 *   line D  1 x 100.00 at 10 %  -> below the limit                            -> no finding
 *   another organisation with a 90 % discount never appears here.
 * Findings carry the line as evidence, a measured exposure (never a realised saving), one dedupe key each, and a second run gives the same keys.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { AuditService } from "../audit/audit.service";
import { buildWorld, cleanup, type World } from "../home-visits/hv-test-kit";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { CommandCenterService } from "./command-center.service";

const prisma = createPrismaClient();
const p = prisma as unknown as PrismaService;
const svc = new CommandCenterService(p, new AuditService(p));
const suffix = `${Date.now()}`.slice(-9);
const now = new Date();
const ago = (days: number) => new Date(now.getTime() - days * 86_400_000);

describe("G01 S15 leakage: excess discount (hand-calculated)", () => {
  let w: World, other: World;
  const lineIds: Record<string, string> = {};
  const invoice = async (world: World, n: string, amountPaid: number, unitPrice: number, quantity: number, discountPercent: number) => {
    const inv = await prisma.invoice.create({
      data: {
        tenantId: world.tenantId, clinicId: world.clinicId, patientId: world.patient.id, invoiceNumber: n, issueDate: ago(2), currency: "EGP", backgroundColor: "#fff", sectionsSnapshot: {},
        patientName: "Test Patient", clinicNameEn: "B", clinicNameAr: "ف", clinicAddressEn: "S", clinicAddressAr: "ش", clinicPhone: "1", clinicEmail: "a@example.com", clinicLicenseNumber: "L",
        lines: { create: [{ purpose: "Consultation", amountPaid, quantity, unitPrice, discountPercent }] },
      },
      include: { lines: true },
    });
    return inv.lines[0].id;
  };
  const found = async () => {
    const view = (await svc.get(w.tenantId, w.admin.jwt, {}, now)).view;
    // a finding may be listed in more than one section of the view; the dedupe key is the identity
    const all = [...view.sections.moneyLost, ...view.sections.waste, ...view.sections.needsAttention].filter((f) => f.ruleId === "DISCOUNT_EXCESS");
    return { view, findings: [...new Map(all.map((f) => [f.dedupeKey, f])).values()] };
  };
  before(async () => {
    process.env.CLINIC_COMMAND_CENTER_ENABLED = "true";
    await prisma.$connect();
    w = await buildWorld(prisma, `${suffix}dl`);
    other = await buildWorld(prisma, `${suffix}dm`);
    lineIds.A = await invoice(w, `A-${suffix}`, 60, 100, 1, 40);
    lineIds.B = await invoice(w, `B-${suffix}`, 300, 200, 2, 25);
    lineIds.C = await invoice(w, `C-${suffix}`, 80, 100, 1, 20);
    lineIds.D = await invoice(w, `D-${suffix}`, 90, 100, 1, 10);
    await invoice(other, `O-${suffix}`, 10, 100, 1, 90);
    await prisma.orgOperatingSettings.create({ data: { tenantId: w.tenantId, settings: { discountLimitPercent: 20 }, updatedByUserId: w.admin.row.id } });
  });
  after(async () => {
    delete process.env.CLINIC_COMMAND_CENTER_ENABLED;
    await cleanup(prisma, w.tenantId);
    await cleanup(prisma, other.tenantId);
    await prisma.$disconnect();
  });

  it("exactly the two lines above the limit are found, with the hand-calculated exposure and the line as evidence", async () => {
    const { view, findings } = await found();
    assert.ok(!view.notChecked.includes("DISCOUNT_EXCESS"));
    assert.equal(findings.length, 2);
    const byLine = new Map(findings.map((f) => [f.evidence[0].sourceId, f]));
    assert.deepEqual([...byLine.keys()].sort(), [lineIds.A, lineIds.B].sort());
    assert.equal(byLine.get(lineIds.A)!.impact?.amountMinor, 4000);
    assert.equal(byLine.get(lineIds.B)!.impact?.amountMinor, 10000);
    for (const f of findings) {
      assert.equal(f.impact?.kind, "MEASURED_EXPOSURE", "an exposure, never a realised saving");
      assert.equal(f.evidence.length, 1);
      assert.equal(f.evidence[0].sourceType, "invoice_line");
    }
    assert.ok(!byLine.has(lineIds.C), "a discount exactly at the limit is allowed");
    assert.ok(!byLine.has(lineIds.D), "a discount below the limit is allowed");
  });

  it("each finding has its own dedupe key, a second run gives the same keys, and raising the limit above 40 % clears both", async () => {
    const first = (await found()).findings.map((f) => f.dedupeKey).sort();
    assert.equal(new Set(first).size, 2);
    assert.deepEqual((await found()).findings.map((f) => f.dedupeKey).sort(), first);
    await prisma.orgOperatingSettings.update({ where: { tenantId: w.tenantId }, data: { settings: { discountLimitPercent: 40 } } });
    assert.deepEqual((await found()).findings, [], "at a 40 % limit the 40 % line is exactly at the limit and the 25 % line is below it");
  });
});
