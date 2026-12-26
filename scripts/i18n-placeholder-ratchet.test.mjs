// W583-D1 i18n extra-placeholder ratchet — tests.
// Run: node --test scripts/i18n-placeholder-ratchet.test.mjs
// All fixtures are synthetic; the last block reads the real Clinic working
// tree (present in CI) so an injected extra placeholder in Clinic locales is
// stopped by CI under the existing repo-tooling node --test step.

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import {
  CATALOGUE_IDS,
  CATALOGUE_SPECS,
  DEFAULT_BASELINE_PATH,
  REPO_ROOT,
  REVIEW_REFERENCE,
  checkAgainstBaseline,
  checkCatalogues,
  compareCatalogueLocale,
  findingId,
  loadBaseline,
  loadRealCatalogues,
  normKey,
  parseJsonCatalogue,
  parseTsStringMap,
  importSourceModule,
  resolveReferenceKey,
  tokenizePlaceholders,
  tokensOf,
  validateBaseline,
} from "./i18n-placeholder-ratchet.mjs";

/* ------------------------------------------------------------- helpers */

const catalogue = (id, referenceLocale, targetLocales, locales) => ({ id, referenceLocale, targetLocales, locales });
const baselineOf = (entries) => ({ version: 1, entries });
const entry = (overrides = {}) => ({
  catalogue: "clinic-web",
  locale: "fr",
  key: "greeting",
  token: "prenom",
  reference: REVIEW_REFERENCE,
  reason: "synthetic fixture offender",
  ...overrides,
});
const run = (en, target, locale = "fr") => checkCatalogues([catalogue("clinic-web", "en", [locale], { en, [locale]: target })]);

/* ------------------------------------------------------------- tokenizer */

test("tokenizePlaceholders: mustache / brace / printf / tags as case-preserved token names; JSON example text is not a placeholder", () => {
  assert.deepEqual(tokensOf("Hi {{name}} {count} %s %1$s <b>x</b> <0>y</0>"), ["%1$s", "%s", "<0>", "<b>", "</0>", "</b>", "count", "name"].sort());
  assert.deepEqual(tokensOf("Paste [{ externalRef, amount }] rows"), []);
  assert.deepEqual(tokenizePlaceholders("{{ name }} and {{name}} and {{Name}}"), ["name", "name", "Name"]);
  assert.deepEqual(tokensOf("plain text with 30 minutes"), []);
});

test("placeholder token identity is case-sensitive: {{Count}} is extra where English has {{count}} (case-fold mutant is killed)", () => {
  const en = { c: "{{count}} items", a: "{{Alert}}" };
  const fr = { c: "{{Count}} articles", a: "{{alert}}" };
  const report = run(en, fr);
  assert.deepEqual(report.catalogues[0].locales.fr.extra.map((f) => `${f.key}:${f.token}`).sort(), ["a:alert", "c:Count"]);
  assert.deepEqual(report.catalogues[0].locales.fr.missing.map((f) => `${f.key}:${f.token}`).sort(), ["a:Alert", "c:count"]);
  assert.equal(checkAgainstBaseline(report, baselineOf([])).ok, false);
});

/* ------------------------------------------------- red first (synthetic) */

test("red first: an injected extra placeholder in a synthetic target fails with no baseline entry", () => {
  const en = { greeting: "Hello {{name}}", items: "{{count}} items", save: "Save" };
  const fr = { greeting: "Bonjour {{name}} {{prenom}}", items: "{{count}} éléments", save: "Enregistrer" };
  const report = run(en, fr);
  assert.equal(report.extraCount, 1);
  assert.deepEqual(report.catalogues[0].locales.fr.extra.map((f) => ({ key: f.key, referenceKey: f.referenceKey, token: f.token })), [{ key: "greeting", referenceKey: "greeting", token: "prenom" }]);
  assert.deepEqual(report.catalogues[0].locales.fr.extra[0].referenceTokens, ["name"]);
  assert.deepEqual(report.catalogues[0].locales.fr.extra[0].targetTokens, ["name", "prenom"]);

  const verdict = checkAgainstBaseline(report, baselineOf([]));
  assert.equal(verdict.ok, false);
  assert.equal(verdict.unbaselined.length, 1);
  assert.match(verdict.errors[0], /clinic-web\/fr extra placeholder "prenom" in greeting/);
});

test("red first: the same synthetic pair passes only with the exact baseline entry", () => {
  const en = { greeting: "Hello {{name}}" };
  const fr = { greeting: "Bonjour {{name}} {{prenom}}" };
  const report = run(en, fr);
  const ok = checkAgainstBaseline(report, baselineOf([entry({ key: "greeting", token: "prenom" })]));
  assert.equal(ok.ok, true);
  assert.equal(ok.baselined.length, 1);
  assert.equal(ok.unbaselined.length, 0);
  assert.equal(ok.baselineEntries, 1);
  assert.equal(ok.activeBaselineEntries, 1);
});

/* --------------------------------------------- missing is a separate class */

test("missing placeholders are reported as a second, separate finding and do not fail the ratchet", () => {
  const en = { "d.days_one": "{{count}} day", "d.days_other": "{{count}} days", hi: "Hi {{name}}" };
  const fr = { "d.days_one": "1 jour", "d.days_other": "{{count}} jours", hi: "Salut" };
  const report = run(en, fr);
  assert.equal(report.extraCount, 0);
  assert.equal(report.missingCount, 2);
  const missing = report.catalogues[0].locales.fr.missing.map((f) => `${f.key}:${f.token}`).sort();
  assert.deepEqual(missing, ["d.days_one:count", "hi:name"]);
  const verdict = checkAgainstBaseline(report, baselineOf([]));
  assert.equal(verdict.ok, true, "a missing placeholder alone must not fail the gate (idiomatic Arabic singular forms omit {{count}})");
  assert.equal(verdict.missingCount, 2);
  assert.equal(verdict.unbaselined.length, 0);
});

test("missing and extra classes are independent: an extra token still fails while a missing one is only reported", () => {
  const en = { a: "{{count}} items for {{name}}" };
  const fr = { a: "{{count}} articles pour {{prenom}}" };
  const report = run(en, fr);
  assert.equal(report.extraCount, 1);
  assert.equal(report.missingCount, 1);
  assert.equal(report.catalogues[0].locales.fr.extra[0].token, "prenom");
  assert.equal(report.catalogues[0].locales.fr.missing[0].token, "name");
  assert.equal(checkAgainstBaseline(report, baselineOf([])).ok, false);
});

/* -------------------------------------------------------- plural handling */

test("plural-suffixed target keys compare against their base key / base _other (ignore-plural-base mutant is killed)", () => {
  const en = { "d.days_one": "{{count}} day", "d.days_other": "{{count}} days" };
  const ar = {
    "d.days_zero": "{{count}} يوم",
    "d.days_one": "يوم واحد",
    "d.days_two": "{{count}} {{extra}} يومان",
    "d.days_few": "{{count}} أيام",
    "d.days_many": "{{count}} يومًا",
    "d.days_other": "{{count}} يوم",
  };
  const report = run(en, ar, "ar");
  const extra = report.catalogues[0].locales.ar.extra;
  assert.deepEqual(extra.map((f) => ({ key: f.key, referenceKey: f.referenceKey, token: f.token })), [{ key: "d.days_two", referenceKey: "d.days_other", token: "extra" }]);
  // The _one form legitimately omits {{count}}: missing only, never extra.
  assert.ok(report.catalogues[0].locales.ar.missing.some((f) => f.key === "d.days_one" && f.token === "count"));
  assert.equal(checkAgainstBaseline(report, baselineOf([])).ok, false);
  // Direct resolver checks.
  assert.equal(normKey("d.days_two"), "d.days");
  assert.equal(resolveReferenceKey("d.days_two", en), "d.days_other");
  assert.equal(resolveReferenceKey("d.days_other", en), "d.days_other");
  assert.equal(resolveReferenceKey("d.days_unknown", en), undefined);
});

test("plural-suffixed target keys resolve to an exact English plural form when present, and to a base-only English key", () => {
  const en = { "k.items_one": "{{count}} item", "k.items_other": "{{count}} items", "b.rows": "{{count}} rows" };
  assert.equal(resolveReferenceKey("k.items_one", en), "k.items_one");
  assert.equal(resolveReferenceKey("k.items_other", en), "k.items_other");
  assert.equal(resolveReferenceKey("k.items_few", en), "k.items_other");
  assert.equal(resolveReferenceKey("b.rows_few", en), "b.rows");

  const fr = { "k.items_one": "{{count}} article", "k.items_other": "{{count}} {{unite}} articles", "b.rows_few": "{{count}} {{unite2}} lignes" };
  const report = run(en, fr);
  assert.deepEqual(report.catalogues[0].locales.fr.extra.map((f) => `${f.key}:${f.referenceKey}:${f.token}`).sort(), ["b.rows_few:b.rows:unite2", "k.items_other:k.items_other:unite"]);
});

test("plural with a dot separator and unknown/untranslated target keys never crash the check", () => {
  const en = { "x.thing.one": "{{count}} thing", "x.thing.other": "{{count}} things" };
  const fr = { "x.thing.one": "{{count}} chose", "x.thing.other": "{{count}} choses", "not.in.english": "{{whatever}}", "unknown.key_few": "{{count}} {{extra}}" };
  const report = run(en, fr);
  assert.equal(report.extraCount, 0, "unknown keys are skipped, not treated as extra-placeholder offenders");
  assert.deepEqual(report.catalogues[0].locales.fr.unknownKeys, ["not.in.english", "unknown.key_few"]);
  assert.equal(report.catalogues[0].locales.fr.checkedKeys, 2);
  assert.equal(checkAgainstBaseline(report, baselineOf([])).ok, true);
  assert.equal(resolveReferenceKey("x.thing.other", en), "x.thing.other");
  assert.equal(resolveReferenceKey("x.thing.few", en), "x.thing.other");
  // a literal dot-suffixed key in the target also maps to the base
  assert.equal(resolveReferenceKey("x.thing.few", { "x.thing": "{{count}} thing" }), "x.thing");
});

/* ------------------------------------ baseline exactness and shrink-only */

test("baseline entries match exactly: wrong token, wrong key, wrong locale or wrong catalogue never suppress", () => {
  const en = { greeting: "Hello {{name}}" };
  const fr = { greeting: "Bonjour {{name}} {{prenom}}" };
  const report = run(en, fr);
  const exact = entry({ catalogue: "clinic-web", locale: "fr", key: "greeting", token: "prenom" });
  assert.equal(checkAgainstBaseline(report, baselineOf([exact])).ok, true);
  for (const [label, bad] of [
    ["wrong token", { ...exact, token: "name" }],
    ["wrong key", { ...exact, key: "other.key" }],
    ["wrong locale", { ...exact, locale: "es" }],
    ["wrong catalogue", { ...exact, catalogue: "lab-web" }],
  ]) {
    const v = checkAgainstBaseline(report, baselineOf([bad]));
    assert.equal(v.ok, false, `${label} must not suppress the finding`);
    assert.equal(v.unbaselined.length, 1, label);
    assert.equal(v.baselined.length, 0, label);
  }
});

test("a baseline entry suppresses only its exact token; a second extra token on the same key still fails", () => {
  const en = { greeting: "Hello {{name}}" };
  const fr = { greeting: "Bonjour {{name}} {{prenom}} {{nom}}" };
  const report = run(en, fr);
  assert.equal(report.extraCount, 2);
  const v = checkAgainstBaseline(report, baselineOf([entry({ token: "prenom" })]));
  assert.equal(v.ok, false);
  assert.deepEqual(v.unbaselined.map((f) => f.token), ["nom"]);
  assert.deepEqual(v.baselined.map((f) => f.token), ["prenom"]);
});

test("shrink-only: removing a baseline entry after the fix is allowed; stale entries are reported, not fatal", () => {
  const fixed = run({ greeting: "Hello {{name}}" }, { greeting: "Bonjour {{name}}" });
  assert.equal(checkAgainstBaseline(fixed, baselineOf([])).ok, true);
  const stale = checkAgainstBaseline(fixed, baselineOf([entry()]));
  assert.equal(stale.ok, true, "the human fix must pass even before the baseline entry is removed");
  assert.equal(stale.staleBaseline.length, 1);
  assert.equal(stale.baselined.length, 0);
  // adding an entry for a key that is NOT an offender cannot make a real offender pass
  const bad = run({ greeting: "Hello {{name}}" }, { greeting: "Bonjour {{name}} {{prenom}}" });
  const raised = checkAgainstBaseline(bad, baselineOf([entry({ key: "unrelated.key" }), entry({ key: "another.key" })]));
  assert.equal(raised.ok, false);
  assert.equal(raised.unbaselined.length, 1);
});

/* ------------------------------- allow-all / wildcard baseline is rejected */

test("allow-all and wildcard baselines are rejected by validation (allow-all-baseline mutant is killed)", () => {
  const report = run({ greeting: "Hello {{name}}" }, { greeting: "Bonjour {{name}} {{prenom}}" });
  const bad = [
    ["wildcard key", baselineOf([entry({ key: "*" })])],
    ["wildcard in key", baselineOf([entry({ key: "nurse.*" })])],
    ["wildcard catalogue", baselineOf([entry({ catalogue: "*" })])],
    ["wildcard locale", baselineOf([entry({ locale: "*" })])],
    ["wildcard token", baselineOf([entry({ token: "*" })])],
    ["glob token", baselineOf([entry({ token: "pro?pt" })])],
    ["allowAll entry field", baselineOf([{ ...entry(), allowAll: true }])],
    ["allowAll top level", { version: 1, allowAll: true, entries: [] }],
    ["entries is a wildcard string", { version: 1, entries: "*" }],
    ["entries missing", { version: 1 }],
    ["duplicate entries", baselineOf([entry(), entry()])],
    ["unknown catalogue", baselineOf([entry({ catalogue: "not-a-catalogue" })])],
    ["reference locale as baseline locale", baselineOf([entry({ locale: "en" })])],
    ["tokenised non-target locale", baselineOf([entry({ catalogue: "radiology-web", locale: "fr", key: "app.title", token: "x" })])],
    ["missing reason", baselineOf([{ catalogue: "clinic-web", locale: "fr", key: "greeting", token: "prenom", reference: REVIEW_REFERENCE }])],
    ["missing reference", baselineOf([{ catalogue: "clinic-web", locale: "fr", key: "greeting", token: "prenom", reason: "x" }])],
    ["wrong version", { version: 2, entries: [] }],
    ["not an object", []],
  ];
  for (const [label, candidate] of bad) {
    assert.throws(() => validateBaseline(candidate), `validateBaseline must reject: ${label}`);
    assert.equal(report.extraCount, 1, "fixture sanity");
    assert.throws(() => checkAgainstBaseline(report, candidate), `checkAgainstBaseline must reject: ${label}`);
  }
  // and an allow-all baseline cannot make an unbaselined offender pass
  assert.equal(checkAgainstBaseline(report, baselineOf([])).ok, false);
});

/* ------------------------------------------------------------- parse errors */

test("parse errors are never swallowed: malformed JSON / TS dictionaries / modules throw", async () => {
  assert.throws(() => parseJsonCatalogue("{ not json", "fixture/catalogue"), /fixture\/catalogue: invalid JSON/);
  assert.throws(() => parseJsonCatalogue("[1,2]", "fixture/array"), /expected a JSON object/);
  assert.throws(() => parseJsonCatalogue("null", "fixture/null"), /expected a JSON object/);
  assert.throws(() => parseTsStringMap('export const frHeld = { "a": }', "frHeld"), /parseTsStringMap/);
  assert.throws(() => parseTsStringMap('export const other = { "a": "b" }', "frHeld"), /declaration "const frHeld" not found/);
  assert.throws(() => parseTsStringMap('export const frHeld = { "a": { "b": "c" } }', "frHeld"), /not a string literal/);
  assert.throws(() => parseTsStringMap('export const frHeld = { "a": "unterminated }', "frHeld"), /unterminated/);
  assert.throws(() => parseTsStringMap('export const frHeld = {}', "frHeld"), /no entries parsed/);
  await assert.rejects(() => importSourceModule("export const = ;", "fixture/module"), /fixture\/module: cannot evaluate module/);
  // positive control: valid escapes and comments parse
  assert.deepEqual(parseTsStringMap("// note\nexport const frHeld: Record<string, string> = {\n  // inner\n  \"a\\\"b\": 'It\\'s {{x}}',\n};", "frHeld"), { 'a"b': "It's {{x}}" });
});

/* -------------------------------------------------- registry / scope lock */

test("every catalogue the review measured is registered with its measured reference and target locales (skip-a-catalogue mutant is killed)", () => {
  assert.deepEqual([...CATALOGUE_IDS], ["clinic-web", "lab-web", "pharmacy-web", "radiology-web", "dental-web", "passport-held"]);
  assert.deepEqual(Object.keys(CATALOGUE_SPECS).sort(), [...CATALOGUE_IDS].sort());
  assert.equal(CATALOGUE_SPECS["clinic-web"].repo, "kiorly-clinic");
  assert.deepEqual([...CATALOGUE_SPECS["clinic-web"].targetLocales], ["ar", "fr", "es"]);
  assert.deepEqual([...CATALOGUE_SPECS["lab-web"].targetLocales], ["ar", "fr", "es"]);
  assert.equal(CATALOGUE_SPECS["lab-web"].repo, "kiorly-lab");
  assert.deepEqual([...CATALOGUE_SPECS["pharmacy-web"].targetLocales], ["ar", "fr", "es"]);
  assert.equal(CATALOGUE_SPECS["pharmacy-web"].repo, "kiorly-pharmacy");
  assert.equal(CATALOGUE_SPECS["radiology-web"].referenceLocale, "fr");
  assert.deepEqual([...CATALOGUE_SPECS["radiology-web"].targetLocales], ["es"]);
  assert.equal(CATALOGUE_SPECS["radiology-web"].repo, "kiorly-radiology");
  assert.equal(CATALOGUE_SPECS["dental-web"].referenceLocale, "en");
  assert.deepEqual([...CATALOGUE_SPECS["dental-web"].targetLocales], ["fr", "es"]);
  assert.equal(CATALOGUE_SPECS["dental-web"].repo, "kiorly-dental");
  assert.equal(CATALOGUE_SPECS["passport-held"].referenceLocale, "en");
  assert.deepEqual([...CATALOGUE_SPECS["passport-held"].targetLocales], ["fr", "es"]);
  assert.equal(CATALOGUE_SPECS["passport-held"].repo, "kiorly-account");
});

/* ------------------------------------------------ real tree (Clinic in CI) */

test("real Clinic working tree passes with the committed shrink-only baseline (exactly the one known ar offender now)", async () => {
  const catalogues = await loadRealCatalogues({ ids: ["clinic-web"] });
  const report = checkCatalogues(catalogues);
  const clinic = report.catalogues[0];
  assert.equal(clinic.id, "clinic-web");
  assert.deepEqual(Object.keys(clinic.locales), ["ar", "fr", "es"]);
  assert.equal(clinic.locales.fr.extraCount, 0);
  assert.equal(clinic.locales.es.extraCount, 0);
  // Now: exactly 1 extra finding, the known nurse.safety.timerHelp {{prompt}} in ar.
  // If a qualified human later fixes it the allowed shrink is 0 findings; anything else fails.
  for (const f of clinic.locales.ar.extra) {
    assert.equal(f.key, "nurse.safety.timerHelp");
    assert.equal(f.token, "prompt");
  }
  const baseline = loadBaseline(DEFAULT_BASELINE_PATH);
  assert.equal(baseline.reference, REVIEW_REFERENCE);
  assert.ok(baseline.entries.length <= 1, "the baseline is shrink-only: it may never grow past the one known entry");
  for (const e of baseline.entries) {
    assert.deepEqual(
      { catalogue: e.catalogue, locale: e.locale, key: e.key, token: e.token, reference: e.reference },
      { catalogue: "clinic-web", locale: "ar", key: "nurse.safety.timerHelp", token: "prompt", reference: REVIEW_REFERENCE },
    );
  }
  const verdict = checkAgainstBaseline(report, baseline);
  assert.equal(verdict.ok, true);
  assert.equal(verdict.unbaselined.length, 0);
  assert.equal(verdict.extraCount, verdict.baselined.length);
  assert.equal(verdict.baselineEntries, verdict.activeBaselineEntries + verdict.staleBaseline.length);
  // Missing placeholders are reported separately (informational): the review's
  // Arabic singular/dual forms omit {{count}}; they must not fail the ratchet.
  assert.ok(report.missingCount > 0);
  assert.equal(verdict.errors.length, 0);
});

/* -------------------------------------------------------- CLI end-to-end */

function fixtureClinic(files) {
  const dir = mkdtempSync(path.join(tmpdir(), "w583-d1-ratchet-"));
  mkdirSync(path.join(dir, "apps/web/src/locales"), { recursive: true });
  for (const [locale, value] of Object.entries(files)) {
    writeFileSync(path.join(dir, "apps/web/src/locales", `${locale}.json`), typeof value === "string" ? value : JSON.stringify(value));
  }
  return dir;
}

const SCRIPT = path.join(REPO_ROOT, "scripts/i18n-placeholder-ratchet.mjs");
const cli = (args) => spawnSync(process.execPath, [SCRIPT, ...args], { cwd: REPO_ROOT, encoding: "utf8" });

test("CLI --clinic-only passes on the real Clinic tree, prints per-catalogue counts and the 0/0/1 per-locale extras", () => {
  const r = cli(["--clinic-only", "--json"]);
  assert.equal(r.status, 0, r.stderr);
  const out = JSON.parse(r.stdout);
  assert.equal(out.verdict.ok, true);
  assert.equal(out.report.catalogues.length, 1);
  assert.equal(out.report.catalogues[0].id, "clinic-web");
  assert.equal(out.report.totalsByLocale.ar.extraCount, 1);
  assert.equal(out.report.totalsByLocale.fr.extraCount, 0);
  assert.equal(out.report.totalsByLocale.es.extraCount, 0);
  assert.equal(out.verdict.baselined.length, 1);
  assert.equal(out.verdict.unbaselined.length, 0);
  const text = cli(["--clinic-only"]);
  assert.equal(text.status, 0, text.stderr);
  assert.match(text.stdout, /clinic-web\s+ar\s+en\s+6889\s+1\s+35\s+0/);
  assert.match(text.stdout, /EXTRA placeholders by locale: ar=1, fr=0, es=0/);
  assert.match(text.stdout, /RESULT: PASS/);
});

test("CLI red first: an injected extra placeholder in a synthetic clinic fixture exits 1 with the offending key and token", () => {
  const dir = fixtureClinic({
    en: { greeting: "Hello {{name}}", save: "Save" },
    ar: { greeting: "مرحبا {{name}}", save: "حفظ" },
    es: { greeting: "Hola {{name}}", save: "Guardar" },
    fr: { greeting: "Bonjour {{name}} {{prenom}}", save: "Enregistrer" },
  });
  writeFileSync(path.join(dir, "baseline.json"), JSON.stringify(baselineOf([])));
  try {
    const r = cli(["--clinic-only", "--clinic-root", dir, "--baseline", path.join(dir, "baseline.json")]);
    assert.equal(r.status, 1, `expected ratchet exit 1, got ${r.status}: ${r.stderr}`);
    assert.match(r.stdout, /\[FAIL\] clinic-web\/fr greeting token "prenom"/);
    assert.match(r.stdout, /RESULT: FAIL/);
    assert.match(r.stdout, /EXTRA placeholders by locale: ar=0, fr=1, es=0/);
    // adding the exact baseline entry clears it, any other token does not
    writeFileSync(path.join(dir, "baseline.json"), JSON.stringify(baselineOf([entry({ token: "prenom" })])));
    const ok = cli(["--clinic-only", "--clinic-root", dir, "--baseline", path.join(dir, "baseline.json")]);
    assert.equal(ok.status, 0, ok.stdout + ok.stderr);
    writeFileSync(path.join(dir, "baseline.json"), JSON.stringify(baselineOf([entry({ token: "name" })])));
    const bad = cli(["--clinic-only", "--clinic-root", dir, "--baseline", path.join(dir, "baseline.json")]);
    assert.equal(bad.status, 1);
    assert.match(bad.stdout, /\[FAIL\] clinic-web\/fr greeting token "prenom"/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("CLI fail-closed: malformed catalogue JSON and invalid baseline exit 2 and are never swallowed", () => {
  const badJson = fixtureClinic({ en: { a: "Hello {{name}}" }, ar: "{ broken", es: { a: "Hola {{name}}" }, fr: { a: "Bonjour {{name}}" } });
  try {
    writeFileSync(path.join(badJson, "baseline.json"), JSON.stringify(baselineOf([])));
    const r = cli(["--clinic-only", "--clinic-root", badJson, "--baseline", path.join(badJson, "baseline.json")]);
    assert.equal(r.status, 2, `malformed JSON must exit 2, got ${r.status}: ${r.stdout}${r.stderr}`);
    assert.match(r.stderr, /invalid JSON/);
  } finally {
    rmSync(badJson, { recursive: true, force: true });
  }
  const good = fixtureClinic({ en: { a: "Hello {{name}}" }, ar: { a: "مرحبا {{name}}" }, es: { a: "Hola {{name}}" }, fr: { a: "Bonjour {{name}}" } });
  try {
    writeFileSync(path.join(good, "baseline.json"), JSON.stringify({ version: 1, entries: [{ ...entry(), key: "*" }] }));
    const r = cli(["--clinic-only", "--clinic-root", good, "--baseline", path.join(good, "baseline.json")]);
    assert.equal(r.status, 2, `invalid baseline must exit 2, got ${r.status}: ${r.stdout}${r.stderr}`);
    assert.match(r.stderr, /wildcards are not allowed/);
    const missing = cli(["--clinic-only", "--clinic-root", good, "--baseline", path.join(good, "nope.json")]);
    assert.equal(missing.status, 2);
    assert.match(missing.stderr, /cannot read baseline/);
  } finally {
    rmSync(good, { recursive: true, force: true });
  }
});

test("findingId keeps catalogue, locale, key and token distinct", () => {
  assert.notEqual(findingId("clinic-web", "ar", "k", "prompt"), findingId("clinic-web", "ar", "k", "Prompt"));
  assert.notEqual(findingId("clinic-web", "ar", "k", "prompt"), findingId("clinic-web", "fr", "k", "prompt"));
  assert.equal(compareCatalogueLocale({ a: "{{x}}" }, { a: "{{x}}" }).extra.length, 0);
});
