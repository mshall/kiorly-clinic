import { ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import type { JwtUser } from "../auth/jwt-user";
import { FeatureFlagsService } from "../feature-flags/feature-flags-public";
import { requireFeature } from "../feature-flags/feature-flags-public";
import { PrismaService } from "../prisma/prisma.service";
import { deskAssistEnabled, planCheckIn, planRegistrationFor, processDocument, unconfiguredPorts, type ApptRow } from "./desk-assist";
import type { CheckInPlanDto, DocumentIntakeDto, RegistrationPlanDto } from "./desk-assist.dto";

/** Staff decision support (V5.1). OFF unless RECEPTIONIST_ASSIST_ENABLED=true; read-only on patient data; every answer says which action staff should take, none performs it. */
@Injectable()
export class DeskAssistService {
  constructor(private readonly prisma: PrismaService, private readonly flags: FeatureFlagsService) {}

  private async gate(tenantId: string) {
    if (!deskAssistEnabled()) throw new NotFoundException({ code: "RECEPTIONIST_ASSIST_UNAVAILABLE", message: "Not available" });
    await requireFeature(this.flags, tenantId, "patients.kiosk").catch(() => { throw new ForbiddenException("Receptionist assist is not enabled for this organisation"); });
  }

  async checkInPlan(tenantId: string, _user: JwtUser, b: CheckInPlanDto) {
    await this.gate(tenantId);
    if (!(await this.prisma.clinic.findFirst({ where: { id: b.clinicId, tenantId }, select: { id: true } }))) throw new NotFoundException("Clinic not found");
    const now = new Date(), from = new Date(now.getTime() - 12 * 3600_000), to = new Date(now.getTime() + 24 * 3600_000);
    const rows = (await this.prisma.appointment.findMany({
      where: { tenantId, clinicId: b.clinicId, patientId: b.patientId, startsAt: { gte: from, lte: to } },
      select: { id: true, patientId: true, tenantId: true, clinicId: true, startsAt: true, status: true, queueTicketNumber: true }, take: 20,
    })) as ApptRow[];
    return { plan: planCheckIn({ presentedPatientId: b.patientId, rows, tenantId, clinicId: b.clinicId, now, intakeFieldsMissing: b.intakeFieldsMissing }), performsCheckIn: false };
  }

  async registrationPlan(tenantId: string, _user: JwtUser, b: RegistrationPlanDto) {
    await this.gate(tenantId);
    const phone = (b.phone ?? "").replace(/\D+/g, ""), nid = (b.nationalId ?? "").replace(/\D+/g, "");
    const or = [phone ? { phone: { contains: phone.slice(-9) } } : null, nid ? { nationalId: nid } : null].filter(Boolean) as object[];
    const local = or.length ? await this.prisma.patient.findMany({ where: { tenantId, OR: or }, select: { id: true, phone: true, nationalId: true }, take: 10 }) : [];
    return { plan: planRegistrationFor({ ...b, today: new Date().toISOString().slice(0, 10) }, local), createsPatient: false, mergesPatients: false };
  }

  /** Metadata only: the file itself is never accepted here. With no scanner or extractor configured every document is routed to a person; nothing is posted or sent to any authority. */
  async documentIntake(tenantId: string, _user: JwtUser, b: DocumentIntakeDto) {
    await this.gate(tenantId);
    const now = () => new Date().toISOString();
    return processDocument({ docRef: randomUUID(), orgRef: tenantId, filename: b.filename, mime: b.mime, sizeBytes: b.sizeBytes, sha256: b.sha256, receivedAt: now() }, unconfiguredPorts(tenantId, now));
  }
}
