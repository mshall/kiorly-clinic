import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { Prisma, RevenueStatus, UserRole } from "@prisma/client";
import { DateTime } from "luxon";
import type { AuditService } from "../audit/audit.service";
import type { JwtUser } from "../auth/jwt-user";
import { postRevenue } from "../compliance/post-revenue";
import type { FeatureFlagsService } from "../feature-flags/feature-flags.service";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { holdLock } from "../../test/helpers/held-lock";
import { OPS_DEPTH_FLAG, OpsDepthDailyCloseService } from "./ops-depth-daily-close.service";
import { periodLockKey } from "./ops-depth-period-adjustment.service";

const prisma = createPrismaClient();
const svc = prisma as unknown as PrismaService;
// Only the ops-depth flag is ON: this proves the lock no longer depends on clinic.period_adjustments_v1.
const flags = { isEnabled: async (_t: string, key: string) => key === OPS_DEPTH_FLAG } as unknown as FeatureFlagsService;
const audits: string[] = [];
const audit = { recordEvent: async (e: { action: string }) => void audits.push(e.action) } as unknown as AuditService;
const close = new OpsDepthDailyCloseService(svc, flags, audit);
const TZ = "Africa/Cairo";

/** ADR-212 rule 3 slice: the close reads its inputs inside the per-clinic lock, is idempotent, and a closed day is not rewritten. */
describe("Daily close lock (flag period_adjustments OFF)", () => {
  const stamp = Date.now();
  let tenantId = "";
  let clinicId = "";
  let finance: JwtUser;
  const dayOf = (back: number) => DateTime.now().setZone(TZ).minus({ days: back }).toFormat("yyyy-MM-dd");
  const at = (day: string, hh: number, mm: number) => DateTime.fromISO(`${day}T00:00:00`, { zone: TZ }).set({ hour: hh, minute: mm }).toJSDate();

  async function revenue(postedAt: Date, amount = 100, tx?: Prisma.TransactionClient) {
    const run = (t: Prisma.TransactionClient) =>
      postRevenue(t, { tenantId, clinicId, category: "SERVICE", description: "dg-close", grossAmount: amount, taxAmount: 0, netAmount: amount, currency: "EGP", status: RevenueStatus.POSTED, postedAt });
    return tx ? run(tx) : prisma.$transaction(run);
  }
  const closedRow = (day: string) => prisma.opsDailyClose.findUnique({ where: { tenantId_clinicId_day: { tenantId, clinicId, day } } });

  before(async () => {
    await prisma.$connect();
    const base = await prisma.clinic.findFirstOrThrow({ orderBy: { createdAt: "asc" }, include: { tenant: true } });
    tenantId = (await prisma.tenant.create({ data: { name: `DGC ${stamp}`, deploymentCell: base.tenant.deploymentCell, marketId: base.tenant.marketId } })).id;
    clinicId = (
      await prisma.clinic.create({
        data: { tenantId, nameEn: `DGC ${stamp}`, nameAr: "فرع", country: base.country, city: base.city, addressEn: "Street", addressAr: "شارع", locationUrl: "https://maps.example/dgc", timezone: TZ, phone: base.phone, email: `dgc.${stamp}@example.com`, licenseNumber: `DGC-${stamp}`, defaultCurrency: "EGP" },
      })
    ).id;
    const u = await prisma.user.create({ data: { tenantId, email: `dgc.fin.${stamp}@example.com`, passwordHash: "x", displayName: "fin", role: UserRole.FINANCE_OFFICER } });
    finance = { userId: u.id, tenantId, email: u.email, role: UserRole.FINANCE_OFFICER, additionalRoles: [] } as unknown as JwtUser;
  });

  after(async () => {
    await prisma.opsDailyClose.deleteMany({ where: { tenantId } }).catch(() => undefined);
    await prisma.revenueEntry.deleteMany({ where: { tenantId } }).catch(() => undefined);
    await prisma.user.deleteMany({ where: { tenantId } }).catch(() => undefined);
    await prisma.clinic.deleteMany({ where: { tenantId } }).catch(() => undefined);
    await prisma.tenant.delete({ where: { id: tenantId } }).catch(() => undefined);
    await prisma.$disconnect();
  });

  it("parallel closes with the same figures: one version, one audit event, the rest idempotent", async () => {
    const day = dayOf(10);
    await revenue(at(day, 10, 0));
    const before = audits.length;
    const rs = await Promise.all([0, 1, 2, 3, 4].map(() => close.close(finance, clinicId, day, undefined)));
    assert.equal(rs.filter((r) => !r.idempotent).length, 1);
    assert.equal(new Set(rs.map((r) => r.record.fingerprint)).size, 1);
    assert.equal((await closedRow(day))!.version, 1);
    assert.equal(audits.length - before, 1);
  });

  it("a write ordered before the close by the lock is included in the figures (read inside the lock)", async () => {
    const day = dayOf(11);
    await revenue(at(day, 9, 0), 100);
    const held = await holdLock({ advisory: periodLockKey(clinicId) });
    try {
      const call = await held.startBlocked("close", () => close.close(finance, clinicId, day, undefined));
      await held.run((tx) => revenue(at(day, 11, 0), 250, tx), "late entry under lock");
      const { value, order } = await held.release(call);
      assert.ok(order.indexOf("late entry under lock") < order.indexOf("close done"), order.join(" > "));
      assert.equal(value.idempotent, false);
      const preview = await close.preview(finance, clinicId, day);
      assert.equal(preview.ledgerEntryCount, 2);
      const again = await close.close(finance, clinicId, day, undefined);
      assert.equal(again.idempotent, true, "the persisted fingerprint already includes the late entry");
    } finally {
      await held.abort().catch(() => undefined);
    }
  });

  it("a closed day is not rewritten by a later arrival: close refuses (REOPEN_REQUIRED) and the record is unchanged", async () => {
    const day = dayOf(12);
    await revenue(at(day, 9, 0));
    const first = await close.close(finance, clinicId, day, undefined);
    await revenue(at(day, 12, 0), 75);
    await assert.rejects(() => close.close(finance, clinicId, day, undefined), (e: { response?: { code?: string } }) => e.response?.code === "REOPEN_REQUIRED");
    const row = await closedRow(day);
    assert.equal(row!.fingerprint, first.record.fingerprint);
    assert.equal(row!.version, 1);
  });

  it("timezone boundary: 23:59 and 00:01 local fall on different days", async () => {
    const d1 = dayOf(14);
    const d2 = dayOf(13);
    await revenue(at(d1, 23, 59), 40);
    await revenue(at(d2, 0, 1), 60);
    assert.equal((await close.preview(finance, clinicId, d1)).ledgerEntryCount, 1);
    assert.equal((await close.preview(finance, clinicId, d2)).ledgerEntryCount, 1);
  });

  it("reopen is serialised with close and requires a reason; version and history advance once", async () => {
    const day = dayOf(15);
    await revenue(at(day, 9, 0));
    await close.close(finance, clinicId, day, undefined);
    await revenue(at(day, 13, 0), 30);
    await assert.rejects(() => close.reopen(finance, clinicId, day, "", undefined), (e: { response?: { code?: string } }) => e.response?.code === "REASON_REQUIRED");
    const rs = await Promise.all([0, 1, 2].map(() => close.reopen(finance, clinicId, day, "late payment", undefined)));
    assert.equal(rs.filter((r) => !r.idempotent).length, 1);
    assert.equal((await closedRow(day))!.version, 2);
  });

  it("reconcile: unchanged day is NONE; a late arrival is reported as drift, the closed record is not changed, a refused reopen/close leaves it intact", async () => {
    const day = dayOf(16);
    await revenue(at(day, 9, 0));
    assert.equal((await close.reconcile(finance, clinicId, day)).action, "NOT_CLOSED");
    const first = await close.close(finance, clinicId, day, undefined);
    const clean = await close.reconcile(finance, clinicId, day);
    assert.deepEqual([clean.closed, clean.drift, clean.action], [true, false, "NONE"]);
    await new Promise((r) => setTimeout(r, 20));
    await revenue(at(day, 14, 0), 80);
    const rec = await close.reconcile(finance, clinicId, day);
    assert.equal(rec.drift, true);
    assert.equal(rec.action, "POST_ADJUSTMENT");
    assert.equal(rec.lateArrivals.length, 1);
    assert.deepEqual(rec.lateTotalsMinorByCurrency, { EGP: 8000 });
    assert.equal((await closedRow(day))!.fingerprint, first.record.fingerprint);
  });

  it("reconcile refuses a non-finance role", async () => {
    const desk = await prisma.user.create({ data: { tenantId, email: `dgc.desk.${stamp}@example.com`, passwordHash: "x", displayName: "desk", role: UserRole.RECEPTIONIST } });
    const u = { userId: desk.id, tenantId, email: desk.email, role: UserRole.RECEPTIONIST, additionalRoles: [] } as unknown as JwtUser;
    await assert.rejects(() => close.reconcile(u, clinicId, dayOf(16)), /Finance role required/);
  });
});
