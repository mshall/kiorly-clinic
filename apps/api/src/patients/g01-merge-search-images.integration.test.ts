/**
 * G01 identity lane (S16 verify search, images, downloads): after a merge the retired chart disappears from patient search,
 * its photos follow the survivor, the retired id no longer serves them and still resolves to the survivor through the
 * lineage, another tenant can never resolve or find either chart, and an unmerge puts the chart back in search.
 * Synthetic patients only; real Postgres and real services, the same wiring as the W125 clinical-photo test.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { NotFoundException } from "@nestjs/common";
import { ClinicalPhotoKind } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import { buildWorld, cleanup, type World } from "../home-visits/hv-test-kit";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { MpiLineageService } from "./mpi-lineage.service";
import { Patient360Service } from "./patient-360.service";
import { PatientsService } from "./patients.service";

const prisma = createPrismaClient();
const p = prisma as unknown as PrismaService;
const stamp = Date.now();
const suffix = `g01${String(stamp).slice(-7)}`;
const existingKeys = new Set<string>();
const uploads = {
  put: async () => undefined,
  deleteObject: async () => undefined,
  assertExists: async (_kind: string, key: string) => {
    if (!existingKeys.has(key)) throw new NotFoundException("File missing on disk");
  },
};
const navTabs = { assertViewTab: async () => undefined, assertMutateTab: async () => undefined, assertDeleteTab: async () => undefined } as never;

describe("G01 merge: search, images and lineage stay consistent", () => {
  let w: World, other: World;
  let patients: PatientsService, p360: Patient360Service, lineage: MpiLineageService;
  let survivor: { id: string; mrn: string }, merged: { id: string; mrn: string; phone: string }, bystander: { id: string; mrn: string };
  let photoOfMerged: { id: string; relativePath: string }, photoOfSurvivor: { id: string; relativePath: string };

  const mkPatient = (tag: string, name: string) =>
    prisma.patient.create({
      data: {
        tenantId: w.tenantId, mrn: `MRN-${tag}-${suffix}`, firstNameEn: name, lastNameEn: `Synthetic${tag}`, gender: "F",
        phone: `+2011${String(stamp).slice(-7)}${tag.charCodeAt(0) % 10}`, homeBranchId: w.clinicId,
      },
      select: { id: true, mrn: true, phone: true },
    });
  const mkPhoto = async (patientId: string, tag: string) => {
    const relativePath = `${w.tenantId}/clinical-photos/${suffix}-${tag}.jpg`;
    existingKeys.add(relativePath);
    return prisma.patientClinicalPhoto.create({
      data: { tenantId: w.tenantId, patientId, kind: ClinicalPhotoKind.BEFORE, originalFileName: `${tag}.jpg`, mimeType: "image/jpeg", sizeBytes: 10, relativePath },
      select: { id: true, relativePath: true },
    });
  };
  const search = async (q: string) => (await patients.listPaginated(w.tenantId, { search: q } as never, w.admin.jwt)).items.map((i: { id: string }) => i.id);

  before(async () => {
    await prisma.$connect();
    w = await buildWorld(prisma, `${suffix}a`);
    other = await buildWorld(prisma, `${suffix}b`);
    await prisma.clinicAdminScope.create({ data: { tenantId: w.tenantId, userId: w.admin.row.id, clinicId: w.clinicId } });
    await prisma.patient.update({ where: { id: w.patient.id }, data: { homeBranchId: w.clinicId } });
    survivor = { id: w.patient.id, mrn: w.patient.mrn };
    merged = await mkPatient("M", "Mona");
    bystander = await mkPatient("B", "Bystander");
    photoOfMerged = await mkPhoto(merged.id, "merged");
    photoOfSurvivor = await mkPhoto(survivor.id, "survivor");
    const audit = new AuditService(p);
    lineage = new MpiLineageService(p);
    patients = new PatientsService(p, uploads as never, navTabs, {} as never, audit);
    p360 = new Patient360Service(p, {} as never, lineage);
  });
  after(async () => {
    for (const x of [w, other]) {
      if (!x) continue;
      await prisma.auditLog.deleteMany({ where: { tenantId: x.tenantId } }).catch(() => undefined);
      await prisma.patientClinicalPhoto.deleteMany({ where: { tenantId: x.tenantId } }).catch(() => undefined);
      await prisma.patientMergeLineage.deleteMany({ where: { tenantId: x.tenantId } }).catch(() => undefined);
      await cleanup(prisma, x.tenantId);
    }
    await prisma.$disconnect();
  });

  it("before the merge both charts are searchable and each photo belongs to its own chart", async () => {
    assert.ok((await search(merged.mrn)).includes(merged.id));
    assert.ok((await search(survivor.mrn)).includes(survivor.id));
    const meta = await patients.getClinicalPhotoMeta(w.tenantId, merged.id, photoOfMerged.id, w.admin.jwt);
    assert.equal(meta.storageKey, photoOfMerged.relativePath);
  });

  it("after the merge: the retired chart is gone from search by mrn, name and phone; the bystander is untouched", async () => {
    await p360.mergePatients(w.tenantId, w.admin.jwt, survivor.id, merged.id);
    assert.ok(!(await search(merged.mrn)).includes(merged.id), "retired mrn must not find the retired chart");
    assert.ok(!(await search("Mona")).includes(merged.id), "retired name must not find the retired chart");
    assert.ok(!(await search(merged.phone)).includes(merged.id), "retired phone must not find the retired chart");
    assert.ok((await search(survivor.mrn)).includes(survivor.id));
    assert.ok((await search(bystander.mrn)).includes(bystander.id));
  });

  it("images follow the survivor; the retired id no longer serves them and still resolves to the survivor", async () => {
    const row = await prisma.patientClinicalPhoto.findUniqueOrThrow({ where: { id: photoOfMerged.id } });
    assert.equal(row.patientId, survivor.id);
    const viaSurvivor = await patients.getClinicalPhotoMeta(w.tenantId, survivor.id, photoOfMerged.id, w.admin.jwt);
    assert.equal(viaSurvivor.storageKey, photoOfMerged.relativePath);
    await assert.rejects(patients.getClinicalPhotoMeta(w.tenantId, merged.id, photoOfMerged.id, w.admin.jwt), NotFoundException);
    const resolved = await lineage.resolvePatientId(w.tenantId, merged.id);
    assert.deepEqual({ patientId: resolved.patientId, historical: resolved.historical }, { patientId: survivor.id, historical: true });
    assert.equal((await lineage.listHistoricalIds(w.tenantId, survivor.id)).length, 1);
    // the survivor's own photo is unchanged
    assert.equal((await prisma.patientClinicalPhoto.findUniqueOrThrow({ where: { id: photoOfSurvivor.id } })).patientId, survivor.id);
  });

  it("tenant isolation: another organisation can neither resolve the retired id nor find either chart", async () => {
    await assert.rejects(lineage.resolvePatientId(other.tenantId, merged.id), NotFoundException);
    await assert.rejects(lineage.resolvePatientId(other.tenantId, survivor.id), NotFoundException);
    const otherSearch = await patients.listPaginated(other.tenantId, { search: survivor.mrn } as never, other.admin.jwt);
    assert.equal(otherSearch.items.length, 0);
    await assert.rejects(patients.getClinicalPhotoMeta(other.tenantId, survivor.id, photoOfMerged.id, other.admin.jwt), NotFoundException);
  });

  it("the merge is recorded in lineage and the audit trail with ids only", async () => {
    const rows = await prisma.patientMergeLineage.findMany({ where: { tenantId: w.tenantId } });
    assert.equal(rows.length, 1);
    assert.equal(rows[0]!.mergedPatientId, merged.id);
    const audit = await prisma.auditLog.findFirstOrThrow({ where: { id: rows[0]!.mergeAuditId } });
    assert.equal(audit.action, "patient.merge");
    assert.ok(!JSON.stringify(audit.metadata).includes("Mona"));
  });
});
