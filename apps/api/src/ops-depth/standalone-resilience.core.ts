/**
 * P0.14 — dependency outage behavior (administrative).
 * Marketplace down → standalone clinic ops continue.
 * Messaging fail → queue delivery; encounter retained.
 * Payment ambiguous → reconciliation lane (no second gateway).
 */

export type Dependency = "MARKETPLACE" | "MESSAGING" | "PAYMENT";

export type OutageState = {
  marketplaceUp: boolean;
  messagingUp: boolean;
  paymentAmbiguous: boolean;
};

export type Op =
  | { kind: "STAFF_BOOK_LOCAL" }
  | { kind: "MARKETPLACE_BOOK" }
  | { kind: "SEND_NOTIFICATION"; encounterId: string }
  | { kind: "CAPTURE_PAYMENT" }
  | { kind: "RETRY_PAYMENT_SECOND_GATEWAY" };

export type OpResult =
  | { ok: true; effect: string }
  | { ok: false; code: string; queued?: boolean };

export function evaluateOp(state: OutageState, op: Op): OpResult {
  switch (op.kind) {
    case "STAFF_BOOK_LOCAL":
      return { ok: true, effect: "LOCAL_APPOINTMENT" };
    case "MARKETPLACE_BOOK":
      if (!state.marketplaceUp) return { ok: false, code: "MARKETPLACE_UNAVAILABLE" };
      return { ok: true, effect: "MARKETPLACE_BOOKING" };
    case "SEND_NOTIFICATION":
      if (!state.messagingUp) {
        return { ok: false, code: "MESSAGING_QUEUED", queued: true };
      }
      return { ok: true, effect: `NOTIFY_${op.encounterId}` };
    case "CAPTURE_PAYMENT":
      if (state.paymentAmbiguous) return { ok: false, code: "PENDING_RECONCILIATION" };
      return { ok: true, effect: "PAYMENT_CAPTURED" };
    case "RETRY_PAYMENT_SECOND_GATEWAY":
      if (state.paymentAmbiguous) return { ok: false, code: "SECOND_GATEWAY_FORBIDDEN" };
      return { ok: false, code: "NOT_AMBIGUOUS" };
    default:
      return { ok: false, code: "UNKNOWN_OP" };
  }
}
