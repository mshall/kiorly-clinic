import { createHash, randomBytes } from "node:crypto";

export const FLAG_KIOSK = "patients.kiosk";
export const FLAG_OFFLINE_DRAFTS = "patients.offline_drafts";

/** External-id system under which a patient's per-provider pseudonymous Kiorly Health Passport reference is stored. */
export const PASSPORT_REF_SYSTEM = "kiorex-passport";

/** A scan (and the fields the patient released) is kept for staff to confirm for at most this long, then scrubbed. */
export const PASSPORT_SCAN_TTL_MS = 30 * 60_000;

export const PASSPORT_WORKFLOWS = ["registration", "check_in", "lookup"] as const;
export type PassportWorkflow = (typeof PASSPORT_WORKFLOWS)[number];

export const PASSPORT_REQUESTED_FIELDS = ["name", "dob", "sex", "phone", "nationalIdLast4"] as const;

/** Kiosk session lifetime: the session token belongs to the tablet, a staff member ends it. Default 12 h, max 24 h. */
export function kioskSessionTtlMs(hours?: number): number {
  const h = Number.isFinite(hours) && hours! > 0 ? Math.min(24, hours!) : 12;
  return Math.round(h * 3_600_000);
}

export const sha256Hex = (s: string): string => createHash("sha256").update(s).digest("hex");

/** Opaque kiosk session secret (shown once). */
export function newKioskToken(): string {
  return `kxk1_${randomBytes(32).toString("base64url")}`;
}

/** Calendar day (YYYY-MM-DD) in the branch's time zone, for the daily queue counter. */
export function dayKey(now: Date, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
}
