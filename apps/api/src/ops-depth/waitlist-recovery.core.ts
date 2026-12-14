import {
  acceptWaitlistOffer,
  markNoShow,
  offerReleasedSlot,
  WAITLIST_AUTOFILL_FLAG,
  type SyntheticAppointment,
  type WaitlistEntry,
} from "./v5-clinic-exceptions.core";
import { foldSnapshots, netRecovered, type RecoveryEvent } from "./recovery-queue.core";

export type WaitlistRecoveryInput = {
  appointment: SyntheticAppointment;
  waitlist: readonly WaitlistEntry[];
  slotValueMinor: number;
  currency: string;
  tenantId: string;
  now: Date;
};

export type WaitlistRecoveryResult = {
  offerAccepted: boolean;
  events: RecoveryEvent[];
  netCollectedMinor: number;
};

export function waitlistRecoverySnapshots(
  input: WaitlistRecoveryInput & { fillAppointmentId: string; collectedMinor: number },
): RecoveryEvent[] {
  const { appointment: original, openSlot } = markNoShow(input.appointment);
  const flags = { [WAITLIST_AUTOFILL_FLAG]: true };
  const offered = offerReleasedSlot(openSlot, input.waitlist, flags, input.now);
  if (!offered.offer) return [];
  const accepted = acceptWaitlistOffer({ original, offer: offered.offer, now: input.now });
  if (!accepted.ok) return [];
  const txn = original.id;
  return [
    snap(txn, 1, { potentialMinor: input.slotValueMinor, bookedMinor: 0, collectedMinor: 0 }),
    snap(txn, 2, { potentialMinor: input.slotValueMinor, bookedMinor: input.slotValueMinor, collectedMinor: 0 }),
    snap(txn, 3, { potentialMinor: input.slotValueMinor, bookedMinor: input.slotValueMinor, collectedMinor: input.collectedMinor }),
  ];

  function snap(
    transactionId: string,
    eventVersion: number,
    money: Pick<RecoveryEvent, "potentialMinor" | "bookedMinor" | "collectedMinor">,
  ): RecoveryEvent {
    return {
      id: `${transactionId}:wl:v${eventVersion}`,
      transactionId,
      eventVersion,
      kind: "missed_visit",
      eligible: true,
      consent: true,
      potentialMinor: money.potentialMinor,
      bookedMinor: money.bookedMinor,
      collectedMinor: money.collectedMinor,
      cancelledMinor: 0,
      refundedMinor: 0,
      currency: input.currency,
    };
  }
}

export function runWaitlistRecoveryScenario(
  input: WaitlistRecoveryInput & { fillAppointmentId: string; collectedMinor: number },
): WaitlistRecoveryResult {
  const events = waitlistRecoverySnapshots(input);
  const folded = foldSnapshots(events);
  const latest = folded.byTransaction.get(input.appointment.id);
  const netCollectedMinor = latest ? netRecovered(latest) : 0;
  return { offerAccepted: events.length > 0, events, netCollectedMinor };
}
