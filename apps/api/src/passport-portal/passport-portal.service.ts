import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { PassportInboxState, PassportPortalStatus, UserRole } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { hasAnyRole } from "../common/effective-roles";
import { FeatureFlagsService } from "../feature-flags/feature-flags.service";
import { SlotService } from "../scheduling/slot.service";
import { PrismaService } from "../prisma/prisma.service";
import { facilityCode, hashPersonalCode, newPersonalCode, PERSONAL_CODE_TTL_MS, verifyPersonalCode } from "./checkin-code.core";
import { canTransition, decideDelivery, INBOX_KINDS, lockScreenText, type InboxKind, type QuietHours } from "./inbox.core";
import { asLocale, PASSPORT_PORTAL_FLAG } from "./passport-portal.constants";
import { normaliseBooking, normalisePhysicians, normaliseSocial, publicSocial, type BookingSettings, type Physician, type SocialLinks } from "./portal-extras.core";
import { isHexColor, publicProjection, widgetOriginAllowed, validateSlug, type PortalRow } from "./portal-profile.core";
import { decideInvite, isTouchpoint, sanitiseSource, type InviteHistory } from "./touchpoints.core";

const FRONT_DESK: UserRole[] = [UserRole.RECEPTIONIST, UserRole.CALL_CENTER, UserRole.CLINIC_ADMIN, UserRole.BRANCH_MANAGER, UserRole.GROUP_ADMIN, UserRole.GROUP_SUPERVISOR];
const PORTAL_ADMIN: UserRole[] = [UserRole.CLINIC_ADMIN, UserRole.GROUP_ADMIN, UserRole.BRANCH_MANAGER];

const secret = (): string => process.env.PASSPORT_CODE_SECRET ?? process.env.JWT_SECRET ?? "dev-only-passport-secret";
const pepper = (): string => `${secret()}|personal`;

/**
 * PASSPORT_SCALE_01 (ps-03). Everything here is tenant scoped and sits behind clinic.passport_portal_v1 (launch-locked, OFF).
 * No message is sent: the inbox stores items and the delivery decision; a real channel is a later, separately approved step (synthetic sinks only in TEST).
 */
@Injectable()
export class PassportPortalService {
  constructor(private readonly prisma: PrismaService, private readonly flags?: FeatureFlagsService, private readonly slots?: SlotService) {}

  private assertRole(user: JwtUser, roles: UserRole[]): void {
    if (!user.isTenantOwner && !hasAnyRole(user, roles)) throw new ForbiddenException("Not allowed");
  }

  // ---- check-in codes -------------------------------------------------------------------------------------------------------------------------------
  /** Static branch code: opens the facility check-in page for that branch only. It identifies no patient and grants nothing. */
  async facilityCodeFor(tenantId: string, user: JwtUser, clinicId: string) {
    this.assertRole(user, FRONT_DESK);
    const clinic = await this.prisma.clinic.findFirst({ where: { id: clinicId, tenantId }, select: { id: true } });
    if (!clinic) throw new NotFoundException("Branch not found");
    return { clinicId, code: facilityCode(secret(), tenantId, clinicId), scope: "FACILITY_CONTEXT_ONLY" as const };
  }

  /** Short-lived single-use personal code for one appointment. The raw code is returned once and only its hash is kept. Re-issuing revokes the previous code. */
  async issuePersonalCode(tenantId: string, user: JwtUser, appointmentId: string, now = new Date()) {
    this.assertRole(user, FRONT_DESK);
    const appt = await this.prisma.appointment.findFirst({ where: { id: appointmentId, tenantId }, select: { id: true, clinicId: true } });
    if (!appt) throw new NotFoundException("Appointment not found");
    const code = newPersonalCode();
    const expiresAt = new Date(now.getTime() + PERSONAL_CODE_TTL_MS);
    await this.prisma.$transaction([
      this.prisma.passportCheckinCode.updateMany({ where: { tenantId, appointmentId, usedAt: null, revokedAt: null }, data: { revokedAt: now } }),
      this.prisma.passportCheckinCode.create({ data: { tenantId, clinicId: appt.clinicId, appointmentId, codeHash: hashPersonalCode(code, pepper()), expiresAt, createdByUserId: user.userId } }),
    ]);
    return { code, expiresAt: expiresAt.toISOString(), clinicId: appt.clinicId };
  }

  /** Verify and burn a personal code at a branch. Atomic: the single `updateMany ... usedAt null` decides a concurrent double scan (one wins, one gets USED). */
  async redeemPersonalCode(tenantId: string, user: JwtUser, code: string, clinicId: string, now = new Date()) {
    this.assertRole(user, FRONT_DESK);
    const h = hashPersonalCode(code, pepper());
    const rec = await this.prisma.passportCheckinCode.findFirst({ where: { tenantId, codeHash: h } });
    const verdict = verifyPersonalCode(rec, h, clinicId, now);
    if (verdict !== "OK") throw new BadRequestException({ code: `CHECKIN_CODE_${verdict}`, message: "Code not accepted" });
    const burned = await this.prisma.passportCheckinCode.updateMany({ where: { id: rec!.id, usedAt: null, revokedAt: null }, data: { usedAt: now } });
    if (burned.count !== 1) throw new ConflictException({ code: "CHECKIN_CODE_USED", message: "Code not accepted" });
    return { appointmentId: rec!.appointmentId, clinicId: rec!.clinicId };
  }

  // ---- branded portal -------------------------------------------------------------------------------------------------------------------------------
  async getPortal(tenantId: string, user: JwtUser) {
    this.assertRole(user, PORTAL_ADMIN);
    return this.prisma.passportPortalProfile.findUnique({ where: { tenantId } });
  }

  /** Create or update the DRAFT. A first call provisions an unpublished draft; edits to a PUBLISHED portal keep it published (the edit is live, so publish is the gate for the first time only). */
  async upsertPortal(tenantId: string, user: JwtUser, input: { slug: string; displayName: string; primaryColor?: string; logoAssetPath?: string | null; hours?: string | null; directions?: string | null; publicContact?: string | null; services?: { name: string; priceMinor: number | null; currency: string }[]; allowedWidgetOrigins?: string[]; returnHosts?: string[]; physicians?: unknown; locationClinicIds?: string[]; social?: unknown; booking?: unknown }) {
    this.assertRole(user, PORTAL_ADMIN);
    const slug = String(input.slug ?? "").toLowerCase();
    const v = validateSlug(slug);
    if (!v.ok) throw new BadRequestException({ code: `PORTAL_SLUG_${v.reason}`, message: "Invalid slug" });
    if (input.primaryColor && !isHexColor(input.primaryColor)) throw new BadRequestException({ code: "PORTAL_COLOR_INVALID", message: "Invalid colour" });
    if (input.logoAssetPath && !input.logoAssetPath.startsWith("/")) throw new BadRequestException({ code: "PORTAL_LOGO_INVALID", message: "Logo must be an uploaded asset path" });
    for (const o of input.allowedWidgetOrigins ?? []) if (!/^https:\/\/[a-z0-9.-]+(:\d+)?$/.test(o)) throw new BadRequestException({ code: "PORTAL_ORIGIN_INVALID", message: "Origins must be https origins" });
    const taken = await this.prisma.passportPortalProfile.findUnique({ where: { slug }, select: { tenantId: true } });
    if (taken && taken.tenantId !== tenantId) throw new ConflictException({ code: "PORTAL_SLUG_TAKEN", message: "Slug unavailable" });
    const extra: { physicians?: object; locationClinicIds?: string[]; social?: object; booking?: object } = {};
    if (input.physicians !== undefined) { const r = normalisePhysicians(input.physicians); if (!r.ok) throw new BadRequestException({ code: "PORTAL_PHYSICIANS_INVALID", message: r.reason }); extra.physicians = r.value; }
    if (input.social !== undefined) { const r = normaliseSocial(input.social); if (!r.ok) throw new BadRequestException({ code: "PORTAL_SOCIAL_INVALID", message: r.reason }); extra.social = r.value; }
    if (input.booking !== undefined) { const r = normaliseBooking(input.booking, input.returnHosts ?? []); if (!r.ok) throw new BadRequestException({ code: "PORTAL_BOOKING_INVALID", message: r.reason }); extra.booking = r.value; }
    if (input.locationClinicIds !== undefined) {
      const ids = [...new Set(input.locationClinicIds)].slice(0, 50);
      const own = await this.prisma.clinic.count({ where: { tenantId, id: { in: ids } } });
      if (own !== ids.length) throw new BadRequestException({ code: "PORTAL_LOCATION_INVALID", message: "Unknown branch" });
      extra.locationClinicIds = ids;
    }
    const data = {
      ...extra, slug, displayName: input.displayName, primaryColor: input.primaryColor ?? "#4338CA", logoAssetPath: input.logoAssetPath ?? null, hours: input.hours ?? null,
      directions: input.directions ?? null, publicContact: input.publicContact ?? null, services: (input.services ?? []) as object, allowedWidgetOrigins: input.allowedWidgetOrigins ?? [], returnHosts: input.returnHosts ?? [],
    };
    return this.prisma.passportPortalProfile.upsert({ where: { tenantId }, create: { tenantId, ...data }, update: data });
  }

  async setPortalStatus(tenantId: string, user: JwtUser, status: "PUBLISHED" | "UNPUBLISHED", now = new Date()) {
    this.assertRole(user, PORTAL_ADMIN);
    const p = await this.prisma.passportPortalProfile.findUnique({ where: { tenantId } });
    if (!p) throw new NotFoundException("No portal draft");
    if (status === "PUBLISHED" && (!p.displayName || (p.services as unknown[]).length === 0)) throw new BadRequestException({ code: "PORTAL_NOT_READY", message: "Add a name and at least one public service before publishing" });
    return this.prisma.passportPortalProfile.update({ where: { tenantId }, data: { status: status as PassportPortalStatus, publishedAt: status === "PUBLISHED" ? now : p.publishedAt } });
  }

  /** Public read by slug. Null (the caller returns 404) for unknown, draft and unpublished portals alike, so a draft cannot be discovered. */
  async publicPortal(slug: string) {
    const p = await this.prisma.passportPortalProfile.findUnique({ where: { slug } });
    if (!p) return null;
    // flag OFF for the owning organisation: same 404 as an unknown slug (nothing about the portal leaks)
    if (this.flags && !(await this.flags.isEnabled(p.tenantId, PASSPORT_PORTAL_FLAG))) return null;
    return this.projectPortal(p, p.status);
  }

  /** The one projection both the public page and the staff preview use, so the preview cannot drift from what visitors see. */
  private async projectPortal(p: NonNullable<Awaited<ReturnType<PassportPortalService["loadProfile"]>>>, status: PortalRow["status"]) {
    const base = publicProjection({ ...p, services: p.services as PortalRow["services"], status });
    if (!base) return null;
    const booking = (p.booking ?? {}) as BookingSettings;
    const physicians = (p.physicians as Physician[]).map((x) => ({ name: x.name, specialty: x.specialty }));
    const clinics = p.locationClinicIds.length ? await this.prisma.clinic.findMany({ where: { tenantId: p.tenantId, id: { in: p.locationClinicIds } }, select: { id: true, nameEn: true, nameAr: true, city: true, addressEn: true, addressAr: true, locationUrl: true, phone: true } }) : [];
    return {
      ...base, physicians,
      locations: clinics.map((c) => ({ id: c.id, nameEn: c.nameEn, nameAr: c.nameAr, city: c.city, addressEn: c.addressEn, addressAr: c.addressAr, mapUrl: /^https:\/\//.test(c.locationUrl ?? "") ? c.locationUrl : null, phone: c.phone })),
      social: publicSocial((p.social ?? {}) as SocialLinks),
      booking: booking.enabled && booking.url ? { url: booking.url } : null,
      availability: booking.enabled ? await this.nextSlots(p.tenantId, booking) : null,
      card: { path: `/api/v1/public/portal/${p.slug}/card.vcf` },
    };
  }

  private loadProfile(tenantId: string) { return this.prisma.passportPortalProfile.findUnique({ where: { tenantId } }); }

  /**
   * Staff-only DRAFT PREVIEW: the caller's own organisation profile projected exactly as the public page would render it, whatever its status.
   * Read-only (no write, no publish side effect). Flag OFF for the organisation => 404 (same as the public page). No profile yet => an empty state listing the fields to fill.
   */
  async previewPortal(tenantId: string, user: JwtUser) {
    this.assertRole(user, PORTAL_ADMIN);
    if (this.flags && !(await this.flags.isEnabled(tenantId, PASSPORT_PORTAL_FLAG))) throw new NotFoundException();
    const p = await this.loadProfile(tenantId);
    const banner = { preview: true as const, noindex: true as const };
    if (!p) return { ...banner, status: null, published: false, portal: null, emptyState: { missingFields: ["slug", "displayName", "services", "primaryColor", "logoAssetPath", "hours", "directions", "publicContact"] } };
    const portal = await this.projectPortal(p, "PUBLISHED");
    const missingFields = [!p.displayName && "displayName", (p.services as unknown[]).length === 0 && "services", !p.hours && "hours", !p.publicContact && "publicContact", !p.logoAssetPath && "logoAssetPath"].filter(Boolean) as string[];
    return { ...banner, status: p.status, published: p.status === "PUBLISHED", portal, emptyState: missingFields.length ? { missingFields } : null };
  }

  /** Next three open start times (no patient data) within 14 days; null when the source is not configured or the lookup fails. */
  private async nextSlots(tenantId: string, b: BookingSettings): Promise<{ startsAt: string }[] | null> {
    if (!this.slots || !b.clinicId || !b.clinicianId || !b.typeId) return null;
    try {
      const from = new Date();
      const r = await this.slots.getSlots({ tenantId, clinicId: b.clinicId, clinicianId: b.clinicianId, typeId: b.typeId, from, to: new Date(from.getTime() + 14 * 86_400_000), channel: "INTERNAL" as never });
      return r.slots.slice(0, 3).map((x) => ({ startsAt: x.startsAt }));
    } catch { return null; }
  }

  /** Widget data for an embedding site: allowed only for an origin the organisation registered (exact match). */
  async widgetFor(slug: string, origin: string | undefined) {
    const p = await this.prisma.passportPortalProfile.findUnique({ where: { slug }, select: { allowedWidgetOrigins: true, status: true } });
    if (!p || p.status !== "PUBLISHED" || !origin || !widgetOriginAllowed(origin, p.allowedWidgetOrigins)) return null;
    return this.publicPortal(slug);
  }

  // ---- inbox ----------------------------------------------------------------------------------------------------------------------------------------
  async enqueueInbox(tenantId: string, input: { patientId: string; kind: string; dedupeKey: string; locale?: string; urgent?: boolean; payload?: Record<string, string>; expiresAt?: Date | null; marketingOptIn?: boolean; quiet?: QuietHours; activeSubjectId?: string }, now = new Date()) {
    if (!(INBOX_KINDS as readonly string[]).includes(input.kind)) throw new BadRequestException({ code: "INBOX_KIND_INVALID", message: "Unknown kind" });
    const existing = await this.prisma.passportInboxItem.findMany({ where: { tenantId, patientId: input.patientId }, select: { dedupeKey: true } });
    const decision = decideDelivery({
      kind: input.kind as InboxKind, urgent: input.urgent, now, quiet: input.quiet ?? null, marketingOptIn: input.marketingOptIn ?? false, snoozedUntil: null, expiresAt: input.expiresAt ?? null,
      existingDedupeKeys: new Set(existing.map((e) => e.dedupeKey)), dedupeKey: input.dedupeKey, itemPatientId: input.patientId, activeSubjectId: input.activeSubjectId ?? input.patientId,
    });
    if (!decision.deliver && decision.reason !== "QUIET_HOURS") return { stored: false, reason: decision.reason };
    const item = await this.prisma.passportInboxItem.create({
      data: { tenantId, patientId: input.patientId, kind: input.kind, dedupeKey: input.dedupeKey, locale: asLocale(input.locale), urgent: input.urgent ?? false, payload: input.payload ?? {}, expiresAt: input.expiresAt ?? null },
    });
    // Quiet hours holds the item QUEUED (delivered later by the sink worker); any other pass is handed to the synthetic sink immediately.
    return { stored: true, id: item.id, state: item.state, held: decision.reason === "QUIET_HOURS", lockScreen: lockScreenText(item.kind as InboxKind, asLocale(item.locale)) };
  }

  async listInbox(tenantId: string, patientId: string, now = new Date()) {
    const rows = await this.prisma.passportInboxItem.findMany({ where: { tenantId, patientId }, orderBy: { createdAt: "desc" }, take: 100 });
    return rows.filter((r) => !r.snoozedUntil || r.snoozedUntil <= now).map((r) => ({ id: r.id, kind: r.kind, state: r.state, createdAt: r.createdAt, lockScreen: lockScreenText(r.kind as InboxKind, asLocale(r.locale)) }));
  }

  async transitionInbox(tenantId: string, id: string, to: PassportInboxState, now = new Date()) {
    const item = await this.prisma.passportInboxItem.findFirst({ where: { id, tenantId } });
    if (!item) throw new NotFoundException("Item not found");
    if (!canTransition(item.state, to)) throw new BadRequestException({ code: "INBOX_TRANSITION_INVALID", message: `${item.state} -> ${to}` });
    const stamp = to === "DELIVERED" ? { deliveredAt: now } : to === "READ" ? { readAt: now } : to === "ACTION_COMPLETED" ? { actionCompletedAt: now } : {};
    return this.prisma.passportInboxItem.update({ where: { id }, data: { state: to, ...stamp } });
  }

  async snoozeInbox(tenantId: string, id: string, until: Date) {
    const r = await this.prisma.passportInboxItem.updateMany({ where: { id, tenantId }, data: { snoozedUntil: until } });
    if (r.count !== 1) throw new NotFoundException("Item not found");
    return { id, snoozedUntil: until.toISOString() };
  }

  // ---- activation touchpoints -----------------------------------------------------------------------------------------------------------------------
  /** Decide and record an optional invitation attempt. Nothing is sent here: the result tells the calling flow whether it may offer the invitation. Never blocks the underlying service. */
  async recordInvite(tenantId: string, user: JwtUser, input: { patientId: string; touchpoint: string; channel: string; source?: Record<string, unknown>; accountActive?: boolean; suppressed?: boolean; quiet?: QuietHours }, now = new Date()) {
    this.assertRole(user, FRONT_DESK);
    if (!isTouchpoint(input.touchpoint)) throw new BadRequestException({ code: "TOUCHPOINT_INVALID", message: "Unknown touchpoint" });
    const src = sanitiseSource(input.source ?? {});
    if (!src.ok) throw new BadRequestException({ code: "INVITE_SOURCE_NOT_ALLOWED", message: `Not allowed: ${src.rejected.join(", ")}` });
    const patient = await this.prisma.patient.findFirst({ where: { id: input.patientId, tenantId }, select: { id: true } });
    if (!patient) throw new NotFoundException("Patient not found");
    const rows = await this.prisma.passportTouchpointInvite.findMany({ where: { tenantId, patientId: input.patientId }, orderBy: { createdAt: "desc" }, take: 50 });
    const history: InviteHistory = rows.map((r) => ({ touchpoint: r.touchpoint as InviteHistory[number]["touchpoint"], channel: r.channel, at: r.createdAt, outcome: r.outcome }));
    const decision = decideInvite({ touchpoint: input.touchpoint, channel: input.channel, now, accountActive: input.accountActive ?? false, suppressed: input.suppressed ?? false, quiet: input.quiet ?? null, history });
    if (decision.send) await this.prisma.passportTouchpointInvite.create({ data: { tenantId, patientId: input.patientId, touchpoint: input.touchpoint, channel: input.channel, source: src.value } });
    return decision;
  }

  async answerInvite(tenantId: string, patientId: string, touchpoint: string, outcome: "DECLINED" | "ACCEPTED") {
    const last = await this.prisma.passportTouchpointInvite.findFirst({ where: { tenantId, patientId, touchpoint, outcome: "SENT" }, orderBy: { createdAt: "desc" } });
    if (!last) throw new NotFoundException("No open invitation");
    return this.prisma.passportTouchpointInvite.update({ where: { id: last.id }, data: { outcome } });
  }
}
