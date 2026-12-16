/**
 * KIORLY_I18N_FR_ES (W2-CL-API): the four languages the Clinic API accepts, additively. Arabic and English behave exactly as before;
 * French and Spanish are accepted and stored (the database columns are free strings), but a renderer that has no French or Spanish template
 * yet shows the approved source language instead (`toLegacyLocale`), never a half-translated document.
 *
 * Mirrors `@kiorly/contracts/i18n` 1.90.0 (the vendored tarball is 1.88.0). Rules:
 * - the recipient's language is independent of the staff member's language (documents take `recipientLocale` first);
 * - a stored or signed document keeps the language and template version it was issued with, it is never re-rendered in another language;
 * - patient free text, diagnoses, instructions, prescriptions, consent records, signatures and bank references are data and are never translated.
 */
export const API_LOCALES = ["ar", "en", "fr", "es"] as const;
export type ApiLocale = (typeof API_LOCALES)[number];
export type LegacyLocale = "ar" | "en";

export function isApiLocale(v: unknown): v is ApiLocale {
  return typeof v === "string" && (API_LOCALES as readonly string[]).includes(v);
}

/** `fr-CA`, `es-MX`, `ar-EG`, `en-GB` normalise to a supported id; the region never selects another language. Hostile input returns null. */
export function toApiLocale(tag: unknown): ApiLocale | null {
  if (typeof tag !== "string" || tag.length === 0 || tag.length > 35) return null;
  const base = tag.trim().toLowerCase().split(/[-_]/)[0] ?? "";
  return isApiLocale(base) ? base : null;
}

/** For consumers that predate the widening (older clients, templates without fr/es): fr and es become en, the approved source (contract policy). */
export function toLegacyLocale(l: ApiLocale | string | null | undefined, fallback: LegacyLocale = "ar"): LegacyLocale {
  const id = toApiLocale(l);
  if (id === "ar") return "ar";
  if (id === "en" || id === "fr" || id === "es") return "en";
  return fallback;
}

/** class-validator list for DTOs: `@IsIn(API_LOCALES)`. */
export const API_LOCALE_ENUM: readonly string[] = API_LOCALES;

/** Language of an outgoing document: recipient first, then the issuing document's stored language, then the clinic default; never the staff UI language. */
export function resolveDocumentLocale(input: { recipient?: string | null; stored?: string | null; clinicDefault?: string | null }, fallback: ApiLocale = "ar"): ApiLocale {
  return toApiLocale(input.stored) ?? toApiLocale(input.recipient) ?? toApiLocale(input.clinicDefault) ?? fallback;
}

/** Intl locale for dates and numbers inside documents (Gregorian, Western digits; Africa/Cairo stays the zone, set by the caller). */
export const INTL_FOR_LOCALE: Record<ApiLocale, string> = { ar: "ar-EG", en: "en-GB", fr: "fr", es: "es" };
