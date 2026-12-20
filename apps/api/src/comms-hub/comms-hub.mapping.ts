import { checkTemplateVariables, templateKeyFor } from "@kiorly/contracts";
import { commsClient } from "@kiorly/engines";

export const CLINIC_PRODUCT = "kiorly-clinic";

/**
 * ADR-101 brief B: how a Clinic OutboundMessage row becomes a hub CommunicationRequest. Pure, unit-tested.
 * A template the table does not know, or a recipient address the hub contract cannot carry (phone not E.164), returns null and the row
 * stays on the legacy sender: the migration never drops a message because the mapping is incomplete.
 */
export type HubRequest = commsClient.CommsRequest;

const PURPOSE: Record<string, string> = {
  appointment_reminder_whatsapp: "APPOINTMENT_REMINDER",
  appointment_confirm: "APPOINTMENT_CONFIRMATION",
  kiorly_booking: "APPOINTMENT_CONFIRMATION",
  appointment_reschedule_link: "APPOINTMENT_CHANGE",
  waitlist_slot_offer: "WAITLIST_OFFER",
  waitlist_slot_booked: "APPOINTMENT_CHANGE",
  waitlist_offer_closed: "APPOINTMENT_CHANGE",
  installment_due_reminder: "PAYMENT_REMINDER",
  deposit_payment_link: "PAYMENT_REMINDER",
  nurse_family_update: "FAMILY_UPDATE",
  owner_shift_summary: "STAFF_ALERT",
  weekly_report: "REPORT_DELIVERY",
  password_reset: "ACCOUNT_SECURITY",
  security_alert: "ACCOUNT_SECURITY",
  ai_receptionist_reply: "CONVERSATIONAL_REPLY",
  prescription_ready: "PRESCRIPTION_UPDATE",
};

export function purposeForTemplate(templateKey: string | null | undefined): string | null {
  const k = templateKey?.trim();
  if (!k) return null;
  if (k.startsWith("recall_")) return "RECALL_REMINDER";
  return PURPOSE[k] ?? null;
}

const BASIS: Record<string, string> = { RECALL_REMINDER: "OPTED_IN", REVIEW_INVITATION: "OPTED_IN", MARKETING: "OPTED_IN", ACCOUNT_SECURITY: "SECURITY", SAFETY_ALERT: "SAFETY" };

/** E.164 or null. Accepts "+2010...", "002010...", "2010..." (country code present). A local "010..." is NOT guessed: it stays legacy. */
export function e164(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const t = raw.trim();
  const digits = t.replace(/\D/g, "");
  const withCc = t.startsWith("+") ? digits : t.startsWith("00") ? digits.slice(2) : t.startsWith("0") ? "" : digits;
  return /^[1-9][0-9]{6,14}$/.test(withCc) ? `+${withCc}` : null;
}

export const hubIdempotencyKey = (outboundId: string) => `clinic.om.${outboundId}`;
export const outboundIdFromKey = (key: string | undefined | null): string | null => (key && key.startsWith("clinic.om.") ? key.slice("clinic.om.".length) : null);

/** ADR-101 channel PUSH: staff push from the in-app inbox row (MobilePush.id). */
export const pushIdempotencyKey = (pushId: string) => `clinic.push.${pushId}`;
export const pushIdFromKey = (key: string | undefined | null): string | null => (key && key.startsWith("clinic.push.") ? key.slice("clinic.push.".length) : null);

/**
 * A staff push as a hub request (contracts 1.33.0): SAFETY kind -> SAFETY_ALERT (local-first, quiet hours bypassed), everything else -> STAFF_ALERT.
 * Template variables: org only (the catalogue declares org and count); the notice text stays generic (no clinical values). The inbox row id travels as
 * deepLink ALERT ref so the app opens the same item. null = nothing the hub can deliver (no device token, no organisation name, or a local problem).
 */
export function requestForPush(p: { pushId: string; tenantId: string; userId: string; kind: string; orgName: string | null; devices: Array<{ id: string; token: string; platform: string }>; locale?: "ar" | "en"; dryRun?: boolean }): HubRequest | null {
  const devices = p.devices.filter((d) => d.token && !d.token.startsWith("mock-")).slice(0, 10);
  const org = p.orgName?.trim().slice(0, 120);
  if (!devices.length || !org) return null;
  const purpose = p.kind === "SAFETY" ? "SAFETY_ALERT" : "STAFF_ALERT";
  const templateKey = templateKeyFor(CLINIC_PRODUCT, purpose);
  if (!templateKey || checkTemplateVariables(templateKey, purpose, { org })) return null;
  const req: HubRequest = {
    idempotencyKey: pushIdempotencyKey(p.pushId),
    orgId: p.tenantId,
    purpose,
    templateKey,
    locale: p.locale ?? "ar",
    recipient: { ref: p.userId, kind: "STAFF", push: devices.map((d) => ({ deviceRef: d.id, token: d.token, platform: d.platform, app: "kiorly" })) },
    variables: { org },
    consent: { basis: purpose === "SAFETY_ALERT" ? "SAFETY" : "TRANSACTIONAL" },
    channels: ["PUSH"],
    deepLink: { kind: "ALERT", ref: p.pushId },
    ...(p.dryRun ? { dryRun: true } : {}),
  };
  return commsClient.localProblem(req) ? null : req;
}

/** ADR-101 channel WEB_PUSH (contracts 1.40.0): browser notifications for a staff member's PushSubscription rows. */
export const webPushIdempotencyKey = (kind: string, ref: string, userId: string) => `clinic.webpush.${kind}.${ref}.${userId}`;

/**
 * A staff browser notification as a hub request: purpose STAFF_ALERT restricted to channels ['WEB_PUSH'] (the mobile app gets its own PUSH
 * request from the in-app inbox path, so the hub never sends a second phone push for the same notice). Endpoint and keys travel only in this
 * signed request; status events return subscriptionRef = PushSubscription.id. At most 10 https subscriptions. null = nothing deliverable.
 */
export function requestForWebPush(p: { tenantId: string; userId: string; orgName: string | null; kind: string; ref: string; deepLink: { kind: string; ref?: string }; subscriptions: Array<{ id: string; endpoint: string; p256dh: string; auth: string }>; dryRun?: boolean }): HubRequest | null {
  const subs = p.subscriptions.filter((s) => /^https:\/\//.test(s.endpoint) && s.p256dh && s.auth).slice(0, 10);
  const org = p.orgName?.trim().slice(0, 120);
  if (!subs.length || !org) return null;
  const templateKey = templateKeyFor(CLINIC_PRODUCT, "STAFF_ALERT");
  if (!templateKey || checkTemplateVariables(templateKey, "STAFF_ALERT", { org })) return null;
  const req: HubRequest = {
    idempotencyKey: webPushIdempotencyKey(p.kind, p.ref, p.userId),
    orgId: p.tenantId,
    purpose: "STAFF_ALERT",
    templateKey,
    locale: "ar",
    recipient: { ref: p.userId, kind: "STAFF", webPush: subs.map((s) => ({ subscriptionRef: s.id, endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } })) },
    variables: { org },
    consent: { basis: "TRANSACTIONAL" },
    channels: ["WEB_PUSH"],
    deepLink: p.deepLink,
    ...(p.dryRun ? { dryRun: true } : {}),
  };
  return commsClient.localProblem(req) ? null : req;
}

export type BuiltRequest = { ok: true; req: HubRequest } | { ok: false; code: string; paths: string[] };

/**
 * contracts 1.33.0: ONE template per purpose (`templateKeyFor('kiorly-clinic', purpose)`, e.g. clinic.appointment_reminder, never a channel
 * suffix) and the catalogue's typed variables only (org, clinician, date, time, money, count, at), built by the caller from the domain.
 * Checked with checkTemplateVariables before anything is queued, so a row the hub would refuse fails here with the hub's own code.
 * Internal ids travel only in deepLink.ref, never in variables. null = not a hub row (stays on the legacy sender).
 */
export function requestForOutbound(row: {
  id: string; tenantId: string; patientId: string | null; channel: string; templateKey: string | null; toPhone: string; appointmentId?: string | null;
}, opts: { variables?: Record<string, string | number>; locale?: "ar" | "en"; dryRun?: boolean } = {}): BuiltRequest | null {
  const purpose = purposeForTemplate(row.templateKey);
  if (!purpose) return null;
  const templateKey = templateKeyFor(CLINIC_PRODUCT, purpose);
  if (!templateKey) return null;
  if (row.channel !== "WHATSAPP" && row.channel !== "SMS" && row.channel !== "EMAIL") return null;
  const recipient: HubRequest["recipient"] = {
    ref: row.patientId ?? `om:${row.id}`,
    kind: purpose === "FAMILY_UPDATE" ? "FAMILY_MEMBER" : row.patientId ? "PATIENT" : "STAFF",
  };
  if (row.channel === "EMAIL") {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.toPhone)) return null;
    recipient.email = row.toPhone;
  } else {
    const phone = e164(row.toPhone);
    if (!phone) return null;
    recipient.phone = phone;
  }
  const variables = opts.variables ?? {};
  const bad = checkTemplateVariables(templateKey, purpose, variables);
  if (bad) return { ok: false, code: bad.code, paths: bad.paths };
  const req: HubRequest = {
    idempotencyKey: hubIdempotencyKey(row.id),
    orgId: row.tenantId,
    purpose,
    templateKey,
    ...(opts.locale ? { locale: opts.locale } : {}),
    recipient,
    variables,
    consent: { basis: BASIS[purpose] ?? "TRANSACTIONAL" },
    channels: [row.channel as "WHATSAPP" | "SMS" | "EMAIL"],
    deepLink: row.appointmentId ? { kind: "APPOINTMENT", ref: row.appointmentId } : { kind: "NONE" },
    ...(opts.dryRun ? { dryRun: true, idempotencyKey: `${hubIdempotencyKey(row.id)}.shadow` } : {}),
  };
  const problem = commsClient.localProblem(req);
  return problem ? { ok: false, code: problem, paths: [] } : { ok: true, req };
}
