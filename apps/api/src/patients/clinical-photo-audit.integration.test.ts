/**
 * W125 / EX-14: clinical-photo list + file download enforce the same patient clinic visibility as
 * PatientsService.getById (home branch in scope, or an encounter in a scoped clinic), and a successful
 * file download leaves one explicit VIEW_CLINICAL_PHOTO audit row. Out-of-scope or missing photos
 * answer NotFound (404), never stream bytes, and write no audit row. Real Postgres, real services.
 */
import assert from "node:assert/strict";
import { Readable } from "node:stream";
import { after, before, describe, it } from "node:test";
import { NotFoundException, StreamableFile } from "@nestjs/common";
import { ClinicalPhotoKind, UserRole } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import type { JwtUser } from "../auth/jwt-user";
import { buildWorld, cleanup, type World } from "../home-visits/hv-test-kit";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { Patient360Service } from "./patient-360.service";
import { PatientsController } from "./patients.controller";
import { PatientsService } from "./patients.service";

const prisma = createPrismaClient();
const p = prisma as unknown as PrismaService;
const stamp = Date.now();
const suffix = `w125${String(stamp).slice(-6)}`;

const existingKeys = new Set<string>();
const readCalls: string[] = [];
const uploads = {
  put: async () => undefined,
  deleteObject: async () => undefined,
  assertExists: async (_kind: string, key: string) => {
    if (!existingKeys.has(key)) throw new NotFoundException("File missing on disk");
  },
  getReadStream: async (_kind: string, key: string) => {
    readCalls.push(key);
    return Readable.from(Buffer.from("jpeg-bytes"));
  },
};

const navTabs = {
  assertViewTab: async () => undefined,
  assertMutateTab: async () => undefined,
  assertDeleteTab: async () => undefined,
} as never;

/** Same shape as the other scope integration tests: reject with NotFoundException (404). */
async function notFound(promise: Promise<unknown>, label: string): Promise<void> {
  await assert.rejects(promise, (e: unknown) => {
    assert.ok(e instanceof NotFoundException, `${label}: expected NotFoundException, got ${(e as Error)?.message ?? String(e)}`);
    return true;
  }, `${label}: expected rejection`);
}

describe("W125 clinical photos enforce patient scope and audit downloads", () => {
  let w: World;
  let clinicA: string;
  let clinicB: string;
  let adminA: JwtUser;
  let managerA: JwtUser;
  let adminB: JwtUser;
  let groupAdmin: JwtUser;
  let patientA: { id: string; mrn: string };
  let patientB: { id: string; mrn: string };
  let patientC: { id: string; mrn: string };
  let photoA: { id: string; relativePath: string };
  let photoB: { id: string; relativePath: string };
  let photoC: { id: string; relativePath: string };
  let photoAudit: { id: string; relativePath: string };
  let photoMissing: { id: string; relativePath: string };
  let patients: PatientsService;
  let patient360: Patient360Service;
  let controller: PatientsController;

  const mkUser = async (label: string, role: UserRole): Promise<JwtUser> => {
    const u = await prisma.user.create({
      data: {
        tenantId: w.tenantId,
        email: `${label}.${suffix}@example.com`,
        passwordHash: w.admin.row.passwordHash,
        displayName: `${label} ${suffix}`,
        role,
      },
    });
    return { userId: u.id, tenantId: w.tenantId, email: u.email, role, additionalRoles: [], isTenantOwner: false };
  };

  const mkPatient = async (label: string, homeBranchId: string) =>
    prisma.patient.create({
      data: {
        tenantId: w.tenantId,
        mrn: `MRN-${label}-${suffix}`,
        firstNameEn: `Patient ${label}`,
        lastNameEn: "Photo",
        gender: "F",
        phone: `+2011${String(stamp).slice(-8)}${label.charCodeAt(0) % 10}`,
        homeBranchId,
      },
      select: { id: true, mrn: true },
    });

  const mkPhoto = async (patientId: string, tag: string) => {
    const relativePath = `${w.tenantId}/clinical-photos/${suffix}-${tag}.jpg`;
    const row = await prisma.patientClinicalPhoto.create({
      data: {
        tenantId: w.tenantId,
        patientId,
        kind: ClinicalPhotoKind.BEFORE,
        originalFileName: `${tag}.jpg`,
        mimeType: "image/jpeg",
        sizeBytes: 10,
        relativePath,
      },
      select: { id: true, relativePath: true },
    });
    return row;
  };

  before(async () => {
    await prisma.$connect();
    w = await buildWorld(prisma, suffix);
    clinicA = w.clinicId;
    clinicB = (
      await prisma.clinic.create({
        data: {
          tenantId: w.tenantId,
          nameEn: "Branch B",
          nameAr: "فرع ب",
          country: "EG",
          city: "Cairo",
          addressEn: "Street B",
          addressAr: "شارع",
          locationUrl: "https://maps.example/hv-b-photo",
          timezone: "Africa/Cairo",
          phone: "201000000043",
          email: `hv.b.${suffix}@example.com`,
          licenseNumber: "EG-HV-B-PHOTO",
          defaultCurrency: "EGP",
        },
      })
    ).id;

    adminA = await mkUser("photoAdminA", UserRole.CLINIC_ADMIN);
    managerA = await mkUser("photoManagerA", UserRole.BRANCH_MANAGER);
    adminB = await mkUser("photoAdminB", UserRole.CLINIC_ADMIN);
    groupAdmin = await mkUser("photoGroupAdmin", UserRole.GROUP_ADMIN);
    await prisma.clinicAdminScope.createMany({
      data: [
        { tenantId: w.tenantId, userId: adminA.userId, clinicId: clinicA },
        { tenantId: w.tenantId, userId: managerA.userId, clinicId: clinicA },
        { tenantId: w.tenantId, userId: adminB.userId, clinicId: clinicB },
      ],
    });

    // w.patient is the in-scope chart for clinic A; patientB lives in clinic B.
    const updated = await prisma.patient.update({
      where: { id: w.patient.id },
      data: { homeBranchId: clinicA },
      select: { id: true, mrn: true },
    });
    patientA = updated;
    patientB = await mkPatient("B", clinicB);
    // patientC is homed in clinic B but has an encounter in clinic A: visible to clinic-A staff (same as getById).
    patientC = await mkPatient("C", clinicB);
    await prisma.encounter.create({
      data: {
        tenantId: w.tenantId,
        clinicId: clinicA,
        patientId: patientC.id,
        clinicianId: w.clinician.row.id,
        visitType: "Office visit",
      },
    });

    photoA = await mkPhoto(patientA.id, "a");
    photoB = await mkPhoto(patientB.id, "b");
    photoC = await mkPhoto(patientC.id, "c");
    photoAudit = await mkPhoto(patientA.id, "audit");
    photoMissing = await mkPhoto(patientA.id, "missing");
    for (const ph of [photoA, photoB, photoC, photoAudit]) existingKeys.add(ph.relativePath);

    const audit = new AuditService(p);
    patients = new PatientsService(p, uploads as never, navTabs, {} as never, audit);
    patient360 = new Patient360Service(p, {} as never, {} as never);
    controller = new PatientsController(patients, patient360, {} as never, {} as never, {} as never);
  });

  after(async () => {
    if (w) {
      await prisma.auditLog.deleteMany({ where: { tenantId: w.tenantId } }).catch(() => undefined);
      await prisma.patientClinicalPhoto.deleteMany({ where: { tenantId: w.tenantId } }).catch(() => undefined);
      await prisma.encounter.deleteMany({ where: { tenantId: w.tenantId } }).catch(() => undefined);
      await cleanup(prisma, w.tenantId);
    }
    await prisma.$disconnect();
  });

  it("out-of-scope clinic admin gets 404 for meta, list, and the file route; no bytes stream and no audit row", async () => {
    const readsBefore = readCalls.length;
    const auditBefore = await prisma.auditLog.count({ where: { tenantId: w.tenantId, actorId: adminB.userId, action: "VIEW_CLINICAL_PHOTO" } });

    await notFound(patients.getClinicalPhotoMeta(w.tenantId, patientA.id, photoA.id, adminB), "meta patientA as adminB");
    await notFound(patient360.listClinicalPhotos(w.tenantId, patientA.id, adminB), "list patientA as adminB");
    await notFound(controller.clinicalPhotos(adminB, patientA.id), "controller list patientA as adminB");
    await notFound(controller.getClinicalPhotoFile(adminB, patientA.id, photoA.id), "controller file patientA as adminB");

    // Reverse direction: clinic-A scoped users cannot touch clinic-B's chart either.
    await notFound(patients.getClinicalPhotoMeta(w.tenantId, patientB.id, photoB.id, adminA), "meta patientB as adminA");
    await notFound(patient360.listClinicalPhotos(w.tenantId, patientB.id, adminA), "list patientB as adminA");
    await notFound(controller.getClinicalPhotoFile(adminA, patientB.id, photoB.id), "controller file patientB as adminA");
    await notFound(patient360.listClinicalPhotos(w.tenantId, patientB.id, managerA), "list patientB as managerA");

    // A clinic admin with no scope rows is fail-closed, exactly like getById.
    const noScope = await mkUser("photoNoScope", UserRole.CLINIC_ADMIN);
    await notFound(patient360.listClinicalPhotos(w.tenantId, patientA.id, noScope), "list patientA as admin with no scope");

    assert.equal(readCalls.length, readsBefore, "no file stream was opened for denied requests");
    assert.equal(
      await prisma.auditLog.count({ where: { tenantId: w.tenantId, actorId: adminB.userId, action: "VIEW_CLINICAL_PHOTO" } }),
      auditBefore,
      "denied downloads write no VIEW_CLINICAL_PHOTO audit row",
    );
    assert.equal(
      await prisma.auditLog.count({ where: { tenantId: w.tenantId, action: "VIEW_CLINICAL_PHOTO", resourceId: photoB.id } }),
      0,
      "out-of-scope attempts on clinic B's photo leave no audit row",
    );
  });

  it("in-scope clinic admin, branch manager, and full-tenant group admin can list and fetch; visit-in-scope works like getById", async () => {
    const listA = await patient360.listClinicalPhotos(w.tenantId, patientA.id, adminA);
    assert.deepEqual(listA.map((x) => x.id).sort(), [photoA.id, photoAudit.id, photoMissing.id].sort());
    const listedViaController = await controller.clinicalPhotos(adminA, patientA.id);
    assert.equal(listedViaController.length, 3);
    assert.equal((await patient360.listClinicalPhotos(w.tenantId, patientB.id, adminB)).length, 1);
    assert.equal((await patient360.listClinicalPhotos(w.tenantId, patientA.id, managerA)).length, 3);
    // GROUP_ADMIN is not clinic-scoped: tenant-wide, sees both charts.
    assert.equal((await patient360.listClinicalPhotos(w.tenantId, patientB.id, groupAdmin)).length, 1);
    // patientC's home branch is clinic B, but their clinic-A encounter makes them visible to clinic-A staff.
    assert.equal((await patient360.listClinicalPhotos(w.tenantId, patientC.id, adminA)).length, 1);

    const meta = await patients.getClinicalPhotoMeta(w.tenantId, patientA.id, photoA.id, adminA);
    assert.equal(meta.storageKey, photoA.relativePath);
    assert.equal(meta.mimeType, "image/jpeg");
    assert.equal(meta.originalFileName, "a.jpg");

    const readsBefore = readCalls.length;
    const file = await controller.getClinicalPhotoFile(adminA, patientA.id, photoA.id);
    assert.ok(file instanceof StreamableFile, "file route returns a StreamableFile");
    assert.deepEqual(readCalls.slice(readsBefore), [photoA.relativePath], "file stream opened for the photo's storage key");

    const metaC = await patients.getClinicalPhotoMeta(w.tenantId, patientC.id, photoC.id, adminA);
    assert.equal(metaC.storageKey, photoC.relativePath);
    const metaB = await patients.getClinicalPhotoMeta(w.tenantId, patientB.id, photoB.id, groupAdmin);
    assert.equal(metaB.storageKey, photoB.relativePath);
  });

  it("a successful download writes exactly one explicit audit row (actor, resource, photoId, patientId)", async () => {
    const readsBefore = readCalls.length;
    await controller.getClinicalPhotoFile(adminA, patientA.id, photoAudit.id);
    assert.deepEqual(readCalls.slice(readsBefore), [photoAudit.relativePath]);

    const rows = await prisma.auditLog.findMany({ where: { tenantId: w.tenantId, action: "VIEW_CLINICAL_PHOTO", resourceId: photoAudit.id } });
    assert.equal(rows.length, 1, "one audit row per successful download");
    const row = rows[0]!;
    assert.equal(row.resource, "PatientClinicalPhoto");
    assert.equal(row.resourceId, photoAudit.id);
    assert.equal(row.tenantId, w.tenantId);
    assert.equal(row.actorId, adminA.userId);
    assert.equal(row.patientId, patientA.id, "patient context resolved from metadata.patientId");
    assert.equal(row.patientMrn, patientA.mrn);
    assert.deepEqual(row.metadata, { patientId: patientA.id });
    // A denied retry on the same photo must not add a second row.
    await notFound(controller.getClinicalPhotoFile(adminB, patientA.id, photoAudit.id), "denied retry on audited photo");
    assert.equal(
      (await prisma.auditLog.count({ where: { tenantId: w.tenantId, action: "VIEW_CLINICAL_PHOTO", resourceId: photoAudit.id } })),
      1,
      "denied retry writes no audit row",
    );
  });

  it("a photo row whose file is missing is not audited (download did not succeed)", async () => {
    await notFound(patients.getClinicalPhotoMeta(w.tenantId, patientA.id, photoMissing.id, adminA), "missing file");
    assert.equal(
      await prisma.auditLog.count({ where: { tenantId: w.tenantId, action: "VIEW_CLINICAL_PHOTO", resourceId: photoMissing.id } }),
      0,
      "no audit row when the storage object is missing",
    );
  });
});
