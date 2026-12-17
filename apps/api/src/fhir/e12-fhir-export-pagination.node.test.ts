import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { UserRole } from "@prisma/client";
import type { AuditService } from "../audit/audit.service";
import type { JwtUser } from "../auth/jwt-user";
import type { PrismaService } from "../prisma/prisma.service";
import { FHIR_ENCOUNTER_ID_CHUNK_SIZE, FHIR_ENCOUNTER_PAGE_SIZE, FhirExportService } from "./fhir-export.service";

/**
 * E12 completeness: a patient with more than 1000 finalized/amended encounters gets EVERY encounter in the FHIR bundle,
 * and diagnoses/medications hanging off the encounters past the old 1000-row cut are exported too.
 * The Prisma surface used by patientBundle is faked here (no database), but it implements the real ordering
 * (createdAt asc, id asc) and cursor semantics (unique id cursor + skip 1) so the service's pagination loop is exercised directly.
 */
type Row = Record<string, any>;
const TENANT = "tenant-fhir";
const PATIENT = "patient-fhir";
const OTHER_PATIENT = "patient-other";
const pad = (n: number) => String(n).padStart(5, "0");
const encId = (i: number) => `enc-${pad(i)}`;
const BASE_MS = Date.UTC(2026, 0, 1);
const user = { userId: "u-admin", tenantId: TENANT, email: "admin@example.com", role: UserRole.GROUP_ADMIN, additionalRoles: [] } as unknown as JwtUser;

function buildEnv(exportedCount: number) {
  const patient: Row = { id: PATIENT, tenantId: TENANT, mrn: "MRN-PAGE-1", firstNameEn: "Page", lastNameEn: "Tester", firstNameAr: null, lastNameAr: null, dob: new Date("1980-01-01T00:00:00Z"), gender: "F", phone: "+201000000000", email: null, homeBranchId: null, deletedAt: null };
  const allergies: Row[] = [{ id: "allergy-1", tenantId: TENANT, patientId: PATIENT, code: "PENICILLIN", otherComment: null, createdAt: new Date("2026-01-01T00:00:00Z") }];
  const encounters: Row[] = [];
  // Ties are deliberate: ten encounters share each createdAt so the id tie-breaker carries pagination across page boundaries.
  for (let i = 0; i < exportedCount; i += 1) {
    encounters.push({
      id: encId(i),
      tenantId: TENANT,
      patientId: PATIENT,
      clinicId: "clinic-1",
      clinicianId: "doc-1",
      status: i % 50 === 7 ? "AMENDED" : "FINALIZED",
      visitType: "CONSULT",
      chiefComplaint: `visit-${pad(i)}`,
      createdAt: new Date(BASE_MS + Math.floor(i / 10) * 60_000),
      finalizedAt: new Date(BASE_MS + Math.floor(i / 10) * 60_000 + 30_000),
    });
  }
  // Never exported: drafts of this patient and finalized encounters of another patient, placed late in the time range.
  const late = new Date(BASE_MS + (exportedCount + 10) * 60_000);
  const drafts: Row[] = [
    { id: "enc-draft-a", tenantId: TENANT, patientId: PATIENT, clinicId: "clinic-1", clinicianId: "doc-1", status: "DRAFT", visitType: "CONSULT", chiefComplaint: "draft-only", createdAt: late, finalizedAt: null },
    { id: "enc-draft-b", tenantId: TENANT, patientId: PATIENT, clinicId: "clinic-1", clinicianId: "doc-1", status: "DRAFT", visitType: "CONSULT", chiefComplaint: "draft-only-2", createdAt: late, finalizedAt: null },
  ];
  const otherPatientEncounter: Row = { id: "enc-other-patient", tenantId: TENANT, patientId: OTHER_PATIENT, clinicId: "clinic-1", clinicianId: "doc-1", status: "FINALIZED", visitType: "CONSULT", chiefComplaint: "other-patient", createdAt: late, finalizedAt: late };
  const allEncounters = [...encounters, ...drafts, otherPatientEncounter];

  // Diagnoses / medications: first, page boundaries, first rows past the old 1000 cut, and the very last encounter.
  const dxIndices = [...new Set([0, FHIR_ENCOUNTER_PAGE_SIZE - 1, FHIR_ENCOUNTER_PAGE_SIZE, 1000, exportedCount - 1].filter((i) => i >= 0 && i < exportedCount))];
  const medIndices = [...new Set([1, 999, 1000, exportedCount - 1].filter((i) => i >= 0 && i < exportedCount))];
  const diagnoses: Row[] = dxIndices.map((i) => ({ id: `dx-${pad(i)}`, tenantId: TENANT, encounterId: encId(i), icd10Code: "J20.9", descriptionEn: `Acute bronchitis ${i}`, isPrimary: true, createdAt: new Date(BASE_MS + i * 1000) }));
  const medications: Row[] = medIndices.map((i) => ({ id: `med-${pad(i)}`, tenantId: TENANT, encounterId: encId(i), drugName: `Amoxicillin 500mg ${i}`, dosage: "1 cap", route: null, frequency: null, duration: null, instructions: null, quantity: null, refills: null }));
  // Rows hanging off excluded encounters must never be fetched nor exported.
  diagnoses.push({ id: "dx-draft", tenantId: TENANT, encounterId: "enc-draft-a", icd10Code: "Z00", descriptionEn: "draft-diagnosis", isPrimary: false, createdAt: late });
  medications.push({ id: "med-draft", tenantId: TENANT, encounterId: "enc-draft-b", drugName: "draft-drug", dosage: null, route: null, frequency: null, duration: null, instructions: null, quantity: null, refills: null });
  diagnoses.push({ id: "dx-other-patient", tenantId: TENANT, encounterId: "enc-other-patient", icd10Code: "Z00", descriptionEn: "other-patient-dx", isPrimary: false, createdAt: late });

  const encounterCalls: Array<{ where: Row; orderBy: Row[]; take: number; cursor?: { id: string }; skip?: number; returned: number }> = [];
  const diagnosisInSizes: number[] = [];
  const medicationInSizes: number[] = [];
  const diagnosisInIds: string[] = [];
  const medicationInIds: string[] = [];
  const events: Row[] = [];

  const byCreatedThenId = (a: Row, b: Row) => a.createdAt.getTime() - b.createdAt.getTime() || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  const fakePrisma = {
    patient: {
      findFirst: async ({ where }: Row) => (where.id === patient.id && where.tenantId === TENANT && where.deletedAt === null ? patient : null),
    },
    patientAllergy: { findMany: async () => allergies },
    encounter: {
      findMany: async (args: { where: Row; orderBy: Row[] | Row; take: number; cursor?: { id: string }; skip?: number }) => {
        const { where } = args;
        assert.equal(where.tenantId, TENANT);
        assert.equal(where.patientId, PATIENT);
        assert.deepEqual(where.status, { in: ["FINALIZED", "AMENDED"] });
        const matching = allEncounters.filter((e) => e.tenantId === where.tenantId && e.patientId === where.patientId && where.status.in.includes(e.status)).sort(byCreatedThenId);
        let start = 0;
        if (args.cursor) {
          const at = matching.findIndex((e) => e.id === args.cursor!.id);
          assert.ok(at >= 0, `cursor ${args.cursor.id} must name a row`);
          start = at + (args.skip ?? 0);
        }
        const page = matching.slice(start, start + args.take);
        encounterCalls.push({ where, orderBy: Array.isArray(args.orderBy) ? args.orderBy : [args.orderBy], take: args.take, ...(args.cursor ? { cursor: args.cursor } : {}), ...(args.skip != null ? { skip: args.skip } : {}), returned: page.length });
        return page;
      },
    },
    diagnosis: {
      findMany: async ({ where }: Row) => {
        const ids: string[] = where.encounterId.in;
        assert.equal(where.tenantId, TENANT);
        diagnosisInSizes.push(ids.length);
        diagnosisInIds.push(...ids);
        const wanted = new Set(ids);
        return diagnoses.filter((d) => d.tenantId === where.tenantId && wanted.has(d.encounterId));
      },
    },
    encounterMedication: {
      findMany: async ({ where }: Row) => {
        const ids: string[] = where.encounterId.in;
        assert.equal(where.tenantId, TENANT);
        medicationInSizes.push(ids.length);
        medicationInIds.push(...ids);
        const wanted = new Set(ids);
        return medications.filter((m) => m.tenantId === where.tenantId && wanted.has(m.encounterId));
      },
    },
  };
  const fakeAudit = { recordEvent: async (ev: Row) => { events.push(ev); } };
  const svc = new FhirExportService(fakePrisma as unknown as PrismaService, fakeAudit as unknown as AuditService);
  return { svc, encounters, dxIndices, medIndices, diagnoses, medications, encounterCalls, diagnosisInSizes, medicationInSizes, diagnosisInIds, medicationInIds, events };
}

describe("E12 FHIR export completeness (pagination past the 1000-row cut)", () => {
  it("exports all >1000 encounters and the diagnoses/medications attached to late ones", async () => {
    const EXPORTED = 1005; // > 2 pages at 500; drafts and another patient's encounter are mixed into the same table
    const env = buildEnv(EXPORTED);
    const bundle = await env.svc.patientBundle(user, PATIENT);
    const by = (t: string) => bundle.entry.map((e) => e.resource).filter((r) => r.resourceType === t) as Array<Record<string, any>>;

    // Every finalized/amended encounter of this patient appears exactly once, in deterministic order.
    const encounterIds = by("Encounter").map((e) => e.id);
    assert.equal(encounterIds.length, EXPORTED);
    assert.deepEqual(encounterIds, env.encounters.map((e) => e.id));
    assert.equal(new Set(encounterIds).size, EXPORTED);
    assert.equal(bundle.total, bundle.entry.length);
    assert.equal(new Set(bundle.entry.map((e) => e.fullUrl)).size, bundle.entry.length);

    // Nothing from drafts or another patient leaked in.
    const serialized = JSON.stringify(bundle);
    for (const leak of ["enc-draft-a", "enc-draft-b", "enc-other-patient", "draft-only", "draft-diagnosis", "draft-drug", "other-patient", "dx-other-patient"]) {
      assert.ok(!serialized.includes(leak), `bundle must not contain ${leak}`);
    }
    assert.deepEqual(by("Encounter").filter((e) => e.id.startsWith("enc-draft") || e.id === "enc-other-patient"), []);

    // Diagnoses and medications for encounters beyond the old first-1000 window are exported and reference their encounter.
    const conditionIds = by("Condition").map((c) => c.id);
    assert.deepEqual(conditionIds, env.dxIndices.map((i) => `dx-${pad(i)}`));
    const medicationIds = by("MedicationRequest").map((m) => m.id);
    assert.deepEqual(medicationIds, env.medIndices.map((i) => `med-${pad(i)}`));
    for (const i of env.dxIndices.filter((n) => n >= 1000)) {
      const lateDx = by("Condition").find((c) => c.id === `dx-${pad(i)}`);
      assert.ok(lateDx, `late diagnosis dx-${pad(i)} must be exported`);
      assert.equal(lateDx.encounter.reference, `Encounter/${encId(i)}`);
      assert.ok(encounterIds.includes(encId(i)));
    }
    for (const i of env.medIndices.filter((n) => n >= 1000)) {
      const lateMed = by("MedicationRequest").find((m) => m.id === `med-${pad(i)}`);
      assert.ok(lateMed, `late medication med-${pad(i)} must be exported`);
      assert.equal(lateMed.encounter.reference, `Encounter/${encId(i)}`);
      assert.ok(encounterIds.includes(encId(i)));
    }
    // Every Condition/MedicationRequest reference resolves to an Encounter present in the Bundle.
    const have = new Set(bundle.entry.map((e) => `${e.resource.resourceType}/${e.resource.id}`));
    for (const r of JSON.stringify(bundle).match(/"reference":"(Encounter\/[^"]+)"/g)!.map((x) => x.slice(13, -1))) {
      assert.ok(have.has(r), `dangling ${r}`);
    }

    // The pagination loop: bounded pages, createdAt+id ordering, cursor on the previous page's last id with skip 1.
    assert.equal(env.encounterCalls.length, Math.ceil(EXPORTED / FHIR_ENCOUNTER_PAGE_SIZE));
    env.encounterCalls.forEach((call, n) => {
      assert.ok(call.take > 0 && call.take <= FHIR_ENCOUNTER_PAGE_SIZE, `page size ${call.take} must be bounded`);
      assert.deepEqual(call.orderBy, [{ createdAt: "asc" }, { id: "asc" }]);
      if (n === 0) {
        assert.equal(call.cursor, undefined);
      } else {
        assert.equal(call.cursor?.id, encId((n * FHIR_ENCOUNTER_PAGE_SIZE) - 1));
        assert.equal(call.skip, 1);
      }
    });

    // Large IN lists are chunked for both child tables, and the chunks together cover every exported encounter exactly once.
    for (const sizes of [env.diagnosisInSizes, env.medicationInSizes]) {
      assert.ok(sizes.length >= 2, "expected more than one chunk for >1000 encounters");
      assert.ok(sizes.every((s) => s > 0 && s <= FHIR_ENCOUNTER_ID_CHUNK_SIZE), `chunk sizes ${sizes.join(",")}`);
      assert.ok(sizes.every((s) => s <= 500), "chunks stay well under the SQL parameter limit");
    }
    assert.deepEqual(env.diagnosisInIds, env.encounters.map((e) => e.id));
    assert.deepEqual(env.medicationInIds, env.encounters.map((e) => e.id));

    assert.equal(env.events.length, 1);
    assert.equal(env.events[0].action, "FHIR_EXPORT");
    assert.equal(env.events[0].resourceId, PATIENT);
    assert.deepEqual(env.events[0].metadata, { resources: bundle.total });
  });

  it("does not duplicate or drop rows when the exported count is an exact multiple of the page size", async () => {
    const EXPORTED = FHIR_ENCOUNTER_PAGE_SIZE * 2; // 1000 in the fake by default; scale if the page size changes
    const env = buildEnv(EXPORTED);
    const bundle = await env.svc.patientBundle(user, PATIENT);
    const encounters = bundle.entry.map((e) => e.resource).filter((r) => r.resourceType === "Encounter") as Array<Record<string, any>>;
    assert.equal(encounters.length, EXPORTED);
    assert.deepEqual(encounters.map((e) => e.id), env.encounters.map((e) => e.id));
    // One extra empty page confirms exhaustion; the cursor never repeats the previous page's last row.
    assert.equal(env.encounterCalls.length, Math.ceil(EXPORTED / FHIR_ENCOUNTER_PAGE_SIZE) + 1);
    assert.equal(env.encounterCalls.at(-1)!.returned, 0);
  });

  it("a patient with no encounters still exports the patient and allergies without empty IN queries", async () => {
    const env = buildEnv(0);
    const bundle = await env.svc.patientBundle(user, PATIENT);
    const types = bundle.entry.map((e) => e.resource.resourceType).sort();
    assert.deepEqual(types, ["AllergyIntolerance", "Patient"]);
    assert.equal(env.encounterCalls.length, 1);
    assert.equal(env.diagnosisInSizes.length, 0);
    assert.equal(env.medicationInSizes.length, 0);
  });
});
