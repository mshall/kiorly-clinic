// AH-C6: tenant-scoped reference validation. For each write that takes a tenant-owned id from the request body, an id that the
// tenant-scoped lookup does not find (missing OR another tenant's: the lookup cannot tell them apart) is a plain 404 BEFORE any write.
// Unit level, no database: the fake PrismaService answers every tenant-scoped lookup with "not found" except the rows a case lists,
// and any create/update/upsert reaching it fails the test.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { NotFoundException } from "@nestjs/common";
import { MessageChannel } from "@prisma/client";
import { MessagingService } from "../../messaging/messaging.service";
import { PassportConsentService } from "../../passport-consent/passport-consent.service";
import { PassportPortalService } from "../../passport-portal/passport-portal.service";
import { Patient360Service } from "../../patients/patient-360.service";
import { SchedulingService } from "../../scheduling/scheduling.service";
import { ClinicalService } from "../../clinical/clinical.service";
import { SpecialtyPacksService } from "../../clinical/specialty-packs.service";

const T = "tenant-a";
type Found = Record<string, unknown>; // model -> row returned by findFirst (absent = not found)
function fakePrisma(found: Found = {}, writes: { model: string; op: string; data: unknown }[] = []) {
  return new Proxy({}, {
    get: (_t, model: string) => new Proxy({}, {
      get: (_m, op: string) => async (args?: { where?: { id?: unknown; tenantId?: string; AND?: unknown }; data?: unknown }) => {
        if (/^(create|update|upsert|delete)/.test(op)) { writes.push({ model, op, data: args?.data }); if (model !== "passportConsentEvent") throw new Error(`WRITE REACHED ${model}.${op}`); return {}; }
        if (op === "findMany") { const r = found[model]; return Array.isArray(r) ? r : []; }
        const r = found[model];
        return r && args?.where?.tenantId === T ? r : null; // tenant-scoped lookups only: an unscoped lookup would not find it either
      },
    }),
  }) as never;
}
const make = <C>(cls: new (...a: never[]) => C, prisma: unknown, extra: Record<string, unknown> = {}): C => Object.assign(Object.create(cls.prototype as object) as C as object, { prisma, ...extra }) as C;
const notFound = (p: Promise<unknown>) => assert.rejects(p, (e: unknown) => e instanceof NotFoundException);
const user = { userId: "u1", tenantId: T, email: "a@example.test", role: "OWNER" } as never;
const desk = { userId: "u2", tenantId: T, email: "d@example.test", role: "CLINIC_ADMIN" } as never;
const doctor = { userId: "u3", tenantId: T, email: "m@example.test", role: "PHYSICIAN" } as never;

describe("tenant-scoped reference validation (foreign id behaves like a missing id)", () => {
  it("clinical letter: encounter of another tenant is 404 and nothing is written", async () => {
    const writes: never[] = [];
    const svc = make(ClinicalService, fakePrisma({ patient: { id: "p1" } }, writes));
    await notFound(svc.generateLetter(T, doctor, { type: "SICK_LEAVE" as never, patientId: "p1", encounterId: "foreign-enc" }));
    assert.equal(writes.length, 0);
  });
  it("physio plan: clinic and clinician must belong to the tenant", async () => {
    const mk = (found: Found) => make(SpecialtyPacksService, fakePrisma({ patient: { id: "p1" }, ...found }), { entitlements: { isEntitled: async () => true } });
    const body = { clinicId: "c1", patientId: "p1", clinicianId: "u2", label: "x", sessionCount: 4 };
    await notFound(mk({ user: { id: "u2" } }).createPhysioPlan(T, body));
    await notFound(mk({ clinic: { id: "c1" } }).createPhysioPlan(T, body));
  });
  it("messaging send: patient and appointment must belong to the tenant", async () => {
    const body = { channel: MessageChannel.SMS, toPhone: "+200000000", body: "x" };
    await notFound(make(MessagingService, fakePrisma()).queueMessage(T, { ...body, patientId: "foreign-p" }));
    await notFound(make(MessagingService, fakePrisma()).queueMessage(T, { ...body, appointmentId: "foreign-a" }));
  });
  it("consent evaluate: a foreign subject keeps the deny decision but is never stored as a subject reference", async () => {
    const writes: { model: string; op: string; data: unknown }[] = [];
    const svc = make(PassportConsentService, fakePrisma({}, writes));
    const d = await svc.evaluate(T, user, { subjectPatientId: "foreign-p", purpose: "TREATMENT", resource: "ENCOUNTER", action: "READ", channel: "STAFF" } as never);
    assert.deepEqual(d, { allow: false, reason: "NO_GRANT" });
    const ev = writes.find((w) => w.model === "passportConsentEvent");
    assert.equal((ev?.data as { subjectPatientId: unknown }).subjectPatientId, null);
  });
  it("passport invite: patient must belong to the tenant", async () => {
    await notFound(make(PassportPortalService, fakePrisma()).recordInvite(T, desk, { patientId: "foreign-p", touchpoint: "RECEPTION", channel: "SMS" }));
  });
  it("family link: the other patient must belong to the tenant; two own patients still link", async () => {
    const svc = (rows: unknown[]) => make(Patient360Service, fakePrisma({ patient: rows }));
    await notFound(svc([{ id: "p1" }]).addFamilyLink(T, "p1", { toPatientId: "foreign-p", relation: "SPOUSE" as never }));
    await assert.rejects(svc([{ id: "p1" }, { id: "p2" }]).addFamilyLink(T, "p1", { toPatientId: "p2", relation: "SPOUSE" as never }), /WRITE REACHED patientFamilyLink\.create/);
  });
  it("scheduling: appointment type clinic, availability clinic/clinician and waitlist type must belong to the tenant", async () => {
    const mk = (found: Found) => make(SchedulingService, fakePrisma(found), { clinicianVerification: {} });
    await notFound(mk({}).upsertAppointmentType(T, { nameEn: "x", clinicId: "foreign-c" }));
    await notFound(mk({ clinic: { id: "c1" } }).upsertAvailability(T, { clinicId: "c1", clinicianId: "foreign-u", weekJson: {} }));
    await notFound(mk({ user: { id: "u1" } }).upsertAvailability(T, { clinicId: "foreign-c", clinicianId: "u1", weekJson: {} }));
    await notFound(mk({ clinic: { id: "c1" }, patient: { id: "p1" } }).createWaitlist(T, { clinicId: "c1", patientId: "p1", appointmentTypeId: "foreign-t" }));
  });
});
