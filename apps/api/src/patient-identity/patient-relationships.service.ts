import { BadRequestException, ConflictException, Injectable, NotFoundException, Optional } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { dependentTransitionDue, isMinorForCountry, type DelegationScope } from "@kiorly/patient-identity";
import { AuditService } from "../audit/audit.service";
import type { JwtUser } from "../auth/jwt-user";
import { PatientsService } from "../patients/patients.service";
import { PrismaService } from "../prisma/prisma.service";
import type { CanActDto, CreateRelationshipDto } from "./dto/relationship.dto";
import { IdentityEventsService } from "./identity-events.service";
import { IdentityMatchService } from "./identity-match.service";
import { actorMay, grantsOf, linkStatus, ROLE_TO_FAMILY_RELATION, validateDelegation } from "./relationship-policy";
import type { RelationshipType } from "@kiorly/patient-identity";

const personSelect = { id: true, mrn: true, firstNameEn: true, lastNameEn: true, firstNameAr: true, lastNameAr: true, dob: true } as const;
const isoDay = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : null);

/**
 * Delegated access between patients (guardian, caregiver, emergency contact, prescription collector) on top of PatientFamilyLink.
 * `fromPatient` acts, `toPatient` is the patient. Scopes are explicit grants with optional expiry; a link can be revoked. A shared phone or household is never a relationship.
 */
@Injectable()
export class PatientRelationshipsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly patients: PatientsService,
    private readonly match: IdentityMatchService,
    private readonly audit: AuditService,
    @Optional() private readonly events?: IdentityEventsService,
  ) {}

  private async person(tenantId: string, id: string) {
    const p = await this.prisma.patient.findFirst({ where: { id, tenantId, deletedAt: null }, select: personSelect });
    if (!p) throw new NotFoundException("Patient not found");
    return p;
  }

  private name = (p: { firstNameEn: string; lastNameEn: string; firstNameAr: string | null; lastNameAr: string | null }) => ({ nameEn: `${p.firstNameEn} ${p.lastNameEn}`.trim(), nameAr: `${p.firstNameAr ?? ""} ${p.lastNameAr ?? ""}`.trim() || null });

  async list(tenantId: string, user: JwtUser, patientId: string, now = new Date()) {
    await this.patients.getById(tenantId, patientId, user); // tenant + branch scope
    const country = await this.match.marketCountry(tenantId);
    const me = await this.person(tenantId, patientId);
    const rows = await this.prisma.patientFamilyLink.findMany({
      where: { tenantId, OR: [{ toPatientId: patientId }, { fromPatientId: patientId }], roles: { isEmpty: false } },
      include: { fromPatient: { select: personSelect }, toPatient: { select: personSelect } },
      orderBy: { createdAt: "desc" },
    });
    const dob = me.dob ? me.dob.toISOString().slice(0, 10) : null;
    const minor = isMinorForCountry(dob, now, country);
    const transition = dob ? dependentTransitionDue(dob, now, country === "EG" ? 18 : 18) : null;
    const view = (l: (typeof rows)[number]) => {
      const other = l.toPatientId === patientId ? l.fromPatient : l.toPatient;
      return {
        id: l.id, direction: l.toPatientId === patientId ? "ACTS_FOR_THIS_PATIENT" : "THIS_PATIENT_ACTS_FOR",
        person: { id: other.id, mrn: other.mrn, ...this.name(other) }, roles: l.roles, grants: grantsOf(l.grantsJson),
        status: linkStatus(l, now), startsAt: l.startsAt, endsAt: l.endsAt, revokedAt: l.revokedAt, createdAt: l.createdAt,
      };
    };
    const items = rows.map(view);
    const guardianActive = items.some((i) => i.direction === "ACTS_FOR_THIS_PATIENT" && i.status === "ACTIVE" && i.roles.some((r) => r === "PARENT" || r === "LEGAL_GUARDIAN"));
    return {
      patientId, isMinor: minor, dependentTransition: transition ? { due: transition.due, transitionDate: transition.transitionDate, daysUntil: transition.daysUntil } : null,
      /** Guardian access to an adult must be reviewed: the engine says the age of majority has been reached. */
      guardianReviewDue: guardianActive && transition?.due === true,
      items,
    };
  }

  async create(tenantId: string, user: JwtUser, patientId: string, body: CreateRelationshipDto, now = new Date()) {
    await this.patients.getById(tenantId, patientId, user);
    if (body.relatedPatientId === patientId) throw new BadRequestException({ code: "RELATIONSHIP_SELF", message: "A patient cannot be related to themselves" });
    const patient = await this.person(tenantId, patientId);
    const actor = await this.person(tenantId, body.relatedPatientId); // same tenant only: another tenant's id is a 404
    const country = await this.match.marketCountry(tenantId);
    const problems = validateDelegation({
      roles: body.roles, grants: body.grants, now, country, startsAt: body.startsAt, endsAt: body.endsAt,
      patientDob: isoDay(patient.dob), actorDob: isoDay(actor.dob),
    });
    if (problems.length) throw new BadRequestException({ code: "RELATIONSHIP_INVALID", message: "This delegation is not allowed", problems });
    const roles = [...new Set(body.roles)] as RelationshipType[];
    const relation = ROLE_TO_FAMILY_RELATION[roles[0]!];
    const grants = body.grants.map((g) => ({ scope: g.scope, ...(g.expiresAt ? { expiresAt: new Date(g.expiresAt).toISOString() } : {}) }));
    const data = { roles, grantsJson: grants as Prisma.InputJsonValue, startsAt: body.startsAt ? new Date(body.startsAt) : null, endsAt: body.endsAt ? new Date(body.endsAt) : null, revokedAt: null, revokedByUserId: null, createdByUserId: user.userId };
    const existing = await this.prisma.patientFamilyLink.findUnique({ where: { tenantId_fromPatientId_toPatientId_relation: { tenantId, fromPatientId: actor.id, toPatientId: patient.id, relation } } });
    if (existing && existing.roles.length > 0 && !existing.revokedAt && linkStatus(existing, now) === "ACTIVE") throw new ConflictException({ code: "RELATIONSHIP_EXISTS", message: "An active delegation already exists for this pair; revoke it first" });
    const row = existing
      ? await this.prisma.patientFamilyLink.update({ where: { id: existing.id }, data })
      : await this.prisma.patientFamilyLink.create({ data: { tenantId, fromPatientId: actor.id, toPatientId: patient.id, relation, ...data } });
    await this.audit.recordEvent({ tenantId, actorId: user.userId, clinicId: null, action: "PATIENT_RELATIONSHIP_GRANTED", resource: "PatientFamilyLink", resourceId: row.id, metadata: { roles, scopes: grants.map((g) => g.scope), expiring: grants.some((g) => "expiresAt" in g), reactivated: Boolean(existing) } });
    for (const role of roles) await this.events?.emit("PatientRelationshipCreated", { tenantId, actorId: user.userId, resourceId: patientId }, { patientId, relatedPersonId: actor.id, relationshipType: role });
    return (await this.list(tenantId, user, patientId, now)).items.find((i) => i.id === row.id)!;
  }

  async revoke(tenantId: string, user: JwtUser, patientId: string, linkId: string) {
    await this.patients.getById(tenantId, patientId, user);
    const link = await this.prisma.patientFamilyLink.findFirst({ where: { id: linkId, tenantId, OR: [{ toPatientId: patientId }, { fromPatientId: patientId }], roles: { isEmpty: false } } });
    if (!link) throw new NotFoundException("Delegation not found");
    if (!link.revokedAt) {
      await this.prisma.patientFamilyLink.update({ where: { id: linkId }, data: { revokedAt: new Date(), revokedByUserId: user.userId } });
      await this.audit.recordEvent({ tenantId, actorId: user.userId, clinicId: null, action: "PATIENT_RELATIONSHIP_REVOKED", resource: "PatientFamilyLink", resourceId: linkId, metadata: { roles: link.roles } });
    }
    return { id: linkId, revoked: true };
  }

  /** Can this patient act for another on a scope right now? Used by booking, prescription collection and the UI. */
  async canAct(tenantId: string, user: JwtUser, patientId: string, body: CanActDto, now = new Date()) {
    await this.patients.getById(tenantId, patientId, user);
    await this.person(tenantId, body.actorPatientId);
    const links = await this.prisma.patientFamilyLink.findMany({ where: { tenantId, fromPatientId: body.actorPatientId, toPatientId: patientId, roles: { isEmpty: false } } });
    const r = actorMay(links, body.actorPatientId, patientId, body.scope as DelegationScope, now);
    return { allowed: r.allowed, relation: r.relation, code: r.code, scope: body.scope };
  }
}
