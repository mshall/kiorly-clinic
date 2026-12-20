import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import Ajv2020 from "ajv/dist/2020";
import addFormats from "ajv-formats";
import { buildSnapshotContent, digestOfContent, prescriptionIssuedData, rxValidityDays, sharedPrescriberAndValidity, sharedRxItems } from "./rx-snapshot";
import type { PrintedRxItem } from "./rx-print";

const dir = join(process.cwd(), "openapi", "events");
const load = (n: string) => JSON.parse(readFileSync(join(dir, `${n}.schema.json`), "utf8"));
const ajv = new Ajv2020({ strict: false, allErrors: true });
addFormats(ajv);
ajv.addSchema(load("envelope"));
const issued = ajv.compile(load("PrescriptionIssued"));
const shared = ajv.compile(load("PRESCRIPTION_SHARED"));

const item = (o: Partial<PrintedRxItem> = {}): PrintedRxItem => ({
  brand: "Augmentin 1g", ingredients: ["Amoxicillin", "Clavulanic acid"], strength: "1 g", dosage: "1 tab", frequency: "BID", duration: "7 days", instructions: null, instructionsAr: null,
  form: "Tablet", route: "PO", quantity: null, quantityUnit: null, refills: null, quantitySource: "UNSPECIFIED", ...o,
});
function snap(items: PrintedRxItem[], validityDays: number | null) {
  const c = buildSnapshotContent(
    { encounterId: "enc1", clinicNameEn: "Clinic", clinicNameAr: "عيادة", doctorName: "Dr A", patientName: "P Q", issuedAt: new Date("2026-11-29T10:00:00Z"), items, clinicId: "cl1",
      prescriber: { userId: "u1", licenceNo: "L-1", licenceVerified: true, profession: "PHYSICIAN", specialty: "CARDIOLOGY" }, validityDays },
    2, "abc",
  );
  const { canonical } = digestOfContent(c);
  return { canonicalJson: canonical, version: 2, issuedAt: new Date("2026-11-29T10:00:00Z") };
}
const env = (type: string, agg: string, data: Record<string, unknown>) => ({ eventId: "e1", type, aggregateType: agg, aggregateId: "enc1", target: "KIORLY", occurredAt: new Date().toISOString(), data: { ...data, aggregateType: agg, aggregateId: "enc1" } });
const extra = { prescriptionId: "enc1:v2", encounterId: "enc1", clinicId: "cl1", patientRef: "pat1", prescriberId: "u1", consentToken: "rsc_x" };

describe("ERX P0-5 Clinic events validate against kiorly-contracts v1.15.0 (vendored)", () => {
  it("PrescriptionIssued: doctor quantity is PRESCRIBER with refills; no quantity is the labelled placeholder, never a guess; no validity invented", () => {
    const d = prescriptionIssuedData(snap([item({ quantity: 21, quantityUnit: "tablet", refills: 2, quantitySource: "PRESCRIBER" }), item({ brand: "Panadol" })], null), extra);
    assert.ok(issued(env("PrescriptionIssued", "Prescription", d)), JSON.stringify(issued.errors));
    const items = d.items as { quantity: number; quantitySource: string; refills?: number; durationDays?: number }[];
    assert.deepEqual([items[0]!.quantity, items[0]!.quantitySource, items[0]!.refills, items[0]!.durationDays], [21, "PRESCRIBER", 2, 7]);
    assert.deepEqual([items[1]!.quantity, items[1]!.quantitySource, items[1]!.refills], [1, "UNSPECIFIED", undefined]);
    assert.equal(d.validUntil, undefined);
    assert.equal(d.validityDays, undefined);
  });
  it("PrescriptionIssued: a free-text drug (no catalogue ingredient) is never guessed: activeIngredient is empty, the text is drugName, and it still validates", () => {
    const d = prescriptionIssuedData(snap([item({ brand: "Dr's own mix 5%", ingredients: [] }), item({ brand: "Panadol", ingredients: ["  "] }), item()], null), extra);
    assert.ok(issued(env("PrescriptionIssued", "Prescription", d)), JSON.stringify(issued.errors));
    const items = d.items as { activeIngredient: string; drugName: string }[];
    assert.deepEqual([items[0]!.activeIngredient, items[0]!.drugName], ["", "Dr's own mix 5%"]);
    assert.equal(items[1]!.activeIngredient, "");
    assert.equal(items[2]!.activeIngredient, "Amoxicillin", "a catalogue line is unchanged");
  });
  it("PrescriptionIssued carries prescriber identity and pack validity from the snapshot", () => {
    const d = prescriptionIssuedData(snap([item()], 30), extra) as { validUntil: string; validityDays: number; prescriber: Record<string, unknown> };
    assert.ok(issued(env("PrescriptionIssued", "Prescription", d)), JSON.stringify(issued.errors));
    assert.equal(d.validityDays, 30);
    assert.equal(d.validUntil, "2026-12-29T10:00:00.000Z");
    assert.deepEqual({ ...d.prescriber, facility: undefined }, { id: "u1", name: "Dr A", licenceNo: "L-1", licenceVerified: true, profession: "PHYSICIAN", specialty: "CARDIOLOGY", facility: undefined });
    assert.deepEqual(d.prescriber.facility, { id: "cl1", name: "Clinic", nameAr: "عيادة" });
  });
  it("PRESCRIPTION_SHARED items omit quantity when none was given and validate", () => {
    const s = snap([item({ quantity: 10, quantityUnit: "tablet", quantitySource: "PRESCRIBER" }), item()], 14);
    const data = { patientId: "p1", scope: "PRESCRIPTIONS", encounterId: "enc1", clinicId: "cl1", signedAt: "2026-11-29T10:00:00.000Z", ...sharedPrescriberAndValidity(s.canonicalJson, "cl1"), items: sharedRxItems(s.canonicalJson), pdf: { url: "https://x.test/p.pdf", expiresAt: "2026-12-10T00:00:00.000Z" } };
    assert.ok(shared(env("PRESCRIPTION_SHARED", "Encounter", data)), JSON.stringify(shared.errors));
    const items = data.items as Record<string, unknown>[];
    assert.equal(items[0]!.quantity, 10);
    assert.equal("quantity" in items[1]!, false);
    assert.equal(items[1]!.quantitySource, "UNSPECIFIED");
  });
  it("old /1 snapshots (no prescriber identity, no new item fields) still produce a valid event", () => {
    const old = JSON.stringify({ schema: "kiorly.rx.snapshot/1", clinic: { nameEn: "C", nameAr: null }, encounterId: "enc1", issuedAt: "2026-11-01T00:00:00.000Z", items: [{ brand: "X", ingredients: [], strength: null, dosage: null, frequency: null, duration: null, instructions: null, instructionsAr: null }], patient: { name: "A B" }, prescriber: { displayName: "Dr Old" }, previousDigest: null, version: 1 });
    const d = prescriptionIssuedData({ canonicalJson: old, version: 1, issuedAt: new Date("2026-11-01T00:00:00Z") }, { ...extra, prescriptionId: "enc1" });
    assert.ok(issued(env("PrescriptionIssued", "Prescription", d)), JSON.stringify(issued.errors));
    assert.equal((d.prescriber as { licenceVerified: boolean }).licenceVerified, false);
  });
  it("validity comes only from the market pack", () => {
    assert.equal(rxValidityDays(undefined), null);
    assert.equal(rxValidityDays({ rxVerification: { tokenTtlDays: 14 } }), null, "the QR token TTL is not the Rx validity");
    assert.equal(rxValidityDays({ rxValidityDays: 30 }), 30);
    assert.equal(rxValidityDays({ rxValidityDays: 0 }), null);
  });
});
