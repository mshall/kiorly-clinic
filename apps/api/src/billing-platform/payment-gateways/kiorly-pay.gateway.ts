import { randomUUID } from "node:crypto";
import { signControlPlaneRequest, signWebhook, verifyWebhook } from "@kiorly/contracts";
import { createPayClient, PayApiError, type ChargeSavedMethodRequest, type CreatePaymentIntentRequest, type SavedMethodOwnerQuery, type SavedMethodView, type PayClient, type PaymentIntentView, type RefundView } from "@kiorly/pay-contract/client";
import { isMock } from "../../common/provider-mode";
import type {
  CardSessionResult, ChargeTokenResult, ParsedWebhookEvent, PaymentGateway, PaymentLinkRequest, PaymentLinkResult, RefundRequest, RefundResult, TokenizeResult,
} from "./payment-gateway.interface";

/**
 * Kiorly Pay WS5 (mandate sections 7, 18, 32): the Clinic as a thin client of the WS2 product payment API (`/api/v1/kiorly-pay/v1`) through the
 * `@kiorly/pay-contract` 1.3.0 client SDK. The Clinic holds only its PRODUCT key (signed with signControlPlaneRequest), never a provider credential,
 * never card data, never a clinical value (subject = the invoice id, merchantRef = the organisation).
 *
 * Model C (Kiorly SaaS billing): `context: "SAAS_INVOICE"`, subject SAAS_INVOICE:<KiorlyInvoice.id>. Kept apart from the marketplace (no commission).
 * Confirmation: ONLY the signed product callbacks PaymentIntentStatusChanged / PaymentRefundStatusChanged (verifyWebhook with the callback secret).
 * The generic provider webhook route never accepts this gateway, and a redirect back from checkout never confirms anything.
 * Renewal auto-charge: KiorlyPaymentService charges the billed organisation's Kiorly Pay saved method (MIT) with the 1.3.0 client's chargeSavedMethod, only while
 * KIORLY_PAY_TOKEN_CHARGE is on. The generic card-session / token-charge methods of this gateway stay unused.
 *
 * Mode: real when KIORLY_PAY_API_URL, KIORLY_PAY_PRODUCT_KEY and KIORLY_PAY_PRODUCT_SECRET are set and PSP mode is not mock; otherwise an in-process mock product API
 * (no network) so local work and tests run offline. The mock can produce correctly SIGNED callbacks for the dev inbox and tests.
 */
export const KIORLY_PAY_PROVIDER = "kiorly_pay" as const;
const NOT_SERVED = "Not used with Kiorly Pay: card entry is on the Kiorly Pay hosted checkout, renewals charge a Kiorly Pay saved method (renewViaKiorlyPay)";

export type KiorlyPayConfig = { mode: "real" | "mock"; baseUrl: string; productKey: string; productSecret: string; callbackSecrets: string[]; webUrl: string; country: string; saasOrgId: string; tokenCharge: boolean };

export function kiorlyPayConfig(env: NodeJS.ProcessEnv = process.env): KiorlyPayConfig {
  const baseUrl = env.KIORLY_PAY_API_URL?.trim() ?? "";
  const productSecret = env.KIORLY_PAY_PRODUCT_SECRET?.trim() ?? "";
  const productKey = env.KIORLY_PAY_PRODUCT_KEY?.trim() ?? ""; // an issued key id (dev: ff_kiorly-clinic_dev), not the product name
  const real = Boolean(baseUrl && productSecret && productKey) && !isMock("psp");
  const callbackSecrets = [env.KIORLY_PAY_CALLBACK_SECRET, env.KIORLY_PAY_CALLBACK_SECRET_PREVIOUS].map((s) => s?.trim()).filter((s): s is string => Boolean(s));
  return {
    mode: real ? "real" : "mock",
    baseUrl,
    productKey: productKey || "mock-kiorly-clinic",
    productSecret,
    // mock mode signs and verifies its own callbacks with a dev secret; real mode never falls back to it
    callbackSecrets: callbackSecrets.length ? callbackSecrets : real ? [] : ["dev-only-kiorly-pay-callback-secret-0000"],
    webUrl: (env.APP_WEB_URL ?? env.WEB_APP_URL ?? "http://localhost:5173").replace(/\/+$/, ""),
    country: env.KIORLY_PAY_COUNTRY?.trim() || "EG",
    // Model C: Kiorly itself is the merchant (one SAAS merchant at Kiorly Pay); the billed organisation is the payer. Real mode has no default.
    saasOrgId: env.KIORLY_PAY_SAAS_ORG_ID?.trim() || (real ? "" : "kiorly_saas_mock"),
    // Renewals through Kiorly Pay saved methods: OFF unless set. WS2: keep the legacy token charge in real mode until a provider token charge is SANDBOX_VERIFIED.
    tokenCharge: env.KIORLY_PAY_TOKEN_CHARGE === "true" || !real,
  };
}

/** Integer minor units from the decimal string the SaaS billing keeps ("150.00" -> 15000), never through floating point. */
export function decimalToMinor(amount: string): number {
  const m = /^(\d+)(?:\.(\d{1,2}))?$/.exec(amount.trim());
  if (!m) throw new Error("Invalid amount");
  return Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0"));
}
export const minorToDecimal = (minor: number) => (minor / 100).toFixed(2);

export type KiorlyPaySavedMethod = SavedMethodView;
export type KiorlyPayTokenCharge = ChargeSavedMethodRequest;
/** The subset of the product client the gateway uses (the real 1.3.0 SDK client, or the offline mock with the same shapes). */
export type KiorlyPayApi = Pick<PayClient, "createIntent" | "getIntent" | "createRefund" | "listSavedMethods" | "chargeSavedMethod">;

/** Offline product API for mock mode and tests: same shapes, deterministic, idempotent per key, and able to emit signed product callbacks. */
export class MockKiorlyPayApi implements KiorlyPayApi {
  readonly intents = new Map<string, PaymentIntentView & { orgId: string }>();
  private readonly byKey = new Map<string, string>();
  constructor(private readonly cfg: KiorlyPayConfig) {}
  async createIntent(x: CreatePaymentIntentRequest, c?: { idempotencyKey?: string }): Promise<PaymentIntentView> {
    const key = c?.idempotencyKey ?? randomUUID();
    const prior = this.byKey.get(key);
    if (prior) return this.intents.get(prior)!;
    const id = `pi_mock_${randomUUID().replace(/-/g, "").slice(0, 20)}`;
    // like the real API: no method family = REQUIRES_METHOD and no checkout action
    const family = typeof x.method === "string" ? x.method : x.method?.family;
    const nextAction = !family ? { type: "none" as const }
      : family === "cash_reference" ? { type: "cash_reference" as const, reference: `MOCK${id.slice(-8).toUpperCase()}`, amountMinor: x.amount.amountMinor, currency: x.amount.currency, instructions: { en: "Pay at any Fawry outlet with this reference.", ar: "ادفع في أي منفذ فوري بهذا الرقم المرجعي." } }
      : { type: "redirect" as const, url: `${this.cfg.webUrl}/billing?payment=${encodeURIComponent(key)}&kiorlyPay=mock` };
    const view = { id, status: family ? ("REQUIRES_ACTION" as const) : ("REQUIRES_METHOD" as const), amount: x.amount, refundedMinor: 0, captureMode: x.captureMode ?? "AUTO", subject: x.subject, nextAction, createdAt: new Date().toISOString(), merchantRef: x.merchantRef, orgId: x.merchantRef.orgId };
    this.intents.set(id, view); this.byKey.set(key, id);
    return view;
  }
  async getIntent(id: string, orgId?: string): Promise<PaymentIntentView> {
    const v = this.intents.get(id);
    if (!v || (orgId !== undefined && v.orgId !== orgId)) throw new Error("PAYMENT_INTENT_NOT_FOUND");
    return v;
  }
  async createRefund(intentId: string, x: { orgId: string; amountMinor?: number; reason: string }, c?: { idempotencyKey?: string }): Promise<RefundView> {
    const v = await this.getIntent(intentId, x.orgId);
    return { id: `re_mock_${(c?.idempotencyKey ?? randomUUID()).replace(/[^A-Za-z0-9]/g, "").slice(-20)}`, paymentId: intentId, amountMinor: x.amountMinor ?? v.amount.amountMinor - v.refundedMinor, status: "REQUESTED" as RefundView["status"], currency: v.amount.currency, reason: x.reason };
  }
  /** Saved methods the platform registered (tests seed them; the Clinic never creates one through the product API). */
  readonly savedMethods = new Map<string, KiorlyPaySavedMethod & { ownerRef: string }>();
  async listSavedMethods(_orgId: string, owner: SavedMethodOwnerQuery) {
    const payerOrgRef = "payerOrgRef" in owner ? owner.payerOrgRef : undefined;
    return { savedMethods: [...this.savedMethods.values()].filter((m) => m.ownerRef === payerOrgRef && m.status !== "REVOKED").map(({ ownerRef: _o, ...m }) => m) };
  }
  async chargeSavedMethod(id: string, x: KiorlyPayTokenCharge, c: { idempotencyKey?: string } = {}): Promise<PaymentIntentView> {
    const prior = this.byKey.get(`tok:${c.idempotencyKey}`);
    if (prior) return this.intents.get(prior)!;
    const m = this.savedMethods.get(id);
    if (!m || !x.customer || !("orgRef" in x.customer) || m.ownerRef !== x.customer.orgRef) throw new PayApiError(404, { code: "SAVED_METHOD_NOT_FOUND", message: "Unknown saved method" } as never);
    if (x.initiator === "MIT" && !m.mitAllowed) throw new PayApiError(409, { code: "MIT_CONSENT_MISSING", message: "consent" } as never);
    const pid = `pi_mock_${randomUUID().replace(/-/g, "").slice(0, 20)}`;
    const view = { id: pid, status: "PROCESSING" as const, amount: x.amount, refundedMinor: 0, captureMode: "AUTO" as const, subject: x.subject, nextAction: { type: "none" as const }, createdAt: new Date().toISOString(), merchantRef: { orgId: x.orgId }, orgId: x.orgId };
    this.intents.set(pid, view as never); this.byKey.set(`tok:${c.idempotencyKey}`, pid);
    return view as never;
  }
  /** A SIGNED callback exactly as Kiorly Pay would deliver it (dev inbox "simulate", tests). */
  signedEvent(type: "PaymentIntentStatusChanged" | "PaymentRefundStatusChanged", data: Record<string, unknown>, eventId = `evt_mock_${randomUUID()}`) {
    const body = JSON.stringify({ eventId, type, aggregateType: type === "PaymentIntentStatusChanged" ? "PaymentIntent" : "PaymentRefund", aggregateId: String(data.refundId ?? data.intentId ?? ""), occurredAt: new Date().toISOString(), data });
    const s = signWebhook({ secret: this.cfg.callbackSecrets[0]!, body });
    return { body, headers: { ...s.headers, "X-Kiorly-Event-Id": eventId } as Record<string, string> };
  }
}

export class KiorlyPayGateway implements PaymentGateway {
  readonly key = KIORLY_PAY_PROVIDER;
  readonly cfg: KiorlyPayConfig;
  readonly api: KiorlyPayApi;
  constructor(cfg: KiorlyPayConfig = kiorlyPayConfig(), api?: KiorlyPayApi) {
    this.cfg = cfg;
    this.api = api ?? (cfg.mode === "real"
      ? createPayClient({ baseUrl: cfg.baseUrl, productKey: cfg.productKey, productSecret: cfg.productSecret, signer: (i) => signControlPlaneRequest(i) as { headers: Record<string, string> } })
      : new MockKiorlyPayApi(cfg));
  }

  /** The SaaS merchant's org id at Kiorly Pay (KIORLY_PAY_SAAS_ORG_ID). Refused when missing in real mode rather than guessed. */
  saasOrg(): string {
    if (!this.cfg.saasOrgId) throw new Error("NEEDS_HUMAN: KIORLY_PAY_SAAS_ORG_ID (the Kiorly SaaS merchant org at Kiorly Pay) is not set");
    return this.cfg.saasOrgId;
  }

  async createPaymentLink(req: PaymentLinkRequest): Promise<PaymentLinkResult> {
    const intent = await this.api.createIntent({
      merchantRef: { orgId: this.saasOrg() }, // Kiorly is the merchant; the billed organisation is only our payment row's tenant
      subject: { type: "SAAS_INVOICE", id: req.invoiceId },
      amount: { amountMinor: decimalToMinor(req.amount), currency: req.currency },
      captureMode: "AUTO",
      method: req.method ?? "card", // without a method family Kiorly Pay answers REQUIRES_METHOD with no checkout (found by the WS5 joint test)
      context: "SAAS_INVOICE",
      channel: "web",
      country: this.cfg.country,
      returnUrl: `${this.cfg.webUrl}/billing?payment=${encodeURIComponent(req.idempotencyKey)}`,
    }, { idempotencyKey: `clinic.saas.${req.idempotencyKey}`.slice(0, 120) });
    const action = intent.nextAction;
    // card / wallet checkout: a redirect; Fawry-style cash or a bank transfer: a reference the payer quotes, with bilingual instructions (shown by the billing page)
    if (action && (action.type === "cash_reference" || action.type === "bank_transfer")) {
      return { providerRef: intent.id, referenceCode: action.reference, instructionsEn: action.instructions?.en, instructionsAr: action.instructions?.ar };
    }
    return { providerRef: intent.id, paymentUrl: action && action.type === "redirect" ? action.url : undefined };
  }

  async createCardSession(): Promise<CardSessionResult> { throw new Error(NOT_SERVED); }
  tokenizeFromWebhook(): TokenizeResult | null { return null; }
  async chargeToken(): Promise<ChargeTokenResult> { throw new Error(NOT_SERVED); }

  /** The generic provider route (`/webhooks/payments/:provider`) never confirms a Kiorly Pay payment: only the signed product callback receiver does. */
  verifyWebhookSignature(): boolean { return false; }

  /** Product callback verification: contract `signWebhook` headers (timestamp + signature), current or previous callback secret. */
  verifyProductCallback(rawBody: string, headers: Record<string, string | undefined>): boolean {
    const h = lowerHeaders(headers); const timestamp = h["x-kiorly-timestamp"]; const signature = h["x-kiorly-signature"];
    return this.cfg.callbackSecrets.some((secret) => verifyWebhook({ secret, body: rawBody, timestamp, signature }).ok);
  }

  /**
   * PaymentIntentStatusChanged / PaymentRefundStatusChanged -> the SaaS billing's neutral event. Only SUCCEEDED confirms a payment; FAILED and CANCELED fail it;
   * UNKNOWN, PROCESSING, AUTHORIZED and the refund states of an intent change nothing here (refunds are settled by their own refund events).
   */
  parseWebhook(payload: unknown): ParsedWebhookEvent {
    const env = (payload ?? {}) as { eventId?: string; type?: string; data?: Record<string, any> };
    const d = env.data ?? {};
    const currency = String(d.currency ?? "EGP");
    const amount = minorToDecimal(Number.isInteger(d.amountMinor) ? d.amountMinor : 0);
    const eventKey = `kp_${String(env.eventId ?? `${d.intentId ?? d.refundId}_${d.sequence ?? d.status}`)}`;
    if (env.type === "PaymentRefundStatusChanged") {
      return { idempotencyKey: eventKey, providerRef: String(d.intentId ?? ""), amount, currency, kind: "refund", status: d.status === "SUCCEEDED" ? "succeeded" : d.status === "FAILED" ? "failed" : "pending" };
    }
    const status = d.status === "SUCCEEDED" ? "succeeded" : d.status === "FAILED" || d.status === "CANCELED" ? "failed" : "pending";
    return { idempotencyKey: eventKey, providerRef: String(d.intentId ?? ""), amount, currency, status, kind: "payment" };
  }

  async refund(req: RefundRequest): Promise<RefundResult> {
    if (!req.tenantId) throw new Error("Kiorly Pay refund needs the organisation");
    const r = await this.api.createRefund(req.providerRef, { orgId: this.saasOrg(), amountMinor: decimalToMinor(req.amount), reason: "Kiorly invoice refund" }, { idempotencyKey: `clinic.refund.${req.idempotencyKey}`.slice(0, 120) });
    return { providerRef: r.id, status: "pending" }; // settled only by the signed PaymentRefundStatusChanged callback
  }
}

/** Header names are case-insensitive (Node lower-cases them; the contract signer writes X-Kiorly-*). */
export function lowerHeaders(headers: Record<string, string | undefined>): Record<string, string | undefined> {
  return Object.fromEntries(Object.entries(headers ?? {}).map(([k, v]) => [k.toLowerCase(), Array.isArray(v) ? v[0] : v]));
}

/** One gateway per process (the registry and the collections service share it; the mock keeps one intent store). */
let shared: KiorlyPayGateway | null = null;
export function kiorlyPayGateway(): KiorlyPayGateway { return (shared ??= new KiorlyPayGateway()); }
/** Tests only. */
export function setKiorlyPayGatewayForTests(g: KiorlyPayGateway | null) { shared = g; }

/**
 * Product callbacks are verified once, by the receiver, then dispatched by the event's subject type. SAAS_INVOICE stays with the SaaS billing;
 * other Clinic subjects (CLINIC_PAY_LINK, model A) register a handler here, so the billing modules do not import each other.
 */
export type KiorlyPayVerifiedEvent = { eventId: string; type: "PaymentIntentStatusChanged" | "PaymentRefundStatusChanged"; data: Record<string, any> };
const subjectHandlers = new Map<string, (e: KiorlyPayVerifiedEvent) => Promise<unknown>>();
export function registerKiorlyPaySubjectHandler(subjectType: string, handler: (e: KiorlyPayVerifiedEvent) => Promise<unknown>) { subjectHandlers.set(subjectType, handler); }
export function kiorlyPaySubjectHandler(subjectType: string | undefined) { return subjectType ? subjectHandlers.get(subjectType) : undefined; }
