import { test } from "node:test";
import assert from "node:assert/strict";

import {
  classify,
  countByClass,
  diffKeys,
  flatten,
  heldClass,
  isCriticalKey,
  normalizePluralKey,
  parsePackKeys,
  parseWordings,
} from "./i18n-parity-report.mjs";

test("flatten nests dot keys and keeps non-string leaves", () => {
  const flat = flatten({ a: { b: "x", c: { d: 1 } }, e: null, f: ["g"] });
  assert.deepEqual(flat, { "a.b": "x", "a.c.d": 1, e: null, f: ["g"] });
});

test("normalizePluralKey strips ICU plural categories only", () => {
  assert.equal(normalizePluralKey("credentialAlerts.daysLeft_one"), "credentialAlerts.daysLeft");
  assert.equal(normalizePluralKey("credentialAlerts.daysLeft_many"), "credentialAlerts.daysLeft");
  assert.equal(normalizePluralKey("credentialAlerts.daysLeft"), "credentialAlerts.daysLeft");
  assert.equal(normalizePluralKey("status.ORDERED"), "status.ORDERED");
  assert.equal(normalizePluralKey("shell.one"), "shell.one"); // no base before suffix
});

test("diffKeys reports missing, empty, identical and extra plural variants", () => {
  const base = flatten({ a: "Hello", b: { c: "World" }, d_one: "one", d_other: "other" });
  const target = flatten({
    a: "Hello",
    b: { c: "" }, // empty string counts as missing-for-display
    d_one: "un",
    d_many: "plusieurs", // extra plural category, not a gap
    e: "extra",
  });
  const diff = diffKeys(base, target);
  assert.equal(diff.missingInTarget.length, 0);
  assert.deepEqual(diff.emptyInTarget, ["b.c"]);
  assert.deepEqual(diff.sameValue, ["a"]);
  assert.deepEqual(diff.extraPluralVariants.sort(), ["d_many"]);
  assert.deepEqual(diff.extraInTarget, ["e"]);
});

test("diffKeys flags absent keys as missing", () => {
  const base = flatten({ a: "x", b: "y" });
  const target = flatten({ a: "x" });
  const diff = diffKeys(base, target);
  assert.deepEqual(diff.missingInTarget, ["b"]);
});

test("classify maps held namespaces, tokens and onboarding", () => {
  assert.equal(classify("labOrders.composer.title"), "clinical"); // held namespace
  assert.equal(classify("lab-orders.composer.title"), "clinical");
  assert.equal(classify("pay.checkout"), "financial"); // held namespace
  assert.equal(classify("credits.balance"), "financial");
  assert.equal(classify("identity.verify"), "legal"); // consent/identity bucket
  assert.equal(classify("patientConsent.form"), "legal"); // token
  assert.equal(classify("invoices.list"), "financial"); // token, plural handled
  assert.equal(classify("clinicalNotes.entry"), "clinical"); // token
  assert.equal(classify("onboarding.welcome"), "onboarding"); // namespace
  assert.equal(classify("shell.nav.help"), "other");
  assert.equal(classify("status.PENDING"), "other"); // generic status word
});

test("countByClass totals equal input size", () => {
  const keys = ["pay.x", "labOrders.y", "legal.z", "onboarding.w", "common.v"];
  const counts = countByClass(keys);
  assert.equal(Object.values(counts).reduce((a, b) => a + b, 0), keys.length);
});

test("parseWordings extracts nested English objects and skips other exports", () => {
  const ts = `
export const creditsEn = {
  title: "Credits",
  actions: { add: "Add", remove: "Remove" },
  amount: 3,
};
export const creditsAr: typeof creditsEn = { title: "رصيد" };
`;
  const found = parseWordings(ts);
  assert.deepEqual(Object.keys(found.enExports), ["creditsEn"]);
  assert.deepEqual(found.enExports.creditsEn, {
    title: "Credits",
    actions: { add: "Add", remove: "Remove" },
    amount: 3,
  });
  assert.deepEqual(Object.keys(found.localeRecords), []);
});

test("parseWordings handles braces, quotes and as-casts inside values", () => {
  const ts = `export const demoEn = {
  issued: "Order issued (version {{v}})",
  hint: "Use \\"Save\\" first",
  reason: {
    REFUND: "Refund {{amount}}",
  } as Record<string, string>,
  plain: "yes",
};
const EN = {
  "note": "Figures",
};
export const PORTAL_STRINGS: Record<Locale, PortalStrings> = {
  ar: { loading: "جارٍ" },
  en: { loading: "Loading" },
  fr: { loading: "Chargement" },
  es: { loading: "Cargando" },
};`;
  const found = parseWordings(ts);
  assert.equal(found.enExports.demoEn.issued, "Order issued (version {{v}})");
  assert.equal(found.enExports.demoEn.hint, 'Use "Save" first');
  assert.equal(found.enExports.demoEn.reason.REFUND, "Refund {{amount}}");
  assert.equal(found.enExports.demoEn.plain, "yes");
  assert.deepEqual(found.enExports.EN, { note: "Figures" });
  assert.equal(found.localeRecords.PORTAL_STRINGS.fr.loading, "Chargement");
  assert.equal(found.localeRecords.PORTAL_STRINGS.es.loading, "Cargando");
});

test("isCriticalKey ports the runtime held rule exactly", () => {
  assert.equal(isCriticalKey("credits.balance"), true); // held namespace
  assert.equal(isCriticalKey("labOrders.composer.title"), true);
  assert.equal(isCriticalKey("pid.reg.consent"), true);
  assert.equal(isCriticalKey("pay.checkout.deposit"), true); // financial token
  assert.equal(isCriticalKey("notes.diagnosis"), true); // clinical token
  assert.equal(isCriticalKey("legal.terms"), true);
  assert.equal(isCriticalKey("onboarding.welcome"), false); // onboarding is NOT held
  assert.equal(isCriticalKey("nav.dashboard"), false);
  assert.equal(isCriticalKey("patients.list"), false);
  assert.equal(heldClass("credits.balance"), "financial");
  assert.equal(heldClass("pid.reg.consent"), "clinical"); // pid namespace wins
  assert.equal(heldClass("patientConsent.form"), "legal"); // consent folds into legal
  assert.equal(heldClass("nav.dashboard"), null);
});

test("parsePackKeys reads quoted keys of a packs.ts export", () => {
  const src = `export const en = {
  "common.close": "Close",
  "status.PAID": "Paid",
} as const;
export const ar: Record<StringKey, string> = {
  "common.close": "إغلاق",
};`;
  assert.deepEqual(parsePackKeys(src, "en"), ["common.close", "status.PAID"]);
  assert.deepEqual(parsePackKeys(src, "ar"), ["common.close"]);
  assert.equal(parsePackKeys(src, "fr"), null);
});
