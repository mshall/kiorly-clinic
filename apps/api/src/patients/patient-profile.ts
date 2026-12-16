import { API_LOCALES } from "../common/api-locale";
/**
 * CM04 (clinic.patient_profile_v2): validation of the optional registration details. Pure; every field is optional and never mandatory for the pilot.
 */
export type PatientAddress = { line1?: string; district?: string; city?: string; governorate?: string; postalCode?: string; landmark?: string };
export type EmergencyContact = { name: string; phone: string; relation?: string };
export const PREFERRED_LANGUAGES = API_LOCALES; // recipient language: ar, en, fr, es (additive, W2-CL-API)
export const PREFERRED_CHANNELS = ["WHATSAPP", "SMS", "EMAIL", "PHONE_CALL"] as const;
export type MembershipStatus = "ACTIVE" | "NOT_YET_VALID" | "EXPIRED" | "ENDED";

export class PatientProfileError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
  }
}

const TEXT_MAX = 200;
const ADDRESS_FIELDS = ["line1", "district", "city", "governorate", "postalCode", "landmark"] as const;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

function text(v: unknown, name: string, max = TEXT_MAX): string | undefined {
  if (v == null || v === "") return undefined;
  if (typeof v !== "string") throw new PatientProfileError("PROFILE_FIELD_INVALID", `${name} must be text`);
  const t = v.trim();
  if (t.length > max) throw new PatientProfileError("PROFILE_FIELD_INVALID", `${name} is too long`);
  return t || undefined;
}

/** null clears the address; an address with no field is also a clear. */
export function parseAddress(raw: unknown): PatientAddress | null {
  if (raw == null) return null;
  if (typeof raw !== "object" || Array.isArray(raw)) throw new PatientProfileError("PROFILE_FIELD_INVALID", "address must be an object");
  const out: PatientAddress = {};
  for (const f of ADDRESS_FIELDS) {
    const v = text((raw as Record<string, unknown>)[f], `address.${f}`);
    if (v) out[f] = v;
  }
  return Object.keys(out).length ? out : null;
}

/** null clears it; a contact needs a name and a phone with at least 5 digits. */
export function parseEmergencyContact(raw: unknown): EmergencyContact | null {
  if (raw == null) return null;
  if (typeof raw !== "object" || Array.isArray(raw)) throw new PatientProfileError("PROFILE_FIELD_INVALID", "emergencyContact must be an object");
  const r = raw as Record<string, unknown>;
  const name = text(r.name, "emergencyContact.name", 120);
  const phone = text(r.phone, "emergencyContact.phone", 32);
  const relation = text(r.relation, "emergencyContact.relation", 60);
  if (!name && !phone && !relation) return null;
  if (!name || !phone) throw new PatientProfileError("EMERGENCY_CONTACT_INCOMPLETE", "An emergency contact needs a name and a phone number");
  if (!/^\+?[\d\s()-]+$/.test(phone) || phone.replace(/\D/g, "").length < 5) throw new PatientProfileError("PROFILE_FIELD_INVALID", "emergencyContact.phone is not a phone number");
  return { name, phone, ...(relation ? { relation } : {}) };
}

export function parseChoice<T extends string>(raw: unknown, allowed: readonly T[], name: string): T | null {
  if (raw == null || raw === "") return null;
  if (typeof raw !== "string" || !allowed.includes(raw as T)) throw new PatientProfileError("PROFILE_FIELD_INVALID", `${name} must be one of ${allowed.join(", ")}`);
  return raw as T;
}

export function parseDate(raw: unknown, name: string): string | null {
  if (raw == null || raw === "") return null;
  if (typeof raw !== "string" || !DATE.test(raw) || Number.isNaN(Date.parse(`${raw}T00:00:00Z`))) throw new PatientProfileError("PROFILE_FIELD_INVALID", `${name} must be a date (YYYY-MM-DD)`);
  return raw;
}

export function parseMemberNumber(raw: unknown): string {
  const v = text(raw, "memberNumber", 64);
  if (!v) throw new PatientProfileError("MEMBER_NUMBER_REQUIRED", "The member (card) number is required");
  return v;
}

export function assertValidity(validFrom: string | null, validUntil: string | null): void {
  if (validFrom && validUntil && validUntil < validFrom) throw new PatientProfileError("MEMBERSHIP_DATES_INVALID", "Valid until must be on or after valid from");
}

/** Status on a given local date (YYYY-MM-DD): ENDED when staff ended it, else by the validity window (open ends are unbounded). */
export function membershipStatus(m: { active: boolean; validFrom: string | null; validUntil: string | null }, today: string): MembershipStatus {
  if (!m.active) return "ENDED";
  if (m.validFrom && today < m.validFrom) return "NOT_YET_VALID";
  if (m.validUntil && today > m.validUntil) return "EXPIRED";
  return "ACTIVE";
}
