import { test } from "node:test";
import assert from "node:assert/strict";

import {
  compareLocale,
  placeholdersOf,
  rowsToFlat,
  scanHardcoded,
  summarizeSurface,
  isProgrammaticLiteral,
  localeFormatChecks,
  checkAgainstBaseline,
} from "./i18n-parity-products.mjs";

test("placeholdersOf finds ICU, mustache, printf and tags in sorted order", () => {
  assert.deepEqual(placeholdersOf("Hi {name}, {{count}} items %s <b>x</b>"), ["%s", "<b>", "</b>", "{name}", "{{count}}"].sort());
  assert.deepEqual(placeholdersOf("plain"), []);
});

test("compareLocale reports missing, empty, same-as-source, placeholder drift and extra", () => {
  const en = { a: "Save", b: "Hello {name}", c: "Cancel the visit", d: "Total", e: "Only en" };
  const fr = { a: "Enregistrer", b: "Bonjour", c: "Cancel the visit", d: "Total", x: "Extra", f: "" };
  const r = compareLocale(en, fr, { sameOk: ["total"] });
  assert.equal(r.denominator, 5);
  assert.deepEqual(r.missing, ["e"]);
  assert.deepEqual(r.placeholderDrift, ["b"]);
  assert.deepEqual(r.sameAsSource, ["c"]);
  assert.deepEqual(r.extra, ["f", "x"]);
  assert.deepEqual(r.empty, []);
});

test("compareLocale counts an empty target value as empty, not as present-and-translated", () => {
  const r = compareLocale({ a: "Save" }, { a: "  " }, {});
  assert.deepEqual(r.empty, ["a"]);
  assert.deepEqual(r.missing, []);
});

test("compareLocale treats ICU plural suffixes as the same key", () => {
  const r = compareLocale({ "d.days_one": "1 day", "d.days_other": "{n} days" }, { "d.days_one": "1 jour", "d.days_many": "{n} de jours", "d.days_other": "{n} jours" }, {});
  assert.deepEqual(r.missing, []);
});

test("rowsToFlat turns [key, text] and [key, en, ar] row arrays into a map", () => {
  assert.deepEqual(rowsToFlat([["a", "x"], ["b", "y"]], 1), { a: "x", b: "y" });
  assert.deepEqual(rowsToFlat([["a", "x", "س"]], 2), { a: "س" });
});

test("scanHardcoded flags JSX text and user-facing attributes, ignores t() calls, comments and symbols", () => {
  const src = `
export function A() {
  // <p>Comment text here</p>
  return (<div>
    <h1>Welcome back</h1>
    <input placeholder="Search patients" aria-label={t("x")} />
    <span>{t("ok")}</span>
    <span>·</span>
    <button title="Close dialog">{t("close")}</button>
    <img alt="" />
  </div>);
}`;
  const f = scanHardcoded(src);
  assert.deepEqual(f.map((x) => x.text), ["Welcome back", "Search patients", "Close dialog"]);
  assert.deepEqual(f.map((x) => x.kind), ["jsx-text", "attr:placeholder", "attr:title"]);
});

test("scanHardcoded ignores unit tests, URLs, identifiers and CSS-like tokens", () => {
  assert.equal(isProgrammaticLiteral("https://kiorly.com"), true);
  assert.equal(isProgrammaticLiteral("user_id"), true);
  assert.equal(isProgrammaticLiteral("flex-row"), true);
  assert.equal(isProgrammaticLiteral("Save changes"), false);
  assert.deepEqual(scanHardcoded(`<div className="Hello world" data-x="Not user facing">x</div>`), []);
});

test("localeFormatChecks flags hard-coded locale tags and toLocaleString without a locale", () => {
  const src = `new Intl.NumberFormat("en-US").format(n); d.toLocaleDateString(); x.toLocaleString(locale); n.toFixed(2) + " EGP";`;
  const f = localeFormatChecks(src);
  assert.deepEqual(f.map((x) => x.kind).sort(), ["intl-fixed-locale", "toLocale-no-arg"]);
});

test("summarizeSurface rolls locale results into rates without dividing by zero", () => {
  const s = summarizeSurface({ name: "x", locales: { fr: { denominator: 4, missing: ["a"], empty: [], sameAsSource: [], placeholderDrift: [], extra: [] } } });
  assert.equal(s.locales.fr.missingCount, 1);
  assert.equal(s.locales.fr.missingPct, 25);
  const z = summarizeSurface({ name: "z", locales: { es: { denominator: 0, missing: [], empty: [], sameAsSource: [], placeholderDrift: [], extra: [] } } });
  assert.equal(z.locales.es.missingPct, 0);
});

test("compareLocale: a singular/dual plural form may drop {{count}} (Arabic 'one day'), other forms may not", () => {
  const en = { "d.days_one": "{{count}} day", "d.days_other": "{{count}} days" };
  const ok = compareLocale(en, { "d.days_one": "يوم واحد", "d.days_other": "{{count}} أيام" }, {});
  assert.deepEqual(ok.placeholderDrift, []);
  const bad = compareLocale(en, { "d.days_one": "يوم واحد", "d.days_other": "أيام" }, {});
  assert.deepEqual(bad.placeholderDrift, ["d.days_other"]);
  const extraPh = compareLocale(en, { "d.days_one": "{{count}} {{x}}", "d.days_other": "{{count}}" }, {});
  assert.deepEqual(extraPh.placeholderDrift, ["d.days_one"]);
});

test("checkAgainstBaseline fails only when a count rises", () => {
  const mk = (m, h) => ({ surfaces: [{ name: "s", locales: { fr: { missingCount: m, emptyCount: 0, placeholderDriftCount: 0 } } }], hardcoded: [{ name: "w", hardcodedCount: h }] });
  assert.deepEqual(checkAgainstBaseline(mk(2, 5), mk(2, 5)), []);
  assert.deepEqual(checkAgainstBaseline(mk(1, 4), mk(2, 5)), []);
  assert.equal(checkAgainstBaseline(mk(3, 5), mk(2, 5)).length, 1);
  assert.equal(checkAgainstBaseline(mk(2, 6), mk(2, 5)).length, 1);
});

test("compareLocale: a plural category the target language does not use (dual) is covered, not drift", () => {
  const en = { "n.count_one": "{{count}} doctor", "n.count_two": "2 doctors", "n.count_other": "{{count}} doctors" };
  const fr = { "n.count_one": "{{count}} médecin", "n.count_other": "{{count}} médecins" };
  const r = compareLocale(en, fr, {});
  assert.deepEqual([r.missing, r.placeholderDrift, r.extra], [[], [], []]);
});

test("scanHardcoded does not read TypeScript generics, ternaries or arrows as JSX text", () => {
  const src = `
const q = useQuery<Rx[]>(api("/rx"), { staleTime: 5 });
const r = (r.ok ? (r.json() as Promise<Body>) : null);
const label = cond ? <A/> : <B/>;
const f = (x: Array<string>) => x.length > 2 && y < 3;
function V() { return <div>{q.data?.valid ? <b>{t("ok")}</b> : null}</div>; }`;
  assert.deepEqual(scanHardcoded(src), []);
});

test("scanHardcoded finds text after a self-closing or closing tag and inside tags with expression attributes", () => {
  const src = `<p><b>Note</b> Take with food <br /> Call us</p><button onClick={() => go(1)} disabled>Send request</button>`;
  assert.deepEqual(scanHardcoded(src).map((f) => f.text), ["Note", "Take with food", "Call us", "Send request"]);
});

test("scanHardcoded: ternary fragments and TS intersections are not text; deeply braced attributes do not hide text", () => {
  const src = `<b>{a}</b> : hint ? <i>{b}</i> ... <X className={cn("a", { b: c, d: { e: 1 } })} onClick={() => { go({ id: 1 }); }}>Save draft</X><Y>& VariantProps</Y>`;
  assert.deepEqual(scanHardcoded(src).map((f) => f.text), ["Save draft"]);
});

test("scanHardcoded: language autonyms, brand names and object-literal fragments are not findings", () => {
  const src = `<a>العربية</a><a>English</a><a>Français</a><a>Español</a><h1>Kiorly for Business</h1><i>, forms:</i><i>, VariantProps</i><p>Open the queue</p>`;
  assert.deepEqual(scanHardcoded(src).map((f) => f.text), ["Open the queue"]);
});
