// W213: guard for the clinical left/right convention of the Physio body chart (standard section 4 item 4: clinical left/right is never mirrored).
// Convention read from body-chart.tsx and asserted here, FRONT view: the patient's RIGHT is drawn on the viewer's LEFT (x < 50), the patient's LEFT on the viewer's RIGHT (x > 50).
// BACK view (seen from behind): the patient's RIGHT is on the viewer's RIGHT (x > 50), the patient's LEFT on the viewer's LEFT (x < 50). CENTRE is x = 50.
// The convention is a property of the patient's anatomy, so it must not change with language, page direction (RTL) or theme.
import test from "node:test";
import assert from "node:assert/strict";
import * as React from "react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import i18next from "i18next";
import { I18nextProvider } from "react-i18next";
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { BodyMark as BodyMarkType } from "./body-chart";

(globalThis as { React?: typeof React }).React = React;

// The unit runner (tsx) does not read the `@/*` path alias of tsconfig.app.json, so map it to src/ for this test only (no change to the component or the runner).
const SRC = fileURLToPath(new URL("../../", import.meta.url));
registerHooks({
  resolve(specifier, context, next) {
    if (!specifier.startsWith("@/")) return next(specifier, context);
    const base = SRC + specifier.slice(2);
    const hit = [".tsx", ".ts", "/index.tsx", "/index.ts"].map((e) => base + e).find((f) => existsSync(f));
    return next(hit ? pathToFileURL(hit).href : specifier, context);
  },
});
const { BODY_REGIONS, BodyChart } = (await import("./body-chart")) as typeof import("./body-chart");
type BodyMark = BodyMarkType;

type Ctx = { lng: "en" | "ar"; dir: "ltr" | "rtl"; theme: "light" | "dark" };
const CONTEXTS: Ctx[] = [
  { lng: "en", dir: "ltr", theme: "light" },
  { lng: "en", dir: "ltr", theme: "dark" },
  { lng: "ar", dir: "rtl", theme: "light" },
  { lng: "ar", dir: "rtl", theme: "dark" },
  { lng: "en", dir: "rtl", theme: "light" },
  { lng: "ar", dir: "ltr", theme: "dark" },
];
const PAIRED = BODY_REGIONS.filter((r) => !["HEAD", "NECK", "UPPER_BACK", "LOWER_BACK", "CHEST", "ABDOMEN"].includes(r));

async function xOf(mark: BodyMark, ctx: Ctx): Promise<number> {
  const inst = i18next.createInstance();
  await inst.init({ lng: ctx.lng, resources: { en: { translation: {} }, ar: { translation: {} } }, interpolation: { escapeValue: false } });
  const html = renderToStaticMarkup(
    createElement("div", { dir: ctx.dir, className: ctx.theme }, createElement(I18nextProvider, { i18n: inst }, createElement(BodyChart, { value: [mark], readOnly: true }))),
  );
  const svgs = [...html.matchAll(/<svg[\s\S]*?<\/svg>/g)].map((m) => m[0]);
  assert.equal(svgs.length, 2, "front and back figures");
  const svg = svgs[mark.view === "FRONT" ? 0 : 1]!;
  const other = svgs[mark.view === "FRONT" ? 1 : 0]!;
  assert.doesNotMatch(other, /<text /, "a mark appears only in its own view");
  const xs = [...svg.matchAll(/<text x="([\d.]+)"/g)].map((m) => Number(m[1]));
  assert.equal(xs.length, 1, "exactly one mark drawn");
  return xs[0]!;
}

const mk = (region: string, side: BodyMark["side"], view: BodyMark["view"]): BodyMark => ({ region, side, view, kind: "PAIN", intensity: 5 });

test("clinical left/right is not mirrored: FRONT view puts the patient's RIGHT on the viewer's left and the patient's LEFT on the viewer's right, in every language, direction and theme", async () => {
  for (const ctx of CONTEXTS) for (const region of PAIRED) {
    assert.ok((await xOf(mk(region, "RIGHT", "FRONT"), ctx)) < 50, `FRONT RIGHT ${region} ${JSON.stringify(ctx)}`);
    assert.ok((await xOf(mk(region, "LEFT", "FRONT"), ctx)) > 50, `FRONT LEFT ${region} ${JSON.stringify(ctx)}`);
  }
});

test("clinical left/right is not mirrored: BACK view (seen from behind) puts the patient's RIGHT on the viewer's right and the patient's LEFT on the viewer's left, in every language, direction and theme", async () => {
  for (const ctx of CONTEXTS) for (const region of PAIRED) {
    assert.ok((await xOf(mk(region, "RIGHT", "BACK"), ctx)) > 50, `BACK RIGHT ${region} ${JSON.stringify(ctx)}`);
    assert.ok((await xOf(mk(region, "LEFT", "BACK"), ctx)) < 50, `BACK LEFT ${region} ${JSON.stringify(ctx)}`);
  }
});

test("left and right are exact mirror images of each other about the midline, and CENTRE marks sit on the midline, in every context", async () => {
  for (const ctx of CONTEXTS) for (const view of ["FRONT", "BACK"] as const) for (const region of BODY_REGIONS) {
    assert.equal(await xOf(mk(region, "CENTRE", view), ctx), 50, `${view} CENTRE ${region}`);
    if (!PAIRED.includes(region)) continue;
    assert.equal((await xOf(mk(region, "LEFT", view), ctx)) + (await xOf(mk(region, "RIGHT", view), ctx)), 100, `${view} ${region} symmetric`);
  }
});

test("the rendered x of a mark is identical across all language, direction and theme contexts", async () => {
  for (const view of ["FRONT", "BACK"] as const) for (const side of ["LEFT", "RIGHT"] as const) for (const region of PAIRED) {
    const xs = await Promise.all(CONTEXTS.map((c) => xOf(mk(region, side, view), c)));
    assert.deepEqual([...new Set(xs)].length, 1, `${view} ${side} ${region}`);
  }
});
