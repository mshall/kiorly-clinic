import { Injectable, Logger, Optional } from "@nestjs/common";
import { credentialExpiry } from "@kiorly/engines";
import { Prisma, UserRole } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import { FeatureFlagsService } from "../feature-flags/feature-flags-public";
import { PrismaService } from "../prisma/prisma.service";

/** CM08 gate (see Docs/CM08_LICENCE_EXPIRY.md): the flag the founder-approved licence-expiry notices and the pre-sign warning sit behind. */
export const LICENCE_EXPIRY_FLAG = "clinic.credential_expiry_v2";
/** CM08: notice days before a registration's expiry (then expired). */
export const LICENCE_ALERT_DAYS = [60, 30, 7] as const;
const day = (d: Date) => d.toISOString().slice(0, 10);
const MANAGER_ROLES: UserRole[] = [UserRole.GROUP_ADMIN, UserRole.CLINIC_ADMIN, UserRole.BRANCH_MANAGER];

export type LicenceWarning = { registerCode: string; registrationNumberLast4: string; expiresOn: string; daysLeft: number; level: "WARNING" | "EXPIRED" };

/**
 * CM08 (founder-approved, WARN ONLY): professional registration (licence) expiry.
 *  - Daily: in-app notices (StaffInAppNotice, no outside message) to the clinician and the branch managers when a registration crosses 60, 30 or 7 days
 *    before expiry, and when it has expired. Each notice is raised once per registration, expiry date and threshold (DigestSendLog), so a renewal starts
 *    again.
 *  - Before signing: the signer's registrations that are expired or expire within 7 days, so the sign dialog can warn. Signing is NEVER blocked here;
 *    blocking is a separate founder decision that needs complete licence data.
 * The existing PRVER03 re-verification reminders (ClinicianVerification) are unchanged.
 */
@Injectable()
export class LicenceExpiryService {
  private readonly log = new Logger(LicenceExpiryService.name);
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService, @Optional() private readonly flags?: FeatureFlagsService) {}

  private async on(tenantId: string) {
    return this.flags ? this.flags.isEnabled(tenantId, LICENCE_EXPIRY_FLAG) : false; // no flag service: OFF (never notifies by accident)
  }

  private credentials(rows: { id: string; tenantId: string; userId: string; registerCode: string; registrationNumber: string; expiresAt: Date | null; status: string }[]): credentialExpiry.Credential[] {
    return rows.filter((r) => r.expiresAt).map((r) => ({ credentialId: r.id, orgRef: r.tenantId, staffRef: r.userId, kind: "PROFESSIONAL_LICENCE", issuer: r.registerCode, number: r.registrationNumber, status: r.status === "VERIFIED" ? "VERIFIED" : "UNVERIFIED", expiresOn: day(r.expiresAt!) }));
  }

  /** Branch managers of the clinician: the owner(s) and group admins, and clinic admins / branch managers whose branches include one the clinician works at. */
  private async recipients(tenantId: string, clinicianId: string): Promise<string[]> {
    const branches = (await this.prisma.clinicianAvailabilityTemplate.findMany({ where: { tenantId, clinicianId }, select: { clinicId: true } })).map((b) => b.clinicId);
    const managers = await this.prisma.user.findMany({
      where: { tenantId, deletedAt: null, OR: [{ isTenantOwner: true }, { role: UserRole.GROUP_ADMIN }, { role: { in: MANAGER_ROLES }, clinicAdminScopes: { some: { clinicId: { in: branches.length ? branches : ["-"] } } } }] },
      select: { id: true },
    });
    return [...new Set([clinicianId, ...managers.map((m) => m.id)])];
  }

  async runDaily(now = new Date()): Promise<{ notices: number }> {
    const today = day(now);
    const horizon = new Date(now.getTime() + (LICENCE_ALERT_DAYS[0] + 1) * 86_400_000);
    const rows = await this.prisma.professionalRegistration.findMany({ where: { expiresAt: { not: null, lte: horizon }, user: { deletedAt: null } }, select: { id: true, tenantId: true, userId: true, registerCode: true, registrationNumber: true, expiresAt: true, status: true, user: { select: { displayName: true } } } });
    const byTenant = new Map<string, typeof rows>();
    for (const r of rows) byTenant.set(r.tenantId, [...(byTenant.get(r.tenantId) ?? []), r]);
    let notices = 0;
    for (const [tenantId, list] of byTenant) {
      if (!(await this.on(tenantId))) continue;
      const alerts = credentialExpiry.expiryAlerts(this.credentials(list), tenantId, today, LICENCE_ALERT_DAYS);
      for (const a of alerts) {
        const reg = list.find((r) => r.id === a.credentialId)!;
        for (const uid of await this.recipients(tenantId, a.staffRef)) {
          try {
            await this.prisma.$transaction(async (tx) => {
              await tx.digestSendLog.create({ data: { tenantId, userId: uid, kind: "licence_expiry", periodKey: a.dedupeKey } });
              const expired = a.level === "EXPIRED";
              const name = reg.user.displayName;
              await tx.staffInAppNotice.create({
                data: {
                  tenantId, userId: uid, kind: expired ? "licence.expired" : "licence.expiring",
                  titleEn: expired ? "Professional licence expired" : "Professional licence expires soon",
                  titleAr: expired ? "انتهى ترخيص مزاولة المهنة" : "ترخيص مزاولة المهنة على وشك الانتهاء",
                  bodyEn: expired ? `${name}'s licence (${reg.registerCode}) expired on ${a.expiresOn}. Renew it and update the record.` : `${name}'s licence (${reg.registerCode}) expires on ${a.expiresOn}, in ${a.daysLeft} day(s).`,
                  bodyAr: expired ? `انتهى ترخيص ${name} (${reg.registerCode}) في ${a.expiresOn}. جدّده وحدّث السجل.` : `ينتهي ترخيص ${name} (${reg.registerCode}) في ${a.expiresOn}، بعد ${a.daysLeft} يوم.`,
                  metadata: { subjectUserId: a.staffRef, registrationId: reg.id, threshold: a.threshold, level: a.level } as Prisma.InputJsonValue,
                },
              });
            });
            notices++;
          } catch (e) {
            if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") continue; // already raised for this threshold
            throw e;
          }
        }
        await this.audit.recordEvent({ tenantId, actorId: null, clinicId: null, action: "licence.expiry_alert", resource: "ProfessionalRegistration", resourceId: reg.id, metadata: { threshold: a.threshold, level: a.level } });
      }
    }
    if (notices) this.log.log(`CM08 licence expiry: ${notices} notice(s)`);
    return { notices };
  }

  /** The signer's registrations that are expired or expire within 7 days (warn only; [] when the flag is OFF or no expiry is recorded). */
  async signingWarnings(tenantId: string, userId: string, now = new Date()): Promise<{ warnings: LicenceWarning[] }> {
    if (!(await this.on(tenantId))) return { warnings: [] };
    const today = day(now);
    const rows = await this.prisma.professionalRegistration.findMany({ where: { tenantId, userId, expiresAt: { not: null } }, select: { id: true, tenantId: true, userId: true, registerCode: true, registrationNumber: true, expiresAt: true, status: true } });
    const warnings = rows.flatMap((r) => {
      const daysLeft = Math.floor((Date.parse(`${day(r.expiresAt!)}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
      if (daysLeft > 7) return [];
      return [{ registerCode: r.registerCode, registrationNumberLast4: r.registrationNumber.slice(-4), expiresOn: day(r.expiresAt!), daysLeft, level: (daysLeft < 0 ? "EXPIRED" : "WARNING") as LicenceWarning["level"] }];
    });
    return { warnings };
  }
}
