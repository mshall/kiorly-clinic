import { Injectable, Logger, OnModuleDestroy, OnModuleInit, Optional } from "@nestjs/common";
import { MessageChannel, Prisma } from "@prisma/client";
import { commsClient } from "@kiorly/engines";
import { AuditService } from "../audit/audit.service";
import { FeatureFlagsService } from "../feature-flags/feature-flags.service";
import { PrismaService } from "../prisma/prisma.service";
import { writeMessagingConsent } from "../patients/messaging-consent-write.service";
import { MESSAGING_CONSENT_MARKETING } from "../patients/messaging-consent.types";
import { CLINIC_PRODUCT, outboundIdFromKey, pushIdFromKey, purposeForTemplate, requestForOutbound, type BuiltRequest } from "./comms-hub.mapping";
import { templateKeyFor } from "@kiorly/contracts";
import { PrismaCommsOutboxStore } from "./prisma-comms-outbox.store";

const webPushKey = (k: unknown) => typeof k === "string" && k.startsWith("clinic.webpush.");

/** The hub organisation an OTP is sent under: a sign-in code belongs to no clinic organisation yet (signup, reset by phone). */
const COMMS_OTP_ORG = (process.env.KIORLY_COMMS_OTP_ORG_ID ?? "kiorly-clinic").trim() || "kiorly-clinic";

export type CommsHubMode = "OFF" | "SHADOW" | "PRIMARY";
export const COMMS_FLAG = "clinic.comms_via_hub";
const TICK_MS = 5_000;
const PURGE_MS = 60 * 60_000;
/** ADR-101 retention: contact data in a final outbox row is kept 7 days after the row became final. */
export const COMMS_CONTACT_RETENTION_DAYS = 7;

/**
 * Hub connection from the environment (secrets by reference: the deploy injects them; nothing in code). Absent => the hub path is OFF everywhere,
 * whatever the flag says. KIORLY_COMMS_CALLBACK_SECRET_PREVIOUS supports rotation.
 */
export function commsHubConfig(env: NodeJS.ProcessEnv = process.env) {
  const baseUrl = env.KIORLY_COMMS_URL?.trim();
  const secret = env.KIORLY_COMMS_SECRET?.trim();
  if (!baseUrl || !secret) return null;
  return {
    baseUrl,
    secret,
    productKey: env.KIORLY_COMMS_PRODUCT_KEY?.trim() || "kiorly-clinic",
    callbackSecrets: [env.KIORLY_COMMS_CALLBACK_SECRET, env.KIORLY_COMMS_CALLBACK_SECRET_PREVIOUS].map((s) => s?.trim()).filter((s): s is string => Boolean(s)),
  };
}

const fetchHttp: commsClient.CommsHttp = async (r) => {
  const res = await fetch(r.url, { method: r.method, headers: r.headers, body: r.body, signal: AbortSignal.timeout(r.timeoutMs) });
  const headers: Record<string, string> = {};
  res.headers.forEach((v, k) => { headers[k] = v; });
  return { status: res.status, headers, body: await res.text() };
};

/**
 * ADR-101 brief B: the Clinic side of the single communication layer.
 *  - OFF (default): no hub config, flag clinic.comms_via_hub not effective (launch-locked), or no organisation: legacy senders only, nothing reaches the hub.
 *  - SHADOW (flag on, Tenant.commsHubMode null or SHADOW): the legacy sender still sends; the hub gets a dryRun request (sends nothing) and the
 *    comparison is kept on the row (metadata.commsShadow). Never a second real send.
 *  - PRIMARY (flag on, commsHubMode PRIMARY): the row is handed to the durable CommsOutbox in one transaction and the legacy sender is not called.
 *    The dispatcher retries with the same idempotency key while Kiorly is down; status callbacks update the row.
 * Safety alerts (home-visit SOS, critical vitals) stay on their local in-app paths; they are not OutboundMessage rows.
 */
@Injectable()
export class CommsHubService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger(CommsHubService.name);
  private timer: ReturnType<typeof setInterval> | null = null;
  private purgeTimer: ReturnType<typeof setInterval> | null = null;
  readonly config = commsHubConfig();
  readonly client: commsClient.CommsClient | null;
  readonly dispatcher: commsClient.CommsDispatcher | null;
  shadowMatches = 0;
  shadowMismatches = 0;

  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly flags?: FeatureFlagsService,
    @Optional() private readonly audit?: AuditService,
    @Optional() http?: commsClient.CommsHttp,
  ) {
    this.client = this.config ? new commsClient.CommsClient({ baseUrl: this.config.baseUrl, productKey: this.config.productKey, secret: this.config.secret, http: http ?? fetchHttp }) : null;
    this.dispatcher = this.client ? new commsClient.CommsDispatcher(new PrismaCommsOutboxStore(this.prisma), this.client, { onFinal: (row, out) => this.onFinal(row, out) }) : null;
  }

  onModuleInit() {
    if (process.env.NODE_ENV === "test") return;
    // retention runs whether or not the hub is configured now: rows queued under an earlier configuration still get purged
    this.purgeTimer = setInterval(() => { void this.purgeContactData().catch((e) => this.log.warn(e instanceof Error ? e.message : String(e))); }, PURGE_MS);
    if (!this.dispatcher) return;
    this.timer = setInterval(() => { void this.tick().catch((e) => this.log.warn(e instanceof Error ? e.message : String(e))); }, TICK_MS);
  }
  onModuleDestroy() { if (this.timer) clearInterval(this.timer); if (this.purgeTimer) clearInterval(this.purgeTimer); }

  /**
   * ADR-101 retention (hourly): on CommsOutbox rows that became final (SENT, FAILED, EXPIRED) more than 7 days ago, request.recipient keeps only
   * ref, kind and subjectRef, and request.variables is dropped. Rows already reduced are not touched, so a second run changes nothing.
   * updatedAt is left as it was (the final time stays the retention anchor). Returns the number of rows purged.
   */
  async purgeContactData(now: Date = new Date()): Promise<number> {
    const cutoff = new Date(now.getTime() - COMMS_CONTACT_RETENTION_DAYS * 86_400_000);
    return this.prisma.$executeRaw`
      UPDATE "CommsOutbox"
      SET "request" = jsonb_set("request" - 'variables', '{recipient}',
            jsonb_strip_nulls(jsonb_build_object('ref', "request"->'recipient'->'ref', 'kind', "request"->'recipient'->'kind', 'subjectRef', "request"->'recipient'->'subjectRef')))
      WHERE "state" IN ('SENT', 'FAILED', 'EXPIRED') AND "updatedAt" < ${cutoff}
        AND ("request" ? 'variables' OR ((COALESCE("request"->'recipient', '{}'::jsonb) - 'ref' - 'kind' - 'subjectRef') <> '{}'::jsonb))`;
  }

  tick() { return this.dispatcher ? this.dispatcher.tick() : Promise.resolve(null); }

  async modeFor(tenantId: string): Promise<CommsHubMode> {
    if (!this.client || !this.flags) return "OFF";
    if (!(await this.flags.isEnabled(tenantId, COMMS_FLAG))) return "OFF";
    const t = await this.prisma.tenant.findUnique({ where: { id: tenantId }, select: { commsHubMode: true } });
    return t?.commsHubMode === "PRIMARY" ? "PRIMARY" : "SHADOW";
  }

  /**
   * The catalogue variables (contracts 1.33.0) for a row, built from the domain, never copied from the legacy row variables:
   * org = public clinic name (appointment clinic, else the organisation's first clinic), clinician = display name, date and time in the
   * clinic's timezone, money = formatted amount with the organisation currency, count, at = when the row was created. Only keys the
   * template declares are sent (the hub refuses undeclared ones); no patient name, no internal id.
   */
  async variablesFor(row: { tenantId: string; appointmentId?: string | null; templateKey: string | null; variablesJson: unknown; createdAt?: Date }, locale: "ar" | "en" = "ar"): Promise<Record<string, string | number>> {
    const purpose = purposeForTemplate(row.templateKey);
    const legacy = row.variablesJson && typeof row.variablesJson === "object" && !Array.isArray(row.variablesJson) ? (row.variablesJson as Record<string, unknown>) : {};
    const appt = row.appointmentId
      ? await this.prisma.appointment.findFirst({ where: { id: row.appointmentId, tenantId: row.tenantId }, select: { startsAt: true, clinic: { select: { nameEn: true, nameAr: true, timezone: true } }, clinician: { select: { displayName: true } } } })
      : null;
    const clinic = appt?.clinic ?? (await this.prisma.clinic.findFirst({ where: { tenantId: row.tenantId }, orderBy: { createdAt: "asc" }, select: { nameEn: true, nameAr: true, timezone: true } }));
    const tz = clinic?.timezone || "Africa/Cairo";
    const loc = locale === "ar" ? "ar-EG" : "en-GB";
    const fmtDate = (d: Date) => new Intl.DateTimeFormat(loc, { timeZone: tz, day: "numeric", month: "long", year: "numeric" }).format(d);
    const fmtTime = (d: Date) => new Intl.DateTimeFormat(loc, { timeZone: tz, hour: "2-digit", minute: "2-digit", hour12: false }).format(d);
    const v: Record<string, string | number> = {};
    const org = (locale === "ar" ? clinic?.nameAr || clinic?.nameEn : clinic?.nameEn || clinic?.nameAr)?.trim();
    if (org) v.org = org.slice(0, 120);
    if (appt) {
      if (appt.clinician?.displayName?.trim()) v.clinician = appt.clinician.displayName.trim().slice(0, 120);
      v.date = fmtDate(appt.startsAt);
      v.time = fmtTime(appt.startsAt);
    }
    if (purpose === "PAYMENT_REMINDER" || purpose === "RECEIPT") {
      const amount = Number(legacy.amount);
      if (Number.isFinite(amount) && amount > 0) {
        const t = await this.prisma.tenant.findUnique({ where: { id: row.tenantId }, select: { baseCurrency: true } });
        v.money = `${t?.baseCurrency ?? "EGP"} ${amount.toFixed(2)}`;
      }
      if (!v.date && typeof legacy.date === "string" && legacy.date.trim()) v.date = legacy.date.trim().slice(0, 40);
    }
    if ((purpose === "STAFF_ALERT" || purpose === "SAFETY_ALERT") && /^[0-9]{1,6}$/.test(String(legacy.count ?? ""))) v.count = Number(legacy.count);
    if (purpose === "ACCOUNT_SECURITY") v.at = new Intl.DateTimeFormat(loc, { timeZone: tz, dateStyle: "medium", timeStyle: "short" }).format(row.createdAt ?? new Date());
    if (purpose === "REPORT_DELIVERY" && !v.date) v.date = fmtDate(row.createdAt ?? new Date());
    // keep only what the template declares (the hub refuses undeclared keys)
    const allowed: Record<string, string[]> = {
      APPOINTMENT_CONFIRMATION: ["org", "clinician", "date", "time"], APPOINTMENT_REMINDER: ["org", "clinician", "date", "time"],
      APPOINTMENT_CHANGE: ["org", "date", "time"], WAITLIST_OFFER: ["org", "date", "time"], FAMILY_UPDATE: ["org", "date", "time"],
      PAYMENT_REMINDER: ["org", "money", "date"], RECEIPT: ["org", "money", "date"], REPORT_DELIVERY: ["org", "date"],
      STAFF_ALERT: ["org", "count"], SAFETY_ALERT: ["org", "count"], ACCOUNT_SECURITY: ["at"], RECALL_REMINDER: ["org"],
      PRESCRIPTION_UPDATE: ["org"], RESULT_READY: ["org"], REVIEW_INVITATION: ["org"],
    };
    const keep = purpose ? allowed[purpose] : undefined;
    return keep ? Object.fromEntries(Object.entries(v).filter(([k]) => keep.includes(k))) : {};
  }

  async buildRequest(row: Parameters<typeof requestForOutbound>[0] & { variablesJson: unknown; createdAt?: Date }, opts: { dryRun?: boolean; locale?: "ar" | "en" } = {}): Promise<BuiltRequest | null> {
    if (!purposeForTemplate(row.templateKey)) return null;
    const locale = opts.locale ?? "ar";
    return requestForOutbound(row, { variables: await this.variablesFor(row, locale), locale, dryRun: opts.dryRun });
  }

  /**
   * PRIMARY: queue the row for the hub and mark it HANDED_OFF, in one transaction. "LEGACY" = not a hub row (it stays on the legacy sender);
   * a template/variable problem fails the row locally with the hub's own code (TEMPLATE_VARIABLE_MISSING, ...) and queues nothing.
   */
  async handOff(row: Parameters<CommsHubService["buildRequest"]>[0]): Promise<"QUEUED" | "LEGACY" | "FAILED"> {
    if (!this.dispatcher) return "LEGACY";
    const built = await this.buildRequest(row);
    if (!built) return "LEGACY";
    if (!built.ok) {
      await this.prisma.outboundMessage.update({ where: { id: row.id }, data: { status: "FAILED", failureClass: "TEMPLATE", error: `${built.code}${built.paths.length ? ` ${built.paths.join(",")}` : ""}`.slice(0, 200) } });
      return "FAILED";
    }
    const req = built.req;
    const now = Date.now();
    const ttl = (commsClient.PURPOSE_RUNTIME[req.purpose]?.ttlSeconds ?? 86_400) * 1000;
    await this.prisma.$transaction(async (tx) => {
      const store = new PrismaCommsOutboxStore(tx);
      await store.enqueue({ id: crypto.randomUUID(), orgId: req.orgId, idempotencyKey: req.idempotencyKey, purpose: req.purpose, request: { ...req, expiresAt: new Date(now + ttl).toISOString() }, state: "PENDING", attempts: 0, nextAttemptAt: now, expiresAt: now + ttl, leaseUntil: 0, createdAt: now });
      await tx.outboundMessage.update({ where: { id: row.id }, data: { status: "HANDED_OFF", error: null, failureClass: null } });
    });
    return "QUEUED";
  }

  /** Queue any hub request on the durable CommsOutbox (optionally in the caller's transaction). Same TTL rule as handOff. */
  async queueRequest(req: commsClient.CommsRequest, tx?: Prisma.TransactionClient): Promise<{ id: string; duplicate: boolean }> {
    if (!this.dispatcher) throw new Error("comms hub not configured");
    const now = Date.now();
    const ttl = (commsClient.PURPOSE_RUNTIME[req.purpose]?.ttlSeconds ?? 86_400) * 1000;
    const store = new PrismaCommsOutboxStore(tx ?? this.prisma);
    return store.enqueue({ id: crypto.randomUUID(), orgId: req.orgId, idempotencyKey: req.idempotencyKey, purpose: req.purpose, request: { ...req, expiresAt: new Date(now + ttl).toISOString() }, state: "PENDING", attempts: 0, nextAttemptAt: now, expiresAt: now + ttl, leaseUntil: 0, createdAt: now });
  }

  /**
   * ADR-101 F4b: OTP goes through the hub only when the organisation's mode is PRIMARY (or, before any organisation is known: signup, reset by
   * phone, the flag's global value). Never SHADOW: a dryRun would still carry the code to the hub.
   */
  async otpViaHub(tenantId: string | null): Promise<boolean> {
    if (!this.dispatcher || !this.flags) return false;
    if (tenantId) return (await this.modeFor(tenantId)) === "PRIMARY";
    return this.flags.isEnabledForUser(null, COMMS_FLAG).catch(() => false);
  }

  /**
   * F4b (contracts 1.44.0): one sign-in code by SIGNED REQUEST from the durable CommsOutbox, never as an event and never in a log. Sent at
   * once (one immediate dispatcher tick, the row moved to the front of the queue); a row that is not SENT after that tick is closed FAILED so
   * the code can never arrive late, and the caller falls back to its legacy sender. idempotencyKey and recipient.ref = `otp_<challenge id>`
   * (no phone, no code). The final row keeps neither the code nor the phone. Returns "SENT" or "NOT_ACCEPTED".
   */
  async sendOtpNow(i: { challengeId: string; phone: string; code: string; kind: "STAFF" | "PROSPECT"; expiresAt: Date; locale?: "ar" | "en" }): Promise<"SENT" | "NOT_ACCEPTED"> {
    if (!this.dispatcher) return "NOT_ACCEPTED";
    const store = new PrismaCommsOutboxStore(this.prisma);
    const ref = `otp_${i.challengeId}`;
    const phone = i.phone.startsWith("+") ? i.phone : `+${i.phone}`;
    const ttl = Math.min(i.expiresAt.getTime(), Date.now() + (commsClient.PURPOSE_RUNTIME.OTP?.ttlSeconds ?? 300) * 1000);
    let id: string;
    try {
      ({ id } = await this.dispatcher.enqueue({
        idempotencyKey: ref, orgId: COMMS_OTP_ORG, purpose: "OTP", templateKey: templateKeyFor(CLINIC_PRODUCT, "OTP") ?? "clinic.otp", locale: i.locale ?? "ar",
        recipient: { ref, kind: i.kind, phone }, variables: { code: i.code }, consent: { basis: "SECURITY" }, expiresAt: new Date(ttl).toISOString(),
      }));
    } catch (e) {
      this.log.warn(`otp via hub not queued (${ref}): ${e instanceof Error ? e.message.slice(0, 80) : "error"}`); // never the code or the phone
      return "NOT_ACCEPTED";
    }
    await this.prisma.commsOutbox.update({ where: { id }, data: { nextAttemptAt: new Date(0) } }); // first in line for this tick
    await this.dispatcher.tick().catch(() => null);
    const row = await store.get(id);
    if (row?.state === "SENT") return "SENT";
    await store.update(id, { state: "FAILED", leaseUntil: 0, lastError: `NOT_ACCEPTED:${row?.lastError ?? "UNKNOWN"}` });
    return "NOT_ACCEPTED";
  }

  /** One immediate hub call (no queue): the ADR-101 safety path asks the hub now and falls back locally when it does not accept. */
  async sendNow(req: commsClient.CommsRequest): Promise<commsClient.CommsOutcome> {
    if (!this.client) return { kind: "retry", code: "HUB_NOT_CONFIGURED" } as commsClient.CommsOutcome;
    try { return await this.client.send(req); } catch (e) { return { kind: "retry", code: e instanceof Error ? e.message.slice(0, 80) : "HUB_UNREACHABLE" } as commsClient.CommsOutcome; }
  }

  /** SHADOW for any request: dryRun to the hub (sends nothing) and the comparison with what the legacy sender did. Never throws. */
  async shadowRequest(req: commsClient.CommsRequest, legacy: { channel: commsClient.CommsChannel | null; suppressed: boolean }) {
    if (!this.client) return null;
    try {
      const diff = commsClient.shadowDiff(legacy, await this.client.send({ ...req, dryRun: true, idempotencyKey: `${req.idempotencyKey}.shadow` }));
      if (diff.match) this.shadowMatches++; else this.shadowMismatches++;
      return diff;
    } catch (e) {
      this.log.warn(`comms shadow skipped for ${req.idempotencyKey}: ${e instanceof Error ? e.message : String(e)}`);
      return null;
    }
  }

  /** SHADOW: what the hub would decide (dryRun, nothing sent) vs what the legacy sender just did. Never throws, never sends. */
  async shadow(row: Parameters<CommsHubService["buildRequest"]>[0], legacy: { channel: MessageChannel | null; suppressed: boolean }): Promise<void> {
    if (!this.client) return;
    try {
      const built = await this.buildRequest(row, { dryRun: true });
      if (!built) return;
      // a row the hub would refuse is recorded with the hub's own code without calling the hub
      const out: commsClient.CommsOutcome = built.ok ? await this.client.send(built.req) : { kind: "rejected", code: built.code, httpStatus: 0 };
      const diff = commsClient.shadowDiff({ channel: legacy.channel as commsClient.CommsChannel | null, suppressed: legacy.suppressed }, out);
      if (diff.match) this.shadowMatches++; else this.shadowMismatches++;
      const cur = await this.prisma.outboundMessage.findUnique({ where: { id: row.id }, select: { metadata: true } });
      const meta = cur?.metadata && typeof cur.metadata === "object" && !Array.isArray(cur.metadata) ? (cur.metadata as Record<string, unknown>) : {};
      await this.prisma.outboundMessage.update({ where: { id: row.id }, data: { metadata: { ...meta, commsShadow: diff } } });
    } catch (e) {
      this.log.warn(`comms shadow skipped for ${row.id}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  private async onFinal(row: commsClient.CommsOutboxRow, out: commsClient.CommsOutcome | { kind: "expired" }) {
    const pushId = pushIdFromKey(row.idempotencyKey);
    if (pushId && out.kind !== "accepted") await this.prisma.mobilePush.updateMany({ where: { id: pushId, tenantId: row.orgId }, data: { status: "FAILED" } });
    if (pushId && out.kind === "accepted" && out.status === "SUPPRESSED") await this.prisma.mobilePush.updateMany({ where: { id: pushId, tenantId: row.orgId }, data: { status: "FAILED" } });
    const id = outboundIdFromKey(row.idempotencyKey);
    if (id && (out.kind === "rejected" || out.kind === "expired" || out.kind === "retry")) {
      await this.prisma.outboundMessage.updateMany({ where: { id, tenantId: row.orgId }, data: { status: "FAILED", failureClass: "HUB", error: out.kind === "expired" ? "HUB_EXPIRED" : out.code } });
    }
    if (id && out.kind === "accepted" && out.status === "SUPPRESSED") {
      await this.prisma.outboundMessage.updateMany({ where: { id, tenantId: row.orgId }, data: { status: "FAILED", failureClass: "CONSENT", error: `HUB_SUPPRESSED${out.suppressedReason ? `:${out.suppressedReason}` : ""}` } });
    }
    await this.audit?.recordEvent({ tenantId: row.orgId, actorId: null, clinicId: null, action: "COMMS_HUB_FINAL", resource: "CommsOutbox", resourceId: row.id, metadata: { purpose: row.purpose, outcome: out.kind, ...(out.kind === "accepted" ? { status: out.status, communicationId: out.communicationId } : out.kind === "expired" ? {} : { code: out.code }) } }).catch(() => undefined);
  }

  /**
   * Status callback (already verified by the controller). Idempotent on the hub's event id; tenant-bound (the event's orgId must own the row).
   * Opt-outs are applied to the Clinic's consent record (E19) through the one write path, which publishes PatientConsentRevoked.
   */
  async applyStatusEvent(ev: commsClient.CommsStatusEvent): Promise<{ applied: boolean; duplicate?: boolean }> {
    const orgId = typeof ev.data.orgId === "string" ? ev.data.orgId : null;
    try {
      await this.prisma.commsInboundEvent.create({ data: { eventId: ev.eventId.slice(0, 200), tenantId: orgId, type: ev.type } });
    } catch {
      return { applied: false, duplicate: true };
    }
    if (!orgId) return { applied: false };
    // contracts 1.40.0: a browser subscription the push service answered 410 Gone for is deleted here (tenant-bound; ids only travel back)
    const dead = Array.isArray(ev.data.deadSubscriptionRefs) ? (ev.data.deadSubscriptionRefs as unknown[]).filter((x): x is string => typeof x === "string" && x.length <= 64) : [];
    if (dead.length) {
      const removed = await this.prisma.pushSubscription.deleteMany({ where: { tenantId: orgId, id: { in: dead.slice(0, 10) } } });
      if (removed.count) await this.audit?.recordEvent({ tenantId: orgId, actorId: null, clinicId: null, action: "push.web_subscription_removed_dead", resource: "PushSubscription", resourceId: null, metadata: { count: removed.count, source: "kiorex_hub" } }).catch(() => undefined);
      if (webPushKey(ev.data.idempotencyKey)) return { applied: removed.count > 0 };
    }
    if (webPushKey(ev.data.idempotencyKey)) return { applied: false }; // a browser notice has no Clinic row to update
    if (ev.type === "CommunicationOptOutRecorded") {
      const patientId = typeof ev.data.recipientRef === "string" ? ev.data.recipientRef : null;
      if (!patientId) return { applied: false };
      const patient = await this.prisma.patient.findFirst({ where: { id: patientId, tenantId: orgId }, select: { id: true } });
      if (!patient) return { applied: false };
      const channels = ev.data.channel === "ALL" ? [MessageChannel.WHATSAPP, MessageChannel.SMS] : ev.data.channel === "WHATSAPP" || ev.data.channel === "SMS" ? [ev.data.channel as MessageChannel] : [];
      // MARKETING and ALL_NON_ESSENTIAL both withdraw marketing; transactional reminders stay (ADR-101 scenario 6).
      for (const channel of channels) await writeMessagingConsent(this.prisma, { tenantId: orgId, patientId, channel, purpose: MESSAGING_CONSENT_MARKETING, granted: ev.data.lifted === true, source: "kiorex_hub" });
      return { applied: channels.length > 0 };
    }
    const key = typeof ev.data.idempotencyKey === "string" ? ev.data.idempotencyKey : null;
    const at = new Date(ev.occurredAt);
    const pushId = pushIdFromKey(key);
    if (pushId) {
      // staff push handed to the hub (ADR-101 channel PUSH): the in-app inbox row follows the hub's status; read stays the app's own
      if (ev.type === "CommunicationRead") return { applied: false };
      const r = await this.prisma.mobilePush.updateMany({ where: { id: pushId, tenantId: orgId }, data: ev.type === "CommunicationDelivered" ? { status: "DELIVERED", deliveredAt: at } : { status: "FAILED" } });
      return { applied: r.count === 1 };
    }
    const id = outboundIdFromKey(key);
    if (!id) return { applied: false };
    const data =
      ev.type === "CommunicationDelivered" ? { status: "DELIVERED", deliveredAt: at, sentAt: at }
      : ev.type === "CommunicationRead" ? { status: "READ", readAt: at }
      : { status: "FAILED", failureClass: "HUB", error: typeof ev.data.failureCode === "string" ? ev.data.failureCode.slice(0, 80) : "HUB_FAILED" };
    const r = await this.prisma.outboundMessage.updateMany({ where: { id, tenantId: orgId }, data });
    return { applied: r.count === 1 };
  }
}
