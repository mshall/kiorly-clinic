/**
 * Kiorly Pay §05 / P0.08 — pure booking×payment matrix (sandbox semantics).
 * Never routes uncertain charges to a second gateway. Live PSP stays closed.
 */

export type PayOutcome = "SUCCEEDED" | "FAILED" | "PENDING" | "AMBIGUOUS_TIMEOUT" | "NONE";
export type BookingOutcome = "CONFIRMED" | "FAILED" | "NOT_ATTEMPTED";

export type PayBookingScenario = {
  id: string;
  title: string;
  pay: PayOutcome;
  booking: BookingOutcome;
  requireCompensation: boolean;
  requireStatusQueryBeforeRetry: boolean;
  forbidSecondGateway: boolean;
};

export type PayBookingState = {
  intentId: string;
  gatewayId: string;
  pay: PayOutcome;
  booking: BookingOutcome;
  compensation: "NONE" | "QUEUED" | "APPLIED";
  statusQueries: number;
  gatewayAttempts: number;
  ledgerNetMinor: number;
  billedMinor: number;
};

export const PAY_BOOKING_SCENARIOS: readonly PayBookingScenario[] = [
  {
    id: "FULL_AT_BOOK",
    title: "Full payment at book",
    pay: "SUCCEEDED",
    booking: "CONFIRMED",
    requireCompensation: false,
    requireStatusQueryBeforeRetry: false,
    forbidSecondGateway: true,
  },
  {
    id: "DEPOSIT_THEN_BALANCE",
    title: "Deposit at book + facility balance",
    pay: "SUCCEEDED",
    booking: "CONFIRMED",
    requireCompensation: false,
    requireStatusQueryBeforeRetry: false,
    forbidSecondGateway: true,
  },
  {
    id: "ALL_AT_FACILITY",
    title: "No online payment — facility collection",
    pay: "NONE",
    booking: "CONFIRMED",
    requireCompensation: false,
    requireStatusQueryBeforeRetry: false,
    forbidSecondGateway: true,
  },
  {
    id: "PAID_THEN_BOOKING_FAILED",
    title: "Successful payment then failed booking",
    pay: "SUCCEEDED",
    booking: "FAILED",
    requireCompensation: true,
    requireStatusQueryBeforeRetry: false,
    forbidSecondGateway: true,
  },
  {
    id: "AMBIGUOUS_TIMEOUT",
    title: "Provider timeout — ambiguous outcome",
    pay: "AMBIGUOUS_TIMEOUT",
    booking: "NOT_ATTEMPTED",
    requireCompensation: false,
    requireStatusQueryBeforeRetry: true,
    forbidSecondGateway: true,
  },
  {
    id: "DELAYED_CALLBACK",
    title: "Confirmed booking with delayed callback",
    pay: "PENDING",
    booking: "CONFIRMED",
    requireCompensation: false,
    requireStatusQueryBeforeRetry: true,
    forbidSecondGateway: true,
  },
];

export function initialState(intentId: string, gatewayId: string, billedMinor: number): PayBookingState {
  return {
    intentId,
    gatewayId,
    pay: "NONE",
    booking: "NOT_ATTEMPTED",
    compensation: "NONE",
    statusQueries: 0,
    gatewayAttempts: 0,
    ledgerNetMinor: 0,
    billedMinor,
  };
}

/**
 * Dispatch a payment attempt. While the prior outcome is AMBIGUOUS_TIMEOUT,
 * a second gateway attempt is refused — query status first.
 */
export function applyPayAttempt(state: PayBookingState, outcome: PayOutcome, amountMinor: number): PayBookingState {
  if (state.pay === "AMBIGUOUS_TIMEOUT") {
    throw Object.assign(new Error("SECOND_GATEWAY_FORBIDDEN_WHILE_AMBIGUOUS"), {
      code: "SECOND_GATEWAY_FORBIDDEN_WHILE_AMBIGUOUS",
    });
  }
  const next: PayBookingState = {
    ...state,
    gatewayAttempts: state.gatewayAttempts + 1,
    pay: outcome,
  };
  if (outcome === "SUCCEEDED") {
    next.ledgerNetMinor = state.ledgerNetMinor + amountMinor;
  }
  return next;
}

/** Authoritative status query before any retry / compensation decision. */
export function queryPayStatus(state: PayBookingState, resolved: PayOutcome, amountMinor: number): PayBookingState {
  const next: PayBookingState = {
    ...state,
    statusQueries: state.statusQueries + 1,
    pay: resolved,
  };
  if (resolved === "SUCCEEDED" && state.pay !== "SUCCEEDED") {
    next.ledgerNetMinor = state.ledgerNetMinor + amountMinor;
  }
  return next;
}

export function applyBooking(state: PayBookingState, outcome: BookingOutcome): PayBookingState {
  return { ...state, booking: outcome };
}

export function compensateIfRequired(state: PayBookingState): PayBookingState {
  if (state.pay === "SUCCEEDED" && state.booking === "FAILED") {
    return { ...state, compensation: "APPLIED", ledgerNetMinor: 0 };
  }
  return state;
}

export function assertScenarioInvariants(scenario: PayBookingScenario, state: PayBookingState): void {
  if (scenario.requireCompensation) {
    if (state.pay === "SUCCEEDED" && state.booking === "FAILED" && state.compensation !== "APPLIED") {
      throw Object.assign(new Error("COMPENSATION_REQUIRED"), { code: "COMPENSATION_REQUIRED" });
    }
    if (state.compensation === "APPLIED" && state.ledgerNetMinor !== 0) {
      throw Object.assign(new Error("LEDGER_NOT_BALANCED_AFTER_COMPENSATION"), {
        code: "LEDGER_NOT_BALANCED_AFTER_COMPENSATION",
      });
    }
  }
  if (scenario.id === "FULL_AT_BOOK" && state.pay === "SUCCEEDED" && state.booking === "CONFIRMED") {
    if (state.ledgerNetMinor !== state.billedMinor) {
      throw Object.assign(new Error("LEDGER_MISMATCH"), { code: "LEDGER_MISMATCH" });
    }
  }
  if (scenario.requireStatusQueryBeforeRetry && state.gatewayAttempts > 1 && state.statusQueries === 0) {
    throw Object.assign(new Error("RETRY_WITHOUT_STATUS_QUERY"), { code: "RETRY_WITHOUT_STATUS_QUERY" });
  }
}
