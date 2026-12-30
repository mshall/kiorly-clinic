// Q-662 (Q-578 F2): a failed sign-in must be announced and the credential fields must say they are invalid.
// LoginError renders the message as role="alert" with a stable id; loginFieldA11y wires aria-invalid + aria-describedby.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import React, { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

(globalThis as { React?: typeof React }).React = React;

const { LoginError } = (await import("./login-error")) as typeof import("./login-error");
const { loginFieldA11y, LOGIN_ERROR_ID } = (await import("./login-error-a11y")) as typeof import("./login-error-a11y");

const MESSAGES = {
  en: "Invalid email or password.",
  ar: "البريد الإلكتروني أو كلمة المرور غير صحيحة.",
  fr: "E-mail ou mot de passe incorrect.",
  es: "Correo electrónico o contraseña incorrectos.",
} as const;

describe("Q-662 login error announcement (Q-578 F2)", () => {
  it("renders the error as an assertive alert with the stable id, localized in en/ar/fr/es and HTML-escaped", () => {
    for (const [locale, message] of Object.entries(MESSAGES)) {
      const markup = renderToStaticMarkup(createElement(LoginError, { error: message }));
      assert.match(markup, /role="alert"/, `${locale}: role=alert`);
      assert.match(markup, new RegExp(`id="${LOGIN_ERROR_ID}"`), `${locale}: stable id`);
      assert.ok(markup.includes(message), `${locale}: localized message text`);
      assert.match(markup, /text-destructive/, `${locale}: existing error tone kept`);
    }
    const escaped = renderToStaticMarkup(createElement(LoginError, { error: "<b>bad</b>" }));
    assert.ok(escaped.includes("&lt;b&gt;bad&lt;/b&gt;"), "error text is escaped");
  });

  it("renders nothing when there is no error", () => {
    assert.equal(renderToStaticMarkup(createElement(LoginError, { error: null })), "");
    assert.equal(renderToStaticMarkup(createElement(LoginError, { error: undefined })), "");
    assert.equal(renderToStaticMarkup(createElement(LoginError, { error: "" })), "");
  });

  it("loginFieldA11y marks fields invalid and points them at the alert only when there is an error", () => {
    assert.deepEqual(loginFieldA11y("Invalid email or password."), { "aria-invalid": true, "aria-describedby": LOGIN_ERROR_ID });
    assert.deepEqual(loginFieldA11y(null), {});
    assert.deepEqual(loginFieldA11y(undefined), {});
    assert.deepEqual(loginFieldA11y("x", "custom-error"), { "aria-invalid": true, "aria-describedby": "custom-error" });
    assert.equal(LOGIN_ERROR_ID, "login-error");
  });

  it("login-page.tsx uses LoginError and loginFieldA11y on the credential fields (static wiring guard)", () => {
    const page = readFileSync(fileURLToPath(new URL("./login-page.tsx", import.meta.url)), "utf8");
    assert.match(page, /from "\.\/login-error"/, "imports the extracted error component");
    assert.match(page, /from "\.\/login-error-a11y"/, "imports the field a11y helper");
    assert.equal((page.match(/<LoginError\b/g) ?? []).length, 2, "both the password and phone forms use LoginError");
    assert.ok((page.match(/\{\.\.\.loginFieldA11y\(error\)\}/g) ?? []).length >= 4, "email, password, phone and otp spread the field a11y props");
    assert.match(page, /aria-describedby=\{[^}]*mfa-hint[^}]*(?:login-error|LOGIN_ERROR_ID)[^}]*\}/, "MFA field keeps its hint and adds the error reference");
    assert.doesNotMatch(page, /<p className="text-sm text-destructive">\{error\}<\/p>/, "no unannounced bare error paragraph remains");
  });
});
