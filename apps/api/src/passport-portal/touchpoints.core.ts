import { inQuietHours, type QuietHours } from "./inbox.core";

/** Activation touchpoints (PASSPORT_SCALE_01 section 06). An invitation is optional and never blocks an entitled service or a document delivery. */
export const TOUCHPOINTS = [
  "PHONE_BOOKING", "WEB_CONFIRMATION", "RECEPTION", "QUEUE", "CONSULTATION_COMPLETE", "PRESCRIPTION", "RESULTS", "IMAGING", "PHARMACY_RECEIPT",
  "PAYMENT", "FOLLOW_UP", "NURSING_VISIT", "DENTAL_PLAN", "DOCUMENT_REQUEST", "PRINTED_INVOICE", "LEGACY_CLAIM",
] as const;
export type Touchpoint = (typeof TOUCHPOINTS)[number];
export const isTouchpoint = (v: unknown): v is Touchpoint => (TOUCHPOINTS as readonly string[]).includes(String(v));

export const COOLDOWN_DAYS = 14;
export const MAX_ATTEMPTS_PER_TOUCHPOINT = 3;

/** Only these keys may be stored with an invitation source. Anything medical is refused by construction, not by a blocklist. */
const SOURCE_KEYS = new Set(["campaign", "channel", "branchId", "locale"]);
export function sanitiseSource(raw: Record<string, unknown>): { ok: true; value: Record<string, string> } | { ok: false; rejected: string[] } {
  const rejected = Object.keys(raw).filter((k) => !SOURCE_KEYS.has(k));
  if (rejected.length) return { ok: false, rejected };
  const value: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) value[k] = String(v).slice(0, 64);
  return { ok: true, value };
}

export type InviteHistory = { touchpoint: Touchpoint; channel: string; at: Date; outcome: "SENT" | "DECLINED" | "ACCEPTED" | "EXPIRED" }[];
export type InviteDecision = { send: boolean; reason: "OK" | "ALREADY_ACTIVE" | "DECLINED_RECENTLY" | "COOLDOWN" | "SUPPRESSED" | "QUIET_HOURS" | "MAX_ATTEMPTS" | "DUPLICATE_SAME_CHANNEL" };

export function decideInvite(i: {
  touchpoint: Touchpoint; channel: string; now: Date; accountActive: boolean; suppressed: boolean; quiet: QuietHours; history: InviteHistory;
}): InviteDecision {
  if (i.accountActive) return { send: false, reason: "ALREADY_ACTIVE" };
  if (i.suppressed) return { send: false, reason: "SUPPRESSED" };
  const day = 86_400_000;
  const recent = i.history.filter((h) => i.now.getTime() - h.at.getTime() < COOLDOWN_DAYS * day);
  if (recent.some((h) => h.outcome === "DECLINED")) return { send: false, reason: "DECLINED_RECENTLY" };
  // Expiry re-issue is allowed (a declined invitation is not: the patient said no).
  if (recent.some((h) => h.outcome === "SENT" || h.outcome === "ACCEPTED")) {
    if (recent.some((h) => h.channel === i.channel && h.touchpoint === i.touchpoint)) return { send: false, reason: "DUPLICATE_SAME_CHANNEL" };
    return { send: false, reason: "COOLDOWN" };
  }
  if (i.history.filter((h) => h.touchpoint === i.touchpoint).length >= MAX_ATTEMPTS_PER_TOUCHPOINT) return { send: false, reason: "MAX_ATTEMPTS" };
  if (inQuietHours(i.now, i.quiet)) return { send: false, reason: "QUIET_HOURS" };
  return { send: true, reason: "OK" };
}
