// Q-662 (Q-578 F1): the patient photo upload must be reachable from the keyboard and positioned logically in RTL.
// The visible control is a real <button> with an accessible name; the file input is visually hidden (sr-only), not
// display:none, so the button can drive it; the corner uses logical `-end-1` (not physical `-right-1`).
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import React, { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import i18next from "i18next";
import { I18nextProvider, initReactI18next } from "react-i18next";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import en from "../../locales/en.json";
import ar from "../../locales/ar.json";
import fr from "../../locales/fr.json";
import es from "../../locales/es.json";

(globalThis as { React?: typeof React }).React = React;

const { PatientAvatarUpload } = (await import("./patient-avatar-upload")) as typeof import("./patient-avatar-upload");

const LOCALES = { en, ar, fr, es } as const;
type Loc = keyof typeof LOCALES;

function renderAvatar(locale: Loc, props: { avatarDataUrl?: string | null } = {}): { markup: string; label: string } {
  const inst = i18next.createInstance();
  inst.use(initReactI18next).init({
    lng: locale,
    fallbackLng: "en",
    resources: { [locale]: { translation: LOCALES[locale] } },
    interpolation: { escapeValue: false },
    initAsync: false,
  });
  const label = String((LOCALES[locale] as { patients?: { uploadPhoto?: string } }).patients?.uploadPhoto ?? "Upload photo");
  const tree = createElement(
    I18nextProvider,
    { i18n: inst },
    createElement(PatientAvatarUpload, { name: "Ahmed Hassan", avatarDataUrl: props.avatarDataUrl ?? null, onAvatarChange: () => undefined }),
  );
  return { markup: renderToStaticMarkup(tree), label };
}

describe("Q-662 patient avatar upload (Q-578 F1)", () => {
  it("uses a focusable real button with the localized accessible name (en/ar/fr/es), not an icon-only label", () => {
    for (const locale of ["en", "ar", "fr", "es"] as const) {
      const { markup, label } = renderAvatar(locale);
      const button = /<button\b[^>]*>/.exec(markup)?.[0] ?? "";
      assert.ok(button, `${locale}: a <button> exists`);
      assert.match(button, /type="button"/, `${locale}: button is type=button`);
      assert.match(button, new RegExp(`aria-label="${label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"`), `${locale}: button carries the localized aria-label`);
      assert.match(button, /title="/, `${locale}: title kept`);
      assert.doesNotMatch(button, /tabindex="-1"/i, `${locale}: the button stays in the tab order`);
      assert.doesNotMatch(button, /\sdisabled(?:=""|\s|>)/, `${locale}: the button is not disabled`);
      assert.doesNotMatch(markup, /<label\b/, `${locale}: no label-based upload control`);
    }
  });

  it("keeps the file input out of the tab order but visually present (sr-only, not hidden) and wired to the button", () => {
    const { markup } = renderAvatar("en");
    const input = /<input\b[^>]*type="file"[^>]*>/.exec(markup)?.[0] ?? "";
    assert.ok(input, "a file input exists");
    assert.match(input, /class="[^"]*\bsr-only\b/, "file input is sr-only (not display:none)");
    const inputClasses = /class="([^"]*)"/.exec(input)?.[1]?.split(/\s+/) ?? [];
    assert.ok(inputClasses.includes("sr-only"), "file input carries the sr-only token");
    assert.ok(!inputClasses.includes("hidden"), "file input is not display:none (no bare hidden class token)");
    assert.match(input, /tabindex="-1"/i, "file input is not a separate tab stop");
    assert.match(input, /aria-hidden="true"/i, "file input is hidden from the accessibility tree (button is the control)");
    assert.match(input, /accept="image\/jpeg,image\/png,image\/webp"/, "accept list unchanged");
    const source = readFileSync(fileURLToPath(new URL("./patient-avatar-upload.tsx", import.meta.url)), "utf8");
    assert.match(source, /inputRef\.current\?\.click\(\)/, "the button opens the picker from code (inputRef.click)");
  });

  it("positions the upload corner with logical spacing (-end-1), never physical -right-1, in every locale", () => {
    for (const locale of ["en", "ar", "fr", "es"] as const) {
      const { markup } = renderAvatar(locale);
      assert.ok(markup.includes("-end-1"), `${locale}: logical -end-1 corner present`);
      assert.ok(!markup.includes("-right-1"), `${locale}: physical -right-1 corner absent`);
      assert.ok(!markup.includes("-left-1"), `${locale}: physical -left-1 corner absent`);
    }
  });

  it("keeps the avatar image/initial and its behaviour unchanged", () => {
    const empty = renderAvatar("en").markup;
    assert.match(empty, />A</, "initial letter rendered when no photo");
    assert.doesNotMatch(empty, /<img\b/, "no image without a photo");
    const withPhoto = renderAvatar("en", { avatarDataUrl: "data:image/png;base64,AAAA" }).markup;
    assert.match(withPhoto, /<img\b[^>]*src="data:image\/png;base64,AAAA"[^>]*alt="Ahmed Hassan"/, "photo keeps its src and alt");
  });

  it("patient-detail-page.tsx renders the extracted upload control (no inline label/hidden-input upload)", () => {
    const page = readFileSync(fileURLToPath(new URL("./patient-detail-page.tsx", import.meta.url)), "utf8");
    assert.match(page, /from "\.\/patient-avatar-upload"/, "imports PatientAvatarUpload");
    assert.match(page, /<PatientAvatarUpload\b/, "renders PatientAvatarUpload");
    assert.doesNotMatch(page, /absolute -bottom-1 -right-1/, "old physical corner label removed");
    assert.doesNotMatch(page, /<Camera className="h-4 w-4" \/>/, "old icon-only label markup removed");
  });
});
