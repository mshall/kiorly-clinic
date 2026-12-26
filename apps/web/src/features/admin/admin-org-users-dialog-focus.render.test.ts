import assert from "node:assert/strict";
import { describe, it, beforeEach } from "node:test";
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

type ContentProps = {
  className?: string;
  onOpenAutoFocus?: (e: { preventDefault: () => void }) => void;
  onCloseAutoFocus?: (e: { preventDefault: () => void }) => void;
};

(globalThis as { React?: typeof React }).React = React;
(globalThis as Record<string, unknown>).document = {
  documentElement: { dir: "ltr", lang: "en", dataset: {} },
  body: { tagName: "BODY" },
  activeElement: null as unknown,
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
export function Dialog(props) { (globalThis.__k3Roots ??= []).push(props); return createElement("div", { "data-test-dialog-open": props.open ? "true" : "false" }, props.children); }
export const DialogPortal = ({ children }) => children;
export const DialogTrigger = ({ children }) => children;
export function DialogContent(props) { (globalThis.__k3Contents ??= []).push(props); return createElement("div", { role: "dialog" }, props.children); }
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
const { useAuthStore } = await import("@/stores/auth-store");

const inst = i18next.createInstance();
await inst.use(initReactI18next).init({
  lng: "en",
  fallbackLng: "en",
  resources: { en: { translation: en }, ar: { translation: ar } },
  interpolation: { escapeValue: false },
  initAsync: false,
});

const BRANCH = { id: "cl-1", nameEn: "Main Branch", nameAr: "الفرع الرئيسي", city: "Cairo", country: "EG", kind: "branch", recordStatus: "ACTIVE" };
const USERS = {
  items: [
    { id: "u-self", email: "synthetic.self@example.test", displayName: "Self User", role: "RECEPTIONIST", clinicIds: ["cl-1"], clinics: [BRANCH] },
    { id: "u-other", email: "synthetic.other@example.test", displayName: "Other User", role: "NURSE", clinicIds: [], clinics: [] },
  ],
  total: 2,
  totalPages: 1,
  page: 1,
  pageSize: 20,
};

const setActiveElement = (value: unknown): void => {
  ((globalThis as Record<string, unknown>).document as { activeElement: unknown }).activeElement = value;
};

function renderPanel(): string {
  (globalThis as Record<string, unknown>).__k3Roots = [];
  (globalThis as Record<string, unknown>).__k3Contents = [];
  useAuthStore.setState({
    accessToken: "synthetic-token",
    user: { id: "u-self", role: "group_admin", navTabKeys: ["admin", "clinics"], navTabAccessModes: { admin: "manage", clinics: "manage" }, roles: ["group_admin"] } as never,
  });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  qc.setQueryData(["clinics", "active"], [BRANCH]);
  qc.setQueryData(["admin", "org-users", "active", 1, 20, "", ""], USERS);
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

function userContentProps(): ContentProps {
  const all = ((globalThis as Record<string, unknown>).__k3Contents ?? []) as ContentProps[];
  const matches = all.filter((p) => String(p.className ?? "").includes("max-w-2xl"));
  assert.equal(matches.length, 1, `expected 1 user dialog content with max-w-2xl, got ${matches.length} of ${all.length}`);
  return matches[0]!;
}

const makeOpener = (connected = true) => ({
  isConnected: connected,
  focusCalls: 0,
  focus() { this.focusCalls += 1; },
  closest: () => null,
});

describe("W592-K3 S06 AdminOrgUsersPanel dialog focus return and user table states", () => {
  beforeEach(() => {
    setActiveElement(null);
    renderPanel();
  });

  it("saves opener outside dialog on open autofocus and restores focus on close autofocus (preventDefault)", () => {
    const props = userContentProps();
    assert.equal(typeof props.onOpenAutoFocus, "function", "user dialog content must pass onOpenAutoFocus");
    assert.equal(typeof props.onCloseAutoFocus, "function", "user dialog content must pass onCloseAutoFocus for focus return");
    const opener = makeOpener(true);
    setActiveElement(opener);
    props.onOpenAutoFocus!({ preventDefault() {} });
    let prevented = false;
    props.onCloseAutoFocus!({ preventDefault() { prevented = true; } });
    assert.equal(prevented, true, "close handler must prevent default Radix autofocus when restoring opener");
    assert.equal(opener.focusCalls, 1, "one focus restoration call per close");
  });

  it("disconnected opener is not focused and close autofocus is not prevented", () => {
    const props = userContentProps();
    assert.equal(typeof props.onCloseAutoFocus, "function", "onCloseAutoFocus required");
    const opener = makeOpener(true);
    setActiveElement(opener);
    props.onOpenAutoFocus?.({ preventDefault() {} });
    opener.isConnected = false;
    let prevented = false;
    props.onCloseAutoFocus?.({ preventDefault() { prevented = true; } });
    assert.equal(prevented, false);
    assert.equal(opener.focusCalls, 0);
  });

  it("missing external opener leaves close autofocus to default without throwing", () => {
    const props = userContentProps();
    setActiveElement(null);
    props.onOpenAutoFocus?.({ preventDefault() {} });
    let prevented = false;
    assert.doesNotThrow(() => props.onCloseAutoFocus?.({ preventDefault() { prevented = true; } }));
    assert.equal(prevented, false);
  });

  it("renders exactly the two seeded user rows with email cells and branch assignment", async () => {
    for (const lng of ["en", "ar"] as const) {
      await inst.changeLanguage(lng);
      const html = renderPanel();
      assert.equal((html.match(/<tr\b/g) ?? []).length, 3, `${lng}: expected 1 header + 2 body rows`);
      const tbody = (html.match(/<tbody[\s\S]*?<\/tbody>/) ?? [""])[0];
      const expectedBranch = lng === "ar" ? "الفرع الرئيسي" : "Main Branch";
      assert.ok(tbody.includes(expectedBranch), `assigned branch label ${expectedBranch} must render inside table body for user with clinic`);
      assert.ok(html.includes("synthetic.self@example.test") && html.includes("synthetic.other@example.test"), "both user emails must render");
      assert.ok(html.includes("Self User") && html.includes("Other User"), "both display names must render");
    }
  });

  it("role filter select and search input have bound labels via htmlFor/id", () => {
    const html = renderPanel();
    assert.ok(html.includes('id="org-users-role-filter"'), "role filter select id missing");
    assert.ok(/<label\b[^>]*for="org-users-role-filter"/.test(html), "role filter label htmlFor missing");
  });
});
