import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { UserRole } from "@prisma/client";
import { randomUUID } from "node:crypto";
import type { JwtUser } from "../auth/jwt-user";
import { hasAnyRole } from "../common/effective-roles";
import { PrismaService } from "../prisma/prisma.service";
import { ChangeCenter, type Change, type FieldClass, type Ports, type Recipient } from "./sync-change.core";

const FRONT: UserRole[] = [UserRole.RECEPTIONIST, UserRole.CALL_CENTER, UserRole.CLINIC_ADMIN, UserRole.BRANCH_MANAGER, UserRole.GROUP_ADMIN, UserRole.GROUP_SUPERVISOR];
const CLINICIAN: UserRole[] = [UserRole.PHYSICIAN, UserRole.NURSE];
const IDENTITY_REVIEWERS: UserRole[] = [UserRole.CLINIC_ADMIN, UserRole.BRANCH_MANAGER, UserRole.GROUP_ADMIN];
/** Consent resource and (for demographics) field a recipient must have been granted for each field class. */
const CONSENT_FOR: Record<FieldClass, { resource: string; field?: string }> = {
  PHONE: { resource: "DEMOGRAPHICS", field: "phone" }, EMAIL: { resource: "DEMOGRAPHICS", field: "email" }, IDENTITY_NAME: { resource: "DEMOGRAPHICS", field: "name" },
  ADDRESS: { resource: "DEMOGRAPHICS", field: "address" }, INSURANCE: { resource: "DOCUMENT" }, ALLERGY: { resource: "REPORT" }, OTHER_CLINICAL: { resource: "REPORT" },
};

/**
 * V2 section 06 on Postgres. The pure ChangeCenter decides; this service loads a snapshot (recipient revisions, live consent), runs it, and persists the whole
 * change with a compare-and-set on `version`. Delivery is a write to the recipient's inbox (PassportV2ChangeInbox): the recipient facility reviews and applies
 * it, nothing is overwritten. Real cross-product transport (g1 SDK / Messaging Hub) is a separate port that has not landed: DEFERRED.
 */
@Injectable()
export class PassportV2G2ChangesService {
  constructor(private readonly prisma: PrismaService) {}
  private assertRole(u: JwtUser, roles: UserRole[]): void { if (!u.isTenantOwner && !hasAnyRole(u, roles)) throw new ForbiddenException("Not allowed"); }

  private async load(tenantId: string, id: string): Promise<{ row: NonNullable<Awaited<ReturnType<PrismaService["passportV2Change"]["findFirst"]>>>; change: Change }> {
    const row = await this.prisma.passportV2Change.findFirst({ where: { id, tenantId } });
    if (!row) throw new NotFoundException();
    return { row, change: row.state as unknown as Change };
  }
  private async save(tenantId: string, row: { id: string; version: number }, c: Change): Promise<void> {
    const w = await this.prisma.passportV2Change.updateMany({ where: { id: row.id, tenantId, version: row.version }, data: { state: c as never, status: c.status, version: row.version + 1 } });
    if (w.count !== 1) throw new BadRequestException("STALE_VERSION");
  }

  /** Snapshot-backed ports. `writes` collects inbox rows to persist once the core has decided. */
  private async ports(tenantId: string, c: { subject: string; field: string; fieldClass: FieldClass }, recipients: string[], now: number, writes: { recipient: string; value: string; revision: number }[]): Promise<Ports> {
    const inbox = await this.prisma.passportV2ChangeInbox.findMany({ where: { tenantId, subjectPatientId: c.subject, field: c.field, recipient: { in: recipients } }, orderBy: { revision: "desc" } });
    const clinics = await this.prisma.clinic.findMany({ where: { tenantId, id: { in: recipients } }, select: { id: true, recordStatus: true } });
    const online = new Set(clinics.filter((x) => x.recordStatus === "ACTIVE").map((x) => x.id)); // an inactive facility cannot receive: it is the "offline" case
    const state = new Map<string, Recipient>();
    for (const r of recipients) { const last = inbox.find((i) => i.recipient === r); state.set(r, { id: r, revision: last?.revision ?? 0, value: last?.value ?? null, online: online.has(r) }); }
    const grants = await this.prisma.passportConsentGrant.findMany({ where: { tenantId, subjectPatientId: c.subject, status: "ACTIVE", facilityId: { in: recipients } }, select: { facilityId: true, items: true, expiresAt: true } });
    const need = CONSENT_FOR[c.fieldClass];
    const allowed = new Set(grants.filter((g) => (!g.expiresAt || g.expiresAt.getTime() > now) && ((g.items as { resource: string; fields?: string[] }[]) ?? []).some((it) => it.resource.split(":")[0] === need.resource && (!need.field || (it.fields ?? []).includes(need.field)))).map((g) => g.facilityId as string));
    return {
      now: () => now,
      consentAllows: (_s, _f, r) => allowed.has(r),
      recipient: (id) => state.get(id),
      deliver: (id, d) => {
        const r = state.get(id); if (!r) return { status: "REJECT", reason: "UNKNOWN_RECIPIENT" };
        if (!r.online) return { status: "OFFLINE" };
        if (d.baseRevision !== r.revision) return { status: "CONFLICT", currentRevision: r.revision };
        const revision = r.revision + 1; writes.push({ recipient: id, value: d.newValue, revision }); r.revision = revision; r.value = d.newValue;
        return { status: "OK", newRevision: revision };
      },
    };
  }

  async propose(tenantId: string, u: JwtUser, d: { subjectPatientId: string; field: string; fieldClass: FieldClass; newValue: string; baseRevision: number; sourceOfTruth: string; selectedRecipients: string[]; patientAuthorizedRecipients: string[] }): Promise<{ id: string; status: string }> {
    this.assertRole(u, FRONT);
    if (!(await this.prisma.patient.count({ where: { id: d.subjectPatientId, tenantId, deletedAt: null } }))) throw new NotFoundException();
    const clinics = await this.prisma.clinic.count({ where: { tenantId, id: { in: [...d.selectedRecipients, d.sourceOfTruth] } } });
    if (clinics !== new Set([...d.selectedRecipients, d.sourceOfTruth]).size) throw new BadRequestException("RECIPIENT_NOT_IN_TENANT");
    const cc = new ChangeCenter({ now: () => Date.now(), consentAllows: () => false, recipient: () => undefined, deliver: () => ({ status: "OFFLINE" }) });
    const c = cc.propose({ subject: d.subjectPatientId, field: d.field, fieldClass: d.fieldClass, oldValue: null, newValue: d.newValue, baseRevision: d.baseRevision, sourceOfTruth: d.sourceOfTruth, proposedBy: u.userId, selectedRecipients: d.selectedRecipients, patientAuthorizedRecipients: d.patientAuthorizedRecipients });
    const id = `chg_${randomUUID()}`; c.id = id;
    await this.prisma.passportV2Change.create({ data: { id, tenantId, subjectPatientId: d.subjectPatientId, field: d.field, status: c.status, state: c as never, createdBy: u.userId } });
    return { id, status: c.status };
  }

  /** `as` is derived from the caller's real roles; PATIENT and SYSTEM reviews are recorded only as assisted/evidenced by a front-desk caller and are UNVERIFIED against a patient session. */
  async review(tenantId: string, u: JwtUser, id: string, d: { approve: boolean; patientConfirmed?: boolean; contactReverified?: boolean }): Promise<{ status: string }> {
    const { row, change } = await this.load(tenantId, id);
    const kind = change.review.kind;
    let role: "SYSTEM" | "STAFF_IDENTITY" | "PATIENT" | "CLINICIAN";
    if (kind === "PROFESSIONAL_REVIEW") { this.assertRole(u, CLINICIAN); role = "CLINICIAN"; }
    else if (kind === "IDENTITY_REVIEW") { this.assertRole(u, IDENTITY_REVIEWERS); role = "STAFF_IDENTITY"; }
    else if (kind === "PATIENT_CONFIRM") { this.assertRole(u, FRONT); if (!d.patientConfirmed) throw new BadRequestException("PATIENT_CONFIRMATION_REQUIRED"); role = "PATIENT"; }
    else { this.assertRole(u, FRONT); if (!d.contactReverified) throw new BadRequestException("CONTACT_REVERIFICATION_REQUIRED"); role = "SYSTEM"; }
    const cc = new ChangeCenter({ now: () => Date.now(), consentAllows: () => false, recipient: () => undefined, deliver: () => ({ status: "OFFLINE" }) });
    cc.review(change, u.userId, role, d.approve);
    await this.save(tenantId, row, change);
    return { status: change.status };
  }

  private async run(tenantId: string, id: string, fn: (cc: ChangeCenter, c: Change) => void): Promise<Change> {
    const { row, change } = await this.load(tenantId, id);
    const writes: { recipient: string; value: string; revision: number }[] = [];
    const ports = await this.ports(tenantId, { subject: change.subject, field: change.field, fieldClass: change.fieldClass }, Object.keys(change.deliveries), Date.now(), writes);
    const cc = new ChangeCenter(ports);
    fn(cc, change);
    try {
      for (const w of writes) await this.prisma.passportV2ChangeInbox.create({ data: { tenantId, recipient: w.recipient, subjectPatientId: change.subject, field: change.field, value: w.value, revision: w.revision, changeId: change.id } });
    } catch {
      // another delivery took the revision first: the unique index decides, this recipient becomes a conflict
      for (const w of writes) { const dl = change.deliveries[w.recipient]; if (dl && dl.disposition === "DELIVERED") { dl.disposition = "CONFLICT"; dl.reason = "REVISION_TAKEN"; } }
    }
    await this.save(tenantId, row, change);
    return change;
  }
  async dispatch(tenantId: string, u: JwtUser, id: string): Promise<unknown> { this.assertRole(u, FRONT); const cc = await this.run(tenantId, id, (c, ch) => { c.dispatch(ch); }); return this.report(cc); }
  async retry(tenantId: string, u: JwtUser, id: string, recipient: string): Promise<unknown> { this.assertRole(u, FRONT); return this.report(await this.run(tenantId, id, (c, ch) => { c.retry(ch, recipient); })); }
  async resolve(tenantId: string, u: JwtUser, id: string, recipient: string, keep: "INCOMING" | "RECIPIENT"): Promise<unknown> { this.assertRole(u, IDENTITY_REVIEWERS); return this.report(await this.run(tenantId, id, (c, ch) => { c.resolveConflict(ch, recipient, keep, u.userId); })); }
  async get(tenantId: string, u: JwtUser, id: string): Promise<unknown> { this.assertRole(u, FRONT); return this.report((await this.load(tenantId, id)).change); }
  async list(tenantId: string, u: JwtUser, patientId: string): Promise<unknown[]> {
    this.assertRole(u, FRONT);
    const rows = await this.prisma.passportV2Change.findMany({ where: { tenantId, subjectPatientId: patientId }, orderBy: { createdAt: "desc" }, take: 50 });
    return rows.map((r) => ({ id: r.id, field: r.field, status: r.status, createdAt: r.createdAt }));
  }
  private report(c: Change): unknown {
    return { id: c.id, field: c.field, fieldClass: c.fieldClass, status: c.status, review: c.review, recipients: Object.values(c.deliveries).map((d) => ({ recipient: d.recipient, disposition: d.disposition, reason: d.reason, attempts: d.attempts })), history: c.history };
  }
}
