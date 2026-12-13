import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
  UnauthorizedException,
} from "@nestjs/common";
import { guardCheckoutUrl } from "../common/pay-redirect-allowlist";
import { createHash, randomUUID } from "node:crypto";
import {
  KiorlyInvoiceStatus,
  KiorlyPaymentStatus,
  Prisma,
} from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { notifyOnCall } from "../observability/notify-on-call";
import { isPlatformSuperAdmin } from "../common/platform-super-admin";
import type { JwtUser } from "../auth/jwt-user";
import { KIORLY_AUTO_CHARGE_RETRY_DAYS } from "./kiorly-dunning";
import { autoChargeRetryDaysWith, loadRateParams, savedMethodChargeAllowedWith } from "../kiorly/commission-rate-params";
import { PaymentGatewayRegistry } from "./payment-gateways/payment-gateway.registry";
import { createRefundRow, settleRefundEvent, submitRefundRow } from "./kiorly-pay-refunds";
import { decimalToMinor, KIORLY_PAY_PROVIDER, kiorlyPaySubjectHandler, lowerHeaders, type KiorlyPayGateway } from "./payment-gateways/kiorly-pay.gateway";
import type { ParsedWebhookEvent } from "./payment-gateways/payment-gateway.interface";
import { FeatureFlagsService } from "../feature-flags/feature-flags.service";

/** WS5 flag (launch-locked, OFF): new SaaS hosted-checkout payments through the Kiorly Pay product API. */
export const KIORLY_PAY_FLAG = "clinic.kiorly_pay_gateway";
import { KiorlyPaymentMethodsService } from "./kiorly-payment-methods.service";
import { assertNoPanOrCvvInBody } from "./kiorly-payment-no-pan";
import { DunningService } from "../subscriptions/dunning.service";
import { ReferralRewardService } from "../growth/referral-reward.service";

export type PayInvoiceMethod = "card" | "saved_card" | "paymob" | "fawry" | "instapay" | "bank";

@Injectable()
export class KiorlyPaymentService {
  private readonly log = new Logger(KiorlyPaymentService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly gateways: PaymentGatewayRegistry,
    private readonly paymentMethods: KiorlyPaymentMethodsService,
    private readonly dunning: DunningService,
    private readonly referralRewards: ReferralRewardService,
    @Optional() private readonly flags?: FeatureFlagsService,
  ) {}

  /** WS5: new hosted-checkout payments go through Kiorly Pay only while clinic.kiorly_pay_gateway is on for the organisation (OFF by default). */
  private async viaKiorlyPay(tenantId: string): Promise<boolean> {
    if (!this.flags) return false;
    return this.flags.isEnabled(tenantId, KIORLY_PAY_FLAG).catch(() => false);
  }

  async payInvoice(
    tenantId: string,
    invoiceId: string,
    body: {
      method: PayInvoiceMethod;
      paymentMethodId?: string;
      proofUploadKey?: string;
    },
  ) {
    assertNoPanOrCvvInBody(body);

    const invoice = await this.prisma.kiorlyInvoice.findFirst({
      where: { id: invoiceId, tenantId },
    });
    if (!invoice) throw new NotFoundException("Kiorly invoice not found");
    if (invoice.status !== KiorlyInvoiceStatus.ISSUED && invoice.status !== KiorlyInvoiceStatus.PARTIALLY_PAID) {
      throw new BadRequestException("Invoice is not payable");
    }

    const amountDue = invoice.total.sub(invoice.amountPaid);
    if (amountDue.lte(0)) throw new BadRequestException("Nothing due on this invoice");

    const idempotencyKey = `pay_${invoiceId}_${randomUUID()}`;
    const amount = amountDue.toFixed(2);

    if (body.method === "saved_card" || body.method === "card") {
      return this.payWithCard(tenantId, invoiceId, invoice.currency, amount, idempotencyKey, body.paymentMethodId);
    }

    const legacyProvider = body.method === "paymob" ? "paymob" : body.method === "fawry" ? "fawry" : body.method === "instapay" ? "instapay" : "bank"; // "paymob" = hosted checkout, no stored card
    // WS5: hosted checkout (Paymob, Fawry) becomes a Kiorly Pay intent when the flag is on; manual transfers (InstaPay, bank) stay local reviews.
    // Each payment is executed only by the path that created it (its row's provider), so a flag change never re-runs an operation.
    const provider = (legacyProvider === "paymob" || legacyProvider === "fawry") && (await this.viaKiorlyPay(tenantId)) ? KIORLY_PAY_PROVIDER : legacyProvider;
    const gateway = this.gateways.get(provider);
    if (!gateway) throw new BadRequestException("Payment method not available");

    if (provider === "instapay" || provider === "bank") {
      if (!body.proofUploadKey?.trim()) {
        throw new BadRequestException("proofUploadKey is required for manual transfers");
      }
      return this.createManualPaymentUnderReview(tenantId, invoiceId, provider, amount, invoice.currency, {
        proofUploadKey: body.proofUploadKey.trim(),
        idempotencyKey,
      });
    }

    const link = await gateway.createPaymentLink({
      tenantId,
      invoiceId,
      amount,
      currency: invoice.currency,
      idempotencyKey,
      method: legacyProvider === "fawry" ? "cash_reference" : "card",
    });

    await this.prisma.kiorlyPayment.create({
      data: {
        tenantId,
        invoiceId,
        provider,
        providerRef: link.providerRef,
        amount: new Prisma.Decimal(amount),
        currency: invoice.currency,
        status: KiorlyPaymentStatus.PENDING,
        idempotencyKey,
      },
    });

    return {
      status: "PENDING",
      provider,
      providerRef: link.providerRef,
      referenceCode: link.referenceCode,
      paymentUrl: guardCheckoutUrl(link.paymentUrl, "Kiorly SaaS payment") ?? undefined,
      instructionsEn: link.instructionsEn,
      instructionsAr: link.instructionsAr,
    };
  }

  private async payWithCard(
    tenantId: string,
    invoiceId: string,
    currency: string,
    amount: string,
    idempotencyKey: string,
    paymentMethodId?: string,
  ) {
    let tokenRef: string;
    if (paymentMethodId) {
      const method = await this.prisma.kiorlyPaymentMethod.findFirst({
        where: { id: paymentMethodId, tenantId },
      });
      if (!method?.tokenRef) throw new NotFoundException("Payment method not found");
      tokenRef = method.tokenRef;
    } else {
      const def = await this.paymentMethods.getDefaultCardToken(tenantId);
      if (!def) throw new BadRequestException("No saved card on file");
      tokenRef = def.tokenRef;
    }

    const gateway = this.gateways.get("paymob");
    if (!gateway) throw new BadRequestException("Card payments are not configured");

    const charge = await gateway.chargeToken({
      tenantId,
      tokenRef,
      amount,
      currency,
      invoiceId,
      idempotencyKey,
    });

    const status =
      charge.status === "succeeded"
        ? KiorlyPaymentStatus.SUCCEEDED
        : charge.status === "failed"
          ? KiorlyPaymentStatus.FAILED
          : KiorlyPaymentStatus.PENDING;

    await this.prisma.$transaction(async (tx) => {
      await tx.kiorlyPayment.create({
        data: {
          tenantId,
          invoiceId,
          provider: "paymob",
          providerRef: charge.providerRef,
          amount: new Prisma.Decimal(amount),
          currency,
          status,
          idempotencyKey,
        },
      });
      if (status === KiorlyPaymentStatus.SUCCEEDED) {
        await this.applyPaymentToInvoiceTx(tx, invoiceId, amount);
      }
    });

    if (status === KiorlyPaymentStatus.SUCCEEDED) {
      await this.dunning.reconcileAfterPayment(tenantId);
      await this.maybeRewardReferral(tenantId, invoiceId);
    }

    return { status, provider: "paymob", providerRef: charge.providerRef };
  }

  private async createManualPaymentUnderReview(
    tenantId: string,
    invoiceId: string,
    provider: string,
    amount: string,
    currency: string,
    opts: { proofUploadKey: string; idempotencyKey: string },
  ) {
    const providerRef = `${provider}_${opts.idempotencyKey}`;
    const payment = await this.prisma.$transaction(async (tx) => {
      const row = await tx.kiorlyPayment.create({
        data: {
          tenantId,
          invoiceId,
          provider,
          providerRef,
          amount: new Prisma.Decimal(amount),
          currency,
          status: KiorlyPaymentStatus.UNDER_REVIEW,
          proofUploadKey: opts.proofUploadKey,
          idempotencyKey: opts.idempotencyKey,
        },
      });
      await tx.kiorlyInvoice.update({
        where: { id: invoiceId },
        data: { paymentUnderReview: true },
      });
      await tx.subscription.update({
        where: { tenantId },
        data: { kiorlyDunningPausedUntil: new Date(Date.now() + 30 * 86_400_000) },
      });
      return row;
    });

    return {
      status: "UNDER_REVIEW",
      paymentId: payment.id,
      provider,
      paymentUnderReview: true,
    };
  }

  async handleWebhook(provider: string, rawBody: string, signature: string | undefined, payload: unknown) {
    const gateway = this.gateways.get(provider);
    if (!gateway) throw new NotFoundException("Unknown payment provider");
    if (!gateway.verifyWebhookSignature(rawBody, signature)) {
      throw new UnauthorizedException("Invalid webhook signature");
    }
    return this.applyProviderEvent(provider, rawBody, gateway.parseWebhook(payload));
  }

  /**
   * WS5: the signed Kiorly Pay product callback (PaymentIntentStatusChanged / PaymentRefundStatusChanged), the ONLY way a kiorly_pay payment is
   * confirmed or refunded. Verified with the callback secret (current or previous), deduplicated on the event id like every provider event, and
   * applied through the same path (one invoice application, one refund finalisation). An event for a payment the Clinic does not know changes nothing.
   */
  async handleKiorlyPayEvent(rawBody: string, headers: Record<string, string | undefined>) {
    const gateway = this.gateways.get(KIORLY_PAY_PROVIDER) as KiorlyPayGateway | null;
    if (!gateway || !gateway.verifyProductCallback(rawBody, headers)) throw new UnauthorizedException("Invalid Kiorly Pay signature");
    let payload: { eventId?: string; type?: string };
    try { payload = JSON.parse(rawBody); } catch { throw new BadRequestException("Invalid event body"); }
    if (payload.type !== "PaymentIntentStatusChanged" && payload.type !== "PaymentRefundStatusChanged") return { ok: true, ignored: true }; // forward compatible
    const eventIdHeader = lowerHeaders(headers)["x-kiorly-event-id"];
    if (!payload.eventId && eventIdHeader) payload.eventId = eventIdHeader;
    const subjectType = (payload as { data?: { subject?: { type?: string } } }).data?.subject?.type;
    const other = kiorlyPaySubjectHandler(subjectType);
    if (other && subjectType !== "SAAS_INVOICE") return other({ eventId: String(payload.eventId ?? ""), type: payload.type, data: (payload as { data: Record<string, unknown> }).data });
    if (payload.type === "PaymentRefundStatusChanged") {
      // WS5 platform refunds: settled once through their refund row (older refund events without a row keep the path below)
      const rd = (payload as { data?: Record<string, any> }).data ?? {};
      if (rd.merchantRef?.orgId === gateway.cfg.saasOrgId) {
        const settled = await settleRefundEvent(this.prisma, rd);
        if (settled) return settled;
      }
    }
    const event = gateway.parseWebhook(payload);
    // model C: the merchant is the Kiorly SaaS org; the payment row says which organisation was billed, and the subject must be that row's invoice
    const d = (payload as { data?: { merchantRef?: { orgId?: string }; subject?: { id?: string } } }).data;
    const known = event.providerRef ? await this.prisma.kiorlyPayment.findFirst({ where: { providerRef: event.providerRef, provider: KIORLY_PAY_PROVIDER }, select: { id: true, invoiceId: true } }) : null;
    if (!known || !d?.merchantRef?.orgId || d.merchantRef.orgId !== gateway.cfg.saasOrgId || (d.subject?.id !== undefined && d.subject.id !== known.invoiceId)) return { ok: true, ignored: true, reason: "UNKNOWN_INTENT" };
    if (event.status === "pending" && event.kind !== "refund") return { ok: true, ignored: true, reason: "NOT_FINAL" }; // UNKNOWN, PROCESSING, AUTHORIZED: never fulfil on them
    return this.applyProviderEvent(KIORLY_PAY_PROVIDER, rawBody, event);
  }

  private async applyProviderEvent(provider: string, rawBody: string, event: ParsedWebhookEvent) {
    const payloadHash = createHash("sha256").update(rawBody, "utf8").digest("hex");

    const duplicate = await this.prisma.kiorlyPaymentWebhookEvent.findUnique({
      where: { provider_idempotencyKey: { provider, idempotencyKey: event.idempotencyKey } },
    });
    if (duplicate) {
      return { ok: true, duplicate: true, paymentId: duplicate.paymentId };
    }

    const existingPayment = await this.prisma.kiorlyPayment.findUnique({
      where: { providerRef: event.providerRef },
    });
    if (event.kind === "refund") {
      // Refund status callback: finalise (idempotent through the webhook-event row) and never create a payment.
      let paymentId: string | null = existingPayment?.id ?? null;
      if (existingPayment && event.status === "succeeded") {
        await this.finalizeRefund(existingPayment.id, event.amount);
      }
      await this.prisma.kiorlyPaymentWebhookEvent.create({
        data: { provider, idempotencyKey: event.idempotencyKey, paymentId, payloadHash },
      });
      return { ok: true, duplicate: false, refund: true, paymentId };
    }
    if (existingPayment?.status === KiorlyPaymentStatus.SUCCEEDED) {
      await this.prisma.kiorlyPaymentWebhookEvent.create({
        data: {
          provider,
          idempotencyKey: event.idempotencyKey,
          paymentId: existingPayment.id,
          payloadHash,
        },
      });
      return { ok: true, duplicate: true, paymentId: existingPayment.id };
    }

    return this.prisma.$transaction(async (tx) => {
      const webhookRow = await tx.kiorlyPaymentWebhookEvent.create({
        data: {
          provider,
          idempotencyKey: event.idempotencyKey,
          payloadHash,
        },
      });

      let payment = existingPayment;
      if (!payment) {
        if (!event.tenantId || !event.invoiceId) {
          throw new BadRequestException("Webhook missing tenant or invoice reference");
        }
        payment = await tx.kiorlyPayment.create({
          data: {
            tenantId: event.tenantId,
            invoiceId: event.invoiceId,
            provider,
            providerRef: event.providerRef,
            amount: new Prisma.Decimal(event.amount),
            currency: event.currency,
            status:
              event.status === "succeeded"
                ? KiorlyPaymentStatus.SUCCEEDED
                : event.status === "failed"
                  ? KiorlyPaymentStatus.FAILED
                  : KiorlyPaymentStatus.PENDING,
            idempotencyKey: event.idempotencyKey,
          },
        });
      } else if (event.status === "succeeded") {
        payment = await tx.kiorlyPayment.update({
          where: { id: payment.id },
          data: { status: KiorlyPaymentStatus.SUCCEEDED },
        });
      } else if (event.status === "failed" && provider === KIORLY_PAY_PROVIDER && payment.status === KiorlyPaymentStatus.PENDING) {
        // WS5: a signed FAILED / CANCELED intent closes the pending attempt (legacy providers keep their historical behaviour)
        payment = await tx.kiorlyPayment.update({ where: { id: payment.id }, data: { status: KiorlyPaymentStatus.FAILED } });
      }

      await tx.kiorlyPaymentWebhookEvent.update({
        where: { id: webhookRow.id },
        data: { paymentId: payment.id },
      });

      if (payment.status === KiorlyPaymentStatus.SUCCEEDED && payment.invoiceId) {
        await this.applyPaymentToInvoiceTx(tx, payment.invoiceId, payment.amount.toFixed(2));
      }

      const reactivate = payment.status === KiorlyPaymentStatus.SUCCEEDED;
      return { ok: true, duplicate: false, paymentId: payment.id, tenantId: payment.tenantId, reactivate };
    }).then(async (result) => {
      if (!result.duplicate && result.reactivate && result.tenantId) {
        await this.dunning.reconcileAfterPayment(result.tenantId);
        const payment = await this.prisma.kiorlyPayment.findUnique({
          where: { id: result.paymentId },
          select: { invoiceId: true },
        });
        if (payment?.invoiceId) {
          await this.maybeRewardReferral(result.tenantId, payment.invoiceId);
        }
      }
      if (event.status === "failed") {
        notifyOnCall("KIORLY_PAYMENT_WEBHOOK_FAILED", {
          provider,
          tenantId: event.tenantId,
          invoiceId: event.invoiceId,
          providerRef: event.providerRef,
        });
      }
      const { reactivate: _r, tenantId: _t, ...rest } = result;
      return rest;
    });
  }

  /** Super-admin refund of a SUCCEEDED gateway payment (full amount unless `amount` given). */
  async refundPayment(user: JwtUser, paymentId: string, body: { amount?: string } = {}) {
    if (!isPlatformSuperAdmin(user)) throw new ForbiddenException();
    return this.refundPaymentInternal(paymentId, body.amount, user.userId);
  }

  /**
   * Starts a refund at the provider with a stable idempotency key (`refund_<paymentId>_<amount>`), so a retried call can
   * never double-refund. A synchronous `succeeded` finalises immediately; `pending` waits for the `refund.*` webhook.
   */
  async refundPaymentInternal(paymentId: string, amount?: string, actorId: string | null = null) {
    const payment = await this.prisma.kiorlyPayment.findUnique({ where: { id: paymentId } });
    if (!payment) throw new NotFoundException("Payment not found");
    if (payment.status === KiorlyPaymentStatus.REFUNDED) return { status: "REFUNDED", alreadyRefunded: true };
    if (payment.status !== KiorlyPaymentStatus.SUCCEEDED) throw new BadRequestException("Only a succeeded payment can be refunded");
    const gateway = this.gateways.get(payment.provider);
    if (!gateway) throw new BadRequestException("Payment method not available");
    if (payment.provider === KIORLY_PAY_PROVIDER) {
      // WS5: Kiorly Pay refunds always go through a refund row (capped at the captured amount under a row lock), settled only by the signed refund callback
      const row = await createRefundRow(this.prisma, { paymentId: payment.id, amount, reason: "Internal refund (platform)", requestedBy: actorId ?? "system", status: "SUBMITTED" });
      const sent = await submitRefundRow(this.prisma, gateway as KiorlyPayGateway, row.id);
      await this.prisma.auditLog.create({ data: { tenantId: payment.tenantId, actorId, action: "kiorly_payment.refund_requested", resource: "KiorlyPayment", resourceId: payment.id, metadata: { amount: row.amount.toFixed(2), refundId: row.id, refundRef: sent.providerRef, status: sent.status } as Prisma.InputJsonValue } });
      return { status: sent.status === "FAILED" ? "FAILED" : "PENDING", refundRef: sent.providerRef ?? undefined, refundId: row.id };
    }
    const refundAmount = amount ? new Prisma.Decimal(amount) : payment.amount;
    if (refundAmount.lte(0) || refundAmount.gt(payment.amount)) throw new BadRequestException("Invalid refund amount");
    const result = await gateway.refund({
      tenantId: payment.tenantId,
      providerRef: payment.providerRef,
      amount: refundAmount.toFixed(2),
      currency: payment.currency,
      idempotencyKey: `refund_${payment.id}_${refundAmount.toFixed(2)}`,
    });
    await this.prisma.auditLog.create({
      data: {
        tenantId: payment.tenantId,
        actorId,
        action: "kiorly_payment.refund_requested",
        resource: "KiorlyPayment",
        resourceId: payment.id,
        metadata: { amount: refundAmount.toFixed(2), refundRef: result.providerRef, status: result.status } as Prisma.InputJsonValue,
      },
    });
    if (result.status === "succeeded") await this.finalizeRefund(payment.id, refundAmount.toFixed(2));
    return { status: result.status === "succeeded" ? "REFUNDED" : result.status.toUpperCase(), refundRef: result.providerRef };
  }

  /** Marks the payment REFUNDED (full) and reverses it on the invoice. Safe to call twice. */
  private async finalizeRefund(paymentId: string, amountStr: string) {
    await this.prisma.$transaction(async (tx) => {
      const payment = await tx.kiorlyPayment.findUniqueOrThrow({ where: { id: paymentId } });
      if (payment.status === KiorlyPaymentStatus.REFUNDED) return;
      const amount = Prisma.Decimal.min(new Prisma.Decimal(amountStr), payment.amount);
      if (amount.gte(payment.amount)) {
        await tx.kiorlyPayment.update({ where: { id: paymentId }, data: { status: KiorlyPaymentStatus.REFUNDED } });
      }
      if (payment.invoiceId) {
        const invoice = await tx.kiorlyInvoice.findUniqueOrThrow({ where: { id: payment.invoiceId } });
        const paid = Prisma.Decimal.max(invoice.amountPaid.sub(amount), new Prisma.Decimal(0));
        await tx.kiorlyInvoice.update({
          where: { id: invoice.id },
          data: {
            amountPaid: paid,
            status: paid.lte(0) ? KiorlyInvoiceStatus.ISSUED : KiorlyInvoiceStatus.PARTIALLY_PAID,
            paidAt: null,
          },
        });
      }
      await tx.auditLog.create({
        data: {
          tenantId: payment.tenantId,
          actorId: null,
          action: "kiorly_payment.refunded",
          resource: "KiorlyPayment",
          resourceId: paymentId,
          metadata: { amount: amount.toFixed(2) } as Prisma.InputJsonValue,
        },
      });
    });
  }

  async verifyManualPayment(user: JwtUser, paymentId: string, approved: boolean) {
    if (!isPlatformSuperAdmin(user)) throw new ForbiddenException();
    const payment = await this.prisma.kiorlyPayment.findUnique({ where: { id: paymentId } });
    if (!payment) throw new NotFoundException();
    if (payment.status !== KiorlyPaymentStatus.UNDER_REVIEW) {
      throw new BadRequestException("Payment is not awaiting verification");
    }

    await this.prisma.$transaction(async (tx) => {
      if (approved) {
        await tx.kiorlyPayment.update({
          where: { id: paymentId },
          data: { status: KiorlyPaymentStatus.SUCCEEDED, verifiedBy: user.userId },
        });
        if (payment.invoiceId) {
          await this.applyPaymentToInvoiceTx(tx, payment.invoiceId, payment.amount.toFixed(2));
          await tx.kiorlyInvoice.update({
            where: { id: payment.invoiceId },
            data: { paymentUnderReview: false },
          });
        }
        await tx.subscription.update({
          where: { tenantId: payment.tenantId },
          data: { kiorlyDunningPausedUntil: null },
        });
        await tx.auditLog.create({
          data: {
            tenantId: payment.tenantId,
            actorId: user.userId,
            action: "kiorly_payment.verified",
            resource: "KiorlyPayment",
            resourceId: paymentId,
            metadata: { approved: true } as Prisma.InputJsonValue,
          },
        });
      } else {
        await tx.kiorlyPayment.update({
          where: { id: paymentId },
          data: { status: KiorlyPaymentStatus.FAILED, verifiedBy: user.userId },
        });
        if (payment.invoiceId) {
          await tx.kiorlyInvoice.update({
            where: { id: payment.invoiceId },
            data: { paymentUnderReview: false },
          });
        }
        await tx.subscription.update({
          where: { tenantId: payment.tenantId },
          data: { kiorlyDunningPausedUntil: null },
        });
        await tx.auditLog.create({
          data: {
            tenantId: payment.tenantId,
            actorId: user.userId,
            action: "kiorly_payment.rejected",
            resource: "KiorlyPayment",
            resourceId: paymentId,
            metadata: { approved: false } as Prisma.InputJsonValue,
          },
        });
      }
    });

    if (approved) {
      await this.dunning.reconcileAfterPayment(payment.tenantId);
      if (payment.invoiceId) {
        await this.maybeRewardReferral(payment.tenantId, payment.invoiceId);
      }
    }

    return { paymentId, approved };
  }

  private async maybeRewardReferral(tenantId: string, invoiceId: string): Promise<void> {
    try {
      await this.referralRewards.tryOnInvoiceFullyPaid(tenantId, invoiceId);
    } catch (e) {
      this.log.warn(e instanceof Error ? e.message : String(e));
    }
  }

  private async applyPaymentToInvoiceTx(
    tx: Prisma.TransactionClient,
    invoiceId: string,
    amountStr: string,
  ): Promise<{ becameFullyPaid: boolean; tenantId: string }> {
    const invoice = await tx.kiorlyInvoice.findUniqueOrThrow({ where: { id: invoiceId } });
    const pay = new Prisma.Decimal(amountStr);
    const newPaid = invoice.amountPaid.add(pay);
    const due = invoice.total.sub(newPaid);
    let status = invoice.status;
    let paidAt = invoice.paidAt;
    const wasPaid = invoice.status === KiorlyInvoiceStatus.PAID;
    if (due.lte(0)) {
      status = KiorlyInvoiceStatus.PAID;
      paidAt = new Date();
    } else if (newPaid.gt(invoice.amountPaid)) {
      status = KiorlyInvoiceStatus.PARTIALLY_PAID;
    }
    await tx.kiorlyInvoice.update({
      where: { id: invoiceId },
      data: {
        amountPaid: Prisma.Decimal.min(newPaid, invoice.total),
        status,
        paidAt,
        paymentUnderReview: false,
      },
    });
    return {
      becameFullyPaid: !wasPaid && status === KiorlyInvoiceStatus.PAID,
      tenantId: invoice.tenantId,
    };
  }

  async scheduleAutoChargeOnIssue(invoiceId: string) {
    await this.prisma.kiorlyInvoice.update({
      where: { id: invoiceId },
      data: { nextAutoChargeAt: new Date(), autoChargeAttempts: 0 },
    });
    await this.tryAutoChargeForInvoice(invoiceId);
  }

  async tryAutoChargeForInvoice(invoiceId: string): Promise<boolean> {
    const invoice = await this.prisma.kiorlyInvoice.findUnique({ where: { id: invoiceId } });
    if (!invoice || invoice.paymentUnderReview) return false;
    if (invoice.status !== KiorlyInvoiceStatus.ISSUED && invoice.status !== KiorlyInvoiceStatus.PARTIALLY_PAID) {
      return false;
    }
    const amountDue = invoice.total.sub(invoice.amountPaid);
    if (amountDue.lte(0)) return false;

    // COM-3: when Kiorly says a saved-method charge is not permitted for this organisation, an invoice that collects Kiorly commission stays an invoice (the patient-visible listing is never touched: SB-05)
    if (!savedMethodChargeAllowedWith(await loadRateParams(this.prisma, invoice.tenantId)) && (await this.prisma.kiorexCommissionCharge.count({ where: { kiorlyInvoiceId: invoiceId } })) > 0) return false;

    // WS5: a Kiorly Pay renewal already in flight for this invoice blocks every other charge (flag on or off) until its signed callback settles it
    if (await this.prisma.kiorlyPayment.count({ where: { invoiceId, provider: KIORLY_PAY_PROVIDER, status: KiorlyPaymentStatus.PENDING, idempotencyKey: { startsWith: "clinic.renewal." } } })) return true;
    if (await this.viaKiorlyPay(invoice.tenantId)) {
      const r = await this.renewViaKiorlyPay(invoice, amountDue);
      if (r !== "NO_SAVED_METHOD") return true;
    }

    const token = await this.paymentMethods.getDefaultCardToken(invoice.tenantId);
    if (!token) return false;

    try {
      await this.payWithCard(
        invoice.tenantId,
        invoiceId,
        invoice.currency,
        amountDue.toFixed(2),
        `auto_${invoiceId}_${invoice.autoChargeAttempts}`,
        token.methodId,
      );
      await this.prisma.kiorlyInvoice.update({
        where: { id: invoiceId },
        data: { nextAutoChargeAt: null },
      });
      return true;
    } catch (e) {
      this.log.warn(e instanceof Error ? e.message : String(e));
      return false;
    }
  }

  /**
   * WS5 renewal: a merchant-initiated charge of the billed organisation's Kiorly Pay saved method (merchant = the Kiorly SaaS org, customer.orgRef = the billed organisation,
   * recorded MIT consent required by Kiorly Pay). Only while KIORLY_PAY_TOKEN_CHARGE is on (real mode default OFF until a provider token charge is SANDBOX_VERIFIED).
   * The payment row is PENDING until the signed callback. A refusal before anything happened (4xx) falls back to a card saved in the Clinic before the migration;
   * an uncertain outcome (timeout, 5xx) never does: the next try reuses the SAME idempotency key, so Kiorly Pay returns the first charge instead of making a second.
   */
  private async renewViaKiorlyPay(invoice: { id: string; tenantId: string; currency: string; autoChargeAttempts: number }, amountDue: Prisma.Decimal): Promise<"SUBMITTED" | "IN_DOUBT" | "NO_SAVED_METHOD"> {
    const gateway = this.gateways.get(KIORLY_PAY_PROVIDER) as KiorlyPayGateway | null;
    if (!gateway || !gateway.cfg.tokenCharge) return "NO_SAVED_METHOD";
    const idempotencyKey = `clinic.renewal.${invoice.id}.${invoice.autoChargeAttempts}`;
    try {
      const { savedMethods } = await gateway.api.listSavedMethods(gateway.saasOrg(), { payerOrgRef: invoice.tenantId });
      const method = savedMethods.find((m) => m.status === "ACTIVE" && m.mitAllowed);
      if (!method) return "NO_SAVED_METHOD";
      const intent = await gateway.api.chargeSavedMethod(method.id, { orgId: gateway.saasOrg(), customer: { orgRef: invoice.tenantId }, amount: { amountMinor: decimalToMinor(amountDue.toFixed(2)), currency: invoice.currency }, initiator: "MIT", subject: { type: "SAAS_INVOICE", id: invoice.id } }, { idempotencyKey });
      const known = await this.prisma.kiorlyPayment.findUnique({ where: { providerRef: intent.id } });
      if (!known) {
        await this.prisma.kiorlyPayment.create({ data: { tenantId: invoice.tenantId, invoiceId: invoice.id, provider: KIORLY_PAY_PROVIDER, providerRef: intent.id, amount: new Prisma.Decimal(amountDue.toFixed(2)), currency: invoice.currency, status: KiorlyPaymentStatus.PENDING, idempotencyKey } });
      }
      await this.prisma.kiorlyInvoice.update({ where: { id: invoice.id }, data: { nextAutoChargeAt: null } });
      return "SUBMITTED";
    } catch (e) {
      const status = (e as { status?: number }).status;
      if (typeof status === "number" && status >= 400 && status < 500) {
        this.log.warn(`Kiorly Pay renewal refused for invoice ${invoice.id} (${status} ${(e as { body?: { code?: string } }).body?.code ?? ""}); using the card saved in the Clinic, if any`);
        return "NO_SAVED_METHOD";
      }
      this.log.warn(`Kiorly Pay renewal outcome unknown for invoice ${invoice.id}; retrying with the same key in 1 hour`);
      await this.prisma.kiorlyInvoice.update({ where: { id: invoice.id }, data: { nextAutoChargeAt: new Date(Date.now() + 3_600_000) } });
      return "IN_DOUBT";
    }
  }

  async runAutoChargeRetries(now = new Date()) {
    const due = await this.prisma.kiorlyInvoice.findMany({
      where: {
        nextAutoChargeAt: { lte: now },
        status: { in: [KiorlyInvoiceStatus.ISSUED, KiorlyInvoiceStatus.PARTIALLY_PAID] },
        paymentUnderReview: false,
      },
      take: 50,
    });
    let processed = 0;
    for (const inv of due) {
      const ok = await this.tryAutoChargeForInvoice(inv.id);
      if (ok) {
        processed += 1;
        continue;
      }
      const attempt = inv.autoChargeAttempts + 1;
      // COM-3: retry days Kiorly set on the organisation's rate (commission invoices only), else the built-in 1 / 3 / 7
      const isCommission = (await this.prisma.kiorexCommissionCharge.count({ where: { kiorlyInvoiceId: inv.id } })) > 0;
      const retryDay = (isCommission ? autoChargeRetryDaysWith(KIORLY_AUTO_CHARGE_RETRY_DAYS, await loadRateParams(this.prisma, inv.tenantId)) : KIORLY_AUTO_CHARGE_RETRY_DAYS)[attempt - 1];
      if (retryDay == null) {
        await this.prisma.kiorlyInvoice.update({
          where: { id: inv.id },
          data: { nextAutoChargeAt: null },
        });
        continue;
      }
      const next = new Date(now.getTime() + retryDay * 86_400_000);
      await this.prisma.kiorlyInvoice.update({
        where: { id: inv.id },
        data: { autoChargeAttempts: attempt, nextAutoChargeAt: next },
      });
    }
    return processed;
  }

  async runReconciliation() {
    const pending = await this.prisma.kiorlyPayment.findMany({
      where: { status: KiorlyPaymentStatus.PENDING, provider: { in: ["paymob", "fawry"] } },
      take: 100,
    });
    let matched = 0;
    for (const p of pending) {
      if (!p.invoiceId) continue;
      const invoice = await this.prisma.kiorlyInvoice.findUnique({ where: { id: p.invoiceId } });
      if (invoice?.status === KiorlyInvoiceStatus.PAID && p.status === KiorlyPaymentStatus.PENDING) {
        await this.prisma.kiorlyPayment.update({
          where: { id: p.id },
          data: { status: KiorlyPaymentStatus.SUCCEEDED },
        });
        matched += 1;
      }
    }
    return { scanned: pending.length, matched };
  }

  async getPaymentStatus(tenantId: string, paymentId: string) {
    const row = await this.prisma.kiorlyPayment.findFirst({
      where: { id: paymentId, tenantId },
      include: { invoice: { select: { paymentUnderReview: true, status: true } } },
    });
    if (!row) throw new NotFoundException();
    return {
      id: row.id,
      status: row.status,
      provider: row.provider,
      invoiceId: row.invoiceId,
      paymentUnderReview: row.invoice?.paymentUnderReview ?? false,
    };
  }
}