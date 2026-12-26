import assert from "node:assert/strict";
import { describe, it } from "node:test";
import React, { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import i18next from "i18next";
import { I18nextProvider, initReactI18next } from "react-i18next";
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import en from "../../locales/en.json";
import ar from "../../locales/ar.json";

(globalThis as { React?: typeof React }).React = React;
(globalThis as Record<string, unknown>).document = {
  documentElement: { dir: "ltr", lang: "en", dataset: {} },
  title: "",
  cookie: "",
  addEventListener() {},
  removeEventListener() {},
  createTextNode: (text: string) => ({ textContent: text }),
  createElement: () => ({ style: {}, setAttribute() {}, appendChild() {} }),
  head: { appendChild() {} },
  querySelector: () => null,
};
(globalThis as Record<string, unknown>).window = globalThis;
(globalThis as Record<string, unknown>).localStorage = { getItem: () => null, setItem() {}, removeItem() {} };

const SRC = fileURLToPath(new URL("../../", import.meta.url));
registerHooks({
  resolve(specifier, context, next) {
    if (!specifier.startsWith("@/")) return next(specifier, context);
    const base = SRC + specifier.slice(2);
    const hit = [".tsx", ".ts", "/index.tsx", "/index.ts", ".json"].map((ext) => base + ext).find((file) => existsSync(file));
    return next(hit ? pathToFileURL(hit).href : specifier, context);
  },
  load(url, context, next) {
    const result = next(url, context);
    if (typeof result.source === "string" && result.source.includes("import.meta.env")) {
      return { ...result, source: result.source.replaceAll("import.meta.env", '{"VITE_BUILD_ID":"test-build"}') };
    }
    return result;
  },
});

const { SignupPage } = (await import("./signup-page")) as typeof import("./signup-page");

const instances = new Map<string, ReturnType<typeof i18next.createInstance>>();
async function i18nFor(lng: "en" | "ar") {
  let inst = instances.get(lng);
  if (!inst) {
    inst = i18next.createInstance();
    await inst.use(initReactI18next).init({
      lng,
      fallbackLng: "en",
      resources: { en: { translation: en }, ar: { translation: ar } },
      interpolation: { escapeValue: false },
      initAsync: false,
    });
    instances.set(lng, inst);
  }
  await inst.changeLanguage(lng);
  return inst;
}

async function renderSignup(lng: "en" | "ar"): Promise<{ html: string; t: (key: string, opts?: Record<string, unknown>) => string }> {
  const inst = await i18nFor(lng);
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  const dir = lng === "ar" ? "rtl" : "ltr";
  const tree = createElement(
    "div",
    { dir },
    createElement(
      QueryClientProvider,
      { client: qc },
      createElement(
        I18nextProvider,
        { i18n: inst },
        createElement(MemoryRouter, { initialEntries: ["/signup"] }, createElement(SignupPage)),
      ),
    ),
  );
  const html = renderToStaticMarkup(tree);
  return { html, t: (key: string, opts?: Record<string, unknown>) => (opts ? String(inst.t(key, opts as never)) : String(inst.t(key))) };
}

const openingTag = (html: string, needle: string): string => {
  const tag = (html.match(/<input\b[^>]*>/g) ?? []).find((t) => t.includes(needle));
  assert.ok(tag, `input tag not found for ${needle}`);
  return tag;
};

describe("W592-K3 S03 SignupPage initial step: LTR phone reference and keyboard/ARIA structure", () => {
  it("phone input has explicit dir=ltr attribute under both en (ltr) and ar (rtl) containers", async () => {
    for (const lng of ["en", "ar"] as const) {
      const { html } = await renderSignup(lng);
      const expectedOpen = lng === "ar" ? '<div dir="rtl">' : '<div dir="ltr">';
      assert.ok(html.startsWith(expectedOpen), `outer container must open with ${expectedOpen}`);
      const phone = openingTag(html, 'id="phone"');
      assert.ok(/\bdir="ltr"/.test(phone), `${lng} phone input must carry dir="ltr" (got ${phone})`);
    }
  });

  it("step 0 progressbar exposes aria-valuemin 1, aria-valuemax 5 and aria-valuenow 1 with matching progress label", async () => {
    for (const lng of ["en", "ar"] as const) {
      const { html, t } = await renderSignup(lng);
      const pb = (html.match(/<[^>]*role="progressbar"[^>]*>/g) ?? []).find((tag) => tag.includes("aria-valuenow"));
      assert.ok(pb, "progressbar role element missing");
      assert.ok(pb.includes('aria-valuemin="1"'), `aria-valuemin: ${pb}`);
      assert.ok(pb.includes('aria-valuemax="5"'), `aria-valuemax: ${pb}`);
      assert.ok(pb.includes('aria-valuenow="1"'), `aria-valuenow: ${pb}`);
      assert.ok(html.includes(t("signup.progress", { progress: "1 / 5" })), "visible progress label must match 1 / 5");
    }
  });

  it("phone label htmlFor is bound to input id and back-to-login link targets /login", async () => {
    for (const lng of ["en", "ar"] as const) {
      const { html } = await renderSignup(lng);
      assert.ok(/<label\b[^>]*for="phone"/.test(html), "label for=phone missing");
      assert.ok(/href="\/login"/.test(html), "back-to-login link missing");
    }
  });

  it("send OTP button starts disabled with empty phone (exactly one disabled button on step 0)", async () => {
    for (const lng of ["en", "ar"] as const) {
      const { html, t } = await renderSignup(lng);
      const disabledButtons = (html.match(/<button\b[^>]*disabled=""[^>]*>[\s\S]*?<\/button>/g) ?? []);
      assert.equal(disabledButtons.length, 1, `expected 1 disabled button on empty step 0, got ${disabledButtons.length}`);
      assert.ok(disabledButtons[0]!.includes(t("signup.sendOtp")), "disabled button must be the send OTP button");
    }
  });

  it("market selector is not rendered before markets load (empty initial markets)", async () => {
    const { html } = await renderSignup("en");
    assert.ok(!html.includes('id="market"'), "market select must not render when markets array is empty");
  });

  it("translated copy renders without raw i18n key leakage", async () => {
    for (const lng of ["en", "ar"] as const) {
      const { html, t } = await renderSignup(lng);
      assert.ok(html.includes(t("signup.sendOtp")), "translated send OTP label missing");
      assert.ok(!html.includes("signup.sendOtp"), "raw key signup.sendOtp leaked into HTML");
      assert.ok(!html.includes("signup.title"), "raw key signup.title leaked into HTML");
    }
  });
});
