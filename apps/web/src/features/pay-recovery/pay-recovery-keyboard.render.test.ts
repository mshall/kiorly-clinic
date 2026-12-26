import assert from "node:assert/strict";
import { describe, it } from "node:test";
import i18next from "i18next";
import { createElement, type ReactElement } from "react";
import { I18nextProvider, initReactI18next } from "react-i18next";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { ProviderPayRecoveryPage, type ProviderPayRecoveryPageProps } from "./ProviderPayRecoveryPage";
import { SYNTHETIC_PROVIDER_SNAPSHOT } from "./pay-recovery-api-fixtures";
import en from "./pay-recovery-strings.en.json";
import ar from "./pay-recovery-strings.ar.json";

type Lang = "en" | "ar";
const instances = new Map<Lang, ReturnType<typeof i18next.createInstance>>();
function i18nFor(lng: Lang) {
  let inst = instances.get(lng);
  if (!inst) {
    inst = i18next.createInstance();
    void inst.use(initReactI18next).init({
      lng,
      fallbackLng: "en",
      resources: { en: { translation: { providerDesk: en } }, ar: { translation: { providerDesk: ar } } },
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
  wrap(lng, createElement(ProviderPayRecoveryPage, { snapshot: SYNTHETIC_PROVIDER_SNAPSHOT, ...props }));

const tagsWithTestId = (html: string, tag: string, id: string) =>
  [...html.matchAll(new RegExp(`<${tag}[^>]*data-testid="${id}"[^>]*>`, "g"))].map((m) => m[0]);
const attrIsLtr = (tag: string) => /\bdir="ltr"/.test(tag);

describe("W585-K4 render: RTL money/ref LTR, disabled+reason, flag-off, default and link", () => {
  for (const lng of ["en", "ar"] as const) {
    it(`${lng}: overview and holds render money spans and reference elements with dir=ltr under ${lng === "ar" ? "RTL" : "LTR"} container`, () => {
      for (const initialTab of ["overview", "holds"]) {
        const html = renderPage(lng, { initialTab });
        assert.ok(html.includes(`data-testid="provider-pay-page" dir="${lng === "ar" ? "rtl" : "ltr"}"`) || html.includes(`dir="${lng === "ar" ? "rtl" : "ltr"}" class="space-y-4 p-4" data-testid="provider-pay-page"`));
        const money = tagsWithTestId(html, "span", "provider-ltr-money");
        assert.ok(money.length >= 1, `${initialTab} expected money spans, got ${money.length}`);
        for (const tag of money) assert.ok(attrIsLtr(tag), `money span not dir=ltr: ${tag}`);
        const refs = tagsWithTestId(html, "code", "provider-ltr-ref");
        assert.ok(refs.length >= 1, `${initialTab} expected reference code elements with provider-ltr-ref`);
        for (const tag of refs) assert.ok(attrIsLtr(tag), `ref element not dir=ltr: ${tag}`);
      }
    });
  }

  it("support tab: unvalidated empty parameter disables dispute/appeal actions and shows translated reason text", () => {
    for (const lng of ["en", "ar"] as const) {
      const d = lng === "ar" ? ar : en;
      const html = renderPage(lng, { initialTab: "support" });
      const dBtn = tagsWithTestId(html, "button", "submit-dispute");
      const aBtn = tagsWithTestId(html, "button", "submit-appeal");
      assert.equal(dBtn.length, 1);
      assert.equal(aBtn.length, 1);
      assert.ok(dBtn[0]!.includes("disabled"), `dispute button must be disabled: ${dBtn[0]}`);
      assert.ok(aBtn[0]!.includes("disabled"), `appeal button must be disabled: ${aBtn[0]}`);
      assert.ok(html.includes(`data-testid="dispute-submit-reason"`), "dispute reason element missing");
      assert.ok(html.includes(`data-testid="appeal-submit-reason"`), "appeal reason element missing");
      assert.ok(html.includes(d.errorSubjectRef), "translated errorSubjectRef reason text must be visible");
      const dialogTags = tagsWithTestId(html, "dialog", "pay-confirm-dialog");
      assert.equal(dialogTags.length, 1, "confirmation dialog markup must exist closed");
      assert.ok(!dialogTags[0]!.includes(' open=""'), "dialog must start closed");
    }
  });

  it("flag OFF renders neutral switch-off state with /pay link, no alert, no forms, tables or dialog", () => {
    for (const lng of ["en", "ar"] as const) {
      const d = lng === "ar" ? ar : en;
      const html = renderPage(lng, { flagValue: false });
      assert.ok(html.includes('data-testid="provider-pay-flag-off"'));
      assert.ok(html.includes('href="/pay"'));
      assert.ok(html.includes(d.flagOffText));
      assert.ok(!html.includes('role="alert"'), "flag OFF is neutral state, never alert/error");
      assert.ok(!html.includes(d.actionFailed), "flag OFF never shows actionFailed error text");
      assert.ok(!html.includes("<table"));
      assert.ok(!html.includes("<input"));
      assert.ok(!html.includes("<dialog"));
    }
  });

  it("default NOT_INTEGRATED adapter shows no balance cards and links to /pay", () => {
    for (const lng of ["en", "ar"] as const) {
      const html = wrap(lng, createElement(ProviderPayRecoveryPage, {}));
      assert.ok(html.includes('data-integration="NOT_INTEGRATED"'));
      assert.ok(html.includes('data-testid="not-integrated-banner"'));
      assert.ok(html.includes('href="/pay"'));
      assert.ok(!html.includes('data-testid="balance-cards"'));
      assert.ok(!html.includes("1,200.00"));
    }
  });

  it("entry link View renders /pay/provider-recovery link only when navAllowed and flag ON", async () => {
    const mod = await import("./ProviderPayRecoveryEntryLink") as unknown as {
      ProviderPayRecoveryEntryLinkView: (p: { navAllowed: boolean; flagValue?: boolean | null; label: string }) => ReactElement | null;
    };
    const view = mod.ProviderPayRecoveryEntryLinkView;
    for (const fv of [undefined, true]) {
      const html = wrap("en", createElement(view, { navAllowed: true, flagValue: fv, label: en.title }));
      assert.ok(html.includes('href="/pay/provider-recovery"'), `link missing for flagValue=${String(fv)}`);
      assert.ok(html.includes('data-testid="pay-provider-recovery-entry"'));
      assert.ok(html.includes(`>${en.title}<`));
    }
    assert.equal(wrap("en", createElement(view, { navAllowed: false, flagValue: true, label: en.title })), "", "nav gate denied must render nothing");
    assert.equal(wrap("en", createElement(view, { navAllowed: true, flagValue: false, label: en.title })), "", "flag OFF must hide entry link");
  });
});
