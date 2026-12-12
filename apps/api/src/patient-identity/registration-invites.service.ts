import { BadRequestException, ForbiddenException, HttpException, HttpStatus, Injectable, Logger, NotFoundException, UnprocessableEntityException } from "@nestjs/common";
import { MessageChannel, Prisma, RegistrationInviteStatus } from "@prisma/client";
import { createHmac } from "node:crypto";
import { blindIndex, maskPhone } from "@kiorly/patient-identity";
import { AuditService } from "../audit/audit.service";
import type { JwtUser } from "../auth/jwt-user";
import { fetchClinicScopeIds } from "../common/clinic-scope";
import { normalizePhoneToE164 } from "../common/phone-e164";
import { isMock } from "../common/provider-mode";
import { FeatureFlagsService } from "../feature-flags/feature-flags.service";
import { requireFeature } from "../feature-flags/require-feature";
import { resolveMarketForTenant } from "../markets/market-resolver.contract";
import { MessagingService } from "../messaging/messaging.service";
import { resolveMarketTemplate, whatsAppConfigFromMarket } from "../messaging/whatsapp-market-config.contract";
import { MessagingConsentService } from "../patients/messaging-consent.service";
import { PrismaService } from "../prisma/prisma.service";
import type { CreateRegistrationInviteDto, ListInvitesQueryDto, PutInviteTemplateDto } from "./dto/invite.dto";
import { IdentityRateLimiter } from "./identity-rate-limiter.service";
import {
  assertInviteMessageSafe, chainFrom, DEFAULT_INVITE_TEMPLATES, INVITE_CHANNELS, INVITE_TEMPLATE_KEYS, INVITE_WORDING_STATUS, pickLocale, renderInviteText,
  validateInviteTemplateBody, type InviteChannel, type InviteLocale, type InviteTemplateKind,
} from "./invite-templates";
import { OnboardingEventsService } from "./onboarding-events.service";
import { RegistrationLinksService } from "./registration-links.service";

export const FLAG_WHATSAPP_ONBOARDING = "patients.whatsapp_onboarding";
export const MAX_INVITE_REMINDERS = 2;
const INVITES_PER_CONTACT_PER_DAY = 3;
const DAY_MS = 86_400_000;
const LIVE: RegistrationInviteStatus[] = ["QUEUED", "SENT", "DELIVERED", "OPENED"];

type InviteRow = Prisma.RegistrationInviteGetPayload<Record<string, never>>;

/** Time between a send and its first reminder, and between reminders (env PATIENT_INVITE_REMINDER_HOURS, 1 to 72, default 24). */
export function reminderIntervalMs(env: NodeJS.ProcessEnv = process.env): number {
  const n = Number(env.PATIENT_INVITE_REMINDER_HOURS);
  return (Number.isFinite(n) && n >= 1 && n <= 72 ? n : 24) * 3_600_000;
}

/** Key for the contact blind index: PATIENT_INVITE_INDEX_KEY, else derived from the registration link signing secret, else null (no index; sends are still limited per user). */
export function inviteIndexKey(env: NodeJS.ProcessEnv, signingSecret: string | Buffer | null): string | null {
  const k = env.PATIENT_INVITE_INDEX_KEY?.trim();
  if (k && Buffer.byteLength(k, "utf8") >= 16) return k;
  if (signingSecret) return createHmac("sha256", signingSecret).update("kx-invite-contact-index:v1").digest("hex");
  return null;
}

export function maskEmail(email: string): string {
  const [local, domain] = email.trim().toLowerCase().split("@");
  if (!local || !domain) return "***";
  return `${local[0]}***@${domain}`;
}

const LINK_IN_TEXT = /register\/kxrg1\.[A-Za-z0-9_.-]+/g;

interface Destination { phone: string | null; email: string | null }

@Injectable()
export class RegistrationInvitesService {
  private readonly log = new Logger(RegistrationInvitesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly flags: FeatureFlagsService,
    private readonly links: RegistrationLinksService,
    private readonly messaging: MessagingService,
    private readonly consent: MessagingConsentService,
    private readonly onboarding: OnboardingEventsService,
    private readonly limiter: IdentityRateLimiter,
    private readonly audit: AuditService,
  ) {}

  // -------------------------------------------------------------------------------------------------- templates

  async ensureTemplates(tenantId: string): Promise<void> {
    for (const kind of Object.keys(INVITE_TEMPLATE_KEYS) as InviteTemplateKind[]) {
      for (const channel of INVITE_CHANNELS) {
        const d = DEFAULT_INVITE_TEMPLATES[kind][channel];
        await this.prisma.messageTemplate.upsert({
          where: { tenantId_key_channel: { tenantId, key: INVITE_TEMPLATE_KEYS[kind], channel } },
          create: { tenantId, key: INVITE_TEMPLATE_KEYS[kind], channel, bodyEn: d.bodyEn, bodyAr: d.bodyAr, subjectEn: d.subjectEn ?? null, subjectAr: d.subjectAr ?? null },
          update: {},
        });
      }
    }
  }

  async listTemplates(tenantId: string) {
    await this.ensureTemplates(tenantId);
    const rows = await this.prisma.messageTemplate.findMany({ where: { tenantId, key: { in: Object.values(INVITE_TEMPLATE_KEYS) } }, orderBy: [{ key: "asc" }, { channel: "asc" }] });
    return {
      wordingStatus: INVITE_WORDING_STATUS,
      placeholders: ["clinic", "link"],
      items: rows.map((r) => ({
        kind: (Object.entries(INVITE_TEMPLATE_KEYS).find(([, k]) => k === r.key)?.[0] ?? "invite") as InviteTemplateKind,
        channel: r.channel, bodyEn: r.bodyEn, bodyAr: r.bodyAr, subjectEn: r.subjectEn, subjectAr: r.subjectAr,
      })),
    };
  }

  async putTemplate(tenantId: string, user: JwtUser, body: PutInviteTemplateDto) {
    await requireFeature(this.flags, tenantId, FLAG_WHATSAPP_ONBOARDING);
    const needLink = body.kind !== "completed";
    for (const [field, text, link] of [["bodyEn", body.bodyEn, needLink], ["bodyAr", body.bodyAr, needLink], ["subjectEn", body.subjectEn, false], ["subjectAr", body.subjectAr, false]] as const) {
      if (text === undefined) continue;
      const problems = validateInviteTemplateBody(text, { requireLink: link });
      if (problems.length) throw new BadRequestException({ code: "TEMPLATE_INVALID", message: "An invitation may only contain the clinic name and the secure link", field, problems });
    }
    await this.ensureTemplates(tenantId);
    await this.prisma.messageTemplate.update({
      where: { tenantId_key_channel: { tenantId, key: INVITE_TEMPLATE_KEYS[body.kind], channel: body.channel } },
      data: { bodyEn: body.bodyEn, bodyAr: body.bodyAr, ...(body.subjectEn !== undefined ? { subjectEn: body.subjectEn } : {}), ...(body.subjectAr !== undefined ? { subjectAr: body.subjectAr } : {}) },
    });
    await this.audit.recordEvent({ tenantId, actorId: user.userId, clinicId: null, action: "REGISTRATION_INVITE_TEMPLATE_UPDATED", resource: "MessageTemplate", resourceId: INVITE_TEMPLATE_KEYS[body.kind], metadata: { kind: body.kind, channel: body.channel } });
    return this.listTemplates(tenantId);
  }

  /** The clinic name in the patient's language: the organisation's brand name first, the branch name as a fallback. */
  private async brandName(tenantId: string, clinicId: string, locale: InviteLocale): Promise<string> {
    const t = await this.prisma.tenant.findUnique({ where: { id: tenantId }, select: { name: true, nameAr: true, clinics: { where: { id: clinicId }, select: { nameEn: true, nameAr: true } } } });
    const c = t?.clinics[0];
    const name = locale === "ar" ? t?.nameAr?.trim() || c?.nameAr?.trim() || t?.name?.trim() || c?.nameEn?.trim() : t?.name?.trim() || c?.nameEn?.trim() || t?.nameAr?.trim();
    return name || "Kiorly";
  }

  /** Renders one message. Everything that leaves the system passes `assertInviteMessageSafe`. */
  async renderMessage(tenantId: string, clinicId: string, kind: InviteTemplateKind, channel: InviteChannel, locale: InviteLocale, link?: string): Promise<{ body: string; subject: string | null; clinic: string }> {
    await this.ensureTemplates(tenantId);
    const row = await this.prisma.messageTemplate.findUnique({ where: { tenantId_key_channel: { tenantId, key: INVITE_TEMPLATE_KEYS[kind], channel } } });
    const d = DEFAULT_INVITE_TEMPLATES[kind][channel];
    const clinic = await this.brandName(tenantId, clinicId, locale);
    const tplBody = (locale === "ar" ? row?.bodyAr : row?.bodyEn) || (locale === "ar" ? d.bodyAr : d.bodyEn);
    const tplSubject = locale === "ar" ? row?.subjectAr ?? d.subjectAr : row?.subjectEn ?? d.subjectEn;
    // A stored template that no longer passes the rules (edited in the database) is replaced by the default rather than sent.
    const bodyOk = validateInviteTemplateBody(tplBody, { requireLink: kind !== "completed" }).length === 0;
    const text = bodyOk ? tplBody : locale === "ar" ? d.bodyAr : d.bodyEn;
    const body = renderInviteText(text, { clinic, link });
    assertInviteMessageSafe(body, { clinic, link });
    const subject = channel === MessageChannel.EMAIL && tplSubject ? renderInviteText(tplSubject, { clinic }) : null;
    return { body, subject, clinic };
  }

  // ----------------------------------------------------------------------------------------------- destinations

  private async marketRegion(tenantId: string): Promise<string> {
    const t = await this.prisma.tenant.findUnique({ where: { id: tenantId }, select: { market: { select: { defaultPhoneRegion: true } } } });
    return t?.market?.defaultPhoneRegion ?? "EG";
  }

  private async channelUsable(tenantId: string, patientId: string | null, ch: InviteChannel, kind: InviteTemplateKind, dest: Destination): Promise<"OK" | "NO_ADDRESS" | "CONSENT" | "NOT_CONFIGURED"> {
    if (ch === MessageChannel.EMAIL ? !dest.email : !dest.phone) return "NO_ADDRESS";
    if (patientId) {
      try { await this.consent.assertCanSend(tenantId, patientId, ch, INVITE_TEMPLATE_KEYS[kind]); } catch { return "CONSENT"; }
    }
    if (ch === MessageChannel.WHATSAPP && !isMock("whatsapp")) {
      const ctx = await resolveMarketForTenant(this.prisma, tenantId);
      if (!resolveMarketTemplate(whatsAppConfigFromMarket(ctx.providerConfig), INVITE_TEMPLATE_KEYS[kind])) return "NOT_CONFIGURED";
    }
    return "OK";
  }

  private async queue(
    inv: { id: string; tenantId: string; clinicId: string; patientId: string | null; appointmentId: string | null },
    kind: InviteTemplateKind, ch: InviteChannel, locale: InviteLocale, dest: Destination, link: string, extraMeta: Record<string, unknown> = {},
  ) {
    const msg = await this.renderMessage(inv.tenantId, inv.clinicId, kind, ch, locale, link);
    const to = ch === MessageChannel.EMAIL ? dest.email! : dest.phone!;
    return this.messaging.queueMessage(inv.tenantId, {
      patientId: inv.patientId ?? undefined, appointmentId: inv.appointmentId ?? undefined, channel: ch, toPhone: to, templateKey: INVITE_TEMPLATE_KEYS[kind],
      body: msg.subject ? `${msg.subject}\n\n${msg.body}` : msg.body, variables: { clinic: msg.clinic, link },
      metadata: { registrationInviteId: inv.id, kind, ...(dest.email && ch !== MessageChannel.EMAIL ? { fallbackEmail: dest.email } : {}), ...extraMeta },
    });
  }

  // ------------------------------------------------------------------------------------------------------ create

  async create(tenantId: string, user: JwtUser, input: CreateRegistrationInviteDto) {
    await requireFeature(this.flags, tenantId, FLAG_WHATSAPP_ONBOARDING);
    await this.limiter.enforce(`pid-invite:u:${user.userId}`, 30, 60_000);
    if (!input.appointmentId && !input.patientId && !input.phone && !input.email) throw new BadRequestException({ code: "CONTACT_REQUIRED", message: "Give an appointment or a phone number" });
    const locale = pickLocale(input.locale);
    const channel = input.channel as InviteChannel;

    let clinicId = input.clinicId ?? null;
    let patientId: string | null = null;
    const raw: { phone?: string | null; email?: string | null } = { phone: input.phone, email: input.email };
    if (input.appointmentId) {
      const appt = await this.prisma.appointment.findFirst({ where: { id: input.appointmentId, tenantId }, select: { clinicId: true, patientId: true, patient: { select: { phone: true, email: true } } } });
      if (!appt) throw new NotFoundException("Appointment not found");
      clinicId = appt.clinicId;
      patientId = appt.patientId;
      raw.phone = raw.phone ?? appt.patient?.phone ?? null;
      raw.email = raw.email ?? appt.patient?.email ?? null;
    }
    if (!input.appointmentId && input.patientId) {
      const pt = await this.prisma.patient.findFirst({ where: { id: input.patientId, tenantId, deletedAt: null }, select: { id: true, phone: true, email: true, homeBranchId: true } });
      if (!pt) throw new NotFoundException("Patient not found");
      patientId = pt.id;
      clinicId = clinicId ?? pt.homeBranchId;
      raw.phone = raw.phone ?? pt.phone ?? null;
      raw.email = raw.email ?? pt.email ?? null;
    }
    if (!clinicId) throw new BadRequestException({ code: "CLINIC_REQUIRED", message: "A branch is required when there is no appointment" });
    await this.links.assertClinicInScope(tenantId, user, clinicId);

    const region = await this.marketRegion(tenantId);
    const phone = raw.phone ? normalizePhoneToE164(raw.phone, region as never) : null;
    if (raw.phone && !phone && !input.appointmentId && !input.patientId) throw new BadRequestException({ code: "PHONE_INVALID", message: "That mobile number is not valid" });
    const dest: Destination = { phone, email: raw.email?.trim().toLowerCase() || null };

    // Which channel can actually be used, in chain order. Nothing is written if none can.
    const skipped: Array<{ channel: string; reason: string }> = [];
    let first: InviteChannel | null = null;
    for (const ch of chainFrom(channel)) {
      const usable = await this.channelUsable(tenantId, patientId, ch, "invite", dest);
      if (usable === "OK") { first = ch; break; }
      skipped.push({ channel: ch, reason: usable });
    }
    if (!first) throw new UnprocessableEntityException({ code: "NO_DELIVERABLE_CHANNEL", message: "No channel can deliver this invitation", skipped });

    // Per contact limit through the blind index (the contact itself is not stored on the invite).
    const key = inviteIndexKey(process.env, this.links.keyringOrNull?.signing.secret ?? null);
    const contactValue = dest.phone ?? dest.email!;
    const contactIndex = key ? blindIndex(contactValue, key, dest.phone ? "mobile" : "email") : null;
    if (contactIndex) {
      const recent = await this.prisma.registrationInvite.count({ where: { tenantId, contactIndex, createdAt: { gte: new Date(Date.now() - DAY_MS) } } });
      if (recent >= INVITES_PER_CONTACT_PER_DAY) throw new HttpException({ statusCode: 429, code: "INVITE_RATE_LIMITED", message: "Too many invitations were sent to this contact today" }, HttpStatus.TOO_MANY_REQUESTS);
    }

    const linkRow = await this.links.createInviteLinkRow(tenantId, user.userId, clinicId, input.expiresInHours);
    const inviteRow = await this.prisma.registrationInvite.create({
      data: {
        tenantId, clinicId, linkId: linkRow.id, channel: first, status: "QUEUED", locale, appointmentId: input.appointmentId ?? null, patientId,
        contactMasked: dest.phone ? maskPhone(dest.phone) ?? "***" : maskEmail(dest.email!), contactIndex, channelsTried: [first],
        expiresAt: linkRow.expiresAt!, createdBy: user.userId,
      },
    });
    const { url } = this.links.tokenFor(linkRow);
    try {
      const out = await this.queue(inviteRow, "invite", first, locale, dest, url);
      await this.prisma.registrationInvite.update({ where: { id: inviteRow.id }, data: { outboundMessageId: out.id } });
    } catch (e) {
      // The queue refused (quota, consent raced): the link is dead weight, revoke it and report.
      await this.prisma.registrationLink.update({ where: { id: linkRow.id }, data: { revokedAt: new Date() } });
      await this.prisma.registrationInvite.update({ where: { id: inviteRow.id }, data: { status: "FAILED", failureCode: "QUEUE_REFUSED" } });
      throw e;
    }
    await this.audit.recordEvent({
      tenantId, actorId: user.userId, clinicId, action: "REGISTRATION_INVITE_CREATED", resource: "RegistrationInvite", resourceId: inviteRow.id,
      metadata: { channel: first, requestedChannel: channel, locale, expiresInHours: input.expiresInHours, withAppointment: Boolean(input.appointmentId), skipped },
    });
    return { ...this.view(await this.prisma.registrationInvite.findUniqueOrThrow({ where: { id: inviteRow.id } })), linkId: linkRow.id, skipped };
  }

  // ------------------------------------------------------------------------------------------------------- read

  private view(r: InviteRow) {
    return {
      id: r.id, clinicId: r.clinicId, channel: r.channel, status: r.status, locale: r.locale, appointmentId: r.appointmentId, contact: r.contactMasked, channelsTried: r.channelsTried,
      failureCode: r.failureCode, reminderCount: r.reminderCount, expiresAt: r.expiresAt, createdAt: r.createdAt, sentAt: r.sentAt, deliveredAt: r.deliveredAt, openedAt: r.openedAt, completedAt: r.completedAt,
    };
  }

  async list(tenantId: string, user: JwtUser, q: ListInvitesQueryDto) {
    const scope = await fetchClinicScopeIds(this.prisma, tenantId, user);
    if (scope !== null && scope.length === 0) return { items: [] };
    const where: Prisma.RegistrationInviteWhereInput = {
      tenantId,
      ...(q.clinicId ? { clinicId: scope && !scope.includes(q.clinicId) ? "__none__" : q.clinicId } : scope ? { clinicId: { in: scope } } : {}),
      ...(q.appointmentId ? { appointmentId: q.appointmentId } : {}),
      ...(q.status ? { status: q.status as RegistrationInviteStatus } : {}),
    };
    const rows = await this.prisma.registrationInvite.findMany({ where, orderBy: { createdAt: "desc" }, take: 100 });
    return { items: rows.map((r) => this.view(r)) };
  }

  async getInTenant(tenantId: string, id: string) {
    const r = await this.prisma.registrationInvite.findFirst({ where: { id, tenantId } });
    if (!r) throw new ForbiddenException("Invite not found");
    return r;
  }

  // -------------------------------------------------------------------------------------------- patient side hooks

  /** Public page opened (called with the resolved link id). The first open moves the invite to OPENED and records STARTED. Never throws. */
  async markOpened(linkId: string): Promise<boolean> {
    try {
      const inv = await this.prisma.registrationInvite.findUnique({ where: { linkId }, select: { id: true, tenantId: true, clinicId: true } });
      if (!inv) return false;
      const r = await this.prisma.registrationInvite.updateMany({ where: { id: inv.id, status: { in: ["QUEUED", "SENT", "DELIVERED"] } }, data: { status: "OPENED", openedAt: new Date() } });
      if (r.count === 1) await this.onboarding.record({ tenantId: inv.tenantId, clinicId: inv.clinicId, channel: "WHATSAPP", stage: "STARTED", origin: "STANDALONE", refId: inv.id });
      return true;
    } catch (e) { this.log.warn(`markOpened: ${e instanceof Error ? e.message : String(e)}`); return true; }
  }

  /** The patient submitted the form through an invite link. Records COMPLETED and sends the thank-you (clinic name only). Returns true when the link belonged to an invite. */
  async markCompleted(linkId: string, submissionId: string): Promise<boolean> {
    try {
      const inv = await this.prisma.registrationInvite.findUnique({ where: { linkId } });
      if (!inv) return false;
      const now = new Date();
      const r = await this.prisma.registrationInvite.updateMany({ where: { id: inv.id, status: { in: LIVE } }, data: { status: "COMPLETED", completedAt: now, submissionId, nextReminderAt: null } });
      if (r.count !== 1) return true;
      await this.onboarding.record({ tenantId: inv.tenantId, clinicId: inv.clinicId, channel: "WHATSAPP", stage: "COMPLETED", durationMs: inv.openedAt ? now.getTime() - inv.openedAt.getTime() : null, created: false, origin: "STANDALONE", refId: submissionId });
      if (await this.flagOn(inv.tenantId)) await this.sendFollowUp(inv, "completed", false);
      return true;
    } catch (e) { this.log.warn(`markCompleted: ${e instanceof Error ? e.message : String(e)}`); return true; }
  }

  // --------------------------------------------------------------------------------------------- reconciliation

  private async flagOn(tenantId: string): Promise<boolean> {
    try { await requireFeature(this.flags, tenantId, FLAG_WHATSAPP_ONBOARDING); return true; } catch { return false; }
  }

  private async destinationOf(inv: { tenantId: string; outboundMessageId: string | null }): Promise<Destination> {
    if (!inv.outboundMessageId) return { phone: null, email: null };
    const last = await this.prisma.outboundMessage.findFirst({ where: { id: inv.outboundMessageId, tenantId: inv.tenantId }, select: { channel: true, toPhone: true, metadata: true } });
    if (!last) return { phone: null, email: null };
    const meta = (last.metadata && typeof last.metadata === "object" ? last.metadata : {}) as Record<string, unknown>;
    const fallbackEmail = typeof meta.fallbackEmail === "string" ? meta.fallbackEmail : null;
    return last.channel === MessageChannel.EMAIL ? { phone: null, email: last.toPhone } : { phone: last.toPhone, email: fallbackEmail };
  }

  /** Reminder or thank-you on the invite's current channel. Returns whether a message was queued. */
  private async sendFollowUp(inv: InviteRow, kind: "reminder" | "completed", withLink: boolean): Promise<boolean> {
    const dest = await this.destinationOf(inv);
    const ch = inv.channel as InviteChannel;
    if ((await this.channelUsable(inv.tenantId, inv.patientId, ch, kind, dest)) !== "OK") return false;
    let link = "";
    if (withLink) {
      const row = await this.prisma.registrationLink.findUnique({ where: { id: inv.linkId } });
      if (!row || row.revokedAt || row.usedAt || (row.expiresAt && row.expiresAt.getTime() <= Date.now())) return false;
      link = this.links.tokenFor(row).url;
    }
    try {
      await this.queue(inv, kind, ch, pickLocale(inv.locale), dest, link, { followUp: true });
      return true;
    } catch (e) { this.log.warn(`invite follow-up not queued: ${e instanceof Error ? e.message : String(e)}`); return false; }
  }

  /** Redacts the bearer link from a sent outbound row: the link is single use and short lived, but there is no reason to keep it. */
  private async scrubOutbound(id: string): Promise<void> {
    const row = await this.prisma.outboundMessage.findUnique({ where: { id }, select: { body: true, variablesJson: true } });
    if (!row) return;
    const vars = row.variablesJson && typeof row.variablesJson === "object" && !Array.isArray(row.variablesJson) ? { ...(row.variablesJson as Record<string, unknown>) } : null;
    if (vars && "link" in vars) vars.link = "[redacted]";
    await this.prisma.outboundMessage.update({ where: { id }, data: { body: row.body.replace(LINK_IN_TEXT, "register/[redacted]"), ...(vars ? { variablesJson: vars as Prisma.InputJsonValue } : {}) } });
  }

  private async scrubFallbackEmail(outboundId: string): Promise<void> {
    const row = await this.prisma.outboundMessage.findUnique({ where: { id: outboundId }, select: { metadata: true } });
    const meta = row?.metadata && typeof row.metadata === "object" && !Array.isArray(row.metadata) ? { ...(row.metadata as Record<string, unknown>) } : null;
    if (meta && "fallbackEmail" in meta) { delete meta.fallbackEmail; await this.prisma.outboundMessage.update({ where: { id: outboundId }, data: { metadata: meta as Prisma.InputJsonValue } }); }
  }

  private async scheduleReminder(inv: { id: string; reminderCount: number; expiresAt: Date }, from: Date): Promise<void> {
    if (inv.reminderCount >= MAX_INVITE_REMINDERS) { await this.prisma.registrationInvite.update({ where: { id: inv.id }, data: { nextReminderAt: null } }); return; }
    // The interval is the configured one, but never more than a third of what is left, so a short invite still gets its two reminders before it expires.
    const remaining = inv.expiresAt.getTime() - from.getTime();
    const at = new Date(from.getTime() + Math.min(reminderIntervalMs(), Math.floor(remaining / 3)));
    await this.prisma.registrationInvite.update({ where: { id: inv.id }, data: { nextReminderAt: remaining > 2 * 3_600_000 && at.getTime() < inv.expiresAt.getTime() - 3_600_000 ? at : null } });
  }

  /** Moves to the next channel of the chain after a failure. Terminal FAILED when nothing is left. */
  private async advance(inv: InviteRow, failureCode: string): Promise<void> {
    const dest = await this.destinationOf(inv);
    const remaining = chainFrom(inv.channel as InviteChannel).filter((c) => !inv.channelsTried.includes(c));
    let picked: InviteChannel | null = null;
    let lastReason = failureCode;
    for (const ch of remaining) {
      const usable = await this.channelUsable(inv.tenantId, inv.patientId, ch, "invite", dest);
      if (usable === "OK") { picked = ch; break; }
      lastReason = `${ch}_${usable}`;
    }
    const linkRow = await this.prisma.registrationLink.findUnique({ where: { id: inv.linkId } });
    const linkLive = linkRow && !linkRow.revokedAt && !linkRow.usedAt && !(linkRow.expiresAt && linkRow.expiresAt.getTime() <= Date.now());
    if (!picked || !linkRow || !linkLive) {
      await this.prisma.registrationInvite.update({ where: { id: inv.id }, data: { status: "FAILED", failureCode: (picked ? "LINK_NOT_ACTIVE" : lastReason).slice(0, 60), nextReminderAt: null } });
      if (inv.outboundMessageId) await this.scrubFallbackEmail(inv.outboundMessageId);
      return;
    }
    try {
      const out = await this.queue(inv, "invite", picked, pickLocale(inv.locale), dest, this.links.tokenFor(linkRow).url);
      await this.prisma.registrationInvite.update({ where: { id: inv.id }, data: { channel: picked, status: "QUEUED", channelsTried: { push: picked }, outboundMessageId: out.id, failureCode: failureCode.slice(0, 60) } });
    } catch {
      await this.prisma.registrationInvite.update({ where: { id: inv.id }, data: { status: "FAILED", failureCode: "QUEUE_REFUSED", nextReminderAt: null } });
    }
  }

  /**
   * One pass of the invite job (called by the scheduler every minute and by tests): mirrors delivery state, moves a failed invite to the next channel,
   * sends at most MAX_INVITE_REMINDERS reminders and expires what is past its time. Safe to run twice.
   */
  async reconcile(now = new Date()): Promise<{ synced: number; advanced: number; reminded: number; expired: number }> {
    const out = { synced: 0, advanced: 0, reminded: 0, expired: 0 };
    const flagCache = new Map<string, boolean>();
    const on = async (t: string) => { if (!flagCache.has(t)) flagCache.set(t, await this.flagOn(t)); return flagCache.get(t)!; };

    // 1. delivery state of the message currently in flight
    const inflight = await this.prisma.registrationInvite.findMany({ where: { status: { in: ["QUEUED", "SENT"] }, outboundMessageId: { not: null } }, take: 200, orderBy: { createdAt: "asc" } });
    for (const inv of inflight) {
      const m = await this.prisma.outboundMessage.findFirst({ where: { id: inv.outboundMessageId!, tenantId: inv.tenantId } });
      if (!m) continue;
      if (m.status === "FAILED") {
        out.synced += 1;
        if (await on(inv.tenantId)) { await this.advance(inv, (m.failureClass ?? "FAILED").slice(0, 40)); out.advanced += 1; }
        else await this.prisma.registrationInvite.update({ where: { id: inv.id }, data: { status: "FAILED", failureCode: m.failureClass ?? "FAILED" } });
      } else if (m.status === "SENT" || m.status === "DELIVERED" || m.status === "READ") {
        const delivered = m.status !== "SENT";
        const firstSend = inv.status === "QUEUED";
        await this.prisma.registrationInvite.update({ where: { id: inv.id }, data: { status: delivered ? "DELIVERED" : "SENT", sentAt: m.sentAt ?? now, ...(delivered ? { deliveredAt: m.deliveredAt ?? now } : {}) } });
        if (firstSend) { await this.scrubOutbound(m.id); await this.scheduleReminder(inv, m.sentAt ?? now); }
        out.synced += 1;
      }
    }
    // a DELIVERED receipt that arrives after the invite was already marked SENT
    const sentOnly = await this.prisma.registrationInvite.findMany({ where: { status: "SENT", outboundMessageId: { not: null } }, take: 200 });
    for (const inv of sentOnly) {
      const m = await this.prisma.outboundMessage.findFirst({ where: { id: inv.outboundMessageId!, tenantId: inv.tenantId }, select: { status: true, deliveredAt: true } });
      if (m && (m.status === "DELIVERED" || m.status === "READ")) { await this.prisma.registrationInvite.update({ where: { id: inv.id }, data: { status: "DELIVERED", deliveredAt: m.deliveredAt ?? now } }); out.synced += 1; }
    }

    // 2. expiry
    const stale = await this.prisma.registrationInvite.findMany({ where: { status: { in: LIVE }, expiresAt: { lte: now } }, take: 500 });
    for (const inv of stale) {
      const r = await this.prisma.registrationInvite.updateMany({ where: { id: inv.id, status: { in: LIVE } }, data: { status: "EXPIRED", nextReminderAt: null } });
      if (r.count === 1) {
        out.expired += 1;
        if (inv.openedAt) await this.onboarding.record({ tenantId: inv.tenantId, clinicId: inv.clinicId, channel: "WHATSAPP", stage: "ABANDONED", durationMs: inv.expiresAt.getTime() - inv.openedAt.getTime(), origin: "STANDALONE", refId: inv.id });
      }
    }

    // 3. reminders (at most MAX_INVITE_REMINDERS per invite)
    const due = await this.prisma.registrationInvite.findMany({
      where: { status: { in: ["SENT", "DELIVERED", "OPENED"] }, reminderCount: { lt: MAX_INVITE_REMINDERS }, nextReminderAt: { lte: now }, expiresAt: { gt: now } },
      take: 100, orderBy: { nextReminderAt: "asc" },
    });
    for (const inv of due) {
      if (!(await on(inv.tenantId))) continue;
      // Claim first so two instances never send the same reminder.
      const claimed = await this.prisma.registrationInvite.updateMany({ where: { id: inv.id, reminderCount: inv.reminderCount, nextReminderAt: { lte: now } }, data: { reminderCount: { increment: 1 }, nextReminderAt: null } });
      if (claimed.count !== 1) continue;
      if (await this.sendFollowUp(inv, "reminder", true)) {
        out.reminded += 1;
        await this.scheduleReminder({ id: inv.id, reminderCount: inv.reminderCount + 1, expiresAt: inv.expiresAt }, now);
      } else {
        // nothing went out: do not spend a reminder on it
        await this.prisma.registrationInvite.update({ where: { id: inv.id }, data: { reminderCount: inv.reminderCount } });
      }
    }
    return out;
  }
}
