/**
 * The only two questions Passport may ask Kiorly Pay about an instalment: "create or replay this payment link" and "what is
 * its status". There is deliberately no method to advance, lend, hold, move or pay out money. The shape follows the Pay owner
 * contract (`createPaymentLink` with idempotency key and `replayed`, status read, typed owner-unavailable error); alignment
 * with contract 2.2.0 is UNVERIFIED because the Clinic vendors 2.0.0.
 */
export type PayMode = "SYNTHETIC" | "REAL";
export type PayStatus = "PENDING" | "SUCCEEDED" | "FAILED" | "UNKNOWN";

export type CreateLinkRequest = Readonly<{
  idempotencyKey: string;
  merchantRef: string;
  merchantModel: "STANDALONE" | "MARKETPLACE";
  amountMinor: number;
  currency: string;
  /** Business reference (plan and instalment). No clinical data. */
  subjectRef: string;
  payerHash: string;
}>;
export type CreateLinkResult = Readonly<{ payId: string; replayed: boolean }>;
export type PayStatusResult = Readonly<{ payId: string; status: PayStatus; amountMinor: number; currency: string }>;

export interface PayPort {
  readonly mode: PayMode;
  createPaymentLink(req: CreateLinkRequest): Promise<CreateLinkResult>;
  getStatus(payId: string): Promise<PayStatusResult>;
}

export class PayError extends Error {
  constructor(public readonly code: "PAY_OWNER_UNAVAILABLE" | "IDEMPOTENCY_KEY_REUSED" | "NOT_SYNTHETIC_MERCHANT" | "PAYMENT_NOT_FOUND", message: string) {
    super(message);
    this.name = "PayError";
  }
}

const SYNTHETIC_MERCHANT = /^(loadtest|synthetic)-[a-z0-9-]+$/;

/**
 * Synthetic stand-in for the Kiorly Pay owner with its mock PSP. In memory, deterministic ids, SIMULATED merchants only:
 * a merchant that is not `loadtest-*` or `synthetic-*` is refused, so a real merchant can never reach it by mistake.
 */
export class SyntheticMockPsp implements PayPort {
  readonly mode = "SYNTHETIC" as const;
  readonly calls: string[] = [];
  private seq = 0;
  private outage = false;
  private readonly byKey = new Map<string, { req: CreateLinkRequest; payId: string }>();
  private readonly byId = new Map<string, { req: CreateLinkRequest; status: PayStatus; hidden: boolean }>();

  setOutage(on: boolean): void { this.outage = on; }
  /** Simulates a provider callback. Duplicate and late callbacks are harmless: a final status never changes. */
  simulateCapture(payId: string): void { this.finalise(payId, "SUCCEEDED"); }
  simulateFailure(payId: string): void { this.finalise(payId, "FAILED"); }
  /** Simulates a lost status: the owner cannot say what happened. */
  simulateUnknown(payId: string): void { const p = this.byId.get(payId); if (p && p.status === "PENDING") p.hidden = true; }
  /** For tests: the owner's own view of how many distinct payments exist. */
  paymentCount(): number { return this.byId.size; }
  capturedMinor(): number { let s = 0; for (const p of this.byId.values()) if (p.status === "SUCCEEDED") s += p.req.amountMinor; return s; }

  private finalise(payId: string, to: "SUCCEEDED" | "FAILED"): void {
    const p = this.byId.get(payId);
    if (!p) throw new PayError("PAYMENT_NOT_FOUND", payId);
    p.hidden = false;
    if (p.status === "PENDING") p.status = to;
  }

  async createPaymentLink(req: CreateLinkRequest): Promise<CreateLinkResult> {
    this.calls.push("createPaymentLink");
    if (this.outage) throw new PayError("PAY_OWNER_UNAVAILABLE", "owner unreachable");
    if (!SYNTHETIC_MERCHANT.test(req.merchantRef)) throw new PayError("NOT_SYNTHETIC_MERCHANT", "mock PSP accepts SIMULATED synthetic merchants only");
    const prior = this.byKey.get(req.idempotencyKey);
    if (prior) {
      const same = prior.req.amountMinor === req.amountMinor && prior.req.currency === req.currency && prior.req.merchantRef === req.merchantRef && prior.req.payerHash === req.payerHash;
      if (!same) throw new PayError("IDEMPOTENCY_KEY_REUSED", "same key with a different body");
      return { payId: prior.payId, replayed: true };
    }
    const payId = `mockpay-${String(++this.seq).padStart(6, "0")}`;
    this.byKey.set(req.idempotencyKey, { req, payId });
    this.byId.set(payId, { req, status: "PENDING", hidden: false });
    return { payId, replayed: false };
  }

  async getStatus(payId: string): Promise<PayStatusResult> {
    this.calls.push("getStatus");
    if (this.outage) throw new PayError("PAY_OWNER_UNAVAILABLE", "owner unreachable");
    const p = this.byId.get(payId);
    if (!p) throw new PayError("PAYMENT_NOT_FOUND", payId);
    return { payId, status: p.hidden ? "UNKNOWN" : p.status, amountMinor: p.req.amountMinor, currency: p.req.currency };
  }
}
