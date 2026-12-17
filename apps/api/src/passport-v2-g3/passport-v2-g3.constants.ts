/** PASSPORT_V2 group g3 (sections 07, 08, 14, 15): universal receipts, QR policy registry, cards, packages and entitlements. One launch-locked switch, OFF until the founder gate is recorded. */
export const PASSPORT_V2_COMMERCE_FLAG = "clinic.passport_v2_commerce_v1";
export const V2_LOCALES = ["ar", "en", "fr", "es"] as const;
export type V2Locale = (typeof V2_LOCALES)[number];
export const asV2Locale = (v: unknown): V2Locale => ((V2_LOCALES as readonly string[]).includes(String(v)) ? (v as V2Locale) : "ar");
/** fr and es strings are machine drafts until a qualified reviewer signs them off. */
export const V2_LOCALE_REVIEW: Record<V2Locale, "NATIVE_DRAFT" | "REVIEW_PENDING"> = { ar: "NATIVE_DRAFT", en: "NATIVE_DRAFT", fr: "REVIEW_PENDING", es: "REVIEW_PENDING" };
