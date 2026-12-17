/** PASSPORT_SCALE_01 (ps-03): registration entry, check-in codes, activation touchpoints, branded portal, patient inbox. One launch-locked switch, OFF until the founder gate is recorded. */
export const PASSPORT_PORTAL_FLAG = "clinic.passport_portal_v1";
export const PASSPORT_LOCALES = ["ar", "en", "fr", "es"] as const;
export type PassportLocale = (typeof PASSPORT_LOCALES)[number];
export function asLocale(v: unknown): PassportLocale {
  return (PASSPORT_LOCALES as readonly string[]).includes(String(v)) ? (v as PassportLocale) : "ar";
}
