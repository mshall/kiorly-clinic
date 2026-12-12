import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { telemedicineOrderBody } from "./kiorly-lab-order-sync";

const base = { priority: "ROUTINE" as const, collectionType: "EITHER" as const, clinicalInfo: null as string | null, prescriber: { userId: "u1", displayName: "Dr Synthetic", licenceNo: "L-1", licenceVerified: true, profession: "PHYSICIAN", specialty: "Internal medicine" } };
const t = (o: Record<string, unknown>) => ({ nameEn: "Glucose", unmapped: false, ...o }) as never;

describe("telemedicine lab order body for Kiorly", () => {
  it("uses the Clinic order id and the lab test code, keeps the verification the Clinic performed, uses the clinician id Kiorly knows", () => {
    const b = telemedicineOrderBody("ord_1", { ...base, tests: [t({ code: "GLU", labTestCode: "GLU-F", loincNum: "2345-7", fasting: true })] } as never, "cln_9") as any;
    assert.equal(b.labOrderId, "ord_1");
    assert.deepEqual(b.tests, [{ code: "GLU-F", nameEn: "Glucose", loincNum: "2345-7", fasting: true }]);
    assert.deepEqual([b.prescriber.id, b.prescriber.licenceNo, b.prescriber.licenceVerified, b.prescriber.profession], ["cln_9", "L-1", true, "PHYSICIAN"]);
  });
  it("never upgrades verification and never invents a licence", () => {
    const b = telemedicineOrderBody("ord_1", { ...base, prescriber: { ...base.prescriber, licenceVerified: false, licenceNo: null }, tests: [t({ code: "GLU" })] } as never, "cln_9") as any;
    assert.equal(b.prescriber.licenceVerified, false); assert.equal("licenceNo" in b.prescriber, false);
  });
  it("a test without a catalogue code cannot be booked at a lab: nothing is sent (the event path still carries it)", () => {
    assert.equal(telemedicineOrderBody("ord_1", { ...base, tests: [t({ code: "GLU" }), t({ nameEn: "Free text test", unmapped: true })] } as never, "cln_9"), null);
    assert.equal(telemedicineOrderBody("ord_1", { ...base, tests: [] } as never, "cln_9"), null);
  });
  it("clinical information is passed on only when present", () => {
    assert.equal("clinicalInfo" in (telemedicineOrderBody("o", { ...base, tests: [t({ code: "GLU" })] } as never, "c") as object), false);
    assert.equal((telemedicineOrderBody("o", { ...base, clinicalInfo: "Fasting 8h", tests: [t({ code: "GLU" })] } as never, "c") as any).clinicalInfo, "Fasting 8h");
  });
});
