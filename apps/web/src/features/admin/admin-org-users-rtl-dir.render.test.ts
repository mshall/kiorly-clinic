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
const reactUrl = import.meta.resolve("react");
const stubCode = `
import { createElement } from ${JSON.stringify(reactUrl)};
export function Dialog(props) { return createElement("div", { "data-test-dialog-open": props.open ? "true" : "false" }, props.children); }
export const DialogPortal = ({ children }) => children;
export const DialogTrigger = ({ children }) => children;
export function DialogContent(props) { return createElement("div", { role: "dialog" }, props.children); }
export const DialogHeader = ({ children }) => createElement("div", null, children);
export const DialogTitle = ({ children }) => createElement("h2", null, children);
export const DialogDescription = ({ children }) => createElement("p", null, children);
export const DialogFooter = ({ children }) => createElement("div", null, children);
export const DialogClose = ({ children }) => children;
`;
const STUB = "data:text/javascript," + encodeURIComponent(stubCode);

registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "@/components/ui/dialog") return next(STUB, context);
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

const { AdminOrgUsersPanel } = (await import("./admin-org-users-panel")) as typeof import("./admin-org-users-panel");

const inst = i18next.createInstance();
await inst.use(initReactI18next).init({
  lng: "en",
  fallbackLng: "en",
  resources: { en: { translation: en }, ar: { translation: ar } },
  interpolation: { escapeValue: false },
  initAsync: false,
});

const BRANCH = { id: "cl-1", nameEn: "Main Branch", nameAr: "الفرع الرئيسي", city: "Cairo", country: "EG", kind: "branch", recordStatus: "ACTIVE" };
const EMAILS = ["synthetic.one@example.test", "synthetic.two@example.test"];
const USERS = {
  items: [
    { id: "u-1", email: EMAILS[0], displayName: "First User", role: "RECEPTIONIST", clinicIds: ["cl-1"], clinics: [BRANCH] },
    { id: "u-2", email: EMAILS[1], displayName: "Second User", role: "NURSE", clinicIds: [], clinics: [] },
  ],
  total: 2,
  totalPages: 1,
  page: 1,
  pageSize: 20,
};

function renderUsers(lng: "en" | "ar"): string {
  const tree = createElement(
    "div",
    { dir: lng === "ar" ? "rtl" : "ltr" },
    createElement(
      QueryClientProvider,
      {
        client: (() => {
          const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
          qc.setQueryData(["clinics", "active"], [BRANCH]);
          qc.setQueryData(["admin", "org-users", "active", 1, 20, "", ""], USERS);
          return qc;
        })(),
      },
      createElement(
        I18nextProvider,
        { i18n: inst },
        createElement(MemoryRouter, { initialEntries: ["/admin"] }, createElement(AdminOrgUsersPanel)),
      ),
    ),
  );
  return renderToStaticMarkup(tree);
}

const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const section = (html: string, tag: "thead" | "tbody"): string => (html.match(new RegExp(`<${tag}[\\s\\S]*?</${tag}>`)) ?? [""])[0];

describe("W592-K3 S06 user email reference direction (dir=ltr inside RTL table)", () => {
  it("every email cell renders its email wrapped in a span with explicit dir=ltr under both en and ar (rtl) page directions", async () => {
    for (const lng of ["en", "ar"] as const) {
      await inst.changeLanguage(lng);
      const html = renderUsers(lng);
      assert.ok(html.startsWith(lng === "ar" ? '<div dir="rtl">' : '<div dir="ltr">'), "outer container direction matches language");
      const tbody = section(html, "tbody");
      assert.ok(tbody.length > 0, "table body must be rendered");
      for (const email of EMAILS) {
        const re = new RegExp('<span\\b[^>]*\\bdir="ltr"[^>]*>' + escapeRe(email) + "</span>");
        assert.ok(re.test(tbody), `${lng}: email ${email} must be inside a <span dir="ltr">...</span> inside tbody`);
      }
    }
  });

  it("tbody contains exactly two body rows and branch label renders inside tbody", async () => {
    for (const lng of ["en", "ar"] as const) {
      await inst.changeLanguage(lng);
      const tbody = section(renderUsers(lng), "tbody");
      assert.equal((tbody.match(/<tr\b/g) ?? []).length, 2, `${lng}: exactly 2 body rows`);
      assert.ok(tbody.includes(lng === "ar" ? "الفرع الرئيسي" : "Main Branch"), `${lng}: branch label in tbody`);
    }
  });

  it("email column header renders translated email label inside a th", async () => {
    for (const lng of ["en", "ar"] as const) {
      await inst.changeLanguage(lng);
      const thead = section(renderUsers(lng), "thead");
      const headerEmail = String(inst.t("auth.email"));
      assert.ok(thead.includes(">" + headerEmail + "</th>"), `${lng}: email th header must contain ${headerEmail}`);
    }
  });
});
