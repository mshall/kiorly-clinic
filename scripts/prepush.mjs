#!/usr/bin/env node
// Local pre-push feedback: typecheck + unit tests for the workspaces changed vs origin/main and their dependents.
// It mirrors the CI commands (root `npm run typecheck` and `npm run test:unit`) and NEVER replaces a CI gate.
// Any doubt (git error, unknown path, lockfile / workflow / root config change) falls back to the full run.
// Usage: npm run prepush [-- --full] [-- --dry-run] [-- --base <ref>]
import { spawnSync } from "node:child_process";
import { readFileSync, existsSync } from "node:fs";

// Units with a CI typecheck and/or unit-test step. Commands are the per-workspace pieces of the root scripts.
export const UNITS = {
  "field-visit": { dir: "packages/field-visit", pkg: "@kiorly/field-visit", typecheck: "npm run build -w @kiorly/field-visit", test: "npm run test -w @kiorly/field-visit" },
  api: { dir: "apps/api", pkg: "api", typecheck: "npm run typecheck -w api", test: "npm run build -w @kiorly/field-visit && npm run test:unit -w api" },
  web: { dir: "apps/web", pkg: "web", typecheck: "npm run typecheck -w web", test: "npm run test:unit -w web" },
  infra: { dir: "infra", pkg: "kiorly-clinics-management-infra", typecheck: null, test: "npm run test:unit --prefix infra" },
};
export const FULL = { typecheck: ["npm run typecheck"], test: ["npm run test:unit"] };
// Paths that cannot affect typecheck or unit tests (documentation and design files only).
const INERT = [/(^|\/)[^/]+\.md$/i, /^_docs\//, /^Docs\//, /^Design\//, /^\.cursor\//, /^apps\/docs\//];
// Extra edges that are not package.json dependencies: web types are generated from the api OpenAPI file.
const EXTRA_EDGES = [{ from: "api", to: "web", when: /^apps\/api\/openapi\// }];

export function classify(path) {
  if (INERT.some((r) => r.test(path))) return { kind: "inert" };
  for (const [name, u] of Object.entries(UNITS)) if (path === u.dir || path.startsWith(u.dir + "/")) {
    // package.json or lockfile inside a unit is still that unit (root lockfile is handled as FULL below)
    return { kind: "unit", unit: name };
  }
  return { kind: "unknown" };
}

// deps: { unitName: [unit names it depends on] } read from package.json files.
export function select(paths, deps = {}) {
  if (!Array.isArray(paths)) return { mode: "full", reason: "no change list" };
  if (paths.length === 0) return { mode: "none", reason: "no changes vs base", units: [] };
  const hit = new Set();
  for (const p of paths) {
    if (typeof p !== "string" || p === "") return { mode: "full", reason: "empty path" };
    if (/(^|\/)(package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.yaml)$/.test(p)) return { mode: "full", reason: `lockfile change: ${p}` };
    if (/^\.github\//.test(p) || /^\.githooks\//.test(p)) return { mode: "full", reason: `workflow or hook change: ${p}` };
    if (p === "package.json" || /^\.nvmrc$|^tsconfig[^/]*\.json$|^vendor\//.test(p)) return { mode: "full", reason: `root config or vendored lib change: ${p}` };
    const c = classify(p);
    if (c.kind === "unknown") return { mode: "full", reason: `unknown path: ${p}` };
    if (c.kind === "unit") hit.add(c.unit);
    for (const e of EXTRA_EDGES) if (e.when.test(p)) hit.add(e.to);
  }
  // add dependents until stable
  let grew = true;
  while (grew) {
    grew = false;
    for (const [unit, needs] of Object.entries(deps)) if (!hit.has(unit) && needs.some((n) => hit.has(n))) { hit.add(unit); grew = true; }
  }
  const units = Object.keys(UNITS).filter((u) => hit.has(u));
  if (units.length === 0) return { mode: "none", reason: "only documentation or design files changed", units: [] };
  return { mode: "units", units, reason: "changed workspaces plus dependents" };
}

export function plan(sel) {
  if (sel.mode === "full") return { typecheck: FULL.typecheck, test: FULL.test };
  if (sel.mode === "none") return { typecheck: [], test: [] };
  return {
    typecheck: sel.units.map((u) => UNITS[u].typecheck).filter(Boolean),
    test: sel.units.map((u) => UNITS[u].test).filter(Boolean),
  };
}

export function readDeps(read = (p) => JSON.parse(readFileSync(p, "utf8")), exists = existsSync) {
  const byPkg = Object.fromEntries(Object.entries(UNITS).map(([n, u]) => [u.pkg, n]));
  const deps = {};
  for (const [name, u] of Object.entries(UNITS)) {
    const f = `${u.dir}/package.json`;
    deps[name] = [];
    if (!exists(f)) continue;
    const j = read(f);
    for (const k of ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"])
      for (const d of Object.keys(j[k] || {})) if (byPkg[d] && byPkg[d] !== name) deps[name].push(byPkg[d]);
  }
  return deps;
}

function git(args) {
  const r = spawnSync("git", args, { encoding: "utf8" });
  if (r.status !== 0) throw new Error(`git ${args.join(" ")} failed`);
  return r.stdout;
}

export function changedPaths(base) {
  const mb = git(["merge-base", base, "HEAD"]).trim();
  const tracked = git(["diff", "--name-only", "--no-renames", mb]).split("\n").filter(Boolean); // committed + uncommitted vs base
  const untracked = git(["ls-files", "--others", "--exclude-standard"]).split("\n").filter(Boolean);
  return [...new Set([...tracked, ...untracked])];
}

function run(cmd) {
  console.log(`\n$ ${cmd}`);
  return spawnSync(cmd, { shell: true, stdio: "inherit" }).status === 0;
}

function main(argv) {
  const t0 = Date.now();
  const bi = argv.indexOf("--base");
  const base = bi >= 0 ? argv[bi + 1] : "origin/main";
  let sel;
  if (argv.includes("--full")) sel = { mode: "full", reason: "--full requested" };
  else {
    try { sel = select(changedPaths(base), readDeps()); }
    catch (e) { sel = { mode: "full", reason: `fallback after error: ${e.message}` }; }
  }
  const p = plan(sel);
  console.log(`prepush: mode=${sel.mode}${sel.units ? ` units=${sel.units.join(",") || "-"}` : ""} (${sel.reason}) base=${base}`);
  console.log("CI mirrors: the CI jobs run `npm run typecheck` and `npm run test:unit` over all workspaces; this local run is a faster subset and does not replace them.");
  console.log(`Commands: ${[...p.typecheck, ...p.test].join(" ; ") || "(none)"}`);
  if (argv.includes("--dry-run")) return 0;
  for (const c of [...p.typecheck, ...p.test]) {
    if (!run(c)) { console.error(`\nprepush FAILED on: ${c} (${((Date.now() - t0) / 1000).toFixed(1)}s)`); return 1; }
  }
  console.log(`\nprepush OK in ${((Date.now() - t0) / 1000).toFixed(1)}s (mode=${sel.mode}). CI still runs the full gates.`);
  return 0;
}

if (import.meta.url === `file://${process.argv[1]}`) process.exit(main(process.argv.slice(2)));
