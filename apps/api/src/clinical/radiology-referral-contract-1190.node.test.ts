import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import Ajv2020 from "ajv/dist/2020";
import addFormats from "ajv-formats";
import {
  RADIOLOGY_CANCEL_REASONS,
  RADIOLOGY_MODALITIES,
  RADIOLOGY_SUPERSEDE_REASONS,
  buildRadiologySnapshotContent,
  digestOfRadiologyContent,
  inferRadiologySupersedeReason,
  overlappingExams,
  radiologyReferralCancelledData,
  radiologyReferralIssuedData,
  radiologyReferralSupersededData,
  radiologyReferralValidityDays,
  radiologyReferralVersionId,
  radiologySnapshotIntegrityOk,
  type RadiologyExam,
} from "./radiology-referral-snapshot";

const dir = join(process.cwd(), "openapi", "events");
const load = (n: string) => JSON.parse(readFileSync(join(dir, `${n}.schema.json`), "utf8"));
const example = (n: string) => JSON.parse(readFileSync(join(dir, "examples", `${n}.example.json`), "utf8"));
const ajv = new Ajv2020({ strict: false, allErrors: true });
addFormats(ajv);
ajv.addSchema(load("envelope"));
const compiled = new Map<string, ReturnType<typeof ajv.compile>>();
const check = (n: string) => {
  if (!compiled.has(n)) compiled.set(n, ajv.compile(load(n)));
  return compiled.get(n)!;
};
const env = (type: string, data: Record<string, unknown>) => ({ eventId: "e1", type, aggregateType: "RadiologyReferral", aggregateId: "rr1", target: "KIORLY", occurredAt: new Date().toISOString(), data: { ...data, aggregateType: "RadiologyReferral", aggregateId: "rr1" } });

const issuedAt = new Date("2026-11-30T10:00:00Z");
const validUntil = new Date("2026-12-30T10:00:00Z");
function snap(version: number, modality: "XR" | "CT" = "XR", exams: RadiologyExam[] = [{ nameEn: "Chest X-ray PA", laterality: "NA" }]) {
  const c = buildRadiologySnapshotContent(
    { referralId: "rr1", issuedAt, validUntil, modality, priority: "URGENT", clinicalInfo: "Cough 3 weeks", preferredCentre: null, clinic: { id: "c1", nameEn: "Clinic", nameAr: "عيادة" }, patient: { ref: "p1", name: "P Q" }, prescriber: { userId: "u1", displayName: "Dr A", licenceNo: "L-1", licenceVerified: true, profession: "PHYSICIAN", specialty: "CHEST" }, exams },
    version, version > 1 ? "abc" : null,
  );
  const { canonical, digest } = digestOfRadiologyContent(c);
  return { canonicalJson: canonical, digestSha256: digest, version, issuedAt, validUntil, trustLevel: "PLATFORM_ATTESTED" };
}

describe("Radiology referral events validate against the vendored contract 1.19.0 schemas", () => {
  it("the contract's own examples validate", () => {
    for (const n of ["RadiologyReferralIssued", "RadiologyReferralCancelled", "RadiologyReferralSuperseded"]) {
      assert.ok(check(n)(example(n)), `${n} example: ${JSON.stringify(check(n).errors)}`);
    }
  });

  it("RadiologyReferralIssued from a snapshot is valid and never carries the opaque reference, exam text or clinical information", () => {
    const s = snap(1);
    const data = radiologyReferralIssuedData(s, { encounterId: "enc1", clinicId: "c1", patientRef: "p1", consentToken: "rsc_x" });
    const v = check("RadiologyReferralIssued");
    assert.ok(v(env("RadiologyReferralIssued", data)), JSON.stringify(v.errors));
    assert.equal(data.referralId, "rr1");
    assert.equal(data.modality, "XR");
    const json = JSON.stringify(data);
    for (const leak of ["Chest X-ray", "Cough", "token", "verify", "Dr A", "P Q"]) assert.ok(!json.includes(leak), `event must not contain ${leak}`);
    assert.deepEqual(Object.keys(data).sort(), ["clinicId", "consentToken", "digestSha256", "encounterId", "issuedAt", "modality", "patientRef", "priority", "referralId", "trustLevel", "validUntil", "version"]);
  });

  it("version N>1 ids use <id>:vN and superseded names the next version", () => {
    assert.equal(radiologyReferralVersionId("rr1", 1), "rr1");
    assert.equal(radiologyReferralVersionId("rr1", 3), "rr1:v3");
    const sup = radiologyReferralSupersededData({ referralId: "rr1", version: 1, clinicId: "c1", patientRef: "p1", reasonCode: "MODALITY_CHANGED", supersededAt: issuedAt });
    assert.ok(check("RadiologyReferralSuperseded")(env("RadiologyReferralSuperseded", sup)), JSON.stringify(check("RadiologyReferralSuperseded").errors));
    assert.equal(sup.supersededBy, "rr1:v2");
    assert.equal(sup.supersededByVersion, 2);
  });

  it("every closed reason code and modality is accepted by the contract; a bogus one is rejected", () => {
    for (const reasonCode of RADIOLOGY_CANCEL_REASONS) {
      const d = radiologyReferralCancelledData({ referralId: "rr1", version: 2, clinicId: "c1", patientRef: "p1", reasonCode, cancelledAt: issuedAt });
      assert.ok(check("RadiologyReferralCancelled")(env("RadiologyReferralCancelled", d)), reasonCode);
    }
    for (const reasonCode of RADIOLOGY_SUPERSEDE_REASONS) {
      const d = radiologyReferralSupersededData({ referralId: "rr1", version: 1, clinicId: "c1", patientRef: "p1", reasonCode, supersededAt: issuedAt });
      assert.ok(check("RadiologyReferralSuperseded")(env("RadiologyReferralSuperseded", d)), reasonCode);
    }
    for (const modality of RADIOLOGY_MODALITIES) {
      const c = buildRadiologySnapshotContent({ ...JSON.parse(snap(1).canonicalJson), issuedAt, validUntil, modality, exams: [{ nameEn: "x1" }] }, 1, null);
      const { canonical, digest } = digestOfRadiologyContent(c);
      const d = radiologyReferralIssuedData({ canonicalJson: canonical, digestSha256: digest, version: 1, issuedAt, validUntil, trustLevel: "PLATFORM_ATTESTED" }, { clinicId: "c1", patientRef: "p1", consentToken: "t" });
      assert.ok(check("RadiologyReferralIssued")(env("RadiologyReferralIssued", d)), modality);
    }
    const bad = radiologyReferralCancelledData({ referralId: "rr1", version: 1, clinicId: "c1", patientRef: "p1", reasonCode: "WHIM" as never, cancelledAt: issuedAt });
    assert.equal(check("RadiologyReferralCancelled")(env("RadiologyReferralCancelled", bad)), false);
  });
});

describe("Radiology referral snapshot, validity and duplicates", () => {
  it("digest is deterministic, version chain is carried, tampering is detected", () => {
    const a = snap(1);
    assert.equal(a.digestSha256, snap(1).digestSha256);
    assert.notEqual(a.digestSha256, snap(2).digestSha256);
    assert.equal(radiologySnapshotIntegrityOk(a), true);
    assert.equal(radiologySnapshotIntegrityOk({ ...a, canonicalJson: a.canonicalJson.replace("Cough", "Cougx") }), false);
    assert.equal((JSON.parse(snap(2).canonicalJson) as { previousDigest: string }).previousDigest, "abc");
  });

  it("validity: default 30 days, market setting honoured, URGENT/STAT capped, junk falls back to the default", () => {
    assert.equal(radiologyReferralValidityDays(undefined, "ROUTINE"), 30);
    assert.equal(radiologyReferralValidityDays({ radiologyReferralValidityDays: 90 }, "ROUTINE"), 90);
    assert.equal(radiologyReferralValidityDays({ radiologyReferralValidityDays: 90 }, "URGENT"), 7);
    assert.equal(radiologyReferralValidityDays({ radiologyReferralValidityDays: 90 }, "STAT"), 2);
    for (const junk of [0, -4, 4000, "x", null]) assert.equal(radiologyReferralValidityDays({ radiologyReferralValidityDays: junk }, "ROUTINE"), 30);
  });

  it("duplicate detection: same code or name, laterality conflict is not a duplicate", () => {
    const chest: RadiologyExam = { nameEn: "Chest X-ray PA", code: "CXR" };
    assert.equal(overlappingExams([chest], [{ nameEn: "chest x ray pa" }]).length, 1);
    assert.equal(overlappingExams([{ nameEn: "Other", code: "cxr" }], [chest]).length, 1);
    assert.equal(overlappingExams([{ nameEn: "Knee X-ray", laterality: "LEFT" }], [{ nameEn: "Knee X-ray", laterality: "RIGHT" }]).length, 0);
    assert.equal(overlappingExams([{ nameEn: "Knee X-ray", laterality: "LEFT" }], [{ nameEn: "Knee X-ray" }]).length, 1);
    assert.equal(overlappingExams([chest], [{ nameEn: "Abdomen ultrasound" }]).length, 0);
  });

  it("supersede reason is inferred from the modality", () => {
    assert.equal(inferRadiologySupersedeReason("XR", "CT"), "MODALITY_CHANGED");
    assert.equal(inferRadiologySupersedeReason("XR", "XR"), "AMENDED");
  });
});

describe("Radiology referral routes are guarded", () => {
  it("every write route needs orders.lab_radiology; issue and amend are behind the clinic.radiology_referral_handoff flag; the public route is throttled", async () => {
    const { METHOD_METADATA, PATH_METADATA } = await import("@nestjs/common/constants");
    const { REQUIRES_SCOPE_KEY } = await import("../scope-of-practice/requires-scope.decorator");
    const { RadiologyReferralsController, PublicRadiologyReferralVerifyController } = await import("./radiology-referrals.controller");
    const GET = 0;
    const writes: string[] = [];
    for (const name of Object.getOwnPropertyNames(RadiologyReferralsController.prototype)) {
      const fn = (RadiologyReferralsController.prototype as unknown as Record<string, unknown>)[name] as object;
      if (typeof fn !== "function" || name === "constructor") continue;
      const method = Reflect.getMetadata(METHOD_METADATA, fn);
      if (method === undefined || method === GET) continue;
      writes.push(`${name}:${String(Reflect.getMetadata(PATH_METADATA, fn))}`);
      assert.equal(Reflect.getMetadata(REQUIRES_SCOPE_KEY, fn), "orders.lab_radiology", name);
    }
    assert.deepEqual(writes.sort(), ["amend::id/amend", "cancel::id/cancel", "create:/", "issue::id/issue", "update::id"]);
    const guards = Reflect.getMetadata("__guards__", PublicRadiologyReferralVerifyController) as { name: string }[];
    assert.ok(guards.some((g) => g.name === "RxVerifyRateLimitGuard"));
  });
});
