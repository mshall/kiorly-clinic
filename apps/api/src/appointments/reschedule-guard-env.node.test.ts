import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isAppointmentRescheduleGuardEnabled } from "./reschedule-guard-env";

describe("isAppointmentRescheduleGuardEnabled", () => {
  it("is ON when the env var is unset (founder default)", () => {
    assert.equal(isAppointmentRescheduleGuardEnabled({}), true);
  });

  it("stays ON for empty / whitespace / any value other than off", () => {
    assert.equal(isAppointmentRescheduleGuardEnabled({ APPOINTMENT_RESCHEDULE_GUARD: "" }), true);
    assert.equal(isAppointmentRescheduleGuardEnabled({ APPOINTMENT_RESCHEDULE_GUARD: "  " }), true);
    assert.equal(isAppointmentRescheduleGuardEnabled({ APPOINTMENT_RESCHEDULE_GUARD: "on" }), true);
    assert.equal(isAppointmentRescheduleGuardEnabled({ APPOINTMENT_RESCHEDULE_GUARD: "1" }), true);
  });

  it("is OFF only when set to off (case-insensitive, trimmed)", () => {
    assert.equal(isAppointmentRescheduleGuardEnabled({ APPOINTMENT_RESCHEDULE_GUARD: "off" }), false);
    assert.equal(isAppointmentRescheduleGuardEnabled({ APPOINTMENT_RESCHEDULE_GUARD: "OFF" }), false);
    assert.equal(isAppointmentRescheduleGuardEnabled({ APPOINTMENT_RESCHEDULE_GUARD: " Off " }), false);
  });
});
