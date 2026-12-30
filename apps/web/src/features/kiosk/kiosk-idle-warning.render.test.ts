// Q-664 (Q-578 F3): kiosk idle warning — announced once as an alert, an explicit "more time" button extends the
// session, and the visible countdown is aria-hidden so screen readers are not told every second.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import React, { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import i18next from "i18next";
import { I18nextProvider, initReactI18next } from "react-i18next";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { ksEn, ksAr } from "./kiosk-strings";
import fr from "./kiosk-strings.fr.json";
import es from "./kiosk-strings.es.json";

(globalThis as { React?: typeof React }).React = React;

const { KioskIdleWarning } = (await import("./kiosk-idle-warning")) as typeof import("./kiosk-idle-warning");

const LOCALES = { en: ksEn, ar: ksAr, fr, es } as const;
type Loc = keyof typeof LOCALES;

function renderWarning(locale: Loc, seconds: number, onExtend: () => void = () => undefined): string {
  const inst = i18next.createInstance();
  inst.use(initReactI18next).init({
    lng: locale,
    fallbackLng: "en",
    resources: { [locale]: { translation: { ks: LOCALES[locale] } } },
    interpolation: { escapeValue: false },
    initAsync: false,
  });
  return renderToStaticMarkup(createElement(I18nextProvider, { i18n: inst }, createElement(KioskIdleWarning, { seconds, onExtend })));
}

const stripHidden = (markup: string) => markup.replace(/<span[^>]*aria-hidden="true"[^>]*>[\s\S]*?<\/span>/g, "");

describe("Q-664 kiosk idle warning (Q-578 F3)", () => {
  it("is a static role=alert in en/ar/fr/es with the localized 'more time' button", () => {
    for (const locale of ["en", "ar", "fr", "es"] as const) {
      const markup = renderWarning(locale, 7);
      assert.match(markup, /role="alert"/, `${locale}: role=alert (announced once at the threshold)`);
      assert.doesNotMatch(markup, /role="status"/, `${locale}: no polite live region`);
      assert.doesNotMatch(markup, /aria-live="polite"/, `${locale}: no per-second polite announcements`);
      const button = /<button\b[^>]*>[\s\S]*?<\/button>/.exec(markup)?.[0] ?? "";
      assert.ok(button, `${locale}: a button exists`);
      assert.match(button, /type="button"/, `${locale}: type=button`);
      const more = String((LOCALES[locale] as { moreTime?: string }).moreTime ?? "");
      assert.ok(more.length > 0, `${locale}: ks.moreTime string is defined`);
      assert.ok(button.includes(more), `${locale}: button shows the localized 'more time' label`);
      assert.match(button, /data-testid="kiosk-more-time"/, `${locale}: stable test id`);
      assert.match(button, /min-h-/, `${locale}: large target`);
    }
  });

  it("keeps the per-second countdown out of the accessible text (only the aria-hidden span changes)", () => {
    const at10 = renderWarning("en", 10);
    const at3 = renderWarning("en", 3);
    assert.notEqual(at10, at3, "the visible countdown changes");
    assert.equal(stripHidden(at10), stripHidden(at3), "accessible announcement is static across seconds");
    assert.match(at10, /aria-hidden="true"[^>]*>[\s\S]*?10[\s\S]*?<\/span>/, "countdown is visible but hidden from assistive tech");
    assert.match(at10, /This screen will clear in 10 seconds/, "alert text states the warning window once");
  });

  it("kiosk-page wires the extracted warning, extends on explicit request and counts focus as activity", () => {
    const page = readFileSync(fileURLToPath(new URL("./kiosk-page.tsx", import.meta.url)), "utf8");
    assert.match(page, /from "\.\/kiosk-idle-warning"/, "imports KioskIdleWarning");
    assert.match(page, /<KioskIdleWarning\b/, "renders KioskIdleWarning");
    assert.match(page, /"focusin"/, "focus counts as activity");
    assert.match(page, /lastActivity\.current = Date\.now\(\)/, "extension resets the idle clock");
    assert.doesNotMatch(page, /role="status" aria-live="polite" data-testid="kiosk-idle-warning"/, "old per-second live region removed");
  });
});
