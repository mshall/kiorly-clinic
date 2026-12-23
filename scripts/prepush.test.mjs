import test from "node:test";
import assert from "node:assert/strict";
import { select, plan, readDeps, classify, UNITS } from "./prepush.mjs";

const deps = { "field-visit": [], api: ["field-visit"], web: [], infra: [] };
const sel = (paths) => select(paths, deps);

test("web only", () => assert.deepEqual(sel(["apps/web/src/a.ts"]), { mode: "units", units: ["web"], reason: "changed workspaces plus dependents" }));
test("field-visit change pulls in dependent api", () => assert.deepEqual(sel(["packages/field-visit/src/x.ts"]).units, ["field-visit", "api"]));
test("api openapi change pulls in web", () => assert.deepEqual(sel(["apps/api/openapi/openapi.json"]).units, ["api", "web"]));
test("infra only has a test and no typecheck", () => {
  const p = plan(sel(["infra/src/a.ts"]));
  assert.deepEqual(p.typecheck, []);
  assert.deepEqual(p.test, [UNITS.infra.test]);
});
test("docs and markdown only runs nothing", () => {
  const s = sel(["README.md", "_docs/a/b.txt", "apps/docs/src/x.tsx"]);
  assert.equal(s.mode, "none");
  assert.deepEqual(plan(s), { typecheck: [], test: [] });
});
test("no changes runs nothing", () => assert.equal(sel([]).mode, "none"));

// fail-safe cases: all must fall back to the full run
for (const [name, paths] of Object.entries({
  "root lockfile": ["package-lock.json"],
  "nested lockfile": ["apps/web/package-lock.json"],
  "workflow": [".github/workflows/ci-test.yml"],
  "git hook": [".githooks/pre-push"],
  "root package.json": ["package.json"],
  "vendored lib": ["vendor/kiorly-contracts-2.0.1.tgz"],
  "nvmrc": [".nvmrc"],
  "unknown path": ["tools/something/new.mjs"],
  "scripts dir (unknown)": ["scripts/foo.sh"],
  "mixed known + unknown": ["apps/web/src/a.ts", "weird/file.bin"],
  "empty path string": [""],
})) {
  test(`fail-safe full: ${name}`, () => {
    const s = sel(paths);
    assert.equal(s.mode, "full", JSON.stringify(s));
    assert.deepEqual(plan(s), { typecheck: ["npm run typecheck"], test: ["npm run test:unit"] });
  });
}
test("fail-safe full: missing change list", () => assert.equal(select(undefined, deps).mode, "full"));

test("classify", () => {
  assert.equal(classify("apps/api/src/a.ts").unit, "api");
  assert.equal(classify("apps/apix/a.ts").kind, "unknown");
  assert.equal(classify("docs.md").kind, "inert");
});

test("readDeps derives edges from package.json content", () => {
  const files = {
    "apps/api/package.json": { dependencies: { "@kiorly/field-visit": "0.1.0", zod: "1" } },
    "apps/web/package.json": {}, "packages/field-visit/package.json": {}, "infra/package.json": {},
  };
  const d = readDeps((p) => files[p], (p) => p in files);
  assert.deepEqual(d.api, ["field-visit"]);
  assert.deepEqual(d.web, []);
});
test("readDeps tolerates a missing package.json", () => assert.deepEqual(readDeps(() => ({}), () => false).api, []));
