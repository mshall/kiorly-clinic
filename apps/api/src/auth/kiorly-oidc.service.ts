import { normalizePhoneDigits } from "../patients/patient-phone";
import {
  BadRequestException,
  ConflictException,
  HttpException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from "@nestjs/common";
import { passwordHasher } from "./password-hasher";
import { createHash, randomBytes } from "node:crypto";
import { jwtVerify } from "jose";
import { KX_SUBJECT_DELETED_EVENT } from "../config/host-config";
import { AuditService } from "../audit/audit.service";
import { FeatureFlagsService } from "../feature-flags/feature-flags-public";
import { PrismaService } from "../prisma/prisma.service";
import { AuthService, type LoginSessionMeta } from "./auth.service";
import { PASSPORT_SIGNIN_FLAG, passportProvesMfa } from "./passport-signin";
import {
  createOpenIdClientPort,
  readMarketplaceOidcConfig,
  type MarketplaceOidcPort,
} from "./kiorly-oidc.port";

const TXN_TTL_MS = 10 * 60 * 1000;
const BACKCHANNEL_EVENT = "http://schemas.openid.net/event/backchannel-logout";
const KX_SUBJECT_DELETED = KX_SUBJECT_DELETED_EVENT;
const SSO_FLAG = "account.provider_sso";

export type MarketplaceCallbackResult =
  | { status: "SESSION"; session: Awaited<ReturnType<AuthService["issueSsoSession"]>>; /** Passport RP-initiated logout URL (id_token_hint): the web app navigates here on sign-out so Passport does not stay signed in. */ endSessionUrl?: string }
  | { status: "MFA_REQUIRED"; ticket: string; mfaWhatsApp: boolean }
  | { status: "LINK_REQUIRED" }
  | { status: "LINKED" };

function b64url(buf: Buffer): string {
  return buf.toString("base64url");
}

@Injectable()
export class MarketplaceOidcService {
  private readonly log = new Logger(MarketplaceOidcService.name);
  private portPromise: Promise<MarketplaceOidcPort> | null = null;
  private portOverride: MarketplaceOidcPort | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
    private readonly audit: AuditService,
    private readonly flags: FeatureFlagsService,
  ) {}

  /** Test seam. */
  setPortForTests(port: MarketplaceOidcPort | null): void {
    this.portOverride = port;
  }

  /** `KIORLY_OIDC_ISSUER` unset ⇒ disabled, button hidden, no behaviour change. */
  isConfigured(): boolean {
    return this.portOverride != null || readMarketplaceOidcConfig() != null;
  }

  async isEnabled(): Promise<boolean> {
    if (!this.isConfigured()) return false;
    // account.provider_sso OFF (global) ⇒ providers use product login.
    return this.flags.isEnabledForUser(null, SSO_FLAG);
  }

  private async port(): Promise<MarketplaceOidcPort> {
    if (this.portOverride) return this.portOverride;
    const cfg = readMarketplaceOidcConfig();
    if (!cfg) throw new NotFoundException("Sign in with Kiorly Passport is not configured");
    this.portPromise ??= createOpenIdClientPort(cfg).catch((e) => {
      this.portPromise = null;
      throw e;
    });
    return this.portPromise;
  }

  /**
   * Fail closed when the issuer cannot be reached (discovery fails, DNS, TLS, wrong host): a clear 503 with a stable code,
   * never a bare 500 and never a stack or host detail in the response. The detail goes to the server log only.
   */
  private async portOrUnavailable(): Promise<MarketplaceOidcPort> {
    try {
      return await this.port();
    } catch (e) {
      if (e instanceof HttpException) throw e;
      this.log.warn(`Passport discovery failed: ${e instanceof Error ? e.name : "error"}`);
      throw new ServiceUnavailableException({ code: "PASSPORT_SIGN_IN_UNAVAILABLE", message: "Sign in with Kiorly Passport is temporarily unavailable. Please use your password." });
    }
  }

  /** Redirect URI for an edition (NURSE => nurse.kiorly.com). Null = the port default (Clinic). Never changes the client or audience. */
  private redirectUriFor(edition: string | null | undefined): string | undefined {
    if (edition !== "NURSE") return undefined;
    return readMarketplaceOidcConfig()?.nurseRedirectUri;
  }

  private async begin(mode: "LOGIN" | "LINK", userId?: string, edition?: "CLINIC" | "NURSE"): Promise<{ authorizationUrl: string }> {
    if (!(await this.isEnabled())) throw new NotFoundException("Sign in with Kiorly Passport is not available");
    const port = await this.portOrUnavailable();
    const state = b64url(randomBytes(24));
    const nonce = b64url(randomBytes(24));
    const codeVerifier = b64url(randomBytes(48));
    const codeChallenge = b64url(createHash("sha256").update(codeVerifier).digest());
    await this.prisma.kiorlyOidcTransaction.deleteMany({ where: { expiresAt: { lt: new Date() } } });
    await this.prisma.kiorlyOidcTransaction.create({
      data: { state, nonce, codeVerifier, mode, userId: userId ?? null, edition: edition ?? null, expiresAt: new Date(Date.now() + TXN_TTL_MS) },
    });
    return { authorizationUrl: port.authorizationUrl({ state, nonce, codeChallenge, redirectUri: this.redirectUriFor(edition) }) };
  }

  startLogin(edition?: "CLINIC" | "NURSE") {
    return this.begin("LOGIN", undefined, edition);
  }

  /** Link flow step 1: the signed-in Kiorly user re-authenticates with their existing password. */
  async startLink(userId: string, password: string) {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null, deactivatedAt: null },
      select: { passwordHash: true },
    });
    if (!user?.passwordHash || !password || !(await passwordHasher.compare(password, user.passwordHash))) {
      throw new UnauthorizedException("Password confirmation failed");
    }
    const existing = await this.prisma.kiorlyIdentityLink.findUnique({ where: { userId } });
    if (existing) throw new ConflictException("This account is already linked to a Kiorly Passport");
    return this.begin("LINK", userId);
  }

  async linkStatus(userId: string) {
    const link = await this.prisma.kiorlyIdentityLink.findUnique({ where: { userId } });
    return { enabled: await this.isEnabled(), linked: link != null, linkedAt: link?.linkedAt ?? null };
  }

  async unlink(userId: string, password: string) {
    const user = await this.prisma.user.findFirst({ where: { id: userId }, select: { passwordHash: true, tenantId: true } });
    if (!user?.passwordHash || !(await passwordHasher.compare(password ?? "", user.passwordHash))) {
      throw new UnauthorizedException("Password confirmation failed");
    }
    const link = await this.prisma.kiorlyIdentityLink.findUnique({ where: { userId } });
    if (!link) return { linked: false };
    await this.prisma.kiorlyIdentityLink.delete({ where: { userId } });
    await this.auditLink(user.tenantId, userId, "KIORLY_IDENTITY_UNLINKED", { subject: link.subject });
    return { linked: false };
  }

  async handleCallback(
    input: { code?: string; state?: string; iss?: string },
    meta: LoginSessionMeta,
  ): Promise<MarketplaceCallbackResult> {
    const { code, state } = input;
    if (!code || !state) throw new BadRequestException("code and state are required");
    // Single use: consume the transaction before anything else.
    const txn = await this.prisma.kiorlyOidcTransaction.findUnique({ where: { state } });
    if (!txn || txn.mode === "MFA_TICKET") throw new UnauthorizedException("Unknown or expired sign-in transaction");
    await this.prisma.kiorlyOidcTransaction.delete({ where: { state } }).catch(() => undefined);
    if (txn.expiresAt.getTime() < Date.now()) throw new UnauthorizedException("Sign-in transaction expired");

    const port = await this.port();
    let claims;
    try {
      claims = await port.exchange({ code, state, iss: input.iss }, { state, nonce: txn.nonce, codeVerifier: txn.codeVerifier }, { redirectUri: this.redirectUriFor(txn.edition) });
    } catch (e) {
      this.log.warn(`Kiorly Passport code exchange failed: ${e instanceof Error ? e.message : String(e)}`);
      throw new UnauthorizedException("Kiorly Passport sign-in failed");
    }

    if (txn.mode === "LINK") return this.completeLink(txn.userId, port.issuer, claims);

    const link = await this.prisma.kiorlyIdentityLink.findUnique({
      where: { issuer_subject: { issuer: port.issuer, subject: claims.sub } },
    });
    // Never auto-create. An unlinked subject links explicitly from a signed-in session (password re-auth), OR, when the deployment sets KIORLY_PASSPORT_PHONE_LINK=true,
    // automatically when Passport proved the same phone (OTP-verified, `phone_number_verified`) that a clinic admin recorded on exactly ONE active staff member (Employee.phone).
    if (!link) {
      const linked = await this.linkByVerifiedPhone(port.issuer, claims);
      if (!linked) return { status: "LINK_REQUIRED" };
      return this.finishLogin(linked, claims.sid, undefined, meta, state, this.endSessionUrlFor(port, claims.idToken, txn.edition), { acr: claims.acr, amr: claims.amr, authTime: claims.auth_time });
    }
    return this.finishLogin(link.userId, claims.sid, undefined, meta, state, this.endSessionUrlFor(port, claims.idToken, txn.edition), { acr: claims.acr, amr: claims.amr, authTime: claims.auth_time });
  }

  /** Verified-phone link (default OFF). Never from an unverified phone, never when the phone matches zero or several staff, never over an existing link. Returns the user id or null. */
  private async linkByVerifiedPhone(issuer: string, claims: { sub: string; phone_number?: string; phone_number_verified?: boolean }): Promise<string | null> {
    if (process.env.KIORLY_PASSPORT_PHONE_LINK !== "true") return null;
    if (claims.phone_number_verified !== true || !claims.phone_number) return null;
    const digits = normalizePhoneDigits(claims.phone_number);
    if (!digits) return null;
    const employees = await this.prisma.employee.findMany({ where: { deletedAt: null, userId: { not: null } }, select: { userId: true, phone: true }, take: 5000 });
    const userIds = [...new Set(employees.filter((e) => normalizePhoneDigits(e.phone) === digits).map((e) => e.userId!))];
    if (userIds.length !== 1) return null;
    const user = await this.prisma.user.findFirst({ where: { id: userIds[0], deletedAt: null, deactivatedAt: null }, select: { id: true, tenantId: true, kiorlyIdentityLink: { select: { id: true } } } });
    if (!user || user.kiorlyIdentityLink) return null;
    try {
      await this.prisma.kiorlyIdentityLink.create({ data: { userId: user.id, issuer, subject: claims.sub, linkedVia: "VERIFIED_PHONE", phoneVerified: true } });
    } catch { return null; } // subject already linked elsewhere (unique): never merge
    await this.auditLink(user.tenantId, user.id, "KIORLY_IDENTITY_LINKED", { subject: claims.sub, linkedVia: "VERIFIED_PHONE", phoneVerified: true });
    return user.id;
  }

  /** Where the web app sends the browser on sign-out. Only the registered post-logout URI (the web root) is ever requested. */
  private endSessionUrlFor(port: MarketplaceOidcPort, idToken: string | undefined, edition: string | null | undefined): string | undefined {
    if (!idToken || !port.endSessionUrl) return undefined;
    // Clinic edition: the web root is the registered post-logout URI. Nurse edition has no registered local one, so Passport shows its own signed-out page.
    const post = edition === "NURSE" ? undefined : readMarketplaceOidcConfig()?.postLogoutRedirectUri;
    return port.endSessionUrl({ idTokenHint: idToken, postLogoutRedirectUri: post });
  }

  private async completeLink(
    userId: string | null,
    issuer: string,
    claims: { sub: string; phone_number_verified?: boolean },
  ): Promise<MarketplaceCallbackResult> {
    if (!userId) throw new UnauthorizedException("Link transaction has no user");
    const taken = await this.prisma.kiorlyIdentityLink.findUnique({
      where: { issuer_subject: { issuer, subject: claims.sub } },
    });
    if (taken) throw new ConflictException("This Kiorly Passport is already linked to another Kiorly user");
    const user = await this.prisma.user.findFirst({ where: { id: userId, deletedAt: null }, select: { tenantId: true } });
    if (!user) throw new UnauthorizedException("User not found");
    await this.prisma.kiorlyIdentityLink.create({
      data: {
        userId,
        issuer,
        subject: claims.sub,
        linkedVia: "PASSWORD_REAUTH",
        phoneVerified: claims.phone_number_verified === true,
      },
    });
    await this.auditLink(user.tenantId, userId, "KIORLY_IDENTITY_LINKED", {
      subject: claims.sub,
      linkedVia: "PASSWORD_REAUTH",
      phoneVerified: claims.phone_number_verified === true,
    });
    return { status: "LINKED" };
  }

  private async finishLogin(
    userId: string,
    sid: string | undefined,
    mfaCode: string | undefined,
    meta: LoginSessionMeta,
    ticketState?: string,
    endSessionUrl?: string,
    passport?: { acr?: string; amr?: string[]; authTime?: number },
  ): Promise<MarketplaceCallbackResult> {
    try {
      // clinic.passport_signin_v1 (launch-locked, per organisation, OFF): Passport is the only verifier. A user who has a second factor enabled in Clinic is let in when the Passport ID token
      // proves MFA (fresh); otherwise the sign-in is refused, and no code is asked here and no ticket is held. With the flag off this block does nothing and the path below is unchanged.
      let passportMfaProven = false;
      if (passport) {
        const u = await this.prisma.user.findUnique({ where: { id: userId }, select: { tenantId: true, mfaEnabled: true } });
        if (u?.mfaEnabled && (await this.flags.evaluate(u.tenantId ?? null, PASSPORT_SIGNIN_FLAG)).effective) {
          if (!passportProvesMfa(passport, Math.floor(Date.now() / 1000))) {
            await this.auditLink(u.tenantId, userId, "PASSPORT_SIGNIN_MFA_REFUSED", { reason: "passport_did_not_prove_mfa" });
            throw new UnauthorizedException({ message: "Use your authenticator app or passkey in Kiorly Passport to finish signing in", errorCode: "PASSPORT_MFA_REQUIRED" });
          }
          passportMfaProven = true;
          await this.auditLink(u.tenantId, userId, "PASSPORT_SIGNIN_MFA_ACCEPTED", {});
        }
      }
      const session = await this.auth.issueSsoSession(userId, mfaCode, meta, passportMfaProven ? { passportMfaProven: true } : undefined);
      if (sid) {
        await this.prisma.userSession.update({ where: { id: session.sessionId }, data: { kiorlySid: sid } });
      }
      return { status: "SESSION", session, ...(endSessionUrl ? { endSessionUrl } : {}) };
    } catch (e) {
      const body = (e as { getResponse?: () => unknown }).getResponse?.() as
        | { errorCode?: string; mfaWhatsApp?: boolean }
        | undefined;
      if (body?.errorCode === "MFA_REQUIRED" && ticketState) {
        // A Kiorly session alone never replaces TOTP step-up (SC-04): hold the verified identity behind a ticket.
        await this.prisma.kiorlyOidcTransaction.create({
          data: {
            state: ticketState,
            nonce: "-",
            // MFA_TICKET rows never use the PKCE verifier: the (5-minute) ticket carries the logout URL to the second step instead
            codeVerifier: endSessionUrl ?? "-",
            mode: "MFA_TICKET",
            userId,
            sid: sid ?? null,
            expiresAt: new Date(Date.now() + 5 * 60 * 1000),
          },
        });
        return { status: "MFA_REQUIRED", ticket: ticketState, mfaWhatsApp: Boolean(body.mfaWhatsApp) };
      }
      throw e;
    }
  }

  async completeWithMfa(ticket: string, mfaCode: string, meta: LoginSessionMeta): Promise<MarketplaceCallbackResult> {
    const txn = await this.prisma.kiorlyOidcTransaction.findUnique({ where: { state: ticket } });
    if (!txn || txn.mode !== "MFA_TICKET" || !txn.userId || txn.expiresAt.getTime() < Date.now()) {
      throw new UnauthorizedException("Unknown or expired sign-in ticket");
    }
    const res = await this.finishLogin(txn.userId, txn.sid ?? undefined, mfaCode, meta, undefined, txn.codeVerifier.startsWith("http") ? txn.codeVerifier : undefined);
    if (res.status === "SESSION") await this.prisma.kiorlyOidcTransaction.delete({ where: { state: ticket } }).catch(() => undefined);
    return res;
  }

  /**
   * OIDC Back-Channel Logout 1.0: verify the signed logout_token (jose), then revoke Kiorly sessions bound to `sid`
   * (or every session of the linked user when only `sub` is present / the subject was deleted).
   */
  async backchannelLogout(logoutToken: unknown): Promise<{ revoked: number }> {
    if (typeof logoutToken !== "string" || !logoutToken) throw new BadRequestException("missing logout_token");
    if (!this.isConfigured()) throw new NotFoundException("Sign in with Kiorly Passport is not configured");
    const port = await this.port();
    let payload;
    try {
      ({ payload } = await jwtVerify(logoutToken, port.logoutKeys(), {
        issuer: port.issuer,
        audience: port.clientId,
        algorithms: ["RS256"],
        typ: "logout+jwt",
        clockTolerance: 5,
      }));
    } catch (e) {
      throw new BadRequestException(`invalid logout token: ${e instanceof Error ? e.message : String(e)}`);
    }
    const events = payload.events as Record<string, unknown> | undefined;
    if (!events || typeof events !== "object" || !(BACKCHANNEL_EVENT in events)) {
      throw new BadRequestException("missing backchannel-logout event");
    }
    if ("nonce" in payload) throw new BadRequestException("logout token must not contain nonce");
    const sub = typeof payload.sub === "string" ? payload.sub : undefined;
    const sid = typeof payload.sid === "string" ? payload.sid : undefined;
    const jti = typeof payload.jti === "string" ? payload.jti : undefined;
    if (!sub && !sid) throw new BadRequestException("logout token needs sub or sid");
    if (!jti) throw new BadRequestException("logout token needs jti");
    // replay cache in Postgres: shared by every API instance (an in-memory map accepted a replay that landed on another instance)
    const now = Date.now();
    try {
      await this.prisma.kiorlyLogoutTokenSeen.create({ data: { jti, expiresAt: new Date(Math.max(((payload.exp ?? 0) as number) * 1000 || now + 120_000, now) + 5 * 60_000) } });
    } catch (e) {
      if ((e as { code?: string }).code === "P2002") throw new BadRequestException("logout token replayed");
      throw e;
    }
    void this.prisma.kiorlyLogoutTokenSeen.deleteMany({ where: { expiresAt: { lt: new Date(now) } } }).catch(() => undefined);

    const subjectDeleted = KX_SUBJECT_DELETED in events;
    const revokedAt = new Date();
    let revoked = 0;
    if (sid && !subjectDeleted) {
      revoked = (await this.prisma.userSession.updateMany({ where: { kiorlySid: sid, revokedAt: null }, data: { revokedAt } })).count;
    } else if (sub) {
      const link = await this.prisma.kiorlyIdentityLink.findUnique({
        where: { issuer_subject: { issuer: port.issuer, subject: sub } },
        include: { user: { select: { tenantId: true } } },
      });
      if (link) {
        // Subject-wide logout (all sessions of the user) also drops every Web Push subscription of that
        // user, atomically with the session revocation (S22): PushSubscription is not scoped to a
        // session, so none of them can belong to a live session once every session is revoked.
        const [revokedSessions] = await this.prisma.$transaction([
          this.prisma.userSession.updateMany({ where: { userId: link.userId, revokedAt: null }, data: { revokedAt } }),
          this.prisma.pushSubscription.deleteMany({ where: { userId: link.userId } }),
        ]);
        revoked = revokedSessions.count;
        if (subjectDeleted) {
          await this.prisma.kiorlyIdentityLink.delete({ where: { userId: link.userId } });
          await this.auditLink(link.user.tenantId, link.userId, "KIORLY_IDENTITY_SUBJECT_DELETED", { subject: sub });
        }
      }
    }
    return { revoked };
  }

  private async auditLink(tenantId: string | null, userId: string, action: string, metadata: Record<string, unknown>) {
    if (!tenantId) return;
    await this.audit.recordEvent({ tenantId, actorId: userId, clinicId: null, action, resource: "Auth", resourceId: userId, metadata });
  }
}
