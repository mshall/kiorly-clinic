/* G01 guard (G01 experience: do not expand decorative rendering). Shrink-only ratchet, baseline = the code on main when this file was added (26 Dec 2026).
   The Health Twin viewer is the only 3D/WebGL surface in the staff web, it is reached only through features/health-twin, and it keeps a text list view.
   A new 3D, animation-runtime or shader dependency, or a new WebGL-using file, fails this test; remove entries when code is deleted, never add one
   without a measured-utility decision (the twin continues only on measured utility). */
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";

const webRoot = fileURLToPath(new URL("../../", import.meta.url));
const srcRoot = fileURLToPath(new URL("../", import.meta.url));
const DECORATIVE_DEPS = /^(three|@react-three\/.+|@types\/three|lottie-.+|@lottiefiles\/.+|gsap|framer-motion|motion|@splinetool\/.+|rive-.+|@rive-app\/.+|pixi\.js|@pixi\/.+|babylonjs|@babylonjs\/.+|ogl|regl|p5|particles\.js|tsparticles|@tsparticles\/.+)$/;
/** Baseline: the engine peer dependency of the Health Twin viewer, and its types. */
const DEPS_BASELINE = ["@types/three", "three"];
/** Baseline files that ask for a WebGL context: the twin viewer only (2D canvas uses such as QR codes and image crop are functional, not decorative). */
const WEBGL_BASELINE = ["features/health-twin/health-twin-page.tsx"];

const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true, recursive: true })
    .filter((e) => e.isFile() && /\.(tsx?|jsx?)$/.test(e.name) && !/\.test\.tsx?$/.test(e.name))
    .map((e) => `${e.parentPath}${sep}${e.name}`);
const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");

describe("decorative rendering does not grow (G01 experience)", () => {
  it("no new 3D, animation-runtime or shader dependency in apps/web", () => {
    const pkg = JSON.parse(readFileSync(`${webRoot}package.json`, "utf8")) as { dependencies?: Record<string, string>; devDependencies?: Record<string, string> };
    const found = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies }).filter((d) => DECORATIVE_DEPS.test(d)).sort();
    assert.deepEqual(found, DEPS_BASELINE);
  });

  it("only the twin viewer asks for a WebGL context", () => {
    const hits = files(srcRoot)
      .filter((f) => /getContext\(\s*["'`](webgl|webgl2|experimental-webgl)["'`]|WebGLRenderer|WebGL2RenderingContext/.test(stripComments(readFileSync(f, "utf8"))))
      .map((f) => relative(srcRoot, f).split(sep).join("/"))
      .sort();
    assert.deepEqual(hits, WEBGL_BASELINE);
  });

  it("source never imports a decorative runtime directly: three.js is reached only through the twin engine", () => {
    const bad = files(srcRoot).filter((f) => /from\s+["'](three|@react-three\/[^"']+|gsap|framer-motion|lottie-[^"']+|@splinetool\/[^"']+|pixi\.js)["']/.test(stripComments(readFileSync(f, "utf8"))));
    assert.deepEqual(bad.map((f) => relative(srcRoot, f)), []);
  });

  it("the twin viewer keeps a text view when WebGL is unavailable", () => {
    const page = readFileSync(`${srcRoot}features/health-twin/health-twin-page.tsx`, "utf8");
    assert.ok(/useState\(hasWebGl\)/.test(page) && /<RecordList\b/.test(page), "the list-view fallback was removed");
  });
});
