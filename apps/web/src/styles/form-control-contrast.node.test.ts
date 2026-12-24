// WCAG 2.2 SC 1.4.11 (non-text contrast, 3:1): the border of a form control against the surface it sits on.
// Reads the real token sources (brand/cards/paper.css) and the real cascade rule (styles/paper.css); no browser needed.
// The browser-level twin lives in e2e/signin-default.spec.ts ("form controls and targets").
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const read = (rel: string) => readFileSync(resolve(here, rel), "utf8");

type Rgb = [number, number, number];

function hslToRgb(h: number, s: number, l: number): Rgb {
  const sat = s / 100, lig = l / 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = sat * Math.min(lig, 1 - lig);
  const f = (n: number) => lig - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [255 * f(0), 255 * f(8), 255 * f(4)];
}
const luminance = ([r, g, b]: Rgb) => {
  const c = [r, g, b].map((v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
export const contrast = (a: Rgb, b: Rgb) => { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const over = (fg: Rgb, alpha: number, bg: Rgb): Rgb => [0, 1, 2].map((i) => fg[i] * alpha + bg[i] * (1 - alpha)) as Rgb;

/** Value of `--name: H S% L%;` inside the first block whose selector line starts with `selector`. */
function token(css: string, selector: string, name: string): Rgb {
  const start = css.indexOf(selector);
  assert.ok(start >= 0, `selector ${selector} not found`);
  const body = css.slice(css.indexOf("{", start) + 1, css.indexOf("\n}", start));
  const m = new RegExp(`${name}:\\s*([\\d.]+)\\s+([\\d.]+)%\\s+([\\d.]+)%`).exec(body);
  assert.ok(m, `${name} not found in ${selector}`);
  return hslToRgb(Number(m[1]), Number(m[2]), Number(m[3]));
}

const tokens = read("../brand/cards/paper.css");
const THEMES = [
  { name: "light", selector: ":root {" },
  { name: "dark", selector: ':root[data-theme="dark"]' },
] as const;

for (const t of THEMES) {
  test(`design-system border-input token is at least 3:1 against card and page background (${t.name})`, () => {
    const input = token(tokens, t.selector, "--input");
    for (const surface of ["--card", "--background"]) {
      const ratio = contrast(input, token(tokens, t.selector, surface));
      assert.ok(ratio >= 3, `--input vs ${surface} (${t.name}) is ${ratio.toFixed(2)}:1, needs 3:1`);
    }
  });
}

test("negative control: the soft panel border (--border at 60%) is below 3:1, which is why controls must not receive it", () => {
  const border = token(tokens, ":root {", "--border");
  const card = token(tokens, ":root {", "--card");
  assert.ok(contrast(over(border, 0.6, card), card) < 3);
});

test("paper.css never re-colours the border of Input, Textarea or select", () => {
  const css = read("./paper.css").replace(/\/\*[\s\S]*?\*\//g, "");
  const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ selector: m[1].trim(), body: m[2] }));
  const recolouring = rules.filter((r) => /border(-\w+)*-color\s*:/.test(r.body) && /\.bg-card\b/.test(r.selector));
  assert.ok(recolouring.length > 0, "expected the panel border rule to exist (cards keep their soft border)");
  for (const r of recolouring) {
    // every selector part that ends in the panel classes must exclude form controls
    for (const part of r.selector.split(/,\s*(?![^()]*\))/)) {
      if (!/\.bg-card\b/.test(part)) continue;
      assert.match(part, /:not\([^)]*\binput\b[^)]*\btextarea\b[^)]*\bselect\b[^)]*\)/, `border-color rule must exclude form controls: ${part.trim()}`);
    }
  }
});
