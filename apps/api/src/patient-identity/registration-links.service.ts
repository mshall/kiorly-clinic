import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import { RegistrationLinkKind } from "@prisma/client";
import { issueRegistrationLink, verifyRegistrationLink } from "@kiorly/patient-identity";
import type { JwtUser } from "../auth/jwt-user";
import { fetchClinicScopeIds } from "../common/clinic-scope";
import { FeatureFlagsService } from "../feature-flags/feature-flags.service";
import { requireFeature } from "../feature-flags/require-feature";
import { PrismaService } from "../prisma/prisma.service";
import { REGISTRATION_KEYS_NOT_CONFIGURED, tryLoadRegistrationKeyring, type RegistrationKeyring } from "./identity-config";
import { IdentityEventsService } from "./identity-events.service";

/** Every refusal of a public link looks the same: unknown, tampered, expired, revoked, replayed or wrong branch. */
export const REGISTRATION_LINK_UNAVAILABLE = "REGISTRATION_LINK_UNAVAILABLE";

export interface ResolvedRegistrationLink {
  id: string;
  tenantId: string;
  clinicId: string;
  kind: RegistrationLinkKind;
}

function unverifiedTenantOf(token: string): string | null {
  // Only used to pick the tenant the signature is then verified against: a forged tid fails the signature check.
  const parts = String(token ?? "").split(".");
  if (parts.length !== 3 || parts[1]!.length > 2048) return null;
  try {
    const tid = (JSON.parse(Buffer.from(parts[1]!, "base64url").toString("utf8")) as { tid?: unknown })?.tid;
    return typeof tid === "string" && tid ? tid : null;
  } catch { return null; }
}

function unverifiedIatOf(token: string): number | null {
  const parts = String(token ?? "").split(".");
  if (parts.length !== 3 || parts[1]!.length > 2048) return null;
  try {
    const iat = (JSON.parse(Buffer.from(parts[1]!, "base64url").toString("utf8")) as { iat?: unknown })?.iat;
    return typeof iat === "number" && Number.isInteger(iat) ? iat : null;
  } catch { return null; }
}

@Injectable()
export class RegistrationLinksService {
  private readonly log = new Logger(RegistrationLinksService.name);
  /** null when PATIENT_REG_LINK_KEYS is missing or unusable in production: the Clinic still boots and the link actions answer 503. */
  readonly keyringOrNull: RegistrationKeyring | null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly flags: FeatureFlagsService,
    private readonly events: IdentityEventsService,
  ) {
    const loaded = tryLoadRegistrationKeyring();
    this.keyringOrNull = loaded.keyring;
    // One warning, no values. A missing optional-feature key must never stop the Clinic from starting.
    if (!loaded.keyring) this.log.warn(`Patient registration links are disabled: PATIENT_REG_LINK_KEYS is ${loaded.problem === "MISSING" ? "not set" : "not usable"} (actions answer 503 ${REGISTRATION_KEYS_NOT_CONFIGURED})`);
  }

  /** The keyring, or a 503 REGISTRATION_KEYS_NOT_CONFIGURED. */
  get keyring(): RegistrationKeyring {
    if (!this.keyringOrNull) throw new ServiceUnavailableException({ code: REGISTRATION_KEYS_NOT_CONFIGURED, message: "Registration links are not configured on this server" });
    return this.keyringOrNull;
  }

  private publicBase(): string {
    return (process.env.APP_WEB_URL ?? "http://localhost:5174").replace(/\/+$/, "");
  }

  urlFor(token: string): string {
    return `${this.publicBase()}/register/${token}`;
  }

  async assertClinicInScope(tenantId: string, user: JwtUser, clinicId: string): Promise<{ id: string; nameEn: string; nameAr: string }> {
    const clinic = await this.prisma.clinic.findFirst({ where: { id: clinicId, tenantId }, select: { id: true, nameEn: true, nameAr: true } });
    if (!clinic) throw new BadRequestException({ code: "CLINIC_NOT_FOUND", message: "Unknown branch" });
    const scope = await fetchClinicScopeIds(this.prisma, tenantId, user);
    if (scope !== null && !scope.includes(clinicId)) throw new ForbiddenException("This branch is outside your scope");
    return clinic;
  }

  async create(tenantId: string, user: JwtUser, input: { clinicId: string; kind: RegistrationLinkKind; ttlSeconds?: number }) {
    await requireFeature(this.flags, tenantId, "patients.self_registration");
    void this.keyring; // 503 before anything is written when the signing keys are not configured
    await this.assertClinicInScope(tenantId, user, input.clinicId);
    if (input.kind === "BRANCH_PERMANENT" && input.ttlSeconds !== undefined) throw new BadRequestException({ code: "TTL_NOT_ALLOWED", message: "A branch link does not expire; revoke it instead" });
    const now = new Date();
    const ttl = input.kind === "SESSION" ? (input.ttlSeconds ?? 900) : undefined;
    const row = await this.prisma.registrationLink.create({
      data: {
        tenantId,
        clinicId: input.clinicId,
        kind: input.kind,
        kid: this.keyring.signing.kid,
        expiresAt: ttl ? new Date(now.getTime() + ttl * 1000) : null,
        createdByUserId: user.userId,
      },
    });
    const token = issueRegistrationLink({ tenantId, branchId: input.clinicId, kind: input.kind, ttlSeconds: ttl, nonce: row.id, now }, this.keyring.signing);
    return { ...this.view(row), token, url: this.urlFor(token) };
  }

  /**
   * A SESSION link for a messaged invite: single use, scoped to the branch, expiring after `expiresInHours`. The engine caps a token's own life at 1 hour,
   * so the signed token is issued for the cap and the ROW's expiresAt is authoritative (see `resolve`: an invite link keeps working past the token exp until the row expires).
   * Returns the row; the token is issued separately with `tokenFor`.
   */
  async createInviteLinkRow(tenantId: string, createdByUserId: string, clinicId: string, expiresInHours: number) {
    void this.keyring;
    return this.prisma.registrationLink.create({
      data: { tenantId, clinicId, kind: "SESSION", kid: this.keyring.signing.kid, expiresAt: new Date(Date.now() + expiresInHours * 3_600_000), createdByUserId },
    });
  }

  /** A fresh signed token for an existing live SESSION link (the token is never stored). */
  tokenFor(row: { id: string; tenantId: string; clinicId: string; kid: string; kind: RegistrationLinkKind }): { token: string; url: string } {
    const key = this.keyring.verifying.find((k) => k.kid === row.kid) ?? this.keyring.signing;
    const token = issueRegistrationLink({ tenantId: row.tenantId, branchId: row.clinicId, kind: row.kind, ttlSeconds: row.kind === "SESSION" ? 3600 : undefined, nonce: row.id, now: new Date() }, key);
    return { token, url: this.urlFor(token) };
  }

  private view(r: { id: string; clinicId: string; kind: RegistrationLinkKind; kid: string; revokedAt: Date | null; expiresAt: Date | null; usedAt: Date | null; createdAt: Date }) {
    const now = Date.now();
    const status = r.revokedAt ? "REVOKED" : r.usedAt ? "USED" : r.expiresAt && r.expiresAt.getTime() <= now ? "EXPIRED" : !this.keyringOrNull || !this.keyringOrNull.verifying.some((k) => k.kid === r.kid) || this.keyringOrNull.revokedKids.includes(r.kid) ? "KEY_RETIRED" : "ACTIVE";
    return { id: r.id, clinicId: r.clinicId, kind: r.kind, kid: r.kid, status, revokedAt: r.revokedAt, expiresAt: r.expiresAt, usedAt: r.usedAt, createdAt: r.createdAt };
  }

  async list(tenantId: string, user: JwtUser, clinicId?: string) {
    const scope = await fetchClinicScopeIds(this.prisma, tenantId, user);
    if (scope !== null && scope.length === 0) return { items: [] };
    const rows = await this.prisma.registrationLink.findMany({
      where: { tenantId, ...(clinicId ? { clinicId } : {}), ...(scope ? { clinicId: clinicId ? (scope.includes(clinicId) ? clinicId : "__none__") : { in: scope } } : {}) },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    return { items: rows.map((r) => this.view(r)) };
  }

  /** Re-issues the signed token of a live link (the token itself is never stored) so staff can show the QR code again. */
  async show(tenantId: string, user: JwtUser, id: string) {
    const row = await this.prisma.registrationLink.findFirst({ where: { id, tenantId } });
    if (!row) throw new NotFoundException("Link not found");
    await this.assertClinicInScope(tenantId, user, row.clinicId);
    const v = this.view(row);
    if (v.status !== "ACTIVE") throw new BadRequestException({ code: "LINK_NOT_ACTIVE", message: "This link can no longer be shown", status: v.status });
    const key = this.keyring.verifying.find((k) => k.kid === row.kid)!;
    const ttl = row.kind === "SESSION" && row.expiresAt ? Math.max(60, Math.min(3600, Math.floor((row.expiresAt.getTime() - Date.now()) / 1000))) : undefined;
    const token = issueRegistrationLink({ tenantId, branchId: row.clinicId, kind: row.kind, ttlSeconds: ttl, nonce: row.id, now: new Date() }, key);
    return { ...v, token, url: this.urlFor(token) };
  }

  async revoke(tenantId: string, user: JwtUser, id: string) {
    const row = await this.prisma.registrationLink.findFirst({ where: { id, tenantId } });
    if (!row) throw new NotFoundException("Link not found");
    await this.assertClinicInScope(tenantId, user, row.clinicId);
    const updated = row.revokedAt ? row : await this.prisma.registrationLink.update({ where: { id }, data: { revokedAt: new Date() } });
    return this.view(updated);
  }

  /**
   * Public: verify a token. Returns null for EVERY failure (signature, key, expiry, revoked, used session, unknown row, wrong branch), so a caller can
   * only tell "works" from "does not work".
   */
  async resolve(token: string, opts: { allowUsedSession?: boolean } = {}): Promise<ResolvedRegistrationLink | null> {
    const keyring = this.keyring; // 503 REGISTRATION_KEYS_NOT_CONFIGURED when the signing keys are missing
    const tid = unverifiedTenantOf(token);
    if (!tid) return null;
    const verifyOpts = { tenantId: tid, revokedKids: keyring.revokedKids };
    let v = verifyRegistrationLink(token, keyring.verifying, { now: new Date(), ...verifyOpts });
    let viaInviteExpiry = false;
    if (!v.ok && v.code === "EXPIRED") {
      // A messaged invite outlives the engine's 1 hour token cap: re-verify the SIGNATURE as of issue time, then let the row (and its invite) decide.
      const iat = unverifiedIatOf(token);
      if (iat !== null) {
        v = verifyRegistrationLink(token, keyring.verifying, { now: new Date(iat * 1000), ...verifyOpts });
        viaInviteExpiry = v.ok;
      }
    }
    if (!v.ok) return null;
    const row = await this.prisma.registrationLink.findFirst({ where: { id: v.payload.nonce, tenantId: v.payload.tid, clinicId: v.payload.bid }, include: { invite: { select: { id: true } } } });
    if (!row || row.revokedAt || row.kind !== v.payload.kind || row.kid !== v.payload.kid) return null;
    if (row.expiresAt && row.expiresAt.getTime() <= Date.now()) return null;
    if (viaInviteExpiry && !row.invite) return null;
    if (row.kind === "SESSION" && row.usedAt && !opts.allowUsedSession) return null;
    return { id: row.id, tenantId: row.tenantId, clinicId: row.clinicId, kind: row.kind };
  }

  /** SESSION links are single use: the first submission claims it atomically. */
  async claimSession(link: ResolvedRegistrationLink): Promise<boolean> {
    if (link.kind !== "SESSION") return true;
    const r = await this.prisma.registrationLink.updateMany({ where: { id: link.id, usedAt: null, revokedAt: null }, data: { usedAt: new Date() } });
    return r.count === 1;
  }

  async publicInfo(link: ResolvedRegistrationLink) {
    const clinic = await this.prisma.clinic.findFirst({ where: { id: link.clinicId, tenantId: link.tenantId }, select: { nameEn: true, nameAr: true, tenant: { select: { name: true, nameAr: true } } } });
    if (!clinic) return null;
    return clinic;
  }

  async emitStarted(link: ResolvedRegistrationLink, submissionId: string) {
    await this.events.emit("PatientRegistrationStarted", { tenantId: link.tenantId, clinicId: link.clinicId, resourceId: submissionId }, { registrationId: submissionId, branchId: link.clinicId, channel: "QR_LINK" });
  }
}
