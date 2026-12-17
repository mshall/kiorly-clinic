/**
 * PASSPORT_V2 g3, real Postgres. Ten-session package (3 redeemed, 2 held), last-session race, idempotent replay, refund reconciliation, receipts (idempotent issue,
 * refund receipt, reprint without claim), QR claim (crawler-safe preview, one winner under a concurrent redeem, wrong type, wrong tenant). Synthetic data only.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { ConflictException } from "@nestjs/common";
import { UserRole } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { buildThWorld, type ThWorld } from "../telehealth/th-test-kit";
import { EntitlementService } from "./entitlement.service";
import { QrService } from "./qr.service";
import { ReceiptService } from "./receipt.service";

process.env.JWT_SECRET ??= "integration-test-jwt-secret-0123456789abcdef";
const prisma = createPrismaClient();
const P = prisma as unknown as PrismaService;
const qr = new QrService(P);
const ents = new EntitlementService(P);
const rcp = new ReceiptService(P, qr);
const suffix = `${Date.now()}`.slice(-8);
const staff = (w: ThWorld): JwtUser => ({ userId: w.doctor.row.id, tenantId: w.tenantId, email: "x@example.com", role: UserRole.CLINIC_ADMIN, additionalRoles: [] }) as JwtUser;
const BROWSER = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1";

describe("passport v2 g3: commerce", () => {
  let a: ThWorld, b: ThWorld;
  before(async () => { await prisma.$connect(); a = await buildThWorld(prisma, `${suffix}1`); b = await buildThWorld(prisma, `${suffix}2`); });
  after(async () => {
    for (const x of [a, b]) if (x) {
      const t = x.tenantId;
      for (const m of ["passportV2EntitlementRefund", "passportV2EntitlementEntry", "passportV2Entitlement", "passportV2PackageDefinition", "passportV2QrToken", "passportV2QrEvent", "passportV2ReceiptPrint", "passportV2Receipt"] as const) await (prisma as never as Record<string, { deleteMany: (q: unknown) => Promise<unknown> }>)[m]!.deleteMany({ where: m === "passportV2QrEvent" ? {} : { tenantId: t } }).catch(() => undefined);
      await prisma.billingRefund.deleteMany({ where: { tenantId: t } }).catch(() => undefined);
      await prisma.billingPayment.deleteMany({ where: { tenantId: t } }).catch(() => undefined);
      await prisma.invoice.deleteMany({ where: { tenantId: t } }).catch(() => undefined);
      await prisma.tenant.delete({ where: { id: t } }).catch(() => undefined);
      await prisma.market.delete({ where: { id: x.marketId } }).catch(() => undefined);
    }
    await prisma.$disconnect();
  });

  async function pkg(w: ThWorld, units: number, price: number, key: string, o: { paid?: number; days?: number } = {}) {
    const d = await ents.createDefinition(w.tenantId, staff(w), { key, names: { en: "Pack", ar: "باقة" }, totalUnits: units, priceMinor: price, currency: "EGP", validityDays: o.days ?? 180, familyAllowed: true });
    return ents.sell(w.tenantId, staff(w), { definitionId: d.id, ownerPatientId: w.patient.id, clinicId: w.clinicId, paidMinor: o.paid ?? price, payRef: `pay_${key}`, idempotencyKey: `sell_${key}_${suffix}` });
  }
  const use = (w: ThWorld, n: string, extra: Record<string, unknown> = {}) => ({ idempotencyKey: `${n}_${suffix}`, clinicId: w.clinicId, patientId: w.patient.id, serviceId: "svc1", ...extra });

  it("ten sessions: three redeemed and two held give five available and seven unused including holds; ledger reconciles", async () => {
    const e = await pkg(a, 10, 10000, "ten");
    for (let i = 1; i <= 3; i++) await ents.redeem(a.tenantId, staff(a), e.id, use(a, `r${i}`));
    const h1 = await ents.hold(a.tenantId, staff(a), e.id, use(a, "h1"));
    await ents.hold(a.tenantId, staff(a), e.id, use(a, "h2"));
    const got = await ents.get(a.tenantId, staff(a), e.id);
    assert.equal(got.redeemedUnits, 3); assert.equal(got.heldUnits, 2); assert.equal(got.availableUnits, 5); assert.equal(got.unusedIncludingHolds, 7);
    assert.equal((await ents.reconcile(a.tenantId, staff(a), e.id)).ok, true);
    // releasing a hold returns the unit; redeeming from a hold consumes it
    await ents.release(a.tenantId, staff(a), e.id, h1.holdId!, { idempotencyKey: `rel1_${suffix}` });
    assert.equal((await ents.get(a.tenantId, staff(a), e.id)).availableUnits, 6);
    const again = await ents.release(a.tenantId, staff(a), e.id, h1.holdId!, { idempotencyKey: `rel1_${suffix}` });
    assert.equal((again as { replayed: boolean }).replayed, true);
    await assert.rejects(() => ents.release(a.tenantId, staff(a), e.id, h1.holdId!, { idempotencyKey: `rel1b_${suffix}` }), ConflictException);
  });

  it("two branches race for the last unit: exactly one succeeds, the others are refused (exhausted)", async () => {
    const e = await pkg(a, 1, 5000, "last");
    const r = await Promise.allSettled([0, 1, 2, 3].map((i) => ents.redeem(a.tenantId, staff(a), e.id, use(a, `race${i}`))).map((p) => p));
    assert.equal(r.filter((x) => x.status === "fulfilled").length, 1);
    for (const x of r.filter((y) => y.status === "rejected")) assert.ok(["NO_UNITS_AVAILABLE", "NOT_ACTIVE"].includes((((x as PromiseRejectedResult).reason as ConflictException).getResponse() as { code: string }).code));
    const got = await ents.get(a.tenantId, staff(a), e.id);
    assert.equal(got.status, "EXHAUSTED"); assert.equal(got.redeemedUnits, 1); assert.equal(got.availableUnits, 0);
    assert.equal((await ents.reconcile(a.tenantId, staff(a), e.id)).ok, true);
  });

  it("a repeated request with the same key redeems once", async () => {
    const e = await pkg(a, 3, 3000, "idem");
    const [x, y] = await Promise.all([ents.redeem(a.tenantId, staff(a), e.id, use(a, "same")), ents.redeem(a.tenantId, staff(a), e.id, use(a, "same"))]);
    assert.equal((await ents.get(a.tenantId, staff(a), e.id)).redeemedUnits, 1);
    assert.ok(x && y);
  });

  it("refund reconciliation: held units block, redeemed are never reopened, a repeated notice is not applied twice", async () => {
    const e = await pkg(a, 10, 10000, "refund");
    for (let i = 1; i <= 3; i++) await ents.redeem(a.tenantId, staff(a), e.id, use(a, `fr${i}`));
    await ents.hold(a.tenantId, staff(a), e.id, use(a, "fh1")); await ents.hold(a.tenantId, staff(a), e.id, use(a, "fh2"));
    await assert.rejects(() => ents.refundNotice(a.tenantId, staff(a), e.id, { payRefundRef: `rf_big_${suffix}`, amountMinor: 7000 }), (x: unknown) => ((x as ConflictException).getResponse() as { code: string }).code === "HELD_UNITS_BLOCK");
    await assert.rejects(() => ents.refundNotice(a.tenantId, staff(a), e.id, { payRefundRef: `rf_huge_${suffix}`, amountMinor: 9000 }), (x: unknown) => ((x as ConflictException).getResponse() as { code: string }).code === "EXCEEDS_UNUSED_VALUE");
    const r1 = await ents.refundNotice(a.tenantId, staff(a), e.id, { payRefundRef: `rf_ok_${suffix}`, amountMinor: 5000 });
    assert.equal(r1.unitsVoided, 5); assert.equal(r1.redeemedUnits, 3); assert.equal(r1.availableUnits, 0); assert.equal(r1.refundedMinor, 5000);
    const r2 = await ents.refundNotice(a.tenantId, staff(a), e.id, { payRefundRef: `rf_ok_${suffix}`, amountMinor: 5000 });
    assert.equal(r2.replayed, true); assert.equal(r2.refundedMinor, 5000);
    const got = await ents.get(a.tenantId, staff(a), e.id);
    assert.equal(got.redeemedUnits, 3); assert.equal(got.heldUnits, 2);
    assert.equal((await ents.reconcile(a.tenantId, staff(a), e.id)).ok, true);
  });

  it("unpaid instalment sale is frozen until fully paid; freeze and resume keep validity; another organisation cannot see the package", async () => {
    const e = await pkg(a, 4, 4000, "inst", { paid: 1000 });
    assert.equal(e.status, "FROZEN");
    await assert.rejects(() => ents.hold(a.tenantId, staff(a), e.id, use(a, "ih")), ConflictException);
    const paid = await ents.paymentNotice(a.tenantId, staff(a), e.id, { payRef: "p2", paidMinor: 4000 });
    assert.equal(paid.status, "ACTIVE"); assert.ok(paid.expiresAt);
    await ents.freeze(a.tenantId, staff(a), e.id, { idempotencyKey: `fz_${suffix}` });
    await assert.rejects(() => ents.redeem(a.tenantId, staff(a), e.id, use(a, "fzr")), ConflictException);
    const back = await ents.resume(a.tenantId, staff(a), e.id, { idempotencyKey: `rs_${suffix}` });
    assert.equal(back.status, "ACTIVE"); assert.ok(back.expiresAt!.getTime() >= paid.expiresAt!.getTime());
    await assert.rejects(() => ents.get(b.tenantId, staff(b), e.id));
  });

  async function invoice(w: ThWorld, num: string) {
    const clinic = await prisma.clinic.findFirstOrThrow({ where: { id: w.clinicId } });
    const inv = await prisma.invoice.create({ data: { tenantId: w.tenantId, clinicId: w.clinicId, patientId: w.patient.id, invoiceNumber: num, currency: "EGP", backgroundColor: "#fff", sectionsSnapshot: {}, patientName: "Sara Hassan", patientMrn: "MRN-0042", clinicNameEn: clinic.nameEn, clinicNameAr: clinic.nameAr, clinicAddressEn: "1 Test St", clinicAddressAr: "شارع", clinicPhone: "+20 100", clinicEmail: "c@example.com", clinicLicenseNumber: "L-1", lines: { create: [{ purpose: "Consultation", amountPaid: "100.00", quantity: 1, unitPrice: "100.00" }] } } });
    const pay = await prisma.billingPayment.create({ data: { tenantId: w.tenantId, clinicId: w.clinicId, patientId: w.patient.id, invoiceId: inv.id, totalAmount: "100.00", currency: "EGP", allocations: { create: [{ method: "CASH", amount: "100.00" }] } } });
    return { inv, pay };
  }

  it("receipts: idempotent issue, claim QR returned once, refund receipt keeps original amounts, reprint carries no claim and is labelled a copy", async () => {
    const { inv, pay } = await invoice(a, `INV-${suffix}`);
    const r1 = await rcp.issue(a.tenantId, staff(a), { invoiceId: inv.id });
    assert.equal(r1.created, true); assert.ok(r1.claim?.url.includes("/q#kq2_"));
    const r2 = await rcp.issue(a.tenantId, staff(a), { invoiceId: inv.id });
    assert.equal(r2.created, false); assert.equal(r2.receiptId, r1.receiptId); assert.equal((r2 as { claim?: unknown }).claim, undefined);
    const tokens = await prisma.passportV2QrToken.findMany({ where: { tenantId: a.tenantId, resourceRef: r1.receiptId } });
    assert.equal(tokens.length, 1); assert.ok(!tokens[0]!.tokenHash.includes("kq2_"));
    const first = await rcp.render(a.tenantId, staff(a), r1.receiptId, { format: "text", paper: "T58", locale: "en", view: "PATIENT", jobKey: `j1_${suffix}` });
    assert.ok(!(first.body as string).includes("[QR]")); assert.equal(first.copyNumber, 0);
    const retry = await rcp.render(a.tenantId, staff(a), r1.receiptId, { format: "text", paper: "T58", locale: "en", view: "PATIENT", jobKey: `j1_${suffix}` });
    assert.equal(retry.printId, first.printId);
    const copy = await rcp.render(a.tenantId, staff(a), r1.receiptId, { format: "html", paper: "A4", locale: "ar", view: "PATIENT", jobKey: `j2_${suffix}` });
    assert.equal(copy.copyNumber, 1); assert.ok((copy.body as string).includes("dir=\"rtl\"") && !(copy.body as string).includes("<svg"));
    assert.equal((await prisma.passportV2QrToken.count({ where: { tenantId: a.tenantId, resourceRef: r1.receiptId } })), 1);
    await rcp.printOutcome(a.tenantId, staff(a), copy.printId, "INTERRUPTED");
    await assert.rejects(() => rcp.printOutcome(a.tenantId, staff(a), copy.printId, "COMPLETED"), ConflictException);
    await assert.rejects(() => rcp.render(a.tenantId, staff(a), r1.receiptId, { format: "pdf", paper: "A4", locale: "ar", view: "PATIENT", jobKey: `j3_${suffix}` }));
    // refund
    const refund = await prisma.billingRefund.create({ data: { tenantId: a.tenantId, clinicId: a.clinicId, patientId: a.patient.id, paymentId: pay.id, amount: "30.00", currency: "EGP", method: "CASH", reason: "test", status: "COMPLETED", requestedByUserId: staff(a).userId } });
    const rr = await rcp.issue(a.tenantId, staff(a), { invoiceId: inv.id, kind: "REFUND", refundId: refund.id });
    assert.equal(rr.created, true); assert.equal((rr as { claim?: unknown }).claim, null);
    const orig = await rcp.get(a.tenantId, staff(a), r1.receiptId);
    assert.equal(orig.paidMinor, 10000); assert.equal(orig.refundedMinor, 0); assert.equal(orig.state, "PAID");
    const rf = await rcp.get(a.tenantId, staff(a), rr.receiptId);
    assert.equal(rf.paidMinor, 10000); assert.equal(rf.refundedMinor, 3000); assert.equal(rf.state, "PARTIALLY_REFUNDED");
    const html = await rcp.render(a.tenantId, staff(a), rr.receiptId, { format: "html", paper: "T80", locale: "en", view: "PAYER", jobKey: `j4_${suffix}` });
    assert.ok((html.body as string).includes(r1.receiptNumber) && !(html.body as string).includes("Consultation"));
    await assert.rejects(() => rcp.issue(b.tenantId, staff(b), { invoiceId: inv.id }));
  });

  it("claim QR: crawlers get the neutral answer and burn nothing; one of two simultaneous claimants wins; wrong type, wrong organisation and a replay all look the same", async () => {
    const { inv } = await invoice(a, `INV2-${suffix}`);
    const r = await rcp.issue(a.tenantId, staff(a), { invoiceId: inv.id });
    const secret = r.claim!.url.split("#")[1]!;
    const neutral = { ok: false, code: "QR_NOT_AVAILABLE" };
    assert.deepEqual(await qr.preview(secret, { userAgent: "WhatsApp/2.23" }), neutral);
    assert.deepEqual(await qr.preview(secret, { userAgent: "facebookexternalhit/1.1" }), neutral);
    assert.deepEqual(await qr.preview("kq2_" + "A".repeat(43), { userAgent: BROWSER }), neutral);
    const pv = await qr.preview(secret, { userAgent: BROWSER }) as { ok: boolean; requiresExplicitAction: boolean };
    assert.equal(pv.ok, true); assert.equal(pv.requiresExplicitAction, true);
    assert.equal((await prisma.passportV2QrToken.findFirstOrThrow({ where: { tenantId: a.tenantId, resourceRef: r.receiptId } })).uses, 0);
    assert.deepEqual(await qr.redeem(a.tenantId, secret, { expectedType: "INVOICE", confirm: false, accountRef: "acc1" }), neutral);
    assert.deepEqual(await qr.redeem(a.tenantId, secret, { expectedType: "REPORT", confirm: true, accountRef: "acc1" }), neutral);
    assert.deepEqual(await qr.redeem(b.tenantId, secret, { expectedType: "INVOICE", confirm: true, accountRef: "acc1" }), neutral);
    assert.deepEqual(await qr.redeem(a.tenantId, secret, { expectedType: "INVOICE", confirm: true }), neutral);
    const res = await Promise.all([qr.redeem(a.tenantId, secret, { expectedType: "INVOICE", confirm: true, accountRef: "acc1" }), qr.redeem(a.tenantId, secret, { expectedType: "INVOICE", confirm: true, accountRef: "acc2" })]);
    assert.equal(res.filter((x) => x.ok).length, 1);
    assert.deepEqual(await qr.redeem(a.tenantId, secret, { expectedType: "INVOICE", confirm: true, accountRef: "acc3" }), neutral);
    assert.deepEqual(await qr.preview(secret, { userAgent: BROWSER }), neutral);
    assert.equal((await qr.claimOf(a.tenantId, r.receiptId)).claimed, true);
    const ev = await prisma.passportV2QrEvent.findMany({ where: { tenantId: a.tenantId } });
    assert.ok(ev.length > 3 && ev.every((e) => !JSON.stringify(e).includes(secret)));
  });

  it("revoked and expired codes are refused; public context codes redirect only through the allow list; unverifiable types are not issued", async () => {
    const issued = await qr.issue(a.tenantId, staff(a), { type: "BRANCH", resourceRef: a.clinicId });
    const pv = await qr.preview(issued.secret, { userAgent: BROWSER }) as { ok: boolean; redirect: string };
    assert.ok(pv.ok && pv.redirect.startsWith("/p?ref="));
    await qr.revoke(a.tenantId, staff(a), issued.tokenId);
    assert.equal((await qr.preview(issued.secret, { userAgent: BROWSER })).ok, false);
    const pay = await qr.issue(a.tenantId, staff(a), { type: "PAYMENT", resourceRef: (await prisma.invoice.findFirstOrThrow({ where: { tenantId: a.tenantId } })).id, recipient: "+20100" });
    const later = new Date(Date.now() + 8 * 86_400_000);
    assert.equal((await qr.redeem(a.tenantId, pay.secret, { expectedType: "PAYMENT", confirm: true, recipient: "+20100", accountRef: "x" }, later)).ok, false);
    assert.equal((await qr.redeem(a.tenantId, pay.secret, { expectedType: "PAYMENT", confirm: true, recipient: "+20999", accountRef: "x" })).ok, false);
    assert.equal((await qr.redeem(a.tenantId, pay.secret, { expectedType: "PAYMENT", confirm: true, recipient: "+20100", accountRef: "x" })).ok, true);
    await assert.rejects(() => qr.issue(a.tenantId, staff(a), { type: "REPORT", resourceRef: "r1", recipient: "x" }), (e: unknown) => JSON.stringify((e as { getResponse(): unknown }).getResponse()).includes("RESOURCE_HANDLER_PENDING"));
    await assert.rejects(() => qr.issue(a.tenantId, staff(a), { type: "CHECK_IN", resourceRef: "x" }), (e: unknown) => JSON.stringify((e as { getResponse(): unknown }).getResponse()).includes("USE_EXISTING_HANDLER"));
    await assert.rejects(() => qr.issue(b.tenantId, staff(b), { type: "BRANCH", resourceRef: a.clinicId }));
  });
});
