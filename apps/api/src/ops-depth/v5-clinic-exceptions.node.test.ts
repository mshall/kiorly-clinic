import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  WAITLIST_AUTOFILL_FLAG,
  acceptWaitlistOffer,
  closeShiftWithPartialPayment,
  eligibleWaitlist,
  flagsOff,
  markNoShow,
  offerReleasedSlot,
  type SyntheticAppointment,
  type WaitlistEntry,
} from "./v5-clinic-exceptions.core";

const startsAt = new Date("2026-12-13T10:00:00Z");
const booked: SyntheticAppointment = {
  id: "a1",
  clinicianId: "doc-1",
  startsAt,
  status: "CONFIRMED",
  patientId: "pt-booked",
};

const waitlist: WaitlistEntry[] = [
  { id: "w-late", patientId: "pt-late", joinedAt: new Date("2026-12-12T12:00:00Z"), preferredFrom: new Date("2026-12-13T11:00:00Z"), preferredTo: null },
  { id: "w-first", patientId: "pt-first", joinedAt: new Date("2026-12-12T08:00:00Z"), preferredFrom: null, preferredTo: null },
  { id: "w-second", patientId: "pt-second", joinedAt: new Date("2026-12-12T09:00:00Z"), preferredFrom: null, preferredTo: null },
];

describe("V5 P1 clinic exceptions (flags OFF, synthetic)", () => {
  it("no-show releases the slot; waitlist autofill stays OFF so no offer is created", () => {
    const { appointment, openSlot } = markNoShow(booked);
    assert.equal(appointment.status, "NO_SHOW");
    assert.equal(openSlot.releasedByAppointmentId, "a1");
    const flags = flagsOff();
    assert.equal(flags[WAITLIST_AUTOFILL_FLAG], false);
    const offered = offerReleasedSlot(openSlot, waitlist, flags, new Date("2026-12-13T10:05:00Z"));
    assert.equal(offered.reason, "FLAG_OFF");
    assert.equal(offered.offer, null);
    assert.equal(offered.waitlistKept, true);
    assert.deepEqual(
      eligibleWaitlist(waitlist, startsAt).map((e) => e.id),
      ["w-first", "w-second"],
    );
  });

  it("failed accept leaves the original no-show reservation unchanged", () => {
    const { appointment, openSlot } = markNoShow(booked);
    const offer = {
      id: "offer:a1:w-first",
      slot: openSlot,
      waitlistEntryId: "w-first",
      expiresAt: new Date("2026-12-13T10:20:00Z"),
    };
    const expired = acceptWaitlistOffer({ original: appointment, offer, now: new Date("2026-12-13T10:21:00Z") });
    assert.equal(expired.ok, false);
    if (!expired.ok) assert.equal(expired.originalStatus, "NO_SHOW");
    const first = acceptWaitlistOffer({ original: appointment, offer, now: new Date("2026-12-13T10:06:00Z") });
    assert.equal(first.ok, true);
    const second = acceptWaitlistOffer({
      original: appointment,
      offer: { ...offer, id: "offer:a1:w-second", waitlistEntryId: "w-second" },
      now: new Date("2026-12-13T10:06:00Z"),
      alreadyAcceptedOfferId: "offer:a1:w-first",
    });
    assert.equal(second.ok, false);
    if (!second.ok) {
      assert.equal(second.code, "SLOT_TAKEN");
      assert.equal(second.originalStatus, "NO_SHOW");
    }
  });

  it("partial payment leaves outstanding; recovered no-show counts only after attendance; shift close fingerprints", () => {
    const at = new Date("2026-12-13T18:00:00Z");
    const unpaidNoShow = closeShiftWithPartialPayment({
      day: "2026-12-13",
      currency: "EGP",
      chargeMinor: 50000,
      paidMinor: 20000,
      visitId: "v-ns",
      appointmentId: "a1",
      attended: false,
      recovered: true,
      by: "owner-1",
      at,
    });
    assert.equal(unpaidNoShow.outstandingMinor, 30000);
    assert.equal(unpaidNoShow.close.recovered.attendedCount, 0);
    assert.equal(unpaidNoShow.close.scheduled.valueMinor, 50000);
    assert.notEqual(unpaidNoShow.close.scheduled.valueMinor, unpaidNoShow.close.collectedNet.minor);
    assert.equal(unpaidNoShow.record.version, 1);

    const recoveredAttendance = closeShiftWithPartialPayment({
      day: "2026-12-13",
      currency: "EGP",
      chargeMinor: 50000,
      paidMinor: 50000,
      visitId: "v-fill",
      appointmentId: "a2",
      attended: true,
      recovered: true,
      by: "owner-1",
      at,
    });
    assert.equal(recoveredAttendance.outstandingMinor, 0);
    assert.equal(recoveredAttendance.close.recovered.attendedCount, 1);
    assert.equal(recoveredAttendance.close.recovered.attendedValueMinor, 50000);
  });
});
