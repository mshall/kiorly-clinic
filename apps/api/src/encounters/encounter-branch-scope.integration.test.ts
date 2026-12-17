/**
 * W115 / round 51 follow-up: an encounter is bound to its clinic. A clinic-scoped role (CLINIC_ADMIN / BRANCH_MANAGER)
 * assigned to clinic A must not read or act on a clinic B encounter through ANY subresource of the encounters service
 * (get, update, amend, finalize, diagnoses, medications, documents, document file metadata), while the same actions on
 * clinic A still work and a group role (GROUP_ADMIN, not clinic-scoped) is unaffected.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, describe, it } from "node:test";
import { ForbiddenException, NotFoundException } from "@nestjs/common";
import { EncounterDocumentKind, EncounterStatus, Prisma, UserRole } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import type { JwtUser } from "../auth/jwt-user";
import { DrugCatalogService } from "../clinical/drug-catalog.service";
import { RxSafetyCheckService } from "../clinical/rx-safety-check.service";
import { buildWorld, cleanup, type World } from "../home-visits/hv-test-kit";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { EncountersService } from "./encounters.service";

const prisma = createPrismaClient();
const prismaSvc = prisma as unknown as PrismaService;
const BRANCH_DENIED = "This encounter is outside your assigned clinics";
const stamp = `${Date.now()}`;
const file = { buffer: Buffer.from("%PDF-1.4"), originalname: "lab.pdf", mimetype: "application/pdf", size: 8 };

type SeededEncounter = Prisma.EncounterGetPayload<{
  include: { diagnoses: true; medications: true; documents: true };
}>;

const uploadLog: string[] = [];
const carePlanCalls: Array<{ tenantId: string; encounterId: string }> = [];
function makeService(): EncountersService {
  const uploads = {
    put: async (_bucket: string, key: string) => {
      uploadLog.push(`put:${key}`);
    },
    deleteObject: async (_bucket: string, key: string) => {
      uploadLog.push(`delete:${key}`);
    },
    assertExists: async (_bucket: string, key: string) => {
      uploadLog.push(`exists:${key}`);
    },
    getReadStream: () => {
      throw new Error("stream not used in this test");
    },
  };
  return new EncountersService(
    prismaSvc,
    {} as never,
    {} as never,
    { isEnabled: async () => false } as never,
    new DrugCatalogService(prismaSvc),
    new RxSafetyCheckService(prismaSvc),
    new AuditService(prismaSvc),
    uploads as never,
    {} as never,
    {
      shareAfterSignOff: async () => null,
      suggestCarePlan: async (tenantId: string, encounterId: string) => {
        carePlanCalls.push({ tenantId, encounterId });
        return { suggested: true };
      },
    } as never,
    { emitStatusChange: async () => undefined } as never,
    { enqueueProcessDocument: async () => undefined } as never,
  );
}

async function denied(promise: Promise<unknown>, label: string): Promise<void> {
  await assert.rejects(promise, (e: unknown) => {
    assert.ok(e instanceof ForbiddenException, `${label}: expected ForbiddenException, got ${(e as Error)?.message ?? String(e)}`);
    assert.equal((e as ForbiddenException).message, BRANCH_DENIED, `${label}: branch-scope message`);
    return true;
  });
}

describe("W115 encounter subresources enforce clinic branch scope", () => {
  let w: World;
  let clinicA: string;
  let clinicB: string;
  let adminA: JwtUser;
  let managerA: JwtUser;
  let groupAdmin: JwtUser;
  let adminNoScope: JwtUser;
  let svc: EncountersService;
  let scoped: Record<string, { viewer: JwtUser; draftA: SeededEncounter; medA: SeededEncounter; finalA: SeededEncounter; draftB: SeededEncounter; finalB: SeededEncounter }>;
  let groupDraftB: SeededEncounter;
  let groupMedB: SeededEncounter;
  let groupFinalB: SeededEncounter;

  const mkUser = async (label: string, role: UserRole): Promise<JwtUser> => {
    const u = await prisma.user.create({
      data: {
        tenantId: w.tenantId,
        email: `${label}.${stamp}@example.com`,
        passwordHash: w.admin.row.passwordHash,
        displayName: `${label} ${stamp}`,
        role,
      },
    });
    return { userId: u.id, tenantId: w.tenantId, email: u.email, role, additionalRoles: [], isTenantOwner: false };
  };

  const mkEncounter = async (opts: {
    clinicId: string;
    clinicianId: string;
    status?: EncounterStatus;
    noMedications?: boolean;
    withDiagnosis?: boolean;
    withMedication?: boolean;
    withDocument?: boolean;
  }): Promise<SeededEncounter> => {
    const status = opts.status ?? EncounterStatus.DRAFT;
    const finalized = status === EncounterStatus.FINALIZED;
    const signedAt = new Date(Date.now() - 60_000);
    return prisma.encounter.create({
      data: {
        tenantId: w.tenantId,
        clinicId: opts.clinicId,
        patientId: w.patient.id,
        clinicianId: opts.clinicianId,
        visitType: "Office visit",
        status,
        noMedications: opts.noMedications ?? false,
        ...(finalized ? { finalizedAt: signedAt, signedAt, signedByUserId: opts.clinicianId } : {}),
        diagnoses: opts.withDiagnosis
          ? { create: { tenantId: w.tenantId, icd10Code: "J02.9", descriptionEn: "Pharyngitis", isPrimary: false } }
          : undefined,
        medications: opts.withMedication ? { create: { tenantId: w.tenantId, drugName: "Existing med" } } : undefined,
        documents: opts.withDocument
          ? {
              create: {
                tenantId: w.tenantId,
                kind: EncounterDocumentKind.LAB,
                originalFileName: "cbc.pdf",
                mimeType: "application/pdf",
                sizeBytes: 8,
                relativePath: `${w.tenantId}/seed-${randomUUID()}.pdf`,
              },
            }
          : undefined,
      },
      include: { diagnoses: true, medications: true, documents: true },
    });
  };

  before(async () => {
    await prisma.$connect();
    w = await buildWorld(prisma, `w115${stamp.slice(-6)}`);
    clinicA = w.clinicId;
    const branchB = await prisma.clinic.create({
      data: {
        tenantId: w.tenantId,
        nameEn: "Branch B",
        nameAr: "فرع ب",
        country: "EG",
        city: "Cairo",
        addressEn: "Street B",
        addressAr: "شارع",
        locationUrl: "https://maps.example/hv-b",
        timezone: "Africa/Cairo",
        phone: "201000000042",
        email: `hv.b.${stamp}@example.com`,
        licenseNumber: "EG-HV-B",
        defaultCurrency: "EGP",
      },
    });
    clinicB = branchB.id;

    adminA = await mkUser("adminA", UserRole.CLINIC_ADMIN);
    managerA = await mkUser("managerA", UserRole.BRANCH_MANAGER);
    groupAdmin = await mkUser("groupAdmin", UserRole.GROUP_ADMIN);
    adminNoScope = await mkUser("adminNoScope", UserRole.CLINIC_ADMIN);
    // Both clinic-scoped viewers are assigned to clinic A only.
    await prisma.clinicAdminScope.createMany({
      data: [
        { tenantId: w.tenantId, userId: adminA.userId, clinicId: clinicA },
        { tenantId: w.tenantId, userId: managerA.userId, clinicId: clinicA },
      ],
    });

    svc = makeService();
    scoped = {};
    for (const [key, viewer] of [
      ["CLINIC_ADMIN", adminA],
      ["BRANCH_MANAGER", managerA],
    ] as const) {
      const draftA = await mkEncounter({
        clinicId: clinicA,
        clinicianId: viewer.userId,
        withDiagnosis: true,
        withDocument: true,
        noMedications: true,
      });
      const medA = await mkEncounter({ clinicId: clinicA, clinicianId: viewer.userId });
      const finalA = await mkEncounter({ clinicId: clinicA, clinicianId: viewer.userId, status: EncounterStatus.FINALIZED });
      // The clinic B encounters are deliberately assigned to the same viewer as clinician, so the only thing that
      // can stop amend/finalize (and every other action) is the branch-scope check itself.
      const draftB = await mkEncounter({
        clinicId: clinicB,
        clinicianId: viewer.userId,
        withDiagnosis: true,
        withMedication: true,
        withDocument: true,
      });
      const finalB = await mkEncounter({ clinicId: clinicB, clinicianId: viewer.userId, status: EncounterStatus.FINALIZED });
      scoped[key] = { viewer, draftA, medA, finalA, draftB, finalB };
    }

    groupDraftB = await mkEncounter({ clinicId: clinicB, clinicianId: w.clinician.jwt.userId, noMedications: true });
    groupMedB = await mkEncounter({ clinicId: clinicB, clinicianId: w.clinician.jwt.userId });
    groupFinalB = await mkEncounter({ clinicId: clinicB, clinicianId: w.clinician.jwt.userId, status: EncounterStatus.FINALIZED });
  });

  after(async () => {
    if (w) {
      await prisma.encounter.deleteMany({ where: { tenantId: w.tenantId } }).catch(() => undefined);
      await cleanup(prisma, w.tenantId);
    }
    await prisma.$disconnect();
  });

  for (const key of ["CLINIC_ADMIN", "BRANCH_MANAGER"] as const) {
    it(`${key} scoped to clinic A is refused on every clinic B subresource (and nothing changes)`, async () => {
      const { viewer, draftB, finalB } = scoped[key]!;
      const before = await prisma.encounter.findUniqueOrThrow({
        where: { id: draftB.id },
        include: { diagnoses: true, medications: true, documents: true },
      });
      const beforeFinal = await prisma.encounter.findUniqueOrThrow({ where: { id: finalB.id } });
      const uploadsBefore = uploadLog.length;
      const diag = before.diagnoses[0]!;
      const med = before.medications[0]!;
      const doc = before.documents[0]!;

      await denied(svc.getById(w.tenantId, draftB.id, viewer), "getById");
      await denied(
        svc.update(w.tenantId, draftB.id, { subjective: "hacked from clinic A" }, viewer),
        "update",
      );
      await denied(
        svc.update(
          w.tenantId,
          draftB.id,
          { subjective: "hacked from clinic A", baseUpdatedAt: draftB.updatedAt.toISOString() } as never,
          viewer,
        ),
        "update (guarded baseUpdatedAt)",
      );
      await denied(
        svc.addDiagnosis(w.tenantId, draftB.id, { icd10Code: "R51", descriptionEn: "Headache", isPrimary: false }, viewer),
        "addDiagnosis",
      );
      await denied(svc.removeDiagnosis(w.tenantId, draftB.id, diag.id, viewer), "removeDiagnosis");
      await denied(
        svc.addMedication(w.tenantId, draftB.id, { drugName: "Hacked med", dosage: "1 tab" }, viewer),
        "addMedication",
      );
      await denied(svc.removeMedication(w.tenantId, draftB.id, med.id, viewer), "removeMedication");
      await denied(
        svc.uploadDocument(w.tenantId, draftB.id, EncounterDocumentKind.LAB, file, viewer),
        "uploadDocument",
      );
      await denied(svc.getDocumentFileMeta(w.tenantId, draftB.id, doc.id, viewer), "getDocumentFileMeta");
      await denied(svc.removeDocument(w.tenantId, draftB.id, doc.id, viewer), "removeDocument");
      await denied(svc.finalize(w.tenantId, viewer, draftB.id), "finalize");
      await denied(svc.amend(w.tenantId, viewer, finalB.id, "Cross-branch correction"), "amend");

      const afterRow = await prisma.encounter.findUniqueOrThrow({
        where: { id: draftB.id },
        include: { diagnoses: true, medications: true, documents: true },
      });
      assert.equal(afterRow.subjective, before.subjective, "subjective was not modified");
      assert.equal(afterRow.clinicId, clinicB, "encounter stayed in clinic B");
      assert.equal(afterRow.status, EncounterStatus.DRAFT, "status stayed draft");
      assert.equal(afterRow.noMedications, before.noMedications, "noMedications flag unchanged");
      assert.equal(afterRow.updatedAt.getTime(), before.updatedAt.getTime(), "updatedAt unchanged");
      assert.deepEqual(afterRow.diagnoses.map((d) => d.id), before.diagnoses.map((d) => d.id), "diagnoses unchanged");
      assert.deepEqual(afterRow.medications.map((m) => m.id), before.medications.map((m) => m.id), "medications unchanged");
      assert.deepEqual(afterRow.documents.map((d) => d.id), before.documents.map((d) => d.id), "documents unchanged");
      assert.equal(uploadLog.length, uploadsBefore, "no storage put/delete/assertExists was attempted");

      const finalRow = await prisma.encounter.findUniqueOrThrow({ where: { id: finalB.id } });
      assert.equal(finalRow.status, EncounterStatus.FINALIZED, "finalized clinic B encounter was not amended");
      assert.equal(finalRow.amendReason, beforeFinal.amendReason);
      assert.equal(finalRow.amendedAt, null);
      assert.equal(
        await prisma.encounterAmendment.count({ where: { encounterId: finalB.id } }),
        0,
        "no amendment row was written for clinic B",
      );
      assert.equal(
        await prisma.auditLog.count({ where: { tenantId: w.tenantId, resourceId: finalB.id, action: "ENCOUNTER_AMENDED" } }),
        0,
        "no ENCOUNTER_AMENDED audit for clinic B",
      );
    });

    it(`${key} scoped to clinic A can still work on clinic A's encounters`, async () => {
      const { viewer, draftA, medA, finalA } = scoped[key]!;
      const updated = await svc.update(w.tenantId, draftA.id, { subjective: "Updated in clinic A" }, viewer);
      assert.equal(updated.subjective, "Updated in clinic A");

      const addedDiag = await svc.addDiagnosis(
        w.tenantId,
        draftA.id,
        { icd10Code: "R51", descriptionEn: "Headache", isPrimary: false },
        viewer,
      );
      await svc.removeDiagnosis(w.tenantId, draftA.id, addedDiag.id, viewer);
      await svc.removeDiagnosis(w.tenantId, draftA.id, draftA.diagnoses[0]!.id, viewer);
      assert.equal(await prisma.diagnosis.count({ where: { encounterId: draftA.id, tenantId: w.tenantId } }), 0);

      const addedMed = await svc.addMedication(w.tenantId, medA.id, { drugName: "Clinic A med", dosage: "1 tab" }, viewer);
      await svc.removeMedication(w.tenantId, medA.id, addedMed.id, viewer);
      assert.equal(await prisma.encounterMedication.count({ where: { encounterId: medA.id, tenantId: w.tenantId } }), 0);

      const uploaded = await svc.uploadDocument(w.tenantId, draftA.id, EncounterDocumentKind.LAB, file, viewer);
      assert.ok(uploaded.id);
      const meta = await svc.getDocumentFileMeta(w.tenantId, draftA.id, uploaded.id, viewer);
      assert.equal(meta.mimeType, "application/pdf");
      assert.equal(meta.originalFileName, "lab.pdf");
      assert.ok(uploadLog.some((l) => l.startsWith("put:")), "upload wrote the object");
      assert.ok(uploadLog.some((l) => l.startsWith("exists:")), "file meta checked the object exists");
      await svc.removeDocument(w.tenantId, draftA.id, uploaded.id, viewer);
      assert.equal(await prisma.encounterDocument.count({ where: { encounterId: draftA.id, id: uploaded.id } }), 0);
      assert.ok(uploadLog.some((l) => l.startsWith("delete:")), "remove deleted the object");
      // seeded document of clinic A is removable too
      await svc.removeDocument(w.tenantId, draftA.id, draftA.documents[0]!.id, viewer);
      assert.equal(await prisma.encounterDocument.count({ where: { encounterId: draftA.id, tenantId: w.tenantId } }), 0);

      const finalized = await svc.finalize(w.tenantId, viewer, draftA.id);
      assert.equal(finalized.status, EncounterStatus.FINALIZED);
      assert.equal((await prisma.encounter.findUniqueOrThrow({ where: { id: draftA.id } })).status, EncounterStatus.FINALIZED);

      const amended = await svc.amend(w.tenantId, viewer, finalA.id, "Correcting the note in clinic A");
      assert.equal(amended.status, EncounterStatus.AMENDED);
      assert.equal((await prisma.encounter.findUniqueOrThrow({ where: { id: finalA.id } })).status, EncounterStatus.AMENDED);
    });
  }

  it("a CLINIC_ADMIN with no clinic assignment is also refused on clinic A (deny by default)", async () => {
    const { draftA } = scoped.CLINIC_ADMIN!;
    await denied(svc.update(w.tenantId, draftA.id, { subjective: "no scope" }, adminNoScope), "no-scope update");
    await denied(svc.getById(w.tenantId, draftA.id, adminNoScope), "no-scope getById");
  });

  it("GROUP_ADMIN is not clinic-scoped and still works on clinic B's encounters", async () => {
    const updated = await svc.update(w.tenantId, groupDraftB.id, { subjective: "Group admin note" }, groupAdmin);
    assert.equal(updated.subjective, "Group admin note");

    const addedDiag = await svc.addDiagnosis(
      w.tenantId,
      groupDraftB.id,
      { icd10Code: "R51", descriptionEn: "Headache", isPrimary: false },
      groupAdmin,
    );
    await svc.removeDiagnosis(w.tenantId, groupDraftB.id, addedDiag.id, groupAdmin);

    const addedMed = await svc.addMedication(w.tenantId, groupMedB.id, { drugName: "Group med" }, groupAdmin);
    await svc.removeMedication(w.tenantId, groupMedB.id, addedMed.id, groupAdmin);

    const uploaded = await svc.uploadDocument(w.tenantId, groupDraftB.id, EncounterDocumentKind.LAB, file, groupAdmin);
    const meta = await svc.getDocumentFileMeta(w.tenantId, groupDraftB.id, uploaded.id, groupAdmin);
    assert.equal(meta.mimeType, "application/pdf");
    await svc.removeDocument(w.tenantId, groupDraftB.id, uploaded.id, groupAdmin);
    assert.equal(await prisma.encounterDocument.count({ where: { encounterId: groupDraftB.id, id: uploaded.id } }), 0);

    const finalized = await svc.finalize(w.tenantId, groupAdmin, groupDraftB.id);
    assert.equal(finalized.status, EncounterStatus.FINALIZED);
    const amended = await svc.amend(w.tenantId, groupAdmin, groupFinalB.id, "Group admin correction");
    assert.equal(amended.status, EncounterStatus.AMENDED);
  });

  // ---- W118: create + suggestCarePlan honor the same clinic branch scope ----

  for (const key of ["CLINIC_ADMIN", "BRANCH_MANAGER"] as const) {
    it(`${key} scoped to clinic A cannot create an encounter in clinic B, and can create in clinic A`, async () => {
      const { viewer } = scoped[key]!;
      const beforeB = await prisma.encounter.count({ where: { tenantId: w.tenantId, clinicId: clinicB } });
      await denied(
        svc.create(w.tenantId, viewer, {
          clinicId: clinicB,
          patientId: w.patient.id,
          clinicianId: w.clinician.row.id,
          visitType: "Office visit",
        }),
        "create in clinic B",
      );
      assert.equal(
        await prisma.encounter.count({ where: { tenantId: w.tenantId, clinicId: clinicB } }),
        beforeB,
        "no encounter row was created in clinic B",
      );

      const created = await svc.create(w.tenantId, viewer, {
        clinicId: clinicA,
        patientId: w.patient.id,
        clinicianId: w.clinician.row.id,
        visitType: "Office visit",
      });
      assert.equal(created.clinicId, clinicA, "encounter is created in the assigned clinic");
      assert.equal(created.status, EncounterStatus.DRAFT);
      const persisted = await prisma.encounter.findUniqueOrThrow({ where: { id: created.id } });
      assert.equal(persisted.clinicId, clinicA);
      assert.equal(persisted.tenantId, w.tenantId);
      assert.equal(persisted.patientId, w.patient.id);
    });
  }

  it("a CLINIC_ADMIN with no clinic assignment cannot create an encounter in any clinic (deny by default)", async () => {
    const before = await prisma.encounter.count({ where: { tenantId: w.tenantId } });
    for (const clinicId of [clinicA, clinicB]) {
      await denied(
        svc.create(w.tenantId, adminNoScope, {
          clinicId,
          patientId: w.patient.id,
          clinicianId: w.clinician.row.id,
          visitType: "Office visit",
        }),
        `no-scope create in ${clinicId === clinicA ? "clinic A" : "clinic B"}`,
      );
    }
    assert.equal(
      await prisma.encounter.count({ where: { tenantId: w.tenantId } }),
      before,
      "no encounter row was created for a zero-scope admin",
    );
  });

  it("GROUP_ADMIN (not clinic-scoped) can still create an encounter in clinic B", async () => {
    const created = await svc.create(w.tenantId, groupAdmin, {
      clinicId: clinicB,
      patientId: w.patient.id,
      clinicianId: w.clinician.row.id,
      visitType: "Office visit",
    });
    assert.equal(created.clinicId, clinicB);
    assert.equal(created.status, EncounterStatus.DRAFT);
    const persisted = await prisma.encounter.findUniqueOrThrow({ where: { id: created.id } });
    assert.equal(persisted.clinicId, clinicB);
  });

  it("suggestCarePlan refuses clinic-scoped roles on an out-of-scope encounter before delegating to record share", async () => {
    const callsBefore = carePlanCalls.length;
    for (const key of ["CLINIC_ADMIN", "BRANCH_MANAGER"] as const) {
      const { viewer, finalB } = scoped[key]!;
      await denied(svc.suggestCarePlan(w.tenantId, finalB.id, viewer), `${key} suggestCarePlan on clinic B`);
    }
    assert.equal(
      carePlanCalls.length,
      callsBefore,
      "record-share suggestCarePlan was never called for an out-of-scope encounter",
    );
  });

  it("suggestCarePlan delegates for clinic A scoped roles, GROUP_ADMIN, and callers without a viewer", async () => {
    const callsBefore = carePlanCalls.length;
    for (const key of ["CLINIC_ADMIN", "BRANCH_MANAGER"] as const) {
      const { viewer, finalA } = scoped[key]!;
      assert.deepEqual(await svc.suggestCarePlan(w.tenantId, finalA.id, viewer), { suggested: true });
    }
    assert.deepEqual(await svc.suggestCarePlan(w.tenantId, groupFinalB.id, groupAdmin), { suggested: true });
    // Old signature (no viewer) stays backward compatible for internal callers.
    assert.deepEqual(await svc.suggestCarePlan(w.tenantId, scoped.CLINIC_ADMIN!.finalB.id), { suggested: true });
    assert.deepEqual(carePlanCalls.slice(callsBefore), [
      { tenantId: w.tenantId, encounterId: scoped.CLINIC_ADMIN!.finalA.id },
      { tenantId: w.tenantId, encounterId: scoped.BRANCH_MANAGER!.finalA.id },
      { tenantId: w.tenantId, encounterId: groupFinalB.id },
      { tenantId: w.tenantId, encounterId: scoped.CLINIC_ADMIN!.finalB.id },
    ]);
  });

  it("suggestCarePlan returns 404 when the encounter does not exist in the tenant", async () => {
    await assert.rejects(svc.suggestCarePlan(w.tenantId, randomUUID(), adminA), (e: unknown) => {
      assert.ok(e instanceof NotFoundException, `expected NotFoundException, got ${(e as Error)?.message ?? String(e)}`);
      assert.equal((e as NotFoundException).message, "Encounter not found");
      return true;
    });
  });
});
