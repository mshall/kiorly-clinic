import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { runWaitlistRecoveryScenario } from "./waitlist-recovery.core";

const startsAt = new Date("2026-12-13T10:00:00Z");

describe("waitlist recovery (missed apt → offer → accept → visit revenue once)", () => {
  it("folds snapshots so net collected equals one visit fee", () => {
    const r = runWaitlistRecoveryScenario({
      tenantId: "t-syn",
      currency: "EGP",
      slotValueMinor: 50000,
      now: new Date("2026-12-13T10:06:00Z"),
      fillAppointmentId: "apt-fill",
      collectedMinor: 50000,
      appointment: {
        id: "apt-ns",
        clinicianId: "doc-1",
        startsAt,
        status: "CONFIRMED",
        patientId: "pt-ns",
      },
      waitlist: [{ id: "w1", patientId: "pt-wl", joinedAt: new Date("2026-12-12T08:00:00Z"), preferredFrom: null, preferredTo: null }],
    });
    assert.equal(r.offerAccepted, true);
    assert.equal(r.netCollectedMinor, 50000);
    assert.equal(r.events.length, 3);
  });
});
