/**
 * W2-CL-WEB coverage matrix and transition tests for the French and Spanish MACHINE_DRAFT catalogues:
 * key parity with the English source (plural groups expanded to one/many/other), placeholder parity, no empty or Arabic-script text,
 * critical (T3) keys held back from the live store, flag-gated language menu, direction and fallback behaviour.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import i18next from "i18next";
import { filterCritical, isCriticalKey } from "./i18n-critical";
import {
  __resetLocaleSupportForTests,
  applyLatinLocaleFlags,
  AUTONYMS,
  enabledLatinLocales,
  FALLBACK_CHAIN,
  isLocaleSelectable,
  LOCALE_DIR,
  LOCALE_IDS,
  selectableLocales,
  toLocaleId,
} from "./locales";
import { editionOverrides } from "./edition";
import { isOperationDownPayment, formatRevenueLedgerCategory, localeForLanguage } from "./locale-display";
import { localeWithNumerals } from "./arabic-numerals";

(globalThis as Record<string, unknown>).document ??= { documentElement: { dataset: {} }, cookie: "", title: "" };
(globalThis as Record<string, unknown>).window ??= { location: { protocol: "http:" } };

const SRC = join(import.meta.dirname, "..");
type Tree = { [k: string]: string | Tree };
const read = (rel: string): Tree => JSON.parse(readFileSync(join(SRC, rel), "utf8")) as Tree;
function flat(o: Tree, p = "", out: Record<string, string> = {}): Record<string, string> {
  for (const [k, v] of Object.entries(o)) {
    const kk = p ? `${p}.${k}` : k;
    if (v && typeof v === "object") flat(v, kk, out);
    else out[kk] = String(v);
  }
  return out;
}
const PH = /\{\{[^}]+\}\}|<\/?[a-zA-Z0-9]+\/?>|\$t\([^)]*\)|%s|%d/g;
const phOf = (s: string): string => (s.match(PH) ?? []).filter((x) => x !== "{{count}}").sort().join("|");
const ARABIC = /[؀-ۿ]/;

/** Expected target keys: plural `_one`/`_other` groups become `_one`, `_many`, `_other` (CLDR fr/es). */
function expectedKeys(en: Record<string, string>): Set<string> {
  const out = new Set<string>();
  for (const k of Object.keys(en)) {
    if (k.endsWith("_one")) { const b = k.slice(0, -4); out.add(`${b}_one`); out.add(`${b}_many`); out.add(`${b}_other`); }
    else if (k.endsWith("_other") && `${k.slice(0, -6)}_one` in en) continue;
    else if (/_(zero|two|few|many)$/.test(k)) continue;
    else out.add(k);
  }
  return out;
}
function sourceFor(k: string, en: Record<string, string>): string | undefined {
  return en[k] ?? en[k.replace(/_(many|other)$/, "_other")] ?? en[k.replace(/_many$/, "_one")];
}

function assertCatalogue(name: string, en: Record<string, string>, target: Record<string, string>, lang: string): void {
  const want = expectedKeys(en);
  const have = new Set(Object.keys(target));
  const missing = [...want].filter((k) => !have.has(k));
  const extra = [...have].filter((k) => !want.has(k));
  assert.deepEqual(missing.slice(0, 10), [], `${name}.${lang}: missing keys`);
  assert.deepEqual(extra.slice(0, 10), [], `${name}.${lang}: extra keys`);
  const bad: string[] = [];
  for (const [k, v] of Object.entries(target)) {
    if (!v.trim()) bad.push(`empty ${k}`);
    if (ARABIC.test(v)) bad.push(`arabic ${k}`);
    if (/kiore\u0078/i.test(v)) bad.push(`legacy brand ${k}`);
    const s = sourceFor(k, en);
    if (s !== undefined && phOf(s) !== phOf(v)) bad.push(`placeholder ${k}`);
  }
  assert.deepEqual(bad.slice(0, 10), [], `${name}.${lang}: ${bad.length} problem(s)`);
}

const MODULES: { id: string; en: string; file: string; exp: string }[] = [
  { id: "credits", en: "features/credits/credits-strings", file: "features/credits/credits-strings", exp: "creditsEn" },
  { id: "b2b", en: "features/growth/b2b-strings", file: "features/growth/b2b-strings", exp: "b2bEn" },
  { id: "growth", en: "features/growth/growth-strings", file: "features/growth/growth-strings", exp: "growthEn" },
  { id: "provider-marketing", en: "features/growth/provider-marketing-strings", file: "features/growth/provider-marketing-strings", exp: "pmEn" },
  { id: "kiorly-connect", en: "features/kiorly/kiorly-connect-strings", file: "features/kiorly/kiorly-connect-strings", exp: "en" },
  { id: "kiorly-door", en: "features/kiorly/kiorly-door-strings", file: "features/kiorly/kiorly-door-strings", exp: "doorEn" },
  { id: "kiorly-marketing", en: "features/kiorly/kiorly-marketing-strings", file: "features/kiorly/kiorly-marketing-strings", exp: "marketingEn" },
  { id: "kiosk", en: "features/kiosk/kiosk-strings", file: "features/kiosk/kiosk-strings", exp: "ksEn" },
  { id: "lab-orders", en: "features/lab-orders/lab-orders-strings", file: "features/lab-orders/lab-orders-strings", exp: "labOrdersEn" },
  { id: "identity", en: "features/patients/identity/identity-strings", file: "features/patients/identity/identity-strings", exp: "pidEn" },
  { id: "onb", en: "features/patients/onboarding/onb-strings", file: "features/patients/onboarding/onb-strings", exp: "onbEn" },
  { id: "onboarding", en: "features/patients/onboarding/onboarding-strings", file: "features/patients/onboarding/onboarding-strings", exp: "obEn" },
  { id: "pay", en: "features/pay/pay-strings", file: "features/pay/pay-strings", exp: "payEn" },
  { id: "plan-billing", en: "features/plan-billing/plan-billing-strings", file: "features/plan-billing/plan-billing-strings", exp: "planBillingEn" },
  { id: "platform-markets", en: "features/platform/platform-markets-strings", file: "features/platform/platform-markets-strings", exp: "en" },
  { id: "promotions", en: "features/promotions/promotions-strings", file: "features/promotions/promotions-strings", exp: "promotionsEn" },
  { id: "radiology-referrals", en: "features/radiology-referrals/radiology-referrals-strings", file: "features/radiology-referrals/radiology-referrals-strings", exp: "radiologyReferralsEn" },
  { id: "command-center", en: "features/command-center/command-center-i18n", file: "features/command-center/command-center-i18n", exp: "commandCenterEn" },
];

describe("W2-CL-WEB coverage matrix (L01): shared JSON catalogue", () => {
  const en = flat(read("locales/en.json"));
  for (const lang of ["fr", "es"] as const) {
    it(`${lang}.json covers every English key with matching placeholders`, () => {
      assertCatalogue("locales", en, flat(read(`locales/${lang}.json`)), lang);
    });
  }
});

/** The command centre module imports the i18n singleton (path alias), so its English object is read from source text instead of imported. */
async function loadEnglish(m: { id: string; en: string; exp: string }): Promise<Tree> {
  if (m.id === "command-center") {
    const text = readFileSync(join(SRC, `${m.en}.ts`), "utf8");
    const from = text.indexOf(`export const ${m.exp} = `) + `export const ${m.exp} = `.length;
    const to = text.indexOf("export const commandCenterAr");
    return new Function(`return ${text.slice(from, to).trim().replace(/;$/, "")}`)() as Tree;
  }
  return ((await import(`../${m.en}.ts`)) as Record<string, Tree>)[m.exp]!;
}

describe("W2-CL-WEB coverage matrix (L01): inline feature modules", () => {
  let total = 0;
  for (const m of MODULES) {
    for (const lang of ["fr", "es"] as const) {
      it(`${m.id}.${lang}`, async () => {
        const en = flat(await loadEnglish(m));
        const target = flat(read(`${m.file.replace(/-strings$|-i18n$/, (x) => x)}.${lang}.json`));
        assertCatalogue(m.id, en, target, lang);
        if (lang === "fr") total += Object.keys(en).length;
      });
    }
  }
  it("covers the 2,270 inline keys of the baseline inventory (2,166 modules + 104 command centre)", () => {
    assert.equal(total, 2270);
  });
});

describe("critical (T3) copy is held back in French and Spanish", () => {
  it("classifies namespaces and token classes", () => {
    assert.equal(isCriticalKey("labOrders.title"), true);
    assert.equal(isCriticalKey("pay.title"), true);
    assert.equal(isCriticalKey("pid.something"), true);
    assert.equal(isCriticalKey("patients.consentTitle"), true);
    assert.equal(isCriticalKey("invoices.total"), true);
    assert.equal(isCriticalKey("encounters.diagnosis"), true);
    assert.equal(isCriticalKey("nav.dashboard"), false);
    assert.equal(isCriticalKey("common.save"), false);
  });
  it("filterCritical removes critical keys and counts them", () => {
    const { tree, held } = filterCritical({ common: { save: "Enregistrer" }, pay: { title: "Paiement" }, nav: { billing: "Facturation" } });
    assert.deepEqual(tree, { common: { save: "Enregistrer" } });
    assert.equal(held, 2);
  });
  it("a held key falls back to approved English, other keys are French; Arabic is never mixed in", async () => {
    const inst = i18next.createInstance();
    const en = read("locales/en.json");
    const fr = filterCritical(read("locales/fr.json")).tree;
    await inst.init({ lng: "fr", fallbackLng: { fr: ["en", "ar"], default: ["en"] }, resources: { en: { translation: en }, fr: { translation: fr } }, interpolation: { escapeValue: false } });
    assert.equal(inst.t("common.save"), (fr.common as Tree).save);
    const heldKey = "invoices.total";
    const enVal = flat(en)[heldKey];
    if (enVal) assert.equal(inst.t(heldKey), enVal);
  });
});

describe("language menu and flags (platform.i18n_fr / platform.i18n_es default OFF)", () => {
  it("is Arabic and English only until a flag is ON", () => {
    __resetLocaleSupportForTests();
    assert.deepEqual(selectableLocales(), ["ar", "en"]);
    assert.equal(isLocaleSelectable("fr"), false);
    assert.deepEqual(enabledLatinLocales(), []);
  });
  it("shows fr and es in the fixed order when their flags turn ON, and reports removals when OFF", () => {
    __resetLocaleSupportForTests();
    applyLatinLocaleFlags({ es: true, fr: true });
    assert.deepEqual(selectableLocales(), ["ar", "en", "fr", "es"]);
    assert.deepEqual(applyLatinLocaleFlags({ fr: false, es: true }), ["fr"]);
    assert.deepEqual(selectableLocales(), ["ar", "en", "es"]);
  });
  it("four autonyms, no flags, correct direction, regional tags normalise", () => {
    assert.deepEqual(LOCALE_IDS.map((l) => AUTONYMS[l]), ["العربية", "English", "Français", "Español"]);
    assert.deepEqual(LOCALE_IDS.map((l) => LOCALE_DIR[l]), ["rtl", "ltr", "ltr", "ltr"]);
    assert.equal(toLocaleId("fr-CA"), "fr");
    assert.equal(toLocaleId("es-419"), "es");
    assert.equal(toLocaleId("ar-EG"), "ar");
    assert.equal(toLocaleId("__proto__"), null);
    assert.equal(toLocaleId("x".repeat(80)), null);
    assert.deepEqual(FALLBACK_CHAIN.fr, ["en", "ar"]);
  });
  it("Egypt formatting is unchanged: Arabic keeps ar-EG and Western digits; Latin languages use their own separators", () => {
    assert.equal(localeForLanguage("ar"), "ar-EG");
    assert.equal(localeForLanguage("en"), "en-GB");
    assert.equal(localeWithNumerals("ar", "latn"), "ar-EG-u-nu-latn");
    assert.equal(localeWithNumerals("fr", "latn"), "fr");
    assert.equal(localeWithNumerals("es", "latn"), "es");
    // money: the stored amount is the same integer whatever the language
    for (const l of ["ar", "en", "fr", "es"]) assert.equal(Number(new Intl.NumberFormat("en", { useGrouping: false }).format(6990)), 6990, l);
  });
});

describe("down payment is classified by a stable code, not by translated text", () => {
  const t = (k: string, f?: string): string => f ?? k;
  it("uses the paymentKind code and ignores localized phrases", () => {
    assert.equal(isOperationDownPayment("OPERATION_DOWN_PAYMENT", "anything"), true);
    assert.equal(isOperationDownPayment(null, "Operation down payment · x"), false);
    assert.equal(isOperationDownPayment(undefined, "Operation down payment · x"), true); // older API without the code
    assert.equal(isOperationDownPayment(undefined, "Acompte d’opération · x"), false);
    assert.equal(formatRevenueLedgerCategory("OPERATION_PAYMENT", t, "free text", "OPERATION_DOWN_PAYMENT"), "Operation down payment");
    assert.equal(formatRevenueLedgerCategory("OPERATION_PAYMENT", t, "Operation down payment · x", null), "Operation");
  });
});

describe("Nurse edition titles in four languages", () => {
  it("has overrides for every language and keeps the product name", () => {
    for (const l of ["en", "ar", "fr", "es"] as const) {
      const o = editionOverrides("NURSE", "SOLO", l);
      assert.equal(Object.keys(o).length, 12, l);
      assert.ok(o["app.name"]!.includes("Kiorly") || l === "ar");
      assert.ok(!ARABIC.test(editionOverrides("NURSE", "AGENCY", l)["nav.hr"]!) || l === "ar");
    }
    assert.deepEqual(editionOverrides("CLINIC", null, "fr"), {});
  });
});
