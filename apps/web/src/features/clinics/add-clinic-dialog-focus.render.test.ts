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
  children?: React.ReactNode;
  onOpenAutoFocus?: (e: { preventDefault: () => void }) => void;
  onCloseAutoFocus?: (e: { preventDefault: () => void }) => void;
};
type RootProps = {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  children?: React.ReactNode;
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
export function Dialog(props) { (globalThis.__k3Roots ??= []).push(props); return createElement("div", { "data-test-dialog-open": props.open ? "true" : "false", "data-test-root-idx": (globalThis.__k3Roots.length - 1) }, props.children); }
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

const { AddClinicDialog } = (await import("./add-clinic-dialog")) as typeof import("./add-clinic-dialog");

const inst = i18next.createInstance();
await inst.use(initReactI18next).init({
  lng: "en",
  fallbackLng: "en",
  resources: { en: { translation: en }, ar: { translation: ar } },
  interpolation: { escapeValue: false },
  initAsync: false,
});

const CLINICS = [{ id: "cl-1", nameEn: "Main Branch", nameAr: "الفرع الرئيسي", city: "Cairo", country: "EG", kind: "branch", recordStatus: "ACTIVE" }];

function renderAddDialog(open: boolean, onOpenChange: (o: boolean) => void = () => {}): string {
  (globalThis as Record<string, unknown>).__k3Roots = [];
  (globalThis as Record<string, unknown>).__k3Contents = [];
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  qc.setQueryData(["clinics", "active"], CLINICS);
  const tree = createElement(
    QueryClientProvider,
    { client: qc },
    createElement(
      I18nextProvider,
      { i18n: inst },
      createElement(
        MemoryRouter,
        null,
        createElement(AddClinicDialog, { open, onOpenChange }),
      ),
    ),
  );
  return renderToStaticMarkup(tree);
}

function userContentProps(): ContentProps {
  const all = (globalThis as Record<string, unknown>).__k3Contents as ContentProps[];
  const matches = all.filter((p) => String(p.className ?? "").includes("sm:max-w-xl"));
  assert.equal(matches.length, 1, `expected 1 user dialog content, got ${matches.length} of ${all.length}`);
  return matches[0]!;
}

function userRootProps(): RootProps {
  const roots = (globalThis as Record<string, unknown>).__k3Roots as RootProps[];
  assert.ok(roots.length >= 1, "no Dialog roots rendered");
  return roots[0]!;
}

type FakeOpener = { isConnected: boolean; focusCalls: number; focus: () => void; closest: () => null };
const setActiveElement = (value: unknown): void => {
  ((globalThis as Record<string, unknown>).document as { activeElement: unknown }).activeElement = value;
};

const makeOpener = (connected = true): FakeOpener => ({
  isConnected: connected,
  focusCalls: 0,
  focus() { this.focusCalls += 1; },
  closest: () => null,
});

describe("W592-K3 S05 AddClinicDialog: focus return, open state and form structure", () => {
  beforeEach(async () => {
    await inst.changeLanguage("en");
    setActiveElement(null);
    renderAddDialog(true);
  });

  it("open autoFocus records opener outside dialog and close autoFocus prevents default and returns focus to it", () => {
    const props = userContentProps();
    assert.equal(typeof props.onOpenAutoFocus, "function", "DialogContent must pass onOpenAutoFocus");
    assert.equal(typeof props.onCloseAutoFocus, "function", "DialogContent must pass onCloseAutoFocus for opener focus return");
    const opener = makeOpener(true);
    setActiveElement(opener);
    props.onOpenAutoFocus!({ preventDefault() {} });
    const closeEv = { prevented: false, preventDefault() { this.prevented = true; } };
    props.onCloseAutoFocus!({ preventDefault: () => { closeEv.prevented = true; } });
    assert.equal(closeEv.prevented, true, "guard should own close autofocus when a valid opener was saved");
    assert.equal(opener.focusCalls, 1, "opener button must receive focus exactly once on close");
  });

  it("disconnected opener is not focused and default close autofocus is not prevented", () => {
    const props = userContentProps();
    assert.equal(typeof props.onCloseAutoFocus, "function", "onCloseAutoFocus must exist");
    const opener = makeOpener(true);
    setActiveElement(opener);
    props.onOpenAutoFocus?.({ preventDefault() {} });
    opener.isConnected = false;
    let prevented = false;
    props.onCloseAutoFocus?.({ preventDefault() { prevented = true; } });
    assert.equal(prevented, false, "disconnected opener must not suppress Radix default focus handling");
    assert.equal(opener.focusCalls, 0, "focus must not be called on a disconnected element");
  });

  it("no opener outside dialog leaves close autofocus untouched without throwing", () => {
    const props = userContentProps();
    setActiveElement(null);
    props.onOpenAutoFocus?.({ preventDefault() {} });
    let prevented = false;
    assert.doesNotThrow(() => props.onCloseAutoFocus?.({ preventDefault() { prevented = true; } }));
    assert.equal(prevented, false, "without a saved opener default behaviour must be preserved");
  });

  it("user Dialog open prop is forwarded faithfully for false and true", () => {
    renderAddDialog(false);
    assert.equal(userRootProps().open, false, "user Dialog must receive open=false");
    renderAddDialog(true);
    assert.equal(userRootProps().open, true, "user Dialog must receive open=true");
  });

  it("Dialog onOpenChange callback propagates open=false to parent callback", () => {
    const calls: boolean[] = [];
    renderAddDialog(true, (o) => { calls.push(o); });
    const root = userRootProps();
    assert.equal(typeof root.onOpenChange, "function");
    root.onOpenChange!(false);
    assert.deepEqual(calls, [false], "closing dialog must call parent onOpenChange(false)");
  });

  it("cancel button and form field labels render with translated strings and bound label for attributes", () => {
    const html = renderAddDialog(true);
    assert.ok(html.includes(String(inst.t("common.cancel"))), "cancel label missing");
    assert.ok(html.includes(String(inst.t("admin.addClinicDialogTitle", { defaultValue: "Add clinic" }))), "dialog title missing");
    assert.ok(/id="add-clinic-/.test(html), "expected add-clinic-prefixed form inputs");
    assert.ok(/<label\b[^>]*for="add-clinic-/.test(html), "expected labels bound via for= to add-clinic inputs");
  });
});
