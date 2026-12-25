/**
 * i18n-parity-products.mjs — read-only ar/en/fr/es parity + hard-coded string
 * measurement for the product repos BK-03 did not cover (lane L13, W458).
 *
 * Surfaces: Pharmacy web, Lab web, Marketplace web / mobile / ops, Business
 * mobile, Dental staff web, Radiology staff web. Reuses the BK-03 conventions
 * of `scripts/i18n-parity-report.mjs` (dot-key flatten, ICU plural folding).
 *
 * Per surface and target locale: missing, empty, same-as-source (untranslated
 * copy), placeholder drift (ICU / mustache / printf / tags), extra keys.
 * Plus a heuristic hard-coded-string scan of .tsx sources and a locale
 * formatting scan (fixed Intl locale tags, toLocale*String() without a locale).
 *
 * Read-only: reads `origin/main` of sibling checkouts with `git show`; writes
 * nothing, no network. Machine drafts are never produced; fr/es catalogues are
 * MACHINE_DRAFT pending native review (founder-held), this script only measures.
 *
 * Usage:
 *   node scripts/i18n-parity-products.mjs                 # JSON on stdout
 *   node scripts/i18n-parity-products.mjs --md            # markdown tables
 *   node scripts/i18n-parity-products.mjs --check <baseline.json>
 *       exits 1 if a surface's missing/empty/placeholderDrift counts or a
 *       repo's hard-coded count rose above the baseline (ratchet; never lowered
 *       by this script). Not wired into any CI job.
 * Env: KIORLY_WORK_ROOT (default /Users/shall/Documents/Peraonal/Work).
 */

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const PLURAL = new Set(["zero", "one", "two", "few", "many", "other"]);

/* ------------------------------------------------------------ pure helpers */

export function flatten(obj, prefix = "", out = {}) {
  for (const [k, v] of Object.entries(obj ?? {})) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v !== null && typeof v === "object" && !Array.isArray(v)) flatten(v, key, out);
    else out[key] = typeof v === "string" ? v : v == null ? "" : String(v);
  }
  return out;
}

export function normKey(key) {
  const segs = key.split(".");
  const last = segs[segs.length - 1];
  const m = last.match(/^(.*)[._]([a-z]+)$/);
  if (m && m[1] && PLURAL.has(m[2])) segs[segs.length - 1] = m[1];
  return segs.join(".");
}

/** Placeholders and tags a translation must keep: {{x}}, {x}, %s/%1$s, <b>, </b>. Sorted. */
export function placeholdersOf(s) {
  const found = String(s).match(/\{\{[^}]+\}\}|\{[A-Za-z_][\w.]*\}|%(\d+\$)?[sdfi]|<\/?[A-Za-z][^>]*>/g) ?? [];
  return [...found].sort();
}

const hasLetters = (s) => /\p{L}/u.test(s);
const stripTokens = (s) =>
  s.replace(/https?:\/\/\S+/g, " ").replace(/\{\{[^}]*\}\}|\{[^}]*\}|%(\d+\$)?[sdfi]|<[^>]+>/g, " ").trim();

/** Convert row arrays ([key, text] or [key, en, ar]) to a map; `col` is the text column. */
export function rowsToFlat(rows, col = 1) {
  const out = {};
  for (const r of rows) if (Array.isArray(r) && typeof r[0] === "string") out[r[0]] = typeof r[col] === "string" ? r[col] : "";
  return out;
}

/**
 * Compare a target catalogue with the English source (both flat key maps).
 * `sameOk`: lower-case whole-string words that are legitimately identical.
 * `doNotTranslate`: brand/unit tokens removed before the same-as-source test.
 */
export function compareLocale(enFlat, targetFlat, { sameOk = [], doNotTranslate = [] } = {}) {
  const byNorm = (flat) => {
    const m = new Map();
    for (const k of Object.keys(flat).sort()) if (!m.has(normKey(k))) m.set(normKey(k), k);
    return m;
  };
  const enKeys = Object.keys(enFlat).sort();
  const enNorms = new Set(enKeys.map(normKey));
  const tg = byNorm(targetFlat);
  const ok = new Set(sameOk.map((x) => x.toLowerCase()));
  const missing = [], empty = [], sameAsSource = [], placeholderDrift = [], extra = [];
  for (const ek of enKeys) {
    // exact key first (keeps per-plural-form checks), else any plural form of the same base key
    const tk = ek in targetFlat ? ek : tg.get(normKey(ek));
    if (tk === undefined) { missing.push(ek); continue; }
    if (tk !== ek) continue; // covered by a different plural category (fr/es have no dual form): present, nothing more to compare
    const ev = String(enFlat[ek] ?? ""), tv = String(targetFlat[tk] ?? "");
    if (tv.trim() === "") { if (ev.trim() !== "") empty.push(ek); continue; }
    const eph = placeholdersOf(ev), tph = placeholdersOf(tv);
    // Singular/dual/zero plural forms may spell the number out (Arabic "يوم واحد"): the target may drop placeholders but never add or change them.
    const lenient = /[._](one|two|zero)$/.test(ek);
    const drift = lenient ? tph.some((p) => !eph.includes(p)) : eph.join("|") !== tph.join("|");
    if (drift) placeholderDrift.push(ek);
    let core = stripTokens(ev);
    for (const t of doNotTranslate) core = core.split(t).join(" ");
    core = core.trim();
    if (hasLetters(core) && ev.trim() === tv.trim() && !ok.has(ev.trim().toLowerCase())) sameAsSource.push(ek);
  }
  for (const k of Object.keys(targetFlat)) if (!(k in enFlat) && !enNorms.has(normKey(k))) extra.push(k);
  const s = (a) => a.sort();
  return { denominator: enKeys.length, missing: s(missing), empty: s(empty), sameAsSource: s(sameAsSource), placeholderDrift: s(placeholderDrift), extra: s(extra) };
}

export function summarizeSurface(surface) {
  const locales = {};
  for (const [loc, r] of Object.entries(surface.locales)) {
    const d = r.denominator;
    const pct = (n) => (d === 0 ? 0 : Math.round((n / d) * 1000) / 10);
    locales[loc] = {
      denominator: d,
      missingCount: r.missing.length, missingPct: pct(r.missing.length),
      emptyCount: r.empty.length,
      sameAsSourceCount: r.sameAsSource.length, sameAsSourcePct: pct(r.sameAsSource.length),
      placeholderDriftCount: r.placeholderDrift.length,
      extraCount: r.extra.length,
      missingSample: r.missing.slice(0, 5), placeholderDriftSample: r.placeholderDrift.slice(0, 5),
    };
  }
  return { name: surface.name, note: surface.note ?? null, locales };
}

/** Values that are code, not wording: URLs, identifiers, CSS/class tokens, pure symbols. */
export function isProgrammaticLiteral(s) {
  const t = String(s).trim();
  if (!hasLetters(t)) return true;
  if (/^(https?:|mailto:|tel:|\/|#|\.\/)/.test(t) || t.includes("${")) return true;
  if (!/\s/.test(t) && /[_.:/#@-]/.test(t) && /^[\w.:/#@-]+$/.test(t)) return true; // user_id, flex-row, a.b
  if (!/\s/.test(t) && /^[a-z]+([A-Z][a-z0-9]*)+$/.test(t)) return true; // camelCase identifier
  if (!/\s/.test(t) && /^[A-Z0-9_]+$/.test(t) && t.length > 1) return true; // CONSTANT
  return false;
}

const stripComments = (src) => src.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " ")).replace(/(^|[^:])\/\/[^\n]*/g, (m, p) => p + " ".repeat(m.length - p.length));
const lineOf = (src, idx) => src.slice(0, idx).split("\n").length;
/** Language autonyms (shown in their own language on purpose), brand names and unit/standard tokens: never findings. */
const EXEMPT_TEXT = new Set(["العربية", "English", "Français", "Español", "Kiorly", "Kiorly for Business", "Kiorly Pay", "Kiorly Passport", "Rx", "Excel", "PDF", "CSV", "QR"]);
const ATTRS = ["placeholder", "title", "aria-label", "alt", "label", "helperText", "tooltip"];

/** Heuristic scan of JSX/TSX for user-facing literals that bypass a translation function. */
export function scanHardcoded(source) {
  const src = stripComments(source);
  const findings = [];
  // JSX text = text between a real tag end and the next tag start. A tag end is an opening/self-closing tag (attributes may hold one level of {expr})
  // or a closing tag, so generics (`useQuery<T>(x)`), arrows and ternaries are not read as text. Tags with nested braces are skipped: the count is a lower bound.
  const tagEnd = String.raw`(?:<[A-Za-z][\w.:-]*(?:\s+[\w:@-]+(?:=(?:"[^"]*"|'[^']*'|\{(?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*\}))?)*\s*\/?>|<\/[A-Za-z][\w.:-]*\s*>)`;
  const textRe = new RegExp(`${tagEnd}([^<>{}()]+)(?=<)`, "g");
  for (let m; (m = textRe.exec(src)); ) {
    const text = m[1].replace(/\s+/g, " ").trim();
    if (text.length < 2 || !/^[\p{L}\p{N} .,'’!?:/%\-–—]+$/u.test(text) || /^[,:?]|\s\?$/.test(text) || EXEMPT_TEXT.has(text)) continue;
    if ((text.match(/\p{L}/gu) ?? []).length < 2 || isProgrammaticLiteral(text)) continue;
    findings.push({ kind: "jsx-text", text, line: lineOf(src, m.index + m[0].length - m[1].length) });
  }
  const attrRe = new RegExp(`\\b(${ATTRS.join("|")})=(?:"([^"{}]*)"|\\{\\s*["']([^"'{}]*)["']\\s*\\})`, "g");
  for (let m; (m = attrRe.exec(src)); ) {
    const text = (m[2] ?? m[3] ?? "").trim();
    if (text.length < 2 || isProgrammaticLiteral(text)) continue;
    findings.push({ kind: `attr:${m[1]}`, text, line: lineOf(src, m.index) });
  }
  return findings.sort((a, b) => a.line - b.line);
}

/** Locale-formatting smells: a fixed Intl locale tag, or toLocale*String() with no locale argument. */
export function localeFormatChecks(source) {
  const src = stripComments(source);
  const out = [];
  const fixed = /Intl\.(?:NumberFormat|DateTimeFormat|RelativeTimeFormat|ListFormat|PluralRules)\(\s*["'](?:en|fr|es|ar)(?:-[A-Za-z]+)?["']|toLocale\w*String\(\s*["'](?:en|fr|es|ar)(?:-[A-Za-z]+)?["']/g;
  const noArg = /\.toLocale(?:Date|Time)?String\(\s*\)/g;
  for (let m; (m = fixed.exec(src)); ) out.push({ kind: "intl-fixed-locale", line: lineOf(src, m.index) });
  for (let m; (m = noArg.exec(src)); ) out.push({ kind: "toLocale-no-arg", line: lineOf(src, m.index) });
  return out;
}

/* --------------------------------------------------------------- git access */

const ROOT = process.env.KIORLY_WORK_ROOT ?? "/Users/shall/Documents/Peraonal/Work";
const REPO_DIRS = {
  pharmacy: ["kfb-pharmacy", "kiorly-pharmacy"], lab: ["kfb-lab", "kiorly-lab"], dental: ["kiorly-dental", "kfb-dental"],
  radiology: ["kiorly-radiology", "kfb-rad"], marketplace: ["kiorly-marketplace"], "business-mobile": ["kfb-business-mobile", "kiorly-business-mobile"],
};
const repoDir = (id) => { for (const d of REPO_DIRS[id]) if (existsSync(`${ROOT}/${d}/.git`)) return `${ROOT}/${d}`; throw new Error(`no checkout for ${id}`); };
const treeCache = new Map();
function listFiles(id) {
  if (!treeCache.has(id)) treeCache.set(id, execFileSync("git", ["-C", repoDir(id), "ls-tree", "-r", "origin/main", "--name-only"], { encoding: "utf8", maxBuffer: 1 << 28 }).split("\n").filter(Boolean));
  return treeCache.get(id);
}
const show = (id, path) => execFileSync("git", ["-C", repoDir(id), "show", `origin/main:${path}`], { encoding: "utf8", maxBuffer: 1 << 27 });
const readJson = (id, path) => JSON.parse(show(id, path));
const revOf = (id) => execFileSync("git", ["-C", repoDir(id), "rev-parse", "origin/main"], { encoding: "utf8" }).trim();
async function importModule(id, path) {
  const src = show(id, path);
  return import(`data:text/javascript;base64,${Buffer.from(src).toString("base64")}`);
}

/* ---------------------------------------------------------------- surfaces */

const LOCALES = ["ar", "fr", "es"];
const finish = (name, enFlat, targets, opts = {}) => ({ name, note: opts.note, locales: Object.fromEntries(LOCALES.filter((l) => targets[l]).map((l) => [l, compareLocale(enFlat, targets[l], opts)])) });

function flatJsonSurface(name, id, dir) {
  const t = Object.fromEntries(["en", ...LOCALES].map((l) => [l, flatten(readJson(id, `${dir}/${l}.json`))]));
  return finish(name, t.en, t);
}

function nsJsonSurface(name, id, dir) {
  const files = listFiles(id).filter((f) => f.startsWith(`${dir}/`) && /\.(en|ar|fr|es)\.json$/.test(f));
  const nss = [...new Set(files.map((f) => f.slice(dir.length + 1).replace(/\.(en|ar|fr|es)\.json$/, "")))].sort();
  const acc = { en: {}, ar: {}, fr: {}, es: {} };
  for (const ns of nss) for (const l of Object.keys(acc)) {
    const p = `${dir}/${ns}.${l}.json`;
    if (files.includes(p)) for (const [k, v] of Object.entries(flatten(readJson(id, p)))) acc[l][`${ns}.${k}`] = v;
  }
  return finish(name, acc.en, acc, { note: `${nss.length} namespaces` });
}

async function surfaces() {
  const out = [];
  out.push(flatJsonSurface("pharmacy-web", "pharmacy", "apps/web/src/locales"));
  out.push(flatJsonSurface("lab-web", "lab", "apps/web/src/locales"));
  out.push(nsJsonSurface("marketplace-web", "marketplace", "apps/web/src/i18n"));
  out.push(flatJsonSurface("marketplace-web-public", "marketplace", "apps/web/src/public/locales"));
  out.push(flatJsonSurface("marketplace-mobile", "marketplace", "apps/mobile/src/i18n/locales"));
  { // marketplace ops: runtime merges every file into ONE root tree per language (apps/ops/src/i18n/index.ts), so keys are not namespace-prefixed
    const id = "marketplace", dir = "apps/ops/src/i18n", files = listFiles(id);
    const nss = files.filter((f) => new RegExp(`^${dir}/[A-Za-z]+\\.json$`).test(f));
    const acc = { en: flatten(readJson(id, `${dir}/locales/en.json`)), ar: flatten(readJson(id, `${dir}/locales/ar.json`)), fr: {}, es: {} };
    for (const f of nss) { const base = readJson(id, f); for (const l of ["en", "ar"]) Object.assign(acc[l], flatten(base[l] ?? {})); }
    for (const l of ["fr", "es"]) for (const f of files.filter((x) => x.startsWith(`${dir}/${l}/`) && x.endsWith(".json"))) Object.assign(acc[l], flatten(readJson(id, f)));
    out.push(finish("marketplace-ops", acc.en, acc, { note: `${nss.length} en/ar namespace files + shell locales merged to one root tree like the runtime; fr/es merged from ${dir}/{fr,es}/*.json` }));
  }
  { // business mobile: en/ar json, fr/es merged module JSON
    const id = "business-mobile", files = listFiles(id);
    const t = { en: flatten(readJson(id, "src/i18n/locales/en.json")), ar: flatten(readJson(id, "src/i18n/locales/ar.json")), fr: {}, es: {} };
    for (const l of ["fr", "es"]) for (const f of files.filter((x) => x.startsWith(`src/i18n/lang/${l}/`) && x.endsWith(".json"))) Object.assign(t[l], flatten(readJson(id, f)));
    out.push(finish("business-mobile", t.en, t, { note: "en.json base vs merged fr/es module files; English copy that lives in inline TS modules is not in the denominator, so fr/es keys beyond en.json show as extra, not as gaps (extra is informational)" }));
  }
  { // dental staff web
    const id = "dental", base = "apps/dental-web/public/js";
    const d = await importModule(id, `${base}/dict.js`);
    const fr = await importModule(id, `${base}/dict-fr.js`), es = await importModule(id, `${base}/dict-es.js`);
    out.push(finish("dental-web", rowsToFlat(d.ROWS, 1), { ar: rowsToFlat(d.ROWS, 2), fr: rowsToFlat(fr.ROWS_FR, 1), es: rowsToFlat(es.ROWS_ES, 1) }, { note: `held fr ${fr.HELD_FR?.length ?? "?"}, es ${es.HELD_ES?.length ?? "?"} (not served until native review)` }));
  }
  { // radiology staff web: en/ar are inline in app.js, so only fr<->es key parity is measurable here
    const id = "radiology", base = "apps/web/public/i18n";
    const fr = flatten((await importModule(id, `${base}/catalog-fr.js`)).FR), es = flatten((await importModule(id, `${base}/catalog-es.js`)).ES);
    out.push({ name: "radiology-web", note: "en/ar catalogue is inline in app.js (not extractable without a build); fr is the baseline and es is compared to it", locales: { es: compareLocale(fr, es, {}) } });
  }
  return out;
}

/* ---------------------------------------------------------- hard-code scans */

const SKIP_PATH = /(\.test\.|\.spec\.|__tests__|__mocks__|\/e2e\/|\.stories\.|\/node_modules\/|\/test\/|\/tests\/)/;
const TSX_ROOTS = [
  ["pharmacy-web", "pharmacy", "apps/web/src/"], ["lab-web", "lab", "apps/web/src/"],
  ["marketplace-web", "marketplace", "apps/web/src/"], ["marketplace-ops", "marketplace", "apps/ops/src/"],
  ["marketplace-mobile", "marketplace", "apps/mobile/src/"], ["business-mobile", "business-mobile", "src/"],
];

function scanSurface(name, id, prefix) {
  const files = listFiles(id).filter((f) => f.startsWith(prefix) && f.endsWith(".tsx") && !SKIP_PATH.test(f));
  const perFile = [], fmt = {};
  let total = 0;
  for (const f of files) {
    let src; try { src = show(id, f); } catch { continue; }
    const h = scanHardcoded(src);
    if (h.length) { total += h.length; perFile.push({ file: f, count: h.length }); }
    for (const x of localeFormatChecks(src)) fmt[x.kind] = (fmt[x.kind] ?? 0) + 1;
  }
  perFile.sort((a, b) => b.count - a.count || a.file.localeCompare(b.file));
  return { name, tsxFiles: files.length, hardcodedCount: total, filesWithHardcoded: perFile.length, localeFormat: fmt, topFiles: perFile.slice(0, 10) };
}

export async function measure() {
  const revs = Object.fromEntries(Object.keys(REPO_DIRS).map((id) => [id, revOf(id)]));
  return { revisions: revs, surfaces: (await surfaces()).map(summarizeSurface), hardcoded: TSX_ROOTS.map(([n, id, p]) => scanSurface(n, id, p)) };
}

export function checkAgainstBaseline(current, baseline) {
  const errs = [];
  for (const s of current.surfaces) {
    const b = baseline.surfaces.find((x) => x.name === s.name);
    if (!b) continue;
    for (const [l, v] of Object.entries(s.locales)) {
      const bv = b.locales[l];
      if (!bv) continue;
      for (const k of ["missingCount", "emptyCount", "placeholderDriftCount"]) if (v[k] > bv[k]) errs.push(`${s.name}/${l} ${k} ${bv[k]} -> ${v[k]}`);
    }
  }
  for (const h of current.hardcoded) {
    const b = baseline.hardcoded.find((x) => x.name === h.name);
    if (b && h.hardcodedCount > b.hardcodedCount) errs.push(`${h.name} hardcodedCount ${b.hardcodedCount} -> ${h.hardcodedCount}`);
  }
  return errs;
}

function toMarkdown(r) {
  const L = ["| Surface | Locale | Denominator | Missing | Empty | Same as source | Placeholder drift | Extra |", "|---|---|---|---|---|---|---|---|"];
  for (const s of r.surfaces) for (const [l, v] of Object.entries(s.locales))
    L.push(`| ${s.name} | ${l} | ${v.denominator} | ${v.missingCount} (${v.missingPct}%) | ${v.emptyCount} | ${v.sameAsSourceCount} (${v.sameAsSourcePct}%) | ${v.placeholderDriftCount} | ${v.extraCount} |`);
  L.push("", "| Surface | tsx files | Hard-coded literals | Files affected | Fixed-locale Intl | toLocale no locale |", "|---|---|---|---|---|---|");
  for (const h of r.hardcoded) L.push(`| ${h.name} | ${h.tsxFiles} | ${h.hardcodedCount} | ${h.filesWithHardcoded} | ${h.localeFormat["intl-fixed-locale"] ?? 0} | ${h.localeFormat["toLocale-no-arg"] ?? 0} |`);
  return L.join("\n");
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const args = process.argv.slice(2);
  const r = await measure();
  const ci = args.indexOf("--check");
  if (ci >= 0) {
    const errs = checkAgainstBaseline(r, JSON.parse(readFileSync(args[ci + 1], "utf8")));
    if (errs.length) { console.error(errs.join("\n")); process.exit(1); }
    console.log("i18n products ratchet: no regression");
  } else console.log(args.includes("--md") ? toMarkdown(r) : JSON.stringify(r, null, 2));
}
