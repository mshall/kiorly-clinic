/**
 * Enterprise §30.1 — visit billing façade (pure). Service fee and travel surcharge stay separate lines (BR56);
 * the patient receives exactly one bill total per completed visit.
 */

export type VisitBillLineKind = "SERVICE" | "TRAVEL";

export type VisitBillLine = { kind: VisitBillLineKind; amountMinor: number; label: string };

export type VisitBill = {
  appointmentId: string;
  lines: readonly VisitBillLine[];
  totalMinor: number;
};

/** Minor units (piastres) from a decimal major amount. */
export const toBillMinor = (major: number | string | null | undefined) => Math.round(Number(major ?? 0) * 100);

/**
 * Builds one bill for a completed home nursing visit: base service + travel allowance (home surcharge).
 * Commission / revenue-share bases use SERVICE only; TRAVEL is additive (HVFEE01 / BR56).
 */
export function buildCompletedVisitBill(input: {
  appointmentId: string;
  baseFeeMajor: number;
  travelSurchargeMajor: number | null | undefined;
}): VisitBill {
  const serviceMinor = toBillMinor(input.baseFeeMajor);
  const travelMinor = toBillMinor(input.travelSurchargeMajor);
  const lines: VisitBillLine[] = [{ kind: "SERVICE", amountMinor: serviceMinor, label: "Home nursing visit" }];
  if (travelMinor > 0) lines.push({ kind: "TRAVEL", amountMinor: travelMinor, label: "Travel allowance" });
  const totalMinor = lines.reduce((a, l) => a + l.amountMinor, 0);
  return { appointmentId: input.appointmentId, lines, totalMinor };
}

export type TravelReconcilePolicy = {
  /** Billable travel minutes modeled for the route (district matrix). */
  modeledTravelMinutes: number;
  /** Flat travel allowance already stored on the appointment (major units). */
  travelSurchargeMajor: number;
  /** Optional: minutes included at no extra charge before allowance applies. */
  freeMinutes?: number;
  /** Major currency per billed minute above freeMinutes (market pack input; not statutory payroll). */
  majorPerBilledMinute?: number;
};

export type TravelReconcileResult =
  | { ok: true; expectedTravelMajor: number; modeledTravelMinutes: number }
  | { ok: false; code: "TRAVEL_SURCHARGE_MISMATCH"; expectedTravelMajor: number; actualTravelMajor: number; modeledTravelMinutes: number };

/**
 * Reconciles modeled travel time with the travel allowance line on the bill.
 * When majorPerBilledMinute is omitted, expectation is exactly travelSurchargeMajor (flat allowance).
 */
export function reconcileTravelCost(policy: TravelReconcilePolicy): TravelReconcileResult {
  const actual = Number(policy.travelSurchargeMajor);
  const free = policy.freeMinutes ?? 0;
  const rate = policy.majorPerBilledMinute;
  const billedMinutes = Math.max(0, policy.modeledTravelMinutes - free);
  const expected =
    rate != null && Number.isFinite(rate) ? Math.round(billedMinutes * rate * 100) / 100 : Math.round(actual * 100) / 100;
  if (Math.abs(expected - actual) > 0.02) {
    return { ok: false, code: "TRAVEL_SURCHARGE_MISMATCH", expectedTravelMajor: expected, actualTravelMajor: actual, modeledTravelMinutes: policy.modeledTravelMinutes };
  }
  return { ok: true, expectedTravelMajor: expected, modeledTravelMinutes: policy.modeledTravelMinutes };
}

/** One completed visit must not produce duplicate bills for the same appointment. */
export function assertSingleBillPerAppointment(bills: readonly VisitBill[], appointmentId: string): void {
  const n = bills.filter((b) => b.appointmentId === appointmentId).length;
  if (n !== 1) throw new Error(`ENT-NU-BILL: expected 1 bill for appointment ${appointmentId}, got ${n}`);
}