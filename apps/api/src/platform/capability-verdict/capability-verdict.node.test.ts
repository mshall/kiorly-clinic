/* G01 lane L18 (S32 prohibitions): the four verdicts of a capability are separate records. A green engineering result never implies controlled-pilot eligibility
   or a proven commercial launch, and a count of 100 or 300 customers is never presented as achieved without its own evidence. Synthetic values only.
   Scope: a pure library with its contract; no report, scorecard or CLI calls it yet (stated in the ledger proposal, not hidden). */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { auditCountClaim, auditVerdictClaims, deriveVerdicts, VERDICT_ORDER, type Evidence, type VerdictEvidence } from "./capability-verdict";

const rec = (over: Partial<Evidence> = {}): Evidence => ({ recordedBy: "synthetic-reviewer", recordedAtUtc: "2027-01-10T00:00:00Z", evidenceRef: "SYNTH-EVIDENCE-1", ...over });
const all: VerdictEvidence = { ENGINEERING_READY: rec(), AWS_TEST_VERIFIED: rec(), CONTROLLED_PILOT_ELIGIBLE: rec(), COMMERCIAL_LAUNCH_PROVEN: rec() };

describe("four verdicts, each from its own evidence", () => {
  it("order is engineering, TEST, pilot, commercial", () => assert.deepEqual([...VERDICT_ORDER], ["ENGINEERING_READY", "AWS_TEST_VERIFIED", "CONTROLLED_PILOT_ELIGIBLE", "COMMERCIAL_LAUNCH_PROVEN"]));
  it("nothing recorded means every verdict is false", () => assert.deepEqual(deriveVerdicts({}), { ENGINEERING_READY: false, AWS_TEST_VERIFIED: false, CONTROLLED_PILOT_ELIGIBLE: false, COMMERCIAL_LAUNCH_PROVEN: false }));
  it("a green engineering result alone never implies pilot eligibility or a proven launch", () => {
    const v = deriveVerdicts({ ENGINEERING_READY: rec() });
    assert.equal(v.ENGINEERING_READY, true);
    assert.equal(v.AWS_TEST_VERIFIED, false);
    assert.equal(v.CONTROLLED_PILOT_ELIGIBLE, false);
    assert.equal(v.COMMERCIAL_LAUNCH_PROVEN, false);
  });
  it("engineering plus TEST evidence still does not make a pilot or a launch", () => {
    const v = deriveVerdicts({ ENGINEERING_READY: rec(), AWS_TEST_VERIFIED: rec() });
    assert.deepEqual([v.CONTROLLED_PILOT_ELIGIBLE, v.COMMERCIAL_LAUNCH_PROVEN], [false, false]);
  });
  it("a higher verdict recorded without the lower ones is not true (no skipping a level)", () => {
    const v = deriveVerdicts({ COMMERCIAL_LAUNCH_PROVEN: rec(), CONTROLLED_PILOT_ELIGIBLE: rec() });
    assert.deepEqual(Object.values(v), [false, false, false, false]);
    assert.equal(deriveVerdicts({ ENGINEERING_READY: rec(), CONTROLLED_PILOT_ELIGIBLE: rec() }).CONTROLLED_PILOT_ELIGIBLE, false);
  });
  it("every level recorded with complete evidence makes all four true", () => assert.deepEqual(Object.values(deriveVerdicts(all)), [true, true, true, true]));
  for (const [label, bad] of [["no recorder", rec({ recordedBy: " " })], ["no evidence reference", rec({ evidenceRef: "" })], ["not an ISO instant", rec({ recordedAtUtc: "Jan 5" })], ["no zone", rec({ recordedAtUtc: "2027-01-10T00:00:00" })]] as const) {
    it(`an incomplete record (${label}) never makes its verdict or any later one true`, () => {
      const v = deriveVerdicts({ ...all, AWS_TEST_VERIFIED: bad });
      assert.deepEqual([v.ENGINEERING_READY, v.AWS_TEST_VERIFIED, v.CONTROLLED_PILOT_ELIGIBLE, v.COMMERCIAL_LAUNCH_PROVEN], [true, false, false, false]);
    });
  }
  it("a record dated after the as-of instant is not yet evidence", () => {
    const v = deriveVerdicts({ ENGINEERING_READY: rec({ recordedAtUtc: "2027-06-01T00:00:00Z" }) }, new Date("2027-01-15T00:00:00Z"));
    assert.equal(v.ENGINEERING_READY, false);
  });
});

describe("claims are audited against the derived verdicts", () => {
  it("claiming a verdict the evidence does not support is a violation naming the verdict", () => {
    const out = auditVerdictClaims(["CONTROLLED_PILOT_ELIGIBLE"], { ENGINEERING_READY: rec() });
    assert.equal(out.length, 1);
    assert.match(out[0], /CONTROLLED_PILOT_ELIGIBLE/);
  });
  it("claiming 'green' as a pilot or launch claim is a violation; claiming only what is evidenced is honest", () => {
    assert.equal(auditVerdictClaims(["COMMERCIAL_LAUNCH_PROVEN"], { ENGINEERING_READY: rec(), AWS_TEST_VERIFIED: rec(), CONTROLLED_PILOT_ELIGIBLE: rec() }).length, 1);
    assert.deepEqual(auditVerdictClaims(["ENGINEERING_READY", "AWS_TEST_VERIFIED"], { ENGINEERING_READY: rec(), AWS_TEST_VERIFIED: rec() }), []);
  });
  it("an unknown verdict name is a violation", () => assert.equal(auditVerdictClaims(["ALL_GREEN"], all).length, 1));
});

describe("100 and 300 counts are targets until evidenced", () => {
  it("a count claim at or above its target needs a measured count with evidence", () => {
    assert.equal(auditCountClaim({ target: 100, claimedAchieved: true }).length, 1);
    assert.equal(auditCountClaim({ target: 100, claimedAchieved: true, measured: 99, evidence: rec() }).length, 1, "99 is below the 100 target");
    assert.equal(auditCountClaim({ target: 300, claimedAchieved: true, measured: 300 }).length, 1, "no evidence record");
    assert.deepEqual(auditCountClaim({ target: 100, claimedAchieved: true, measured: 104, evidence: rec() }), []);
  });
  it("not claiming achievement is always honest, and a non-integer or negative count is refused", () => {
    assert.deepEqual(auditCountClaim({ target: 100, claimedAchieved: false }), []);
    assert.equal(auditCountClaim({ target: 100, claimedAchieved: true, measured: -1, evidence: rec() }).length, 1);
    assert.equal(auditCountClaim({ target: 100, claimedAchieved: true, measured: 100.5, evidence: rec() }).length, 1);
    assert.equal(auditCountClaim({ target: 0, claimedAchieved: false }).length, 1, "a target must be a positive integer");
  });
});
