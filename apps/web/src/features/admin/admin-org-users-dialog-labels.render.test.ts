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
export function Dialog(props) { return createElement("div", { "data-test-dialog-open": props.open ? "true" : "false" }, props.open ? props.children : null); }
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
    if (typeof result.source !== "string") return result;
    let source = result.source;
    if (url.endsWith("/admin-org-users-panel.tsx")) {
      // Test-only mount state: render with the create-user dialog open so SSR exercises the real form JSX.
      source = source.replace(
        /const\s*\[\s*dialogMode\s*,\s*setDialogMode\s*\]\s*=\s*useState(?:<[^>]+>)?\s*\(\s*null\s*\)/,
        'const [dialogMode, setDialogMode] = useState("create")',
      );
    }
    if (source.includes("import.meta.env")) {
      source = source.replaceAll("import.meta.env", '{"VITE_BUILD_ID":"test-build"}');
    }
    return { ...result, source };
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

function renderWithCreateDialogOpen(lng: "en" | "ar"): string {
  void inst.changeLanguage(lng);
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  qc.setQueryData(["clinics", "active"], [BRANCH]);
  qc.setQueryData(["admin", "org-users", "active", 1, 20, "", ""], { items: [], total: 0, totalPages: 1, page: 1, pageSize: 20 });
  return renderToStaticMarkup(
    createElement(
      QueryClientProvider,
      { client: qc },
      createElement(
        I18nextProvider,
        { i18n: inst },
        createElement(MemoryRouter, { initialEntries: ["/admin"] }, createElement(AdminOrgUsersPanel)),
      ),
    ),
  );
}

const attrOf = (tag: string, name: string): string | null => {
  const m = new RegExp(`\\b${name}="([^"]*)"`).exec(tag);
  return m ? m[1]! : null;
};

function auditLabels(html: string): { unlabelled: string[]; danglingFor: string[]; labelCount: number; controlCount: number } {
  const labelForSet = new Set<string>();
  for (const m of html.matchAll(/<label\b[^>]*>[\s\S]*?<\/label>/g)) {
    const openTag = m[0].split(">")[0]! + ">";
    const f = attrOf(openTag, "for") ?? attrOf(openTag, "htmlFor");
    if (f) labelForSet.add(f);
  }
  const ids = new Set<string>();
  for (const m of html.matchAll(/\bid="([^"]+)"/g)) ids.add(m[1]!);
  const controls = html.match(/<(?:input|select)\b[^>]*>/g) ?? [];
  const unlabelled: string[] = [];
  for (const tag of controls) {
    if (attrOf(tag, "type") === "hidden") continue;
    const aria = attrOf(tag, "aria-label") || attrOf(tag, "aria-labelledby");
    const id = attrOf(tag, "id");
    if (aria) continue;
    if (id && labelForSet.has(id)) continue;
    unlabelled.push(tag);
  }
  const danglingFor = [...labelForSet].filter((f) => !ids.has(f));
  return { unlabelled, danglingFor, labelCount: labelForSet.size, controlCount: controls.length };
}

describe("W592-K3 S06 create-user dialog accessible names on form controls", () => {
  it("mount state hook actually opens create dialog (test sanity: role select and email input rendered)", async () => {
    await inst.changeLanguage("en");
    const html = renderWithCreateDialogOpen("en");
    assert.ok(html.includes('data-test-dialog-open="true"'), "user Dialog must render open=true");
    assert.ok(html.includes('type="email"'), "create-user email input must be rendered in markup");
  });

  it("every visible input and select in the rendered page and open create dialog has an accessible label or aria-label", async () => {
    for (const lng of ["en", "ar"] as const) {
      const html = renderWithCreateDialogOpen(lng);
      const r = auditLabels(html);
      assert.deepEqual(r.unlabelled, [], `${lng} unlabelled form controls (${r.unlabelled.length} of ${r.controlCount}): ${r.unlabelled.join(" ; ")}`);
    }
  });

  it("every explicit label for/htmlFor attribute points to an existing control id in markup", async () => {
    for (const lng of ["en", "ar"] as const) {
      const r = auditLabels(renderWithCreateDialogOpen(lng));
      assert.deepEqual(r.danglingFor, [], `${lng} dangling label for attributes: ${r.danglingFor.join(", ")}`);
      assert.ok(r.labelCount >= 4, `${lng}: expected at least 4 bound form labels, got ${r.labelCount}`);
    }
  });

  it("specific email, password, display name and role controls each carry a bound id and matching label", async () => {
    await inst.changeLanguage("en");
    const html = renderWithCreateDialogOpen("en");
    for (const expectedId of ["org-user-email", "org-user-password", "org-user-name", "org-user-role"]) {
      assert.ok(html.includes(`id="${expectedId}"`), `expected control id ${expectedId} in rendered dialog`);
      assert.ok(new RegExp(`<label\\b[^>]*\\bfor="${expectedId}"`).test(html), `expected label for="${expectedId}"`);
    }
  });
});
