import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import en from "@/locales/en.json";
import { persistLocale, readStoredLocale } from "@/lib/locale-cookie";
import { applyNumeralPreferenceToDocument } from "@/lib/arabic-numerals";
import { filterCritical } from "@/lib/i18n-critical";
import { FALLBACK_CHAIN, HTML_LANG, LOCALE_DIR, LOCALE_IDS, isLatinLocale, toLocaleId, type AppLocale, type LatinLocale } from "@/lib/locales";

export const supportedLngs = LOCALE_IDS;
export type { AppLocale } from "@/lib/locales";

function applyDocumentDirection(lng: string) {
  const id: AppLocale = toLocaleId(lng) ?? "en";
  document.documentElement.dir = LOCALE_DIR[id];
  document.documentElement.lang = HTML_LANG[id];
  if (document.documentElement.dataset.edition !== "nurse") document.title = i18n.t("app.docTitle", { lng }); // Nurse edition owns its own title (edition.ts)
  applyNumeralPreferenceToDocument();
}

const initialLocale = readStoredLocale();

/**
 * Performance (UX pass, 3 Dec 2026): English (the fallback) is bundled; the Arabic catalogue (370 KB) is a separate chunk fetched only when
 * Arabic is in use. Every language switch goes through `changeLanguage`, which loads the catalogue first, so no screen ever renders Arabic
 * with English text; the first render waits for `localeReady` (main.tsx) when the stored language is Arabic.
 */
/**
 * French and Spanish (W2-CL-WEB): a lazy chunk per language for the shared catalogue plus one per feature module (`registerLatinCatalogue`).
 * T3 keys (clinical, consent, financial, legal; `i18n-critical.ts`) are NOT put in the resource store, so i18next falls back to the approved
 * English source (then Arabic) and the UI shows the localized notice (`LatinReviewNotice`). Draft text for those keys stays in the catalogue files.
 */
type Tree = { [k: string]: string | Tree };
type CatalogueLoader = () => Promise<{ default: unknown }>;
const latinModules: { prefix: string; loaders: Record<LatinLocale, CatalogueLoader> }[] = [];
const latinLoaded = new Map<string, Promise<void>>();
let heldCriticalKeys = 0;

function wrap(prefix: string, tree: Tree): Tree {
  return prefix ? prefix.split(".").reduceRight<Tree>((acc, k) => ({ [k]: acc }), tree) : tree;
}
function addLatin(lng: LatinLocale, prefix: string, raw: unknown): void {
  const { tree, held } = filterCritical(raw as Tree, prefix);
  heldCriticalKeys += held;
  i18n.addResourceBundle(lng, "translation", wrap(prefix, tree), true, false);
}
function loadLatinOnce(id: string, run: () => Promise<void>): Promise<void> {
  let p = latinLoaded.get(id);
  if (!p) { p = run(); latinLoaded.set(id, p); }
  return p;
}
function loadLatin(lng: LatinLocale): Promise<void> {
  const base = loadLatinOnce(`${lng}:base`, () => (lng === "fr" ? import("@/locales/fr.json") : import("@/locales/es.json")).then((m) => addLatin(lng, "", m.default)));
  return Promise.all([base, ...latinModules.map((m) => loadLatinOnce(`${lng}:${m.prefix}`, () => m.loaders[lng]().then((x) => addLatin(lng, m.prefix, x.default))))]).then(() => undefined);
}
/** Feature modules call this next to their `addResourceBundle("en"/"ar")` lines. `prefix` is the dotted path the module merges under ("" never). */
export function registerLatinCatalogue(prefix: string, loaders: Record<LatinLocale, CatalogueLoader>): void {
  latinModules.push({ prefix, loaders });
  const cur = toLocaleId(i18n.language);
  if (isLatinLocale(cur)) void loadLatinOnce(`${cur}:${prefix}`, () => loaders[cur]().then((x) => addLatin(cur, prefix, x.default)));
}
/** Number of T3 keys the current session holds back in French or Spanish (shown in English until native approval). */
export function heldCriticalCount(): number { return heldCriticalKeys; }

let arabicLoaded: Promise<void> | null = null;
function loadArabic(): Promise<void> {
  arabicLoaded ??= import("@/locales/ar.json").then((m) => {
    // deep merge, never overwrite: feature catalogues (pid, onboarding ...) may already have added their Arabic keys
    i18n.addResourceBundle("ar", "translation", (m as { default: Record<string, unknown> }).default, true, false);
  });
  return arabicLoaded;
}

void i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
  },
  lng: initialLocale,
  fallbackLng: { ar: ["en"], fr: [...FALLBACK_CHAIN.fr], es: [...FALLBACK_CHAIN.es], default: ["en"] }, // English keeps today's behaviour (no Arabic fallback); fr/es fall back to the approved sources
  interpolation: { escapeValue: false },
  react: { bindI18nStore: "added" }, // lazily loaded fr/es feature catalogues re-render mounted screens when they arrive
});

const rawChangeLanguage = i18n.changeLanguage.bind(i18n);
i18n.changeLanguage = (async (lng?: string, cb?: Parameters<typeof rawChangeLanguage>[1]) => {
  if (lng?.startsWith("ar")) await loadArabic().catch(() => undefined); // offline: English fallback rather than a blocked switch
  const id = toLocaleId(lng);
  if (isLatinLocale(id)) await loadLatin(id).catch(() => undefined);
  return rawChangeLanguage(lng, cb);
}) as typeof i18n.changeLanguage;

/** Load a language's catalogue without switching to it (e.g. printing an Arabic poster from an English session). */
export function ensureLocale(lng: string): Promise<void> {
  if (lng.startsWith("ar")) return loadArabic().catch(() => undefined);
  const id = toLocaleId(lng);
  return isLatinLocale(id) ? loadLatin(id).catch(() => undefined) : Promise.resolve();
}

/** Resolves when the catalogue of the starting language is in memory (immediately for English). */
export const localeReady: Promise<void> = initialLocale === "ar"
  ? loadArabic().catch(() => undefined).then(() => applyDocumentDirection(i18n.language))
  : isLatinLocale(initialLocale)
    ? loadLatin(initialLocale).catch(() => undefined).then(() => applyDocumentDirection(i18n.language))
    : Promise.resolve();

applyDocumentDirection(i18n.language);
i18n.on("languageChanged", (lng) => {
  applyDocumentDirection(lng);
  persistLocale(lng as AppLocale);
});

export default i18n;
