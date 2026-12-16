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
import { OpsDepthDailyCloseService } from "./ops-depth-daily-close.service";
import { OpsDepthPeriodAdjustmentService, PERIOD_ADJUSTMENT_FLAG } from "./ops-depth-period-adjustment.service";

const prisma = createPrismaClient();
const svc = prisma as unknown as PrismaService;
const on = new Set<string>();
const flags = { isEnabled: async (_t: string, key: string) => on.has(key) } as unknown as FeatureFlagsService;
const audit = { recordEvent: async (e: Record<string, unknown>) => void (await prisma.auditLog.create({ data: { tenantId: e.tenantId as string, actorId: e.actorId as string | null, clinicId: e.clinicId as string | null, action: e.action as string, resource: e.resource as string, resourceId: e.resourceId as string | null, metadata: (e.metadata ?? {}) as Prisma.InputJsonValue } })) } as unknown as AuditService;
const periods = new OpsDepthPeriodAdjustmentService(svc, flags, audit);
const close = new OpsDepthDailyCloseService(svc, flags, audit, periods);
const code = (c: string) => (e: { response?: { code?: string } }) => e.response?.code === c;

describe("V5 accounting periods: adjustments after a day is closed", () => {
  const stamp = Date.now();
  let tenantId: string;
  let clinicId: string;
  let otherClinicId: string;
  let tz: string;
  let finance: JwtUser;
  let desk: JwtUser;
  let today: string;
  let originalDay: string;
  let revEgp: string;
  let revAed: string;
  let revOther: string;
  let n = 0;
  const key = () => `fin04-${stamp}-${++n}`;
  const user = (id: string, email: string, role: UserRole) => ({ userId: id, tenantId, email, role, additionalRoles: [] }) as unknown as JwtUser;
  const body = (over: Record<string, unknown> = {}) => ({ clinicId, originalDay, originalRef: { type: "REVENUE_ENTRY" as const, id: revEgp }, amount: -50, currency: "EGP", kind: "CORRECTION", reason: "wrong fee entered", ...over });
  const closedRow = (day: string) => prisma.opsDailyClose.findUniqueOrThrow({ where: { tenantId_clinicId_day: { tenantId, clinicId, day } } });

  async function revenue(currency: string, amount: number, postedAt: Date, forClinic = clinicId) {
    return (
      await prisma.$transaction((tx) =>
        postRevenue(tx, { tenantId, clinicId: forClinic, category: "SERVICE", description: "fin04", grossAmount: amount, taxAmount: 0, netAmount: amount, currency, status: RevenueStatus.POSTED, postedAt }),
      )
    ).revenueEntryId;
  }

  before(async () => {
    await prisma.$connect();
    const base = await prisma.clinic.findFirstOrThrow({ orderBy: { createdAt: "asc" }, include: { tenant: true } });
    tenantId = (await prisma.tenant.create({ data: { name: `FIN04 ${stamp}`, deploymentCell: base.tenant.deploymentCell, marketId: base.tenant.marketId } })).id;
    const mkClinic = async (label: string) =>
      (
        await prisma.clinic.create({
          data: { tenantId, nameEn: `FIN04 ${label} ${stamp}`, nameAr: "فرع", country: base.country, city: base.city, addressEn: "Street", addressAr: "شارع", locationUrl: "https://maps.example/fin04", timezone: "Africa/Cairo", phone: base.phone, email: `fin04.${label}.${stamp}@example.com`, licenseNumber: `FIN04-${label}-${stamp}`, defaultCurrency: "EGP" },
        })
      ).id;
    clinicId = await mkClinic("a");
    otherClinicId = await mkClinic("b");
    tz = "Africa/Cairo";
    const mk = (email: string, role: UserRole) => prisma.user.create({ data: { tenantId, email: `${email}.${stamp}@example.com`, passwordHash: "x", displayName: email, role } });
    const f = await mk("fin04.fin", UserRole.FINANCE_OFFICER);
    const d = await mk("fin04.desk", UserRole.RECEPTIONIST);
    finance = user(f.id, f.email, UserRole.FINANCE_OFFICER);
    desk = user(d.id, d.email, UserRole.RECEPTIONIST);
    const now = DateTime.now().setZone(tz);
    today = now.toFormat("yyyy-MM-dd");
    originalDay = now.minus({ days: 3 }).toFormat("yyyy-MM-dd");
    const at = now.minus({ days: 3 }).set({ hour: 12 }).toJSDate();
    revEgp = await revenue("EGP", 200, at);
    revAed = await revenue("AED", 100, at);
    revOther = await revenue("EGP", 80, at, otherClinicId);
    await prisma.opsDailyClose.create({ data: { tenantId, clinicId, day: originalDay, version: 2, fingerprint: "fp-closed-original", closedBy: f.id, history: [{ v: 1 }, { v: 2 }] } });
    on.add(PERIOD_ADJUSTMENT_FLAG);
  });

  after(async () => {
    await prisma.auditLog.deleteMany({ where: { tenantId } }).catch(() => undefined);
    await prisma.tenant.delete({ where: { id: tenantId } }).catch(() => undefined);
    await prisma.$disconnect();
  });

  it("flag OFF: answers FEATURE_DISABLED and writes nothing", async () => {
    on.delete(PERIOD_ADJUSTMENT_FLAG);
    await assert.rejects(periods.post(finance, body(), key()), code("FEATURE_DISABLED"));
    on.add(PERIOD_ADJUSTMENT_FLAG);
    assert.equal(await prisma.financialPeriodAdjustment.count({ where: { tenantId } }), 0);
  });

  it("posts to the OPEN day, references the original and the close it saw, and never touches the closed day", async () => {
    const before = await closedRow(originalDay);
    const r = await periods.post(finance, body({ amount: -50 }), key());
    assert.equal(r.idempotentReplay, false);
    assert.deepEqual([r.postedDay, r.originalDay, r.amountMinor, r.currency], [today, originalDay, -5000, "EGP"]);
    assert.deepEqual(r.originalRef, { type: "REVENUE_ENTRY", id: revEgp });
    assert.deepEqual(r.closedAtAdjustment, { version: 2, fingerprint: "fp-closed-original" });
    const after = await closedRow(originalDay);
    assert.deepEqual([after.version, after.fingerprint, after.closedBy, after.closedAt.getTime(), after.updatedAt.getTime(), JSON.stringify(after.history)], [before.version, before.fingerprint, before.closedBy, before.closedAt.getTime(), before.updatedAt.getTime(), JSON.stringify(before.history)]);
    const orig = await prisma.revenueEntry.findUniqueOrThrow({ where: { id: revEgp } });
    assert.equal(Number(orig.netAmount), 200, "the original entry is not rewritten");
    const a = await prisma.auditLog.findFirst({ where: { tenantId, action: "PERIOD_ADJUSTMENT_POSTED", resourceId: r.id } });
    assert.ok(a);
    assert.equal((a!.metadata as { originalCloseFingerprint?: string }).originalCloseFingerprint, "fp-closed-original");
  });

  it("each refusal is explicit and audited: open original day, same-day posting, closed posting day, future day", async () => {
    await assert.rejects(periods.post(finance, body({ originalDay: today, originalRef: { type: "REVENUE_ENTRY", id: revEgp } }), key()), code("ORIGINAL_DAY_MISMATCH"));
    const openDay = DateTime.now().setZone(tz).minus({ days: 5 }).toFormat("yyyy-MM-dd");
    const openRev = await revenue("EGP", 60, DateTime.now().setZone(tz).minus({ days: 5 }).set({ hour: 12 }).toJSDate());
    await assert.rejects(periods.post(finance, body({ originalDay: openDay, originalRef: { type: "REVENUE_ENTRY", id: openRev } }), key()), code("ORIGINAL_PERIOD_NOT_CLOSED"));
    await assert.rejects(periods.post(finance, body({ postingDay: originalDay }), key()), code("POSTING_BEFORE_ORIGINAL"));
    await assert.rejects(periods.post(finance, body({ postingDay: DateTime.now().setZone(tz).plus({ days: 1 }).toFormat("yyyy-MM-dd") }), key()), code("POSTING_DAY_IN_FUTURE"));
    const yesterday = DateTime.now().setZone(tz).minus({ days: 1 }).toFormat("yyyy-MM-dd");
    await prisma.opsDailyClose.create({ data: { tenantId, clinicId, day: yesterday, version: 1, fingerprint: "fp-yesterday", closedBy: finance.userId } });
    await assert.rejects(periods.post(finance, body({ postingDay: yesterday }), key()), code("POSTING_PERIOD_CLOSED"));
    assert.ok((await prisma.auditLog.count({ where: { tenantId, action: "PERIOD_ADJUSTMENT_REFUSED" } })) >= 5);
    await prisma.opsDailyClose.delete({ where: { tenantId_clinicId_day: { tenantId, clinicId, day: yesterday } } });
  });

  it("input refusals: reason, kind, amount, currency, reference, role, other clinic or unknown entry", async () => {
    await assert.rejects(periods.post(finance, body({ reason: " " }), key()), code("REASON_REQUIRED"));
    await assert.rejects(periods.post(finance, body({ kind: "MAGIC" }), key()), code("KIND_INVALID"));
    await assert.rejects(periods.post(finance, body({ amount: 0 }), key()), code("AMOUNT_INVALID"));
    await assert.rejects(periods.post(finance, body({ amount: Number.NaN }), key()), code("AMOUNT_INVALID"));
    await assert.rejects(periods.post(finance, body({ currency: "AED" }), key()), code("CURRENCY_MISMATCH"));
    await assert.rejects(periods.post(finance, body({ originalRef: { type: "INVOICE", id: "x" } }), key()), code("ORIGINAL_REFERENCE_REQUIRED"));
    await assert.rejects(periods.post(finance, body({ originalRef: { type: "REVENUE_ENTRY", id: "nope" } }), key()), code("ORIGINAL_NOT_FOUND"));
    await assert.rejects(periods.post(finance, body({ originalRef: { type: "REVENUE_ENTRY", id: revOther } }), key()), code("ORIGINAL_NOT_FOUND"), "another clinic's entry");
    await assert.rejects(periods.post(desk, body(), key()), code("FINANCE_ROLE_REQUIRED"));
    await assert.rejects(periods.post(finance, body(), undefined), code("IDEMPOTENCY_KEY_REQUIRED"));
  });

  it("cannot take back more than the original across adjustments (200 original, 50 already adjusted)", async () => {
    await assert.rejects(periods.post(finance, body({ amount: -160 }), key()), code("ADJUSTMENT_EXCEEDS_ORIGINAL"));
    const ok = await periods.post(finance, body({ amount: -150 }), key());
    assert.equal(ok.amountMinor, -15000);
    await assert.rejects(periods.post(finance, body({ amount: -1 }), key()), code("ADJUSTMENT_EXCEEDS_ORIGINAL"));
  });

  it("idempotent: same key + same request returns the first entry, a different request with that key is a 409, parallel retries post once", async () => {
    const k = key();
    const a = await periods.post(finance, body({ originalRef: { type: "REVENUE_ENTRY", id: revAed }, currency: "AED", amount: 10 }), k);
    const b = await periods.post(finance, body({ originalRef: { type: "REVENUE_ENTRY", id: revAed }, currency: "AED", amount: 10 }), k);
    assert.equal(b.id, a.id);
    assert.equal(b.idempotentReplay, true);
    await assert.rejects(periods.post(finance, body({ originalRef: { type: "REVENUE_ENTRY", id: revAed }, currency: "AED", amount: 11 }), k), code("IDEMPOTENCY_KEY_REUSED"));
    const k2 = key();
    const same = body({ originalRef: { type: "REVENUE_ENTRY", id: revAed }, currency: "AED", amount: 5 });
    const [p, q] = await Promise.all([periods.post(finance, same, k2), periods.post(finance, same, k2)]);
    assert.equal(p.id, q.id);
    assert.equal(await prisma.financialPeriodAdjustment.count({ where: { tenantId, idempotencyKeyHash: { not: "" }, originalRefId: revAed, amount: new Prisma.Decimal("5") } }), 1);
  });

  it("report visibility: today carries the adjustments (per currency), the closed day lists them as later corrections and stays closed", async () => {
    const t = await close.preview(finance, clinicId, today);
    assert.ok(t.adjustments);
    assert.equal(t.adjustments!.postedInPeriodTotals.EGP?.netMinor, -20000);
    assert.equal(t.adjustments!.postedInPeriodTotals.AED?.netMinor, 1500);
    const o = await close.preview(finance, clinicId, originalDay);
    assert.equal(o.closed?.fingerprint, "fp-closed-original");
    assert.equal(o.adjustments!.postedInPeriod.length, 0);
    assert.equal(o.adjustments!.correctingThisDay.length, t.adjustments!.postedInPeriod.length);
    assert.ok(o.adjustments!.note);
    const list = await periods.list(finance, clinicId, { originalDay });
    assert.equal(list.totalsByCurrency.EGP?.netMinor, -20000);
    assert.equal(list.items.every((i) => i.originalDay === originalDay), true);
  });

  it("with the flag ON a closed day cannot be reopened; with it OFF the old reopen path is unchanged", async () => {
    on.add("clinic.ops_depth_v4");
    await assert.rejects(close.reopen(finance, clinicId, originalDay, "fix", undefined), code("PERIOD_CLOSED_USE_ADJUSTMENT"));
    on.delete(PERIOD_ADJUSTMENT_FLAG);
    await assert.rejects(close.reopen(finance, clinicId, originalDay, "fix", undefined), (e: { response?: { code?: string } }) => e.response?.code !== "PERIOD_CLOSED_USE_ADJUSTMENT");
    on.add(PERIOD_ADJUSTMENT_FLAG);
    assert.equal((await closedRow(originalDay)).fingerprint, "fp-closed-original");
  });

  it("closing today records the adjustments it carries; after that the day is closed and refuses new adjustments", async () => {
    on.add("clinic.ops_depth_v4");
    const r = await close.close(finance, clinicId, today, undefined);
    assert.equal(r.ok, true);
    assert.ok(r.adjustments!.postedInPeriod.length >= 3);
    const ev = await prisma.auditLog.findFirst({ where: { tenantId, action: "OPS_DAILY_CLOSE", clinicId }, orderBy: { createdAt: "desc" } });
    assert.deepEqual((ev!.metadata as { adjustmentsInPeriod: string[] }).adjustmentsInPeriod.sort(), r.adjustments!.postedInPeriod.map((a) => a.id).sort());
    await assert.rejects(periods.post(finance, body({ amount: 1, kind: "CORRECTION" }), key()), code("POSTING_PERIOD_CLOSED"));
    const tomorrowPost = await periods.post(finance, body({ amount: 1 }), key()).catch((e: { response?: { code?: string } }) => e.response?.code);
    assert.equal(tomorrowPost, "POSTING_PERIOD_CLOSED");
  });
});
