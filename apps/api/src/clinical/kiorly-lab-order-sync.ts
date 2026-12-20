import { Injectable, Logger } from "@nestjs/common";
import { ClinicalOrderKind } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import { MarketplaceFlagSnapshotService } from "../feature-flags/kiorly-flag-snapshot.service";
import { PrismaService } from "../prisma/prisma.service";
import type { LabSnapshotContent } from "./lab-order-snapshot";

export type TelemedicineSyncResult = { synced: boolean; reason?: string };

/** Pure: the body of Kiorly `POST /telemedicine/clinician/bookings/:id/lab-orders` from an issued snapshot. Null when Kiorly could not book it (a test without a catalogue code). */
export function telemedicineOrderBody(orderId: string, c: Pick<LabSnapshotContent, "tests" | "priority" | "collectionType" | "clinicalInfo" | "prescriber">, clinicianId: string): Record<string, unknown> | null {
  if (!c.tests.length || c.tests.some((t) => !(t.code ?? t.labTestCode))) return null;
  const p = c.prescriber as { displayName?: string; licenceNo?: string | null; licenceVerified?: boolean; profession?: string | null; specialty?: string | null };
  return {
    labOrderId: orderId,
    tests: c.tests.map((t) => ({ code: (t.labTestCode ?? t.code)!, nameEn: t.nameEn, ...(t.loincNum ? { loincNum: t.loincNum } : {}), ...(t.nameAr ? { nameAr: t.nameAr } : {}), ...(t.specimenType ? { specimenType: t.specimenType } : {}), ...(typeof t.fasting === "boolean" ? { fasting: t.fasting } : {}) })),
    priority: c.priority, collectionType: c.collectionType, ...(c.clinicalInfo ? { clinicalInfo: c.clinicalInfo } : {}),
    // the verification the Clinic itself performed travels as is; Kiorly refuses anything but `true`, and a missing licence is never filled in
    prescriber: { id: clinicianId, ...(p.displayName ? { name: p.displayName } : {}), ...(p.licenceNo ? { licenceNo: p.licenceNo } : {}), licenceVerified: p.licenceVerified === true, ...(p.profession ? { profession: String(p.profession).toUpperCase() } : {}), ...(p.specialty ? { specialty: p.specialty } : {}) },
  };
}

/**
 * L-P1-1 telemedicine: an order issued for a visit that came from a Kiorly telemedicine booking is also registered with Kiorly through its signed telemedicine route, carrying the
 * Clinic's own order id and the prescriber the Clinic verified. Best effort and never blocking: the LabOrderIssued event through the outbox remains the fallback path, and a failure is audited.
 */
@Injectable()
export class MarketplaceLabOrderSync {
  private readonly log = new Logger(MarketplaceLabOrderSync.name);
  constructor(private readonly prisma: PrismaService, private readonly flags: MarketplaceFlagSnapshotService, private readonly audit: AuditService) {}

  async pushTelemedicine(tenantId: string, orderId: string): Promise<TelemedicineSyncResult> {
    const order = await this.prisma.clinicalOrder.findFirst({ where: { id: orderId, tenantId, kind: ClinicalOrderKind.LAB }, select: { id: true, clinicId: true, patientId: true, encounter: { select: { appointment: { select: { id: true, externalReference: true, bookingSource: true, clinicianId: true, telehealthSession: { select: { id: true } } } } } } } });
    const appt = order?.encounter?.appointment;
    if (!order || !appt || appt.bookingSource !== "KIORLY_MARKETPLACE" || !appt.telehealthSession || !appt.externalReference || !appt.clinicianId) return { synced: false, reason: "NOT_A_KIORLY_TELEMEDICINE_VISIT" };
    const snap = await this.prisma.labOrderSnapshot.findFirst({ where: { tenantId, orderId, status: "ISSUED" }, orderBy: { version: "desc" } });
    if (!snap) return { synced: false, reason: "NOT_ISSUED" };
    const body = telemedicineOrderBody(orderId, JSON.parse(snap.canonicalJson) as LabSnapshotContent, appt.clinicianId);
    if (!body) { await this.record(tenantId, order, snap.version, "UNMAPPED_TESTS"); return { synced: false, reason: "UNMAPPED_TESTS" }; }
    try {
      const res = await this.flags.signedPost(`/api/v1/telemedicine/clinician/bookings/${encodeURIComponent(appt.externalReference)}/lab-orders`, body);
      if (!res) return { synced: false, reason: "KIORLY_NOT_CONFIGURED" };
      if (res.status >= 200 && res.status < 300) { await this.record(tenantId, order, snap.version, "SYNCED"); return { synced: true }; }
      const code = String(res.data?.code ?? `HTTP_${res.status}`).slice(0, 60);
      await this.record(tenantId, order, snap.version, code);
      return { synced: false, reason: code };
    } catch (e) {
      this.log.warn(`telemedicine lab order sync failed: ${(e as Error).message}`);
      await this.record(tenantId, order, snap.version, "UNREACHABLE");
      return { synced: false, reason: "UNREACHABLE" };
    }
  }

  private record(tenantId: string, order: { id: string; clinicId: string; patientId: string }, version: number, outcome: string) {
    return this.audit.recordEvent({ tenantId, actorId: null, clinicId: order.clinicId, action: "LAB_ORDER_KIORLY_TELEMEDICINE_SYNC", resource: "ClinicalOrder", resourceId: order.id, metadata: { version, outcome } });
  }
}
