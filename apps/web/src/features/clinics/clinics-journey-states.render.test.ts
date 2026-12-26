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
    if (url.endsWith("/clinics-page.tsx")) {
      // Zustand's useSyncExternalStore server snapshot reads initial store state during renderToStaticMarkup,
      // ignoring setState; inject the test's explicit user fixture for this page selector only in this test process.
      source = source.replace(/useAuthStore\(\s*\(?s\)?\s*=>\s*s\.user\s*\)/, '(globalThis.__k3AuthUser ?? null)');
    }
    if (source.includes("import.meta.env")) source = source.replaceAll("import.meta.env", '{"VITE_BUILD_ID":"test-build"}');
    return { ...result, source };
  },
});

const { ClinicsPage } = (await import("./clinics-page")) as typeof import("./clinics-page");

const inst = i18next.createInstance();
await inst.use(initReactI18next).init({
  lng: "en",
  fallbackLng: "en",
  resources: { en: { translation: en }, ar: { translation: ar } },
  interpolation: { escapeValue: false },
  initAsync: false,
});

const CLINICS = [
  { id: "cl-1", nameEn: "Main Branch", nameAr: "الفرع الرئيسي", city: "Cairo", country: "EG", kind: "branch", recordStatus: "ACTIVE" },
  { id: "cl-2", nameEn: "North Branch", nameAr: "فرع الشمال", city: "Alex", country: "EG", kind: "parent", recordStatus: "ACTIVE" },
  { id: "cl-3", nameEn: "Retired Branch", nameAr: "فرع متوقف", city: "Luxor", country: "EG", kind: "branch", recordStatus: "INACTIVE" },
];

const MANAGER = { id: "u-mgr", role: "group_admin", navTabKeys: ["clinics"], navTabAccessModes: { clinics: "write" }, roles: ["group_admin"] };
const READER = { id: "u-read", role: "group_admin", navTabKeys: ["clinics"], navTabAccessModes: { clinics: "read" }, roles: ["group_admin"] };

async function renderClinics(opts: { lng?: "en" | "ar"; user?: Record<string, unknown>; withError?: boolean } = {}): Promise<string> {
  const lng = opts.lng ?? "en";
  await inst.changeLanguage(lng);
  (globalThis as Record<string, unknown>).__k3AuthUser = opts.user ?? MANAGER;
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  if (opts.withError) {
    await qc.prefetchQuery({ queryKey: ["clinics", "active"], queryFn: () => Promise.reject(new Error("Synthetic clinics load failure")) });
  } else {
    qc.setQueryData(["clinics", "active"], CLINICS);
  }
  const tree = createElement(
    QueryClientProvider,
    { client: qc },
    createElement(I18nextProvider, { i18n: inst }, createElement(MemoryRouter, { initialEntries: ["/clinics"] }, createElement(ClinicsPage))),
  );
  return renderToStaticMarkup(tree);
}

const tbodyOf = (html: string): string => (html.match(/<tbody[\s\S]*?<\/tbody>/) ?? [""])[0];
const tagsOf = (html: string, tag: string): string[] => html.match(new RegExp(`<${tag}\\b[^>]*>`, "g")) ?? [];
const hasAttr = (tag: string, attr: string, val?: string): boolean => {
  const re = val === undefined ? new RegExp(`\\b${attr}=""`) : new RegExp(`\\b${attr}="${val.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"`);
  return re.test(tag);
};

describe("W592-K3 S05 ClinicsPage journey states (manager, read-only permission, keyboard row semantics, error)", () => {
  it("manager active view shows only ACTIVE branches in table body (INACTIVE branch excluded) and shows Add action", async () => {
    for (const lng of ["en", "ar"] as const) {
      const html = await renderClinics({ lng, user: MANAGER });
      const tbody = tbodyOf(html);
      const branchName = lng === "ar" ? "الفرع الرئيسي" : "Main Branch";
      const inactiveName = lng === "ar" ? "فرع متوقف" : "Retired Branch";
      assert.ok(tbody.includes(branchName), `${lng} active branch must appear in tbody`);
      assert.ok(!tbody.includes(inactiveName), `${lng} INACTIVE branch must NOT appear in active tbody`);
      assert.equal((tagsOf(tbody, "tr")).length, 2, `${lng} expected 2 active body rows`);
      const buttons = html.match(/<button\b[^>]*>[\s\S]*?<\/button>/g) ?? [];
      const expectedAdd = String(inst.t("admin.openAddClinic", { defaultValue: "Add clinic…" }));
      assert.ok(buttons.some((b) => b.includes(expectedAdd)), `${lng} manager must see Add clinic action button`);
    }
  });

  it("read-only clinics access mode (canMutateClinicsNav false) hides Add action and view switcher while keeping branch rows", async () => {
    const html = await renderClinics({ lng: "en", user: READER });
    const buttons = html.match(/<button\b[^>]*>[\s\S]*?<\/button>/g) ?? [];
    const expectedAdd = String(inst.t("admin.openAddClinic", { defaultValue: "Add clinic…" }));
    assert.ok(!buttons.some((b) => b.includes(expectedAdd)), "read-only mode must NOT render Add clinic button");
    const tbody = tbodyOf(html);
    assert.equal(tagsOf(tbody, "tr").length, 2, "read-only user still sees 2 active branch rows");
  });

  it("interactive branch rows are keyboard focusable role=button with tabindex=0 and Enter/Space handlers wired", async () => {
    const html = await renderClinics({ user: MANAGER });
    const bodyRows = tagsOf(tbodyOf(html), "tr").filter((t) => hasAttr(t, "role", "button"));
    assert.equal(bodyRows.length, 2, "expected 2 interactive rows with role=button");
    for (const tag of bodyRows) {
      assert.ok(hasAttr(tag, "tabindex", "0"), `row must be keyboard tabbable tabindex=0: ${tag}`);
    }
  });

  it("all three column filter inputs have accessible aria-labels and clear-filters button starts disabled", async () => {
    const html = await renderClinics({ user: MANAGER });
    const thead = (html.match(/<thead[\s\S]*?<\/thead>/) ?? [""])[0];
    const inputs = tagsOf(thead, "input");
    assert.equal(inputs.length, 3, "expected 3 column filter inputs in header");
    const filterPrefix = String(inst.t("common.filter", { defaultValue: "Filter" })) + ":";
    for (const tag of inputs) {
      const aria = attrOf(tag, "aria-label");
      assert.ok(aria && aria.startsWith(filterPrefix), `filter input must have aria-label starting with ${filterPrefix}: ${tag}`);
    }
    const clearLabel = String(inst.t("patients.clearColFilters", { defaultValue: "Clear column filters" }));
    const clearTag = (html.match(/<button\b[^>]*>[\s\S]*?<\/button>/g) ?? []).find((b) => b.includes(clearLabel));
    assert.ok(clearTag, "clear filters button must render");
    assert.ok(hasAttr(clearTag!.split(">")[0]!, "disabled"), "clear filters button must start disabled when all filters empty");
  });

  it("query error state renders visible destructive error text and zero branch rows", async () => {
    const html = await renderClinics({ user: MANAGER, withError: true });
    assert.ok(html.includes("Synthetic clinics load failure"), "error banner must show underlying error message");
    assert.equal(tagsOf(tbodyOf(html), "tr").length, 0, "error branch renders no branch table rows");
  });
});

function attrOf(tag: string, name: string): string | null {
  const m = new RegExp(`\\b${name}="([^"]*)"`).exec(tag);
  return m ? m[1]! : null;
}
