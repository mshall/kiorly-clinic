import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import type { JwtUser } from "../auth/jwt-user";
import { effectiveRoles } from "../common/effective-roles";
import { fetchClinicScopeIds } from "../common/clinic-scope";
import { PrismaService } from "../prisma/prisma.service";
import { buildOverview, type Channel, type Fact, type Overview } from "./patient360.core";

const iso = (d: Date | null | undefined): string => (d ? d.toISOString() : "");

/**
 * V2 section 02: Patient 360 loaders. Facts are loaded for one patient and one facility context chosen by the caller and validated on the server
 * (clinic belongs to the tenant, and a clinic-scoped admin may only name a clinic in their scope). Everything then goes through `buildOverview`, the only
 * place that decides visibility, so API, export and print cannot disagree. Every read is audited.
 */
@Injectable()
export class PassportV2G2PatientService {
  constructor(private readonly prisma: PrismaService) {}

  private async facility(tenantId: string, u: JwtUser, clinicId: string): Promise<{ id: string; name: string }> {
    const clinic = await this.prisma.clinic.findFirst({ where: { id: clinicId, tenantId }, select: { id: true, nameEn: true } });
    if (!clinic) throw new NotFoundException();
    const scope = await fetchClinicScopeIds(this.prisma, tenantId, u);
    if (scope && !scope.includes(clinic.id)) throw new ForbiddenException("Not allowed");
    return { id: clinic.id, name: clinic.nameEn };
  }

  async facts(tenantId: string, patientId: string): Promise<{ facts: Fact[]; patient: { id: string; mrn: string; firstNameEn: string; lastNameEn: string } }> {
    const patient = await this.prisma.patient.findFirst({ where: { id: patientId, tenantId, deletedAt: null }, select: { id: true, mrn: true, firstNameEn: true, lastNameEn: true, phone: true, updatedAt: true, createdAt: true } });
    if (!patient) throw new NotFoundException();
    const [appts, encs, invoices, payments, orders, grants] = await Promise.all([
      this.prisma.appointment.findMany({ where: { tenantId, patientId }, orderBy: { startsAt: "desc" }, take: 20, select: { id: true, clinicId: true, startsAt: true, status: true, updatedAt: true } }),
      this.prisma.encounter.findMany({ where: { tenantId, patientId }, orderBy: { createdAt: "desc" }, take: 20, select: { id: true, clinicId: true, status: true, visitType: true, chiefComplaint: true, assessment: true, finalizedAt: true, updatedAt: true, diagnoses: { select: { descriptionEn: true, icd10Code: true } } } }),
      this.prisma.invoice.findMany({ where: { tenantId, patientId }, orderBy: { issueDate: "desc" }, take: 20, select: { id: true, clinicId: true, invoiceNumber: true, currency: true, issueDate: true, updatedAt: true, lines: { select: { amountPaid: true } } } }),
      this.prisma.billingPayment.findMany({ where: { tenantId, patientId, invoiceId: { not: null } }, select: { invoiceId: true, totalAmount: true } }),
      this.prisma.clinicalOrder.findMany({ where: { tenantId, patientId }, orderBy: { createdAt: "desc" }, take: 20, select: { id: true, clinicId: true, kind: true, status: true, resultsReadyAt: true, updatedAt: true } }),
      this.prisma.passportConsentGrant.findMany({ where: { tenantId, subjectPatientId: patientId, status: "ACTIVE" }, take: 50, select: { id: true, facilityId: true, purpose: true, items: true, expiresAt: true, createdAt: true } }),
    ]);
    const facts: Fact[] = [];
    for (const a of appts) facts.push({ id: `appt:${a.id}`, section: "BOOKINGS", sensitivity: "ADMIN", provenance: "CLINICIAN_ISSUED", source: "clinic", updatedAt: iso(a.updatedAt), facilityId: a.clinicId, label: "Appointment", data: { startsAt: iso(a.startsAt), status: a.status } });
    for (const e of encs) facts.push({ id: `enc:${e.id}`, section: "VISITS", sensitivity: "ADMIN", provenance: "CLINICIAN_ISSUED", source: "clinic", updatedAt: iso(e.updatedAt), facilityId: e.clinicId, label: "Visit", data: { status: e.status, visitType: e.visitType, finalizedAt: iso(e.finalizedAt), chiefComplaint: e.chiefComplaint, assessment: e.assessment, diagnoses: e.diagnoses.map((d) => `${d.icd10Code} ${d.descriptionEn}`) }, clinicalFields: ["chiefComplaint", "assessment", "diagnoses"] });
    for (const e of encs) if (e.diagnoses.length) facts.push({ id: `dx:${e.id}`, section: "CLINICAL", sensitivity: "CLINICAL", provenance: "CLINICIAN_ISSUED", source: "clinic", updatedAt: iso(e.updatedAt), facilityId: e.clinicId, label: "Diagnoses", data: { diagnoses: e.diagnoses.map((d) => `${d.icd10Code} ${d.descriptionEn}`) } });
    const paid = new Map<string, number>();
    for (const p of payments) paid.set(p.invoiceId as string, (paid.get(p.invoiceId as string) ?? 0) + Number(p.totalAmount));
    // Assumption (UNVERIFIED): the invoice line field `amountPaid` is the line amount billed; the balance is lines minus recorded payments.
    for (const i of invoices) { const billed = i.lines.reduce((s, l) => s + Number(l.amountPaid), 0); const p = paid.get(i.id) ?? 0; facts.push({ id: `inv:${i.id}`, section: "BALANCES", sensitivity: "FINANCIAL", provenance: "CLINICIAN_ISSUED", source: "clinic", updatedAt: iso(i.updatedAt), facilityId: i.clinicId, label: "Invoice", data: { invoiceNumber: i.invoiceNumber, currency: i.currency, billed, paid: p, due: Math.max(0, billed - p) } }); }
    for (const o of orders) {
      facts.push({ id: `ord:${o.id}`, section: "SERVICE_REQUESTS", sensitivity: "CLINICAL", provenance: "CLINICIAN_ISSUED", source: o.kind === "LAB" ? "lab" : "imaging", updatedAt: iso(o.updatedAt), facilityId: o.clinicId, label: o.kind, data: { status: o.status } });
      if (o.status === "RESULTS_READY") facts.push({ id: `doc:${o.id}`, section: "DOCUMENTS", sensitivity: "CLINICAL", provenance: "CLINICIAN_ISSUED", source: o.kind === "LAB" ? "lab" : "imaging", updatedAt: iso(o.updatedAt), facilityId: o.clinicId, label: `${o.kind} result`, data: { readyAt: iso(o.resultsReadyAt) } });
    }
    for (const g of grants) facts.push({ id: `grant:${g.id}`, section: "GRANTS", sensitivity: "ADMIN", provenance: "SELF_REPORTED", source: "consent", updatedAt: iso(g.createdAt), facilityId: g.facilityId ?? "", label: "Consent grant", data: { purpose: g.purpose, resources: ((g.items as { resource: string }[]) ?? []).map((i) => i.resource.split(":")[0]), expiresAt: iso(g.expiresAt) } });
    return { facts, patient };
  }

  /** `channel` is accepted and recorded but never relaxes a rule. */
  async overview(tenantId: string, u: JwtUser, patientId: string, clinicId: string | undefined, channel: Channel): Promise<{ overview: Overview; patient: { id: string; mrn: string; name: string } }> {
    if (!clinicId) throw new BadRequestException("clinicId required");
    const fac = await this.facility(tenantId, u, clinicId);
    const { facts, patient } = await this.facts(tenantId, patientId);
    const roles = effectiveRoles(u) as string[];
    // Grants without a facility are tenant-wide metadata about the patient's own consents; they are shown, never the other facility's clinical rows.
    const ov = buildOverview(facts.map((f) => (f.section === "GRANTS" && !f.facilityId ? { ...f, facilityId: fac.id } : f)), { userId: u.userId, roles, facilityId: fac.id }, { link: { verification: "LOCAL_RECORD", linkStatus: "LOCAL", provider: fac.name, branch: fac.id }, channel });
    await this.prisma.auditLog.create({ data: { tenantId, actorId: u.userId, clinicId: fac.id, action: `PASSPORT_V2_360_${channel}`, resource: "Patient", resourceId: patient.id, patientId: patient.id, patientMrn: patient.mrn, metadata: { roleGroup: ov.roleGroup, sections: ov.navigation } as never } });
    return { overview: ov, patient: { id: patient.id, mrn: patient.mrn, name: `${patient.firstNameEn} ${patient.lastNameEn}` } };
  }
}
