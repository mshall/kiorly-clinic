/**
 * V5 P1 clinic exceptions (flags OFF, synthetic, no AI).
 * No-show releases a slot; waitlist stays without auto-offers while `clinic.waitlist_autofill` is OFF;
 * partial collection leaves outstanding; shift close is the daily-close fingerprint.
 */
import { buildDailyClose, closeDay, type LedgerEntry, type VisitFact } from "./daily-close.core";

export const WAITLIST_AUTOFILL_FLAG = "clinic.waitlist_autofill";
export const AI_SCRIBE_FLAG = "clinic.ai_scribe";

export function flagsOff(): Record<string, boolean> {
  return { [WAITLIST_AUTOFILL_FLAG]: false, [AI_SCRIBE_FLAG]: false };
}

export type ApptStatus = "SCHEDULED" | "CONFIRMED" | "CHECKED_IN" | "COMPLETED" | "CANCELLED" | "NO_SHOW";
export interface SyntheticAppointment {
  id: string;
  clinicianId: string;
  startsAt: Date;
  status: ApptStatus;
  patientId: string;
}
export interface WaitlistEntry {
  id: string;
  patientId: string;
  joinedAt: Date;
  preferredFrom: Date | null;
  preferredTo: Date | null;
}
export interface OpenSlot {
  clinicianId: string;
  startsAt: Date;
  releasedByAppointmentId: string;
}
export interface SlotOffer {
  id: string;
  slot: OpenSlot;
  waitlistEntryId: string;
  expiresAt: Date;
}

export function markNoShow(appt: SyntheticAppointment): { appointment: SyntheticAppointment; openSlot: OpenSlot } {
  if (appt.status === "COMPLETED" || appt.status === "CANCELLED" || appt.status === "NO_SHOW") {
    throw Object.assign(new Error("NOT_NO_SHOWABLE"), { code: "NOT_NO_SHOWABLE" });
  }
  return {
    appointment: { ...appt, status: "NO_SHOW" },
    openSlot: { clinicianId: appt.clinicianId, startsAt: appt.startsAt, releasedByAppointmentId: appt.id },
  };
}

export function eligibleWaitlist(entries: readonly WaitlistEntry[], slotStartsAt: Date): WaitlistEntry[] {
  const t = slotStartsAt.getTime();
  return [...entries]
    .filter((e) => (!e.preferredFrom || e.preferredFrom.getTime() <= t) && (!e.preferredTo || e.preferredTo.getTime() >= t))
    .sort((a, b) => a.joinedAt.getTime() - b.joinedAt.getTime() || a.id.localeCompare(b.id));
}

/** Flag OFF: waitlist is kept, no automatic offer. Flag ON is not used in V5 P1 (production flags stay OFF). */
export function offerReleasedSlot(
  slot: OpenSlot,
  entries: readonly WaitlistEntry[],
  flags: Record<string, boolean>,
  now: Date,
  holdMinutes = 15,
): { offer: SlotOffer | null; reason: "FLAG_OFF" | "NO_ELIGIBLE" | "OFFERED"; waitlistKept: boolean } {
  if (!flags[WAITLIST_AUTOFILL_FLAG]) {
    return { offer: null, reason: "FLAG_OFF", waitlistKept: true };
  }
  const next = eligibleWaitlist(entries, slot.startsAt)[0];
  if (!next) return { offer: null, reason: "NO_ELIGIBLE", waitlistKept: true };
  return {
    offer: {
      id: `offer:${slot.releasedByAppointmentId}:${next.id}`,
      slot,
      waitlistEntryId: next.id,
      expiresAt: new Date(now.getTime() + holdMinutes * 60_000),
    },
    reason: "OFFERED",
    waitlistKept: true,
  };
}

/**
 * Original reservation stays until accept succeeds. Simultaneous accepts: first wins, second SLOT_TAKEN.
 * The original no-show appointment is never mutated by a failed accept.
 */
export function acceptWaitlistOffer(input: {
  original: SyntheticAppointment;
  offer: SlotOffer;
  now: Date;
  alreadyAcceptedOfferId?: string;
}): { ok: true; bookedPatientWaitlistId: string } | { ok: false; code: "OFFER_EXPIRED" | "SLOT_TAKEN"; originalStatus: ApptStatus } {
  if (input.alreadyAcceptedOfferId && input.alreadyAcceptedOfferId !== input.offer.id) {
    return { ok: false, code: "SLOT_TAKEN", originalStatus: input.original.status };
  }
  if (input.now.getTime() >= input.offer.expiresAt.getTime()) {
    return { ok: false, code: "OFFER_EXPIRED", originalStatus: input.original.status };
  }
  return { ok: true, bookedPatientWaitlistId: input.offer.waitlistEntryId };
}

export function closeShiftWithPartialPayment(input: {
  day: string;
  currency: string;
  chargeMinor: number;
  paidMinor: number;
  visitId: string;
  appointmentId: string;
  attended: boolean;
  recovered: boolean;
  by: string;
  at: Date;
}) {
  const at = input.at;
  const entries: LedgerEntry[] = [
    { id: "c1", at, branchId: "b1", type: "CHARGE", amountMinor: input.chargeMinor, currency: input.currency, visitId: input.visitId },
    { id: "p1", at, branchId: "b1", type: "PAYMENT", amountMinor: input.paidMinor, currency: input.currency, visitId: input.visitId, method: "CASH" },
  ];
  const visits: VisitFact[] = [
    {
      visitId: input.visitId,
      appointmentId: input.appointmentId,
      branchId: "b1",
      scheduledValueMinor: input.chargeMinor,
      attended: input.attended,
      recovered: input.recovered,
      day: input.day,
    },
  ];
  const close = buildDailyClose(input.day, input.currency, entries, visits);
  const record = closeDay(undefined, close, input.by, input.at);
  return { close, record, outstandingMinor: close.outstanding.minor };
}
