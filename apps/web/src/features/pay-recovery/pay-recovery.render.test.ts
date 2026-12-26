import assert from "node:assert/strict";
import { describe, it } from "node:test";
import i18next from "i18next";
import { createElement, type ReactElement } from "react";
import { I18nextProvider, initReactI18next } from "react-i18next";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { ProviderPayRecoveryPage, type ProviderPayRecoveryPageProps } from "./ProviderPayRecoveryPage";
import { SYNTHETIC_PROVIDER_SNAPSHOT, createFixturePayRecoveryApi } from "./pay-recovery-api-fixtures";
import en from "./pay-recovery-strings.en.json";
import ar from "./pay-recovery-strings.ar.json";
import fr from "./pay-recovery-strings.fr.json";
import es from "./pay-recovery-strings.es.json";

type Lang = "en" | "ar" | "fr" | "es";
const dicts: Record<Lang, Record<string, string>> = { en, ar, fr, es };
const instances = new Map<Lang, ReturnType<typeof i18next.createInstance>>();

function i18nFor(lng: Lang) {
  let inst = instances.get(lng);
  if (!inst) {
    inst = i18next.createInstance();
    void inst.use(initReactI18next).init({
      lng,
      fallbackLng: "en",
      resources: { en: { translation: { providerDesk: en } }, ar: { translation: { providerDesk: ar } }, fr: { translation: { providerDesk: fr } }, es: { translation: { providerDesk: es } } },
      interpolation: { escapeValue: false },
      initAsync: false,
    });
    instances.set(lng, inst);
  }
  return inst;
}

const wrap = (lng: Lang, el: ReactElement) =>
  renderToStaticMarkup(createElement(I18nextProvider, { i18n: i18nFor(lng) }, createElement(MemoryRouter, null, el)));
const renderPage = (lng: Lang, props: ProviderPayRecoveryPageProps = {}) =>
  wrap(lng, createElement(ProviderPayRecoveryPage, { snapshot: SYNTHETIC_PROVIDER_SNAPSHOT, api: createFixturePayRecoveryApi(), ...props }));

describe("PAY-UI-U12 provider page static render (4 locales, RTL/LTR, honest states)", () => {
  for (const lng of ["en", "ar", "fr", "es"] as const) {
    it(`${lng}: renders locale title, direction, LTR money and no raw i18n keys`, () => {
      const html = renderPage(lng);
      assert.ok(html.includes(`dir="${lng === "ar" ? "rtl" : "ltr"}"`));
      assert.ok(html.includes(`>${dicts[lng].title}<`));
      assert.ok(html.includes(dicts[lng].tabOverview));
      assert.ok(html.includes('data-integration="FIXTURE_PREVIEW"'));
      assert.ok(html.includes(dicts[lng].previewBadge));
      assert.ok(!html.includes("providerDesk."), `${lng} markup leaked untranslated key path`);
      const moneySpans = [...html.matchAll(/<span dir="ltr" data-testid="provider-ltr-money">([^<]+)<\/span>/g)];
      assert.ok(moneySpans.length >= 14, `expected money spans, got ${moneySpans.length}`);
      assert.ok(html.includes("EGP 1,200.00"));
    });
  }

  it("French renders French labels at runtime (0 T3 held keys in providerDesk)", () => {
    const html = renderPage("fr");
    assert.ok(html.includes(">Soldes<"));
    assert.ok(html.includes(fr.bucketAvail));
    assert.ok(html.includes(fr.tabRecoveries));
  });

  it("default route mount shows honest NOT_INTEGRATED banner, /pay link and NO fake balance cards", () => {
    const html = wrap("en", createElement(ProviderPayRecoveryPage, {}));
    assert.ok(html.includes('data-integration="NOT_INTEGRATED"'));
    assert.ok(html.includes('data-testid="not-integrated-banner"'));
    assert.ok(html.includes('href="/pay"'));
    assert.ok(!html.includes('data-testid="balance-cards"'), "empty unintegrated snapshot must not render balance cards");
    assert.ok(!html.includes("1,200.00"), "synthetic balance amounts must never leak onto default route");
  });

  it("flag OFF renders switch-off notice and existing-payout link with zero tables or forms", () => {
    const html = renderPage("en", { flagValue: false });
    assert.ok(html.includes('data-testid="provider-pay-flag-off"'));
    assert.ok(html.includes('href="/pay"'));
    assert.ok(!html.includes("<table"), "flag OFF must not render new balance/schedule tables");
    assert.ok(!html.includes("<select"), "flag OFF must not render dispute/appeal forms");
    assert.ok(!html.includes("<input"), "flag OFF must not render text inputs");
  });

  it("holds tab hides class/reason of non-validated hold while showing validated hold disclosure", () => {
    const html = renderPage("en", { snapshot: SYNTHETIC_PROVIDER_SNAPSHOT, initialTab: "holds" });
    assert.ok(html.includes("Open question review"), "validated hold class label shown");
    assert.ok(!html.includes("Timing review"), "non-validated hold class must NOT be disclosed");
    assert.ok(html.includes("Template validated"));
    assert.ok(html.includes("Neutral status shown"));
  });

  it("statements tab offers translated download actions and support tab renders closed reason options without raw codes as labels", () => {
    const st = renderPage("en", { initialTab: "statements" });
    assert.ok(st.includes("Download statement"));
    const sup = renderPage("fr", { initialTab: "support" });
    assert.ok(sup.includes("Contestation financière"));
    assert.ok(sup.includes("Demande de recours"));
    assert.ok(sup.includes("Fil de messages de support"));
    assert.ok(sup.includes("Signaler une écriture répétée"));
    assert.ok(!sup.includes(">DUPLICATE_DEDUCTION<"), "reason code must never be rendered as option text");
  });
});
