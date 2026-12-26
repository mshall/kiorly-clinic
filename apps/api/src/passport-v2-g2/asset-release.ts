import type { PrismaService } from "../prisma/prisma.service";
import type { AssetKind, AssetStatus } from "./guest-claim.core";
import { carePlanSubjectOf } from "../nurse/nursing-owner-reads.contract";

/**
 * Release-status adapter (V2 section 04). Each source type that can back a guest claim implements this. The service never trusts a client for
 * release status: it asks the adapter, on every attempt and every access recheck.
 */
export interface AssetSubject { id: string; dob: Date | null; nationalId: string | null; phone: string }
export interface ResolvedAsset { asset: AssetStatus; subject: AssetSubject }
export interface ReleaseStatusAdapter {
  sourceType: string;
  kinds: readonly AssetKind[];
  resolve(prisma: PrismaService, tenantId: string, kind: AssetKind, sourceId: string): Promise<ResolvedAsset | null>;
}
const PATIENT_SELECT = { id: true, dob: true, nationalId: true, phone: true } as const;

/** Latest explicit release record for a source. No record means NOT_RELEASED. */
export async function latestRelease(prisma: PrismaService, tenantId: string, sourceType: string, sourceId: string): Promise<AssetStatus["releaseStatus"]> {
  const r = await prisma.passportV2AssetRelease.findFirst({ where: { tenantId, sourceType, sourceId }, orderBy: { createdAt: "desc" }, select: { status: true } });
  return (r?.status as AssetStatus["releaseStatus"] | undefined) ?? "NOT_RELEASED";
}

const invoice: ReleaseStatusAdapter = {
  sourceType: "INVOICE", kinds: ["RECEIPT", "PAYMENT", "ORDER"],
  async resolve(prisma, tenantId, _k, id) {
    const inv = await prisma.invoice.findFirst({ where: { id, tenantId }, select: { patient: { select: PATIENT_SELECT } } });
    return inv ? { asset: { releaseStatus: "RELEASED", financialStatus: "PAID" }, subject: inv.patient } : null;
  },
};
const appointment: ReleaseStatusAdapter = {
  sourceType: "APPOINTMENT", kinds: ["APPOINTMENT"],
  async resolve(prisma, tenantId, _k, id) {
    const a = await prisma.appointment.findFirst({ where: { id, tenantId }, select: { status: true, patient: { select: PATIENT_SELECT } } });
    // a cancelled appointment is still the guest's own record, but it is no longer an active booking to convert
    return a ? { asset: { releaseStatus: a.status === "CANCELLED" ? "WITHDRAWN" : "RELEASED" }, subject: a.patient } : null;
  },
};
const clinicalOrder: ReleaseStatusAdapter = {
  sourceType: "CLINICAL_ORDER", kinds: ["LAB_RESULT", "PUBLISHED_REPORT"],
  async resolve(prisma, tenantId, _k, id) {
    const o = await prisma.clinicalOrder.findFirst({ where: { id, tenantId }, select: { status: true, patient: { select: PATIENT_SELECT } } });
    if (!o) return null;
    const rel = await latestRelease(prisma, tenantId, "CLINICAL_ORDER", id);
    // results must be ready AND explicitly released by a clinician; either alone is not enough
    return { asset: { releaseStatus: o.status === "RESULTS_READY" ? rel : "NOT_RELEASED" }, subject: o.patient };
  },
};
const carePlan: ReleaseStatusAdapter = {
  sourceType: "CARE_PLAN", kinds: ["TREATMENT_PLAN"],
  async resolve(prisma, tenantId, _k, id) {
    const c = await carePlanSubjectOf(prisma, tenantId, id);
    const patient = c ? await prisma.patient.findFirst({ where: { id: c.patientId, tenantId, deletedAt: null }, select: PATIENT_SELECT }) : null;
    return c && patient ? { asset: { releaseStatus: await latestRelease(prisma, tenantId, "CARE_PLAN", id) }, subject: patient } : null;
  },
};
export const ADAPTERS: readonly ReleaseStatusAdapter[] = [invoice, appointment, clinicalOrder, carePlan];
export const adapterFor = (sourceType: string, kind: AssetKind): ReleaseStatusAdapter | null => ADAPTERS.find((a) => a.sourceType === sourceType && a.kinds.includes(kind)) ?? null;
