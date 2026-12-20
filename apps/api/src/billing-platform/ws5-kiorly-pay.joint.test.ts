/**
 * WS5 JOINT test (opt-in, never in CI): the Clinic's REAL-mode Kiorly Pay gateway against the REAL platform product API (kiorly-marketplace, SIMULATED synthetic provider),
 * with the platform's signed product callbacks delivered over HTTP to a Clinic receiver on 127.0.0.1:3069 that calls the same handler as the production route.
 *
 * Run: the platform harness `test/zz-joint-clinic-ws5.int.spec.ts` (kept with the WS5 evidence, see Docs/KIORLY_PAY_WS5_MIGRATION.md) listens on 127.0.0.1:4467 and plays the payer;
 * then `KIORLY_PAY_JOINT=1 node --import tsx --test src/billing-platform/ws5-kiorly-pay.joint.test.ts` with a private DATABASE_URL. Synthetic data only.
 */
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { after, before, describe, it } from "node:test";
import { BillingInterval, KiorlyLineType, KiorlyPaymentStatus, PlanKey, Prisma, SubscriptionStatus, UserRole } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { BillingService } from "../billing/billing.service";
import { PayCollectionsService } from "../billing/pay/pay-collections.service";
import { CreditWalletService } from "../credits/credit-wallet.service";
import type { DunningService } from "../subscriptions/dunning.service";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { KiorlyInvoicesService } from "./kiorly-invoices.service";
import { KiorlyPaymentMethodsService } from "./kiorly-payment-methods.service";
import { KIORLY_PAY_FLAG, KiorlyPaymentService } from "./kiorly-payment.service";
import { KiorlyPayGateway, kiorlyPayConfig, setKiorlyPayGatewayForTests } from "./payment-gateways/kiorly-pay.gateway";
import { PaymentGatewayRegistry } from "./payment-gateways/payment-gateway.registry";

const ON = process.env.KIORLY_PAY_JOINT === "1";
const ORG_A = process.env.JOINT_ORG_A ?? "jointws5orga"; const ORG_B = process.env.JOINT_ORG_B ?? "jointws5orgb";
const evidence: Record<string, unknown> = { at: new Date().toISOString(), platformApi: process.env.KIORLY_PAY_API_URL, callbacks: [] as unknown[] };

describe("WS5 joint: Clinic against the real Kiorly Pay product API", { skip: !ON }, () => {
  const prisma = createPrismaClient(); const svc = prisma as unknown as PrismaService;
  let payments: KiorlyPaymentService; let invoices: KiorlyInvoicesService; let collections: PayCollectionsService; let server: Server;
  const received: Array<{ status: number; type: string; status2: string; subject: string }> = [];
  const until = async (what: string, f: () => Promise<boolean>, ms = 60_000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return; await new Promise((r) => setTimeout(r, 300)); } throw new Error(`timed out waiting for ${what}`); };

  before(async () => {
    const gateway = new KiorlyPayGateway(kiorlyPayConfig(process.env));
    assert.equal(gateway.cfg.mode, "real", "joint test needs KIORLY_PAY_API_URL, KIORLY_PAY_PRODUCT_SECRET and PSP mode real");
    setKiorlyPayGatewayForTests(gateway);
    const flags = { isEnabled: async (_t: string, key: string) => key === KIORLY_PAY_FLAG } as never;
    const gateways = new PaymentGatewayRegistry();
    payments = new KiorlyPaymentService(svc, gateways, new KiorlyPaymentMethodsService(svc, gateways), { reconcileAfterPayment: async () => {} } as unknown as DunningService, { tryOnInvoiceFullyPaid: async () => {} } as never, flags);
    invoices = new KiorlyInvoicesService(svc, new CreditWalletService(svc), payments);
    collections = new PayCollectionsService(svc, new BillingService(svc), flags); collections.onModuleInit();
    server = createServer((req, res) => {
      let raw = ""; req.on("data", (c) => (raw += c)); req.on("end", async () => {
        try {
          const out = await payments.handleKiorlyPayEvent(raw, req.headers as Record<string, string>);
          const b = JSON.parse(raw); received.push({ status: 200, type: b.type, status2: b.data?.status, subject: `${b.data?.subject?.type}:${b.data?.subject?.id}` });
          (evidence.callbacks as unknown[]).push({ type: b.type, status: b.data?.status, sequence: b.data?.sequence, subject: b.data?.subject, result: out });
          res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(out));
        } catch (e) { received.push({ status: (e as { status?: number }).status ?? 500, type: "?", status2: "?", subject: "?" }); res.writeHead((e as { status?: number }).status ?? 500).end(); }
      });
    });
    await new Promise<void>((r) => server.listen(3069, "127.0.0.1", () => r()));
    await prisma.tenant.deleteMany({ where: { id: { in: [ORG_A, ORG_B] } } });
    const market = await prisma.market.findFirstOrThrow({ where: { code: "EG" } });
    await prisma.tenant.create({ data: { id: ORG_A, name: "Joint WS5 SaaS org", nameAr: "WS5", baseCurrency: "EGP", marketId: market.id, deploymentCell: "frankfurt" } });
    await prisma.tenant.create({ data: { id: ORG_B, name: "Joint WS5 clinic org", nameAr: "WS5", baseCurrency: "EGP", marketId: market.id, deploymentCell: "frankfurt" } });
    const plan = await prisma.plan.findUniqueOrThrow({ where: { key: PlanKey.LITE } });
    await prisma.subscription.create({ data: { tenantId: ORG_A, planId: plan.id, status: SubscriptionStatus.ACTIVE, interval: BillingInterval.MONTHLY, clinicianSeats: 1, currentPeriodStart: new Date(), currentPeriodEnd: new Date(Date.now() + 30 * 86_400_000) } });
  });
  after(async () => {
    writeFileSync(process.env.JOINT_EVIDENCE ?? "ws5-joint-evidence.json", JSON.stringify(evidence, null, 1));
    server?.close(); setKiorlyPayGatewayForTests(null);
    await prisma.tenant.deleteMany({ where: { id: { in: [ORG_A, ORG_B] } } }).catch(() => undefined);
    await prisma.$disconnect();
  });

  const saasInvoice = async (period: string) => {
    const d = await invoices.createDraft(ORG_A, { periodKey: `joint-${period}-${Date.now()}`, periodStart: new Date("2026-11-01T00:00:00Z"), periodEnd: new Date("2026-11-30T23:59:59Z"), currency: "EGP", lines: [{ type: KiorlyLineType.SUBSCRIPTION, descEn: "Pro", descAr: "برو", quantity: 1, unitAmount: 500, amount: 500 }] });
    await prisma.kiorlyInvoice.update({ where: { id: d.id }, data: { status: "ISSUED" } }); // issued without the on-issue auto-charge, so each step is driven explicitly
    return d.id;
  };
  const payment = (providerRef: string) => prisma.kiorlyPayment.findUniqueOrThrow({ where: { providerRef } });

  it("model C hosted checkout: intent created at Kiorly Pay, confirmed ONLY by the signed callback, applied once", async () => {
    const invoiceId = await saasInvoice("checkout");
    const r = (await payments.payInvoice(ORG_A, invoiceId, { method: "paymob" })) as { provider: string; providerRef?: string; paymentUrl?: string };
    evidence.checkout = { provider: r.provider, intentId: r.providerRef, hasRedirect: Boolean(r.paymentUrl) };
    assert.equal(r.provider, "kiorly_pay"); assert.match(r.providerRef!, /^pay_/);
    assert.equal((await payment(r.providerRef!)).status, KiorlyPaymentStatus.PENDING, "nothing is paid before the callback");
    await until("the SUCCEEDED callback", async () => (await payment(r.providerRef!)).status === KiorlyPaymentStatus.SUCCEEDED);
    assert.ok((await prisma.kiorlyInvoice.findUniqueOrThrow({ where: { id: invoiceId } })).amountPaid.eq(500));
    evidence.checkoutPaid = true;

    // refund through Kiorly Pay, settled by the signed refund callback
    const rf = await payments.refundPaymentInternal((await payment(r.providerRef!)).id);
    evidence.refund = rf;
    await until("the refund callback", async () => (await payment(r.providerRef!)).status === KiorlyPaymentStatus.REFUNDED);
    assert.ok((await prisma.kiorlyInvoice.findUniqueOrThrow({ where: { id: invoiceId } })).amountPaid.eq(0));
  });

  it("renewal: merchant-initiated charge of the organisation's saved method, confirmed by callback", async () => {
    const invoiceId = await saasInvoice("renewal");
    assert.equal(await payments.tryAutoChargeForInvoice(invoiceId), true);
    const row = await prisma.kiorlyPayment.findFirstOrThrow({ where: { invoiceId, provider: "kiorly_pay" } });
    evidence.renewal = { intentId: row.providerRef, statusBeforeCallback: row.status };
    await until("the renewal callback", async () => (await payment(row.providerRef)).status === KiorlyPaymentStatus.SUCCEEDED);
    assert.equal(await payments.tryAutoChargeForInvoice(invoiceId), false, "paid: nothing more to charge");
    assert.equal(await prisma.kiorlyPayment.count({ where: { invoiceId } }), 1);
  });

  it("model A: a clinic invoice pay link paid through Kiorly Pay records exactly one clinic payment", async () => {
    const clinic = await prisma.clinic.create({ data: { tenantId: ORG_B, nameEn: "Joint Branch", nameAr: "فرع", country: "EG", city: "Cairo", addressEn: "S", addressAr: "ش", locationUrl: "https://maps.example/joint", phone: "+201000000088", email: `joint-${Date.now()}@example.com`, licenseNumber: "JOINT", defaultCurrency: "EGP" } });
    const patient = await prisma.patient.create({ data: { tenantId: ORG_B, mrn: `JOINT-${Date.now()}`, firstNameEn: "Test", lastNameEn: "Payer", gender: "UNKNOWN", phone: "+201055500088" } });
    const u = await prisma.user.create({ data: { tenantId: ORG_B, email: `joint.fin.${Date.now()}@example.com`, passwordHash: "x", displayName: "fin", role: UserRole.FINANCE_OFFICER } });
    const fin = { userId: u.id, tenantId: ORG_B, email: u.email, role: UserRole.FINANCE_OFFICER, additionalRoles: [] } as unknown as JwtUser;
    const inv = await prisma.invoice.create({ data: { tenantId: ORG_B, clinicId: clinic.id, patientId: patient.id, invoiceNumber: `JOINT-${Date.now()}`, currency: "EGP", backgroundColor: "#fff", sectionsSnapshot: {}, patientName: "Test Payer", clinicNameEn: "B", clinicNameAr: "ف", clinicAddressEn: "a", clinicAddressAr: "ع", clinicPhone: "1", clinicEmail: "b@x.test", clinicLicenseNumber: "L", lines: { create: [{ purpose: "Consult", amountPaid: new Prisma.Decimal("250") }] } } });
    const l = await collections.createLink(fin, { context: "CLINIC_INVOICE", subjectId: inv.id, invoiceId: inv.id, clinicId: clinic.id });
    evidence.link = { checkoutUrl: Boolean(l.checkoutUrl) };
    await until("the link payment", async () => (await prisma.billingPayment.count({ where: { invoiceId: inv.id } })) === 1);
    await new Promise((r) => setTimeout(r, 3000)); // late or repeated deliveries must not add a second payment
    assert.equal(await prisma.billingPayment.count({ where: { invoiceId: inv.id } }), 1);
    assert.ok((await prisma.clinicPayLink.findUniqueOrThrow({ where: { id: l.id } })).usedAt);
  });

  it("every callback was signed and accepted; an unsigned post to the receiver is refused", async () => {
    const res = await fetch("http://127.0.0.1:3069/", { method: "POST", body: JSON.stringify({ eventId: "forged", type: "PaymentIntentStatusChanged", data: {} }) });
    assert.equal(res.status, 401);
    evidence.received = received;
    assert.ok(received.filter((x) => x.status === 200).length >= 5);
  });
});
