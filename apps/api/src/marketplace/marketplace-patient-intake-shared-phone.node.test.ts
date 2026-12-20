import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ConflictException } from "@nestjs/common";
import type { AuditService } from "../audit/audit.service";
import type { PrismaService } from "../prisma/prisma.service";
import { MarketplacePatientIntakeService } from "./marketplace-patient-intake.service";

/** In-memory stand-in for the few Prisma calls the intake rule makes (one tenant, no database). */
type Row = Record<string, unknown> & { id: string; tenantId: string; phone: string; mrn: string; nationalId: string | null; deletedAt: Date | null; createdAt: Date };
function fake() {
  const rows: Row[] = [];
  const audits: Array<{ action: string; resourceId: string | null; metadata?: Record<string, unknown> }> = [];
  let n = 0;
  const matches = (r: Row, where: Record<string, unknown>) => {
    for (const [k, v] of Object.entries(where)) {
      if (k === "deletedAt") { if (r.deletedAt !== null) return false; continue; }
      if (v && typeof v === "object" && "contains" in (v as object)) { if (!String(r[k]).includes((v as { contains: string }).contains)) return false; continue; }
      if (r[k] !== v) return false;
    }
    return true;
  };
  const tx = {
    $executeRaw: async () => 0,
    patient: {
      findFirst: async ({ where }: { where: Record<string, unknown> }) => rows.find((r) => matches(r, where)) ?? null,
      findMany: async ({ where, take }: { where: Record<string, unknown>; take?: number }) => rows.filter((r) => matches(r, where)).slice(0, take ?? 100),
      create: async ({ data }: { data: Record<string, unknown> }) => { const r = { id: `p${++n}`, deletedAt: null, createdAt: new Date(n), nationalId: null, ...data } as Row; rows.push(r); return r; },
      update: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => { const r = rows.find((x) => x.id === where.id)!; Object.assign(r, data); return r; },
    },
  };
  const prisma = { ...tx, $transaction: async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx) } as unknown as PrismaService;
  const audit = { recordEvent: async (e: { action: string; resourceId: string | null; metadata?: Record<string, unknown> }) => { audits.push(e); } } as unknown as AuditService;
  return { rows, audits, svc: new MarketplacePatientIntakeService(prisma, audit) };
}

const T = "tenant-1", C = "clinic-1", PHONE = "01012345678";

describe("Kiorly intake: a phone is not an identity (shared household phone)", () => {
  it("mother on phone X, then a child on phone X: two patients, flagged KIORLY_INTAKE_SHARED_PHONE", async () => {
    const { svc, rows, audits } = fake();
    const mother = await svc.resolveOrCreate(T, C, { phone: PHONE, firstNameEn: "Mona", lastNameEn: "Hassan", firstNameAr: "منى", lastNameAr: "حسن", gender: "FEMALE" });
    const child = await svc.resolveOrCreate(T, C, { phone: PHONE, firstNameEn: "Omar", lastNameEn: "Hassan", firstNameAr: "عمر", lastNameAr: "حسن", gender: "MALE" });
    assert.notEqual(mother, child);
    assert.equal(rows.length, 2);
    assert.equal(audits.length, 1);
    assert.equal(audits[0]!.resourceId, child);
    assert.equal(audits[0]!.metadata?.reasonCode, "KIORLY_INTAKE_SHARED_PHONE");
    assert.deepEqual(audits[0]!.metadata?.existingPatientIds, [mother]);
    // ids only: no name, phone or national id in the audit entry
    assert.ok(!JSON.stringify(audits[0]).includes("Omar") && !JSON.stringify(audits[0]).includes(PHONE));
  });

  it("the same person re-booking (Arabic or Latin spelling variants, other phone format) is ONE patient and is not flagged", async () => {
    const { svc, rows, audits } = fake();
    const a = await svc.resolveOrCreate(T, C, { phone: PHONE, firstNameEn: "Mohamed", lastNameEn: "Ibrahim", firstNameAr: "محمد", lastNameAr: "إبراهيم" });
    const b = await svc.resolveOrCreate(T, C, { phone: "+201012345678", firstNameEn: "Muhammad", lastNameEn: "Ebrahim", firstNameAr: "مُحَمَّد", lastNameAr: "ابراهيم" });
    const c = await svc.resolveOrCreate(T, C, { phone: PHONE, firstNameEn: "Mohamed", lastNameEn: "Ibrahim", gender: "MALE" });
    assert.equal(a, b);
    assert.equal(a, c);
    assert.equal(rows.length, 1);
    assert.equal(audits.length, 0);
  });

  it("twins (different given names, same family name, same phone) are two patients", async () => {
    const { svc, rows } = fake();
    const t1 = await svc.resolveOrCreate(T, C, { phone: PHONE, firstNameEn: "Hassan", lastNameEn: "Mahmoud", gender: "MALE" });
    const t2 = await svc.resolveOrCreate(T, C, { phone: PHONE, firstNameEn: "Hussein", lastNameEn: "Mahmoud", gender: "MALE" });
    assert.notEqual(t1, t2);
    assert.equal(rows.length, 2);
  });

  it("same names but conflicting sex on the same phone is a different person", async () => {
    const { svc, rows } = fake();
    await svc.resolveOrCreate(T, C, { phone: PHONE, firstNameEn: "Nour", lastNameEn: "Samy", gender: "FEMALE" });
    await svc.resolveOrCreate(T, C, { phone: PHONE, firstNameEn: "Nour", lastNameEn: "Samy", gender: "MALE" });
    assert.equal(rows.length, 2);
  });

  it("the given name alone is not enough: same given name with another family name is a different person", async () => {
    const { svc, rows } = fake();
    await svc.resolveOrCreate(T, C, { phone: PHONE, firstNameEn: "Mona", lastNameEn: "Hassan" });
    await svc.resolveOrCreate(T, C, { phone: PHONE, firstNameEn: "Mona", lastNameEn: "Adel" });
    assert.equal(rows.length, 2);
  });

  it("a different national id on a name-agreeing chart is a different person; a missing one is back-filled", async () => {
    const { svc, rows } = fake();
    const a = await svc.resolveOrCreate(T, C, { phone: PHONE, firstNameEn: "Sara", lastNameEn: "Nabil" });
    const b = await svc.resolveOrCreate(T, C, { phone: PHONE, firstNameEn: "Sara", lastNameEn: "Nabil", nationalId: "29001011234567" });
    assert.equal(a, b);
    assert.equal(rows[0]!.nationalId, "29001011234567");
    const c = await svc.resolveOrCreate(T, C, { phone: PHONE, firstNameEn: "Sara", lastNameEn: "Nabil", nationalId: "29501011234568" });
    assert.notEqual(c, a);
    assert.equal(rows.length, 2);
  });

  it("national id path: same id reuses the chart, but a conflicting sex or name is PATIENT_IDENTITY_CONFLICT", async () => {
    const { svc, rows } = fake();
    const id = await svc.resolveOrCreate(T, C, { phone: PHONE, firstNameEn: "Mona", lastNameEn: "Hassan", firstNameAr: "منى", lastNameAr: "حسن", gender: "FEMALE", nationalId: "29001011234567" });
    // another phone, same id, same person: reuse
    assert.equal(await svc.resolveOrCreate(T, C, { phone: "01099998888", firstNameEn: "Mona", lastNameEn: "Hassan", gender: "FEMALE", nationalId: "29001011234567" }), id);
    await assert.rejects(
      svc.resolveOrCreate(T, C, { phone: "01099998888", firstNameEn: "Mona", lastNameEn: "Hassan", gender: "MALE", nationalId: "29001011234567" }),
      (e: unknown) => e instanceof ConflictException && (e.getResponse() as { code: string }).code === "PATIENT_IDENTITY_CONFLICT",
    );
    await assert.rejects(
      svc.resolveOrCreate(T, C, { phone: "01099998888", firstNameEn: "Karim", lastNameEn: "Zaki", gender: "FEMALE", nationalId: "29001011234567" }),
      (e: unknown) => e instanceof ConflictException,
    );
    assert.equal(rows.length, 1);
  });
});
