/**
 * KIORLY_I18N_FR_ES (W2-CL-WEB): the four-language registry of Clinic web, mirroring `@kiorly/contracts/i18n` 1.90.0 (the vendored contracts
 * tarball is still 1.88.0, so this file is a local mirror with the same ids, autonyms, order and fallback chains; replace by the contract
 * import when the tarball is bumped).
 *
 * Rollout: Arabic and English are always selectable. French and Spanish are selectable only while the flags `platform.i18n_fr` /
 * `platform.i18n_es` are effective (default OFF). Until the flag state is known a Latin locale is honoured only if this device saw it ON before.
 */
export const LOCALE_IDS = ["ar", "en", "fr", "es"] as const;
export type AppLocale = (typeof LOCALE_IDS)[number];
export type LatinLocale = "fr" | "es";

export const LATIN_LOCALES: readonly LatinLocale[] = ["fr", "es"];

/** Autonyms are never translated and never carry a flag (DESIGN_RULES section 4). Fixed order. */
export const AUTONYMS: Record<AppLocale, string> = { ar: "العربية", en: "English", fr: "Français", es: "Español" };
export const LOCALE_DIR: Record<AppLocale, "rtl" | "ltr"> = { ar: "rtl", en: "ltr", fr: "ltr", es: "ltr" };
/** `lang` attribute of <html>. Egypt market first: Arabic stays ar-EG. */
export const HTML_LANG: Record<AppLocale, string> = { ar: "ar-EG", en: "en", fr: "fr", es: "es" };
/** Intl locale for dates and numbers (Western digits by default; Arabic-Indic digits remain the Arabic user setting). */
export const INTL_LOCALE: Record<AppLocale, string> = { ar: "ar-EG", en: "en-GB", fr: "fr", es: "es" };
/** Chain after the language itself: the approved source languages (contract fallback policy). */
export const FALLBACK_CHAIN: Record<AppLocale, readonly string[]> = { ar: ["en"], en: ["ar"], fr: ["en", "ar"], es: ["en", "ar"] };

export const FLAG_KEY: Record<LatinLocale, string> = { fr: "platform.i18n_fr", es: "platform.i18n_es" };

export function isAppLocale(v: unknown): v is AppLocale {
  return typeof v === "string" && (LOCALE_IDS as readonly string[]).includes(v);
}
export function isLatinLocale(v: unknown): v is LatinLocale {
  return v === "fr" || v === "es";
}

/** Normalises tags like fr-CA, es-MX, es-419, ar-EG, en-GB to a supported id; the region never picks another language. */
export function toLocaleId(tag: string | null | undefined): AppLocale | null {
  if (typeof tag !== "string" || tag.length > 35) return null;
  const base = tag.trim().toLowerCase().split(/[-_]/)[0];
  return isAppLocale(base) ? base : null;
}

const ENABLED_KEY = "cms_locale_enabled";
let enabled = new Set<LatinLocale>();
let hydrated = false;
const listeners = new Set<() => void>();

function readDeviceEnabled(): LatinLocale[] {
  try {
    const raw = typeof localStorage === "undefined" ? null : localStorage.getItem(ENABLED_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter(isLatinLocale) : [];
  } catch {
    return [];
  }
}
function ensureHydrated(): void {
  if (hydrated) return;
  hydrated = true;
  enabled = new Set(readDeviceEnabled());
}

/** Selectable Latin languages right now. */
export function enabledLatinLocales(): readonly LatinLocale[] {
  ensureHydrated();
  return LATIN_LOCALES.filter((l) => enabled.has(l));
}
export function isLocaleSelectable(l: AppLocale): boolean {
  return !isLatinLocale(l) || enabledLatinLocales().includes(l);
}
/** Selectable languages in the fixed menu order. */
export function selectableLocales(): readonly AppLocale[] {
  return LOCALE_IDS.filter(isLocaleSelectable);
}

/** Called with the effective flag state once known (server enforces; this only controls visibility). Returns locales that just became unavailable. */
export function applyLatinLocaleFlags(state: Partial<Record<LatinLocale, boolean>>): LatinLocale[] {
  ensureHydrated();
  const removed: LatinLocale[] = [];
  for (const l of LATIN_LOCALES) {
    const on = state[l] === true;
    if (on) enabled.add(l);
    else if (enabled.delete(l)) removed.push(l);
  }
  try {
    localStorage.setItem(ENABLED_KEY, JSON.stringify([...enabled]));
  } catch {
    /* ignore */
  }
  listeners.forEach((fn) => fn());
  return removed;
}
export function subscribeLocaleSupport(fn: () => void): () => void {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}
/** Test hook. */
export function __resetLocaleSupportForTests(): void {
  enabled = new Set();
  hydrated = true;
  listeners.clear();
}
