import { ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { UserRole } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { hasAnyRole } from "../common/effective-roles";
import { PrismaService } from "../prisma/prisma.service";
import { actionsAllowed, present, type Card } from "./cards.core";
import { position } from "./entitlement.core";

const STAFF: UserRole[] = [UserRole.RECEPTIONIST, UserRole.CALL_CENTER, UserRole.CLINIC_ADMIN, UserRole.BRANCH_MANAGER, UserRole.GROUP_ADMIN, UserRole.GROUP_SUPERVISOR];

/**
 * P14. Cards are a read projection built on request from the local sources, so there is no stored copy to go stale or to outlive a revocation.
 * Included here: passport, appointment, receipt, package, session. Document and insurance cards need the ps-04 consent engine and the Marketplace coverage service: they are
 * part of the card contract (cards.core) but not served by this slice.
 */
@Injectable()
export class CardsService {
  constructor(private readonly prisma: PrismaService) {}
  async forPatient(tenantId: string, u: JwtUser, patientId: string, o: { sharedDevice?: boolean } = {}, now = new Date()) {
    if (!u.isTenantOwner && !hasAnyRole(u, STAFF)) throw new ForbiddenException("Not allowed");
    const p = await this.prisma.patient.findFirst({ where: { id: patientId, tenantId }, select: { id: true, firstNameEn: true, lastNameEn: true } });
    if (!p) throw new NotFoundException("Patient not found");
    const name = `${p.firstNameEn} ${p.lastNameEn}`.trim();
    const t = now.toISOString();
    const org = await this.prisma.tenant.findFirst({ where: { id: tenantId }, select: { name: true } }).catch(() => null);
    const issuer = (org as { name?: string } | null)?.name ?? "Kiorly";
    const cards: Card[] = [{ id: `passport:${p.id}`, kind: "PASSPORT", issuer, subjectRef: p.id, subjectLabel: name, status: "ACTIVE", expiresAt: null, refreshedAt: t, title: "Kiorly Passport", details: {} }];
    const [ents, rcs, appts] = await Promise.all([
      this.prisma.passportV2Entitlement.findMany({ where: { tenantId, OR: [{ ownerPatientId: p.id }, { familyPatientIds: { has: p.id } }] }, orderBy: { createdAt: "desc" }, take: 25 }),
      this.prisma.passportV2Receipt.findMany({ where: { tenantId, invoiceId: { in: (await this.prisma.invoice.findMany({ where: { tenantId, patientId: p.id }, select: { id: true }, take: 100 })).map((i) => i.id) } }, orderBy: { issuedAt: "desc" }, take: 10 }),
      this.prisma.appointment.findMany({ where: { tenantId, patientId: p.id, startsAt: { gte: now }, status: "SCHEDULED" }, orderBy: { startsAt: "asc" }, take: 5, select: { id: true, startsAt: true, clinicId: true } }),
    ]);
    for (const e of ents) {
      const pos = position({ totalUnits: e.totalUnits, redeemedUnits: e.redeemedUnits, heldUnits: e.heldUnits, voidedUnits: e.voidedUnits });
      const status = e.status === "ACTIVE" ? "ACTIVE" : e.status === "FROZEN" ? "FROZEN" : e.status === "EXHAUSTED" ? "EXHAUSTED" : e.status === "EXPIRED" ? "EXPIRED" : "REVOKED";
      cards.push({ id: `package:${e.id}`, kind: "PACKAGE", issuer, subjectRef: e.ownerPatientId, subjectLabel: name, status, expiresAt: e.expiresAt?.toISOString() ?? null, refreshedAt: e.updatedAt.toISOString(), title: "Package", details: { unitsTotal: pos.totalUnits, unitsAvailable: pos.availableUnits, unitsHeld: pos.heldUnits, unitsRedeemed: pos.redeemedUnits, validUntil: e.expiresAt?.toISOString().slice(0, 10) ?? null } });
    }
    for (const r of rcs) cards.push({ id: `receipt:${r.id}`, kind: "RECEIPT", issuer, subjectRef: p.id, subjectLabel: name, status: "ACTIVE", expiresAt: null, refreshedAt: r.issuedAt.toISOString(), title: r.kind === "REFUND" ? "Refund receipt" : "Receipt", details: { number: r.receiptNumber, state: r.state, date: r.issuedAt.toISOString().slice(0, 10) } });
    for (const a of appts) cards.push({ id: `appointment:${a.id}`, kind: "APPOINTMENT", issuer, subjectRef: p.id, subjectLabel: name, status: "ACTIVE", expiresAt: a.startsAt.toISOString(), refreshedAt: t, title: "Appointment", details: { date: a.startsAt.toISOString(), branch: a.clinicId } });
    return { generatedAt: t, sharedDevice: !!o.sharedDevice, cards: cards.map((c) => { const x = present(c, now, o); return { ...x, actionsAllowed: actionsAllowed(x) }; }) };
  }
}
