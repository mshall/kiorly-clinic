import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { applyDeviceSync, familyUpdate, reassignVisit, type SyntheticHomeVisit } from "./v5-reassignment.core";

const start = new Date("2026-12-13T08:00:00Z");
const end = new Date("2026-12-13T09:00:00Z");

function visit(over: Partial<SyntheticHomeVisit> = {}): SyntheticHomeVisit {
  return {
    id: "hv1",
    state: "CONFIRMED",
    clinicianId: "nurse-a",
    assignedById: "disp-1",
    assignmentVersion: 1,
    plannedStartsAt: start,
    plannedEndsAt: end,
    patientRef: "pt-secret",
    ...over,
  };
}

describe("V5 P1 nursing reassignment (flags OFF, synthetic)", () => {
  it("dispatcher reassigns a late confirmed visit; started visits and busy nurses are refused", () => {
    const moved = reassignVisit(visit(), "nurse-b", "disp-1", []);
    assert.equal(moved.ok, true);
    if (moved.ok) {
      assert.equal(moved.visit.clinicianId, "nurse-b");
      assert.equal(moved.visit.assignedById, "disp-1");
      assert.equal(moved.visit.assignmentVersion, 2);
    }
    const started = reassignVisit(visit({ state: "ON_MY_WAY" }), "nurse-b", "disp-1", []);
    assert.equal(started.ok, false);
    if (!started.ok) assert.equal(started.code, "HOME_VISIT_NOT_REASSIGNABLE");
    const busy = reassignVisit(visit(), "nurse-b", "disp-1", [
      { clinicianId: "nurse-b", startsAt: new Date("2026-12-13T08:30:00Z"), endsAt: new Date("2026-12-13T09:30:00Z") },
    ]);
    assert.equal(busy.ok, false);
    if (!busy.ok) assert.equal(busy.code, "CLINICIAN_BUSY");
  });

  it("stale offline sync cannot overwrite a newer assignment; family sees only authorized fields", () => {
    const after = reassignVisit(visit(), "nurse-b", "disp-1", []);
    assert.ok(after.ok);
    if (!after.ok) return;
    const stale = applyDeviceSync(after.visit, { kind: "ON_MY_WAY", clinicianId: "nurse-a", knownAssignmentVersion: 1 });
    assert.equal(stale.applied, false);
    assert.equal(stale.code, "STALE_ASSIGNMENT");
    assert.equal(stale.visit.clinicianId, "nurse-b");
    assert.equal(stale.visit.state, "CONFIRMED");
    const live = applyDeviceSync(after.visit, { kind: "ON_MY_WAY", clinicianId: "nurse-b", knownAssignmentVersion: 2 });
    assert.equal(live.applied, true);
    assert.equal(live.visit.state, "ON_MY_WAY");
    assert.deepEqual(familyUpdate(after.visit, false), { withheld: true });
    assert.deepEqual(familyUpdate(after.visit, true), { status: "CONFIRMED", nurseFirstName: "Nour" });
    assert.equal(JSON.stringify(familyUpdate(after.visit, true)).includes("pt-secret"), false);
  });
});
