import type { PassportLocale } from "./passport-portal.constants";

/** Patient inbox rules (PASSPORT_SCALE_01 section 11). Pure functions; the service stores the rows. */
export const INBOX_KINDS = [
  "APPOINTMENT_CONFIRMED", "APPOINTMENT_CHANGED", "WAIT_UPDATE", "BILL_READY", "PAYMENT_REQUEST", "RESULT_AVAILABLE", "DOCUMENT_REQUEST",
  "CONSENT_REQUEST", "FOLLOW_UP", "INSURANCE_NOTICE", "COMPLAINT_UPDATE", "ADMIN_NOTICE", "PROMOTION",
] as const;
export type InboxKind = (typeof INBOX_KINDS)[number];

/** Promotions are the only optional kind. Everything else is transactional and is never blocked by a marketing opt-out. */
export const isTransactional = (k: InboxKind): boolean => k !== "PROMOTION";

export type InboxState = "QUEUED" | "DELIVERED" | "READ" | "ACTION_COMPLETED" | "EXPIRED" | "FAILED";
const NEXT: Record<InboxState, readonly InboxState[]> = {
  QUEUED: ["DELIVERED", "FAILED", "EXPIRED"],
  DELIVERED: ["READ", "ACTION_COMPLETED", "EXPIRED"],
  READ: ["ACTION_COMPLETED", "EXPIRED"],
  ACTION_COMPLETED: [],
  EXPIRED: [],
  FAILED: ["QUEUED"],
};
/** queued, delivered, read and action completed are different facts: an item cannot jump from QUEUED to ACTION_COMPLETED. */
export const canTransition = (from: InboxState, to: InboxState): boolean => NEXT[from].includes(to);

const LOCK: Record<InboxKind, Record<PassportLocale, string>> = {
  APPOINTMENT_CONFIRMED: { ar: "لديك تحديث على موعدك", en: "You have an update about your appointment", fr: "Mise à jour de votre rendez-vous", es: "Actualización de su cita" },
  APPOINTMENT_CHANGED: { ar: "لديك تحديث على موعدك", en: "You have an update about your appointment", fr: "Mise à jour de votre rendez-vous", es: "Actualización de su cita" },
  WAIT_UPDATE: { ar: "تحديث عن دورك", en: "An update about your turn", fr: "Mise à jour de votre tour", es: "Actualización de su turno" },
  BILL_READY: { ar: "لديك فاتورة جديدة", en: "You have a new invoice", fr: "Vous avez une nouvelle facture", es: "Tiene una nueva factura" },
  PAYMENT_REQUEST: { ar: "طلب دفع جديد", en: "A new payment request", fr: "Nouvelle demande de paiement", es: "Nueva solicitud de pago" },
  RESULT_AVAILABLE: { ar: "لديك رسالة جديدة", en: "You have a new message", fr: "Vous avez un nouveau message", es: "Tiene un mensaje nuevo" },
  DOCUMENT_REQUEST: { ar: "طلب مستند جديد", en: "A new document request", fr: "Nouvelle demande de document", es: "Nueva solicitud de documento" },
  CONSENT_REQUEST: { ar: "طلب موافقة جديد", en: "A new consent request", fr: "Nouvelle demande de consentement", es: "Nueva solicitud de consentimiento" },
  FOLLOW_UP: { ar: "لديك متابعة", en: "You have a follow-up", fr: "Vous avez un suivi", es: "Tiene un seguimiento" },
  INSURANCE_NOTICE: { ar: "إشعار جديد", en: "A new notice", fr: "Nouvel avis", es: "Nuevo aviso" },
  COMPLAINT_UPDATE: { ar: "تحديث على طلبك", en: "An update on your request", fr: "Mise à jour de votre demande", es: "Actualización de su solicitud" },
  ADMIN_NOTICE: { ar: "إشعار جديد", en: "A new notice", fr: "Nouvel avis", es: "Nuevo aviso" },
  PROMOTION: { ar: "عرض جديد", en: "A new offer", fr: "Nouvelle offre", es: "Nueva oferta" },
};
/** Lock-screen text never carries a result, a diagnosis, a doctor, a clinic name or an amount. Same wording for RESULT_AVAILABLE as a generic message on purpose. */
export const lockScreenText = (k: InboxKind, l: PassportLocale): string => LOCK[k][l];

export type QuietHours = { startMin: number; endMin: number; tzOffsetMin: number } | null;
/** True when `now` falls in the patient's quiet window (handles windows that cross midnight). Transactional items marked urgent still pass. */
export function inQuietHours(now: Date, q: QuietHours): boolean {
  if (!q) return false;
  const local = (((now.getUTCHours() * 60 + now.getUTCMinutes() + q.tzOffsetMin) % 1440) + 1440) % 1440;
  return q.startMin <= q.endMin ? local >= q.startMin && local < q.endMin : local >= q.startMin || local < q.endMin;
}

export type DeliveryDecision = { deliver: boolean; reason: "OK" | "QUIET_HOURS" | "PROMO_OPT_OUT" | "SNOOZED" | "EXPIRED" | "DUPLICATE" | "WRONG_SUBJECT" };
export function decideDelivery(i: {
  kind: InboxKind; urgent?: boolean; now: Date; quiet: QuietHours; marketingOptIn: boolean; snoozedUntil: Date | null; expiresAt: Date | null;
  existingDedupeKeys: ReadonlySet<string>; dedupeKey: string; itemPatientId: string; activeSubjectId: string;
}): DeliveryDecision {
  if (i.itemPatientId !== i.activeSubjectId) return { deliver: false, reason: "WRONG_SUBJECT" };
  if (i.expiresAt && i.expiresAt.getTime() <= i.now.getTime()) return { deliver: false, reason: "EXPIRED" };
  if (i.existingDedupeKeys.has(i.dedupeKey)) return { deliver: false, reason: "DUPLICATE" };
  if (!isTransactional(i.kind) && !i.marketingOptIn) return { deliver: false, reason: "PROMO_OPT_OUT" };
  if (i.snoozedUntil && i.snoozedUntil.getTime() > i.now.getTime()) return { deliver: false, reason: "SNOOZED" };
  if (inQuietHours(i.now, i.quiet) && !(i.urgent && isTransactional(i.kind))) return { deliver: false, reason: "QUIET_HOURS" };
  return { deliver: true, reason: "OK" };
}
