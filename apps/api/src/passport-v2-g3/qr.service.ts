import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { randomBytes } from "node:crypto";
import { UserRole } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { hasAnyRole } from "../common/effective-roles";
import { clinicWebOrigin } from "../config/host-config";
import { FeatureFlagsService } from "../feature-flags/feature-flags.service";
import { PrismaService } from "../prisma/prisma.service";
import { PASSPORT_V2_COMMERCE_FLAG } from "./passport-v2-g3.constants";
import { bindRecipient, checkQr, hashQr, isLinkPreviewAgent, logHandle, looksLikeQr2, newQrSecret, policyFor, QR_REGISTRY, resolveRedirect, type QrFail, type QrRow, type QrType } from "./qr-policy.core";

const STAFF: UserRole[] = [UserRole.RECEPTIONIST, UserRole.CALL_CENTER, UserRole.CLINIC_ADMIN, UserRole.BRANCH_MANAGER, UserRole.GROUP_ADMIN, UserRole.GROUP_SUPERVISOR];
const secret = (): string => process.env.PASSPORT_CODE_SECRET ?? process.env.JWT_SECRET ?? "dev-only-passport-secret";
const pepper = (): string => `${secret()}|qr2`;
const baseUrl = (): string => (process.env.PASSPORT_PUBLIC_BASE_URL ?? clinicWebOrigin()).replace(/\/$/, "");
const id = (): string => `qr2_${randomBytes(9).toString("base64url")}`;
const NEUTRAL = { ok: false as const, code: "QR_NOT_AVAILABLE" };

/** Resource types the Clinic can verify itself. The others are issued by their owning module through `registerResolver`; until then issuing them is refused (BLOCKED, not faked). */
type Resolver = (tenantId: string, resourceRef: string, clinicId?: string) => Promise<{ clinicId: string | null } | null>;

@Injectable()
export class QrService {
  private readonly resolvers = new Map<QrType, Resolver>();
  constructor(private readonly prisma: PrismaService, private readonly flags?: FeatureFlagsService) {
    const clinic: Resolver = async (t, ref) => { const c = await this.prisma.clinic.findFirst({ where: { id: ref, tenantId: t }, select: { id: true } }); return c ? { clinicId: c.id } : null; };
    this.resolvers.set("BRANCH", clinic); this.resolvers.set("REGISTRATION", clinic); this.resolvers.set("QUEUE", clinic);
    this.resolvers.set("PROVIDER", async (t, ref) => (ref === t ? { clinicId: null } : null));
    this.resolvers.set("DOCTOR", async (t, ref) => { const x = await this.prisma.user.findFirst({ where: { id: ref, tenantId: t }, select: { id: true } }); return x ? { clinicId: null } : null; });
    this.resolvers.set("INVOICE", async (t, ref) => { const r = await this.prisma.passportV2Receipt.findFirst({ where: { id: ref, tenantId: t, kind: "PAYMENT" }, select: { clinicId: true } }); return r ? { clinicId: r.clinicId } : null; });
    this.resolvers.set("PAYMENT", async (t, ref) => { const r = await this.prisma.invoice.findFirst({ where: { id: ref, tenantId: t }, select: { clinicId: true } }); return r ? { clinicId: r.clinicId } : null; });
  }
  registerResolver(type: QrType, r: Resolver): void { this.resolvers.set(type, r); }

  private assertStaff(u: JwtUser): void { if (!u.isTenantOwner && !hasAnyRole(u, STAFF)) throw new ForbiddenException("Not allowed"); }
  private async event(tenantId: string | null, tokenId: string | null, type: string | null, outcome: string, reason: string | null, handle: string | null) {
    await this.prisma.passportV2QrEvent.create({ data: { tenantId, tokenId, type, outcome, reason, handle } }).catch(() => undefined);
  }

  async issue(tenantId: string, u: JwtUser, b: { type: QrType; resourceRef?: string; clinicId?: string; recipient?: string; ttlSeconds?: number }, now = new Date()) {
    this.assertStaff(u);
    const p = policyFor(b.type);
    if (!p) throw new BadRequestException({ code: "QR_TYPE_UNKNOWN" });
    if (p.existingHandler) throw new BadRequestException({ code: "USE_EXISTING_HANDLER", handler: p.existingHandler });
    const resolver = this.resolvers.get(b.type);
    if (!resolver) throw new BadRequestException({ code: "RESOURCE_HANDLER_PENDING", message: "The owning module has not registered a resource resolver for this type" });
    if (!b.resourceRef) throw new BadRequestException({ code: "RESOURCE_REF_REQUIRED" });
    const res = await resolver(tenantId, b.resourceRef, b.clinicId);
    if (!res) throw new NotFoundException("Resource not found");
    if (p.verification.startsWith("RECIPIENT_BINDING") && !b.recipient && p.audience === "RECIPIENT") throw new BadRequestException({ code: "RECIPIENT_REQUIRED" });
    const ttl = p.ttlSeconds === null ? null : Math.min(p.ttlSeconds, b.ttlSeconds ?? p.ttlSeconds);
    const sec = newQrSecret();
    const tokenId = id();
    await this.prisma.passportV2QrToken.create({ data: { id: tokenId, tenantId, clinicId: res.clinicId, type: b.type, tokenHash: hashQr(sec, pepper()), resourceRef: b.resourceRef, recipientDigest: b.recipient ? bindRecipient(b.recipient, pepper()) : null, status: "ACTIVE", maxUses: p.maxUses, expiresAt: ttl === null ? null : new Date(now.getTime() + ttl * 1000), createdBy: u.userId } });
    await this.event(tenantId, tokenId, b.type, "ISSUED", null, logHandle(sec, pepper()));
    // The secret rides in the URL fragment: a fragment is never sent to a server, a proxy, an access log or a Referer header.
    return { tokenId, type: b.type, url: `${baseUrl()}/q#${sec}`, secret: sec, expiresAt: ttl === null ? null : new Date(now.getTime() + ttl * 1000) };
  }

  /** Cancel every active code for a resource and issue one new one. Always an explicit, audited action. */
  async reissueForResource(tenantId: string, u: JwtUser, type: QrType, resourceRef: string, clinicId: string | null, now = new Date()) {
    this.assertStaff(u);
    await this.prisma.passportV2QrToken.updateMany({ where: { tenantId, type, resourceRef, status: "ACTIVE" }, data: { status: "REVOKED", revokedAt: now } });
    await this.event(tenantId, null, type, "REVOKED_FOR_REISSUE", null, null);
    return this.issue(tenantId, u, { type, resourceRef, clinicId: clinicId ?? undefined }, now);
  }

  async revoke(tenantId: string, u: JwtUser, tokenId: string, now = new Date()) {
    this.assertStaff(u);
    const r = await this.prisma.passportV2QrToken.updateMany({ where: { id: tokenId, tenantId, status: "ACTIVE" }, data: { status: "REVOKED", revokedAt: now } });
    if (r.count !== 1) throw new NotFoundException("Code not found or already closed");
    await this.event(tenantId, tokenId, null, "REVOKED", null, null);
    return { tokenId, status: "REVOKED" };
  }

  private async flagOn(tenantId: string): Promise<boolean> { return !this.flags || (await this.flags.isEnabled(tenantId, PASSPORT_V2_COMMERCE_FLAG)); }

  /**
   * PUBLIC, no side effect: what may be shown before anyone acts. Link preview agents and prefetchers get the neutral answer without a lookup, so they can never
   * burn, count or probe a code. Public-context types return their redirect; private types return only the type and that an explicit action is needed.
   */
  async preview(secretIn: string, ctx: { userAgent?: string | null; purpose?: string | null }, now = new Date()) {
    if (isLinkPreviewAgent(ctx.userAgent, ctx.purpose)) return NEUTRAL;
    if (!looksLikeQr2(secretIn)) return NEUTRAL;
    const row = await this.prisma.passportV2QrToken.findUnique({ where: { tokenHash: hashQr(secretIn, pepper()) } });
    if (!row || !(await this.flagOn(row.tenantId))) return NEUTRAL;
    const p = QR_REGISTRY[row.type as QrType];
    const c = checkQr(row as unknown as QrRow, { now, expectedType: row.type as QrType, tenantId: row.tenantId, accountRef: "preview", recipientDigest: row.recipientDigest, stepUp: true });
    if (!c.ok) return NEUTRAL;
    const redirect = p.audience === "PUBLIC" && row.resourceRef ? resolveRedirect(p, p.redirects[0]!, row.resourceRef.replace(/[^A-Za-z0-9_-]/g, "").padEnd(8, "0").slice(0, 64)) : null;
    return { ok: true as const, type: row.type, audience: p.audience, requiresExplicitAction: p.stateChanging, redirect };
  }

  /** Explicit redemption. Needs the person's confirmation, a typed expectation, and (by policy) the bound recipient. Atomic: two simultaneous redemptions of a single use code cannot both win. */
  async redeem(tenantId: string, secretIn: string, b: { expectedType: QrType; recipient?: string; clinicId?: string; confirm: boolean; accountRef?: string; stepUp?: boolean }, now = new Date()) {
    const fail = async (reason: QrFail | "BAD_FORMAT" | "NO_CONFIRM" | "UNKNOWN", row?: { id: string; type: string } | null) => { await this.event(tenantId, row?.id ?? null, row?.type ?? b.expectedType, "DENIED", reason, null); return NEUTRAL; };
    if (!b.confirm) return fail("NO_CONFIRM");
    if (!looksLikeQr2(secretIn)) return fail("BAD_FORMAT");
    const row = await this.prisma.passportV2QrToken.findUnique({ where: { tokenHash: hashQr(secretIn, pepper()) } });
    if (!row) return fail("UNKNOWN");
    const verdict = checkQr(row as unknown as QrRow, { now, expectedType: b.expectedType, tenantId, recipientDigest: b.recipient ? bindRecipient(b.recipient, pepper()) : null, accountRef: b.accountRef ?? null, stepUp: b.stepUp, clinicId: b.clinicId });
    if (!verdict.ok) return fail(verdict.reason, row);
    const p = QR_REGISTRY[row.type as QrType];
    // One compare-and-set: only the caller that moves uses from n to n+1 within max wins.
    const won = await this.prisma.passportV2QrToken.updateMany({ where: { id: row.id, tenantId, status: "ACTIVE", uses: row.uses }, data: { uses: { increment: 1 }, redeemedAt: now, claimedByAccount: row.claimedByAccount ?? b.accountRef ?? null, ...(p.reuse === "SINGLE" || (p.maxUses !== null && row.uses + 1 >= p.maxUses) ? { status: "REDEEMED" } : {}) } });
    if (won.count !== 1) return fail("NOT_ACTIVE", row);
    await this.event(tenantId, row.id, row.type, "REDEEMED", null, null);
    return { ok: true as const, type: row.type, resourceRef: row.resourceRef, clinicId: row.clinicId, scope: p.scope };
  }

  /** Where was this receipt claimed. Used by the patient side. A receipt claim carries no clinical grant. */
  async claimOf(tenantId: string, receiptId: string) {
    const t = await this.prisma.passportV2QrToken.findFirst({ where: { tenantId, type: "INVOICE", resourceRef: receiptId, status: "REDEEMED" }, select: { claimedByAccount: true, redeemedAt: true } });
    return t ? { claimed: true, at: t.redeemedAt } : { claimed: false };
  }
}
