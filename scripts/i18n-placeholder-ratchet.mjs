/**
 * i18n-placeholder-ratchet.mjs — W583-D1 extra-placeholder ratchet for the
 * catalogues the 26 Dec 2026 independent machine review measured
 * (`_docs/i18n-fr-es/MACHINE_REVIEW_KIMI_2026-12-26.md`).
 *
 * Scope (read-only, no locale edits): Clinic web, Lab web, Pharmacy web,
 * Radiology fr/es, Dental dict, Passport held dictionaries (static parse).
 * For every target locale the check FAILS when a target string contains a
 * placeholder token that the reference (English, or fr for Radiology) string
 * of the same key does not contain. Missing placeholder tokens are reported as
 * a second, separate, informational finding (they do not fail the ratchet:
 * Arabic singular/dual plural forms legitimately omit `{{count}}`; the review
 * measured those as non-defects).
 *
 * Plural-suffixed target keys (`_zero`, `_one`, `_two`, `_few`, `_many`,
 * `_other`, or the same with a dot) resolve to the same English key when it
 * exists, else to the base key / the base's `_other` form. Unknown or
 * untranslated target keys are counted and skipped, never a crash.
 *
 * Baseline (`_docs/i18n-fr-es/placeholder-ratchet-baseline.json`): shrink-only.
 * Exact (catalogue, locale, key, token) entries only — no wildcards, no
 * allow-all, no unknown fields. A new offender fails. Removing an entry after
 * the human fix is allowed; adding/raising entries is rejected by the schema
 * and by the tests.
 *
 * Clinic web is read from THIS working tree (so a PR adding an extra
 * placeholder fails CI). Sibling product catalogues are read from their
 * `origin/main` through `KIORLY_WORK_ROOT`, like `i18n-parity-products.mjs`.
 *
 * Usage:
 *   node scripts/i18n-placeholder-ratchet.mjs                 # all catalogues, ratchet
 *   node scripts/i18n-placeholder-ratchet.mjs --clinic-only   # CI-safe: Clinic working tree only
 *   node scripts/i18n-placeholder-ratchet.mjs --json          # machine-readable report
 *   node scripts/i18n-placeholder-ratchet.mjs --catalogue clinic-web,lab-web
 *   node scripts/i18n-placeholder-ratchet.mjs --baseline <file>
 * Exit codes: 0 pass; 1 new/unbaselined extra placeholder or invalid baseline;
 * 2 unreadable/malformed catalogue, missing baseline or unavailable sibling.
 */

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

/* ------------------------------------------------------------ constants */

export const PLURAL_CATEGORIES = Object.freeze(["zero", "one", "two", "few", "many", "other"]);
const PLURAL_SET = new Set(PLURAL_CATEGORIES);
const PLURAL_SUFFIX = /^(.*)[._](zero|one|two|few|many|other)$/;

export const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const BASELINE_RELATIVE_PATH = "_docs/i18n-fr-es/placeholder-ratchet-baseline.json";
export const DEFAULT_BASELINE_PATH = path.join(REPO_ROOT, BASELINE_RELATIVE_PATH);
export const DEFAULT_WORK_ROOT = process.env.KIORLY_WORK_ROOT ?? "/Users/shall/Documents/Peraonal/Work";
export const REVIEW_REFERENCE = "_docs/i18n-fr-es/MACHINE_REVIEW_KIMI_2026-12-26.md";

/**
 * The catalogues the review measured. `repo` is the GitHub repo name; `dirs`
 * are the local checkout names searched under KIORLY_WORK_ROOT (same
 * convention as scripts/i18n-parity-products.mjs). Radiology has no English
 * catalogue extractable without a build, so fr is its reference and es is
 * compared against it (the W458 parity convention); Dental ar was explicitly
 * not measured by the review, so the measured targets are fr and es.
 */
export const CATALOGUE_SPECS = Object.freeze({
  "clinic-web": Object.freeze({
    repo: "kiorly-clinic",
    referenceLocale: "en",
    targetLocales: Object.freeze(["ar", "fr", "es"]),
    source: "clinic working tree apps/web/src/locales/{en,ar,fr,es}.json",
  }),
  "lab-web": Object.freeze({
    repo: "kiorly-lab",
    dirs: Object.freeze(["kfb-lab", "kiorly-lab"]),
    referenceLocale: "en",
    targetLocales: Object.freeze(["ar", "fr", "es"]),
    source: "origin/main apps/web/src/locales/{en,ar,fr,es}.json",
  }),
  "pharmacy-web": Object.freeze({
    repo: "kiorly-pharmacy",
    dirs: Object.freeze(["kfb-pharmacy", "kiorly-pharmacy"]),
    referenceLocale: "en",
    targetLocales: Object.freeze(["ar", "fr", "es"]),
    source: "origin/main apps/web/src/locales/{en,ar,fr,es}.json",
  }),
  "radiology-web": Object.freeze({
    repo: "kiorly-radiology",
    dirs: Object.freeze(["kiorly-radiology", "kfb-rad"]),
    referenceLocale: "fr",
    targetLocales: Object.freeze(["es"]),
    source: "origin/main apps/web/public/i18n/catalog-{fr,es}.js (fr is the reference)",
  }),
  "dental-web": Object.freeze({
    repo: "kiorly-dental",
    dirs: Object.freeze(["kiorly-dental", "kfb-dental"]),
    referenceLocale: "en",
    targetLocales: Object.freeze(["fr", "es"]),
    source: "origin/main apps/dental-web/public/js/dict.js + dict-{fr,es}.js",
  }),
  "passport-held": Object.freeze({
    repo: "kiorly-account",
    dirs: Object.freeze(["kiorly-account", "kfb-account"]),
    referenceLocale: "en",
    targetLocales: Object.freeze(["fr", "es"]),
    source: "origin/main apps/passport-ui/src/i18n.tsx (en) + i18n/{fr,es}/held.ts static parse",
  }),
});

export const CATALOGUE_IDS = Object.freeze(Object.keys(CATALOGUE_SPECS));

/* ------------------------------------------------------------ pure helpers */

/** Dot-flatten a nested catalogue object; leaves become strings (same as W458). */
export function flatten(obj, prefix = "", out = {}) {
  for (const [k, v] of Object.entries(obj ?? {})) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v !== null && typeof v === "object" && !Array.isArray(v)) flatten(v, key, out);
    else out[key] = typeof v === "string" ? v : v == null ? "" : String(v);
  }
  return out;
}

/**
 * Strip a CLDR plural category suffix (`a.b_one` -> `a.b`, `a.b.other` ->
 * `a.b`). Handles both the usual underscore form inside the last segment and a
 * whole dot-separated plural segment.
 */
export function normKey(key) {
  const segs = String(key).split(".");
  const last = segs[segs.length - 1];
  if (segs.length > 1 && PLURAL_SET.has(last)) { segs.pop(); return segs.join("."); }
  const m = last.match(/^(.*)[._]([a-z]+)$/);
  if (m && m[1] && PLURAL_SET.has(m[2])) segs[segs.length - 1] = m[1];
  return segs.join(".");
}

/** Convert row arrays ([key, text] or [key, en, ar]) to a flat map (`col` is the text column). */
export function rowsToFlat(rows, col = 1) {
  if (!Array.isArray(rows)) throw new Error("rowsToFlat: expected an array of rows");
  const out = {};
  for (const r of rows) if (Array.isArray(r) && typeof r[0] === "string") out[r[0]] = typeof r[col] === "string" ? r[col] : "";
  return out;
}

/**
 * Placeholder tokens in a string, case-preserving (placeholder names are
 * case-sensitive). Canonical token names:
 *   {{name}} / {name}  -> "name"       (mustache and single-brace share a name)
 *   %s / %1$s / %d ... -> "%s"/"%1$s"  (printf spec kept whole)
 *   <b> / </b> / <0>   -> "<b>"/"</b>" (tag open/close + tag name; attributes ignored)
 * Literal JSON-looking text such as `[{ externalRef, amount }]` is not a
 * placeholder (the brace must hold a single identifier).
 */
export function tokenizePlaceholders(text) {
  const src = String(text ?? "");
  const found = [];
  const re = /\{\{\s*([A-Za-z_][\w.-]*)\s*\}\}|\{\s*([A-Za-z_][\w.-]*)\s*\}|%(\d+\$)?([sdfi])|<(\/?)((?:[A-Za-z][\w-]*)|(?:\d+))(?:\s[^>]*)?>/g;
  for (let m; (m = re.exec(src)); ) {
    if (m[1] !== undefined) found.push(m[1]);
    else if (m[2] !== undefined) found.push(m[2]);
    else if (m[4] !== undefined) found.push(`%${m[3] ?? ""}${m[4]}`);
    else if (m[6] !== undefined) found.push(`${m[5] ? "</" : "<"}${m[6]}>`);
  }
  return found;
}

/** Sorted, de-duplicated placeholder token names of a string. */
export function tokensOf(text) {
  return [...new Set(tokenizePlaceholders(text))].sort();
}

/** Index of reference keys by plural-normalised key (stable sorted order). */
export function referenceIndex(referenceFlat) {
  const index = new Map();
  for (const key of Object.keys(referenceFlat).sort()) {
    const normalized = normKey(key);
    if (!index.has(normalized)) index.set(normalized, []);
    index.get(normalized).push(key);
  }
  return index;
}

/**
 * Find the reference key for a target key. Exact key first; otherwise a
 * plural-suffixed target key maps to its base key (or the base's `_other`
 * form) in the reference. Returns undefined for unknown/untranslated keys.
 */
export function resolveReferenceKey(targetKey, referenceFlat, index = referenceIndex(referenceFlat)) {
  if (Object.hasOwn(referenceFlat, targetKey)) return targetKey;
  const parts = targetKey.split(".");
  const last = parts[parts.length - 1];
  const m = last.match(PLURAL_SUFFIX);
  const wholeSegmentPlural = parts.length > 1 && PLURAL_SET.has(last);
  if (!wholeSegmentPlural && (!m || !m[1])) return undefined;
  const base = normKey(targetKey);
  if (base === targetKey) return undefined;
  if (Object.hasOwn(referenceFlat, base)) return base;
  const candidates = index.get(base) ?? [];
  if (candidates.length === 0) return undefined;
  return candidates.find((k) => /[._]other$/.test(k)) ?? candidates[0];
}

/**
 * Compare placeholder tokens of one target locale against its reference.
 * `extra` = target tokens absent from the reference (ratcheted).
 * `missing` = reference tokens absent from the target (reported separately).
 * `unknownKeys` = target keys with no reference pairing (counted, skipped).
 */
export function compareCatalogueLocale(referenceFlat, targetFlat) {
  if (!referenceFlat || typeof referenceFlat !== "object" || Array.isArray(referenceFlat)) throw new Error("compareCatalogueLocale: reference must be a flat key map");
  if (!targetFlat || typeof targetFlat !== "object" || Array.isArray(targetFlat)) throw new Error("compareCatalogueLocale: target must be a flat key map");
  const index = referenceIndex(referenceFlat);
  const extra = [];
  const missing = [];
  const unknownKeys = [];
  let checkedKeys = 0;
  for (const key of Object.keys(targetFlat).sort()) {
    const referenceKey = resolveReferenceKey(key, referenceFlat, index);
    if (referenceKey === undefined) { unknownKeys.push(key); continue; }
    checkedKeys++;
    // Case-sensitive token identity: never case-fold. `Count` and `count` are different tokens.
    const referenceTokens = tokensOf(referenceFlat[referenceKey]);
    const targetTokens = tokensOf(targetFlat[key]);
    const refSet = new Set(referenceTokens);
    const targetSet = new Set(targetTokens);
    for (const token of targetTokens) {
      if (!refSet.has(token)) extra.push({ key, referenceKey, token, referenceTokens, targetTokens });
    }
    for (const token of referenceTokens) {
      if (!targetSet.has(token)) missing.push({ key, referenceKey, token, referenceTokens, targetTokens });
    }
  }
  return { checkedKeys, extra, missing, unknownKeys };
}

/** Check a list of `{ id, referenceLocale, targetLocales, locales }` catalogues. */
export function checkCatalogues(catalogues) {
  const result = { catalogues: [], extraCount: 0, missingCount: 0, totalsByLocale: {} };
  for (const catalogue of catalogues) {
    if (!catalogue || typeof catalogue.id !== "string") throw new Error("checkCatalogues: catalogue id missing");
    const { id, referenceLocale, targetLocales, locales } = catalogue;
    if (!Array.isArray(targetLocales) || targetLocales.length === 0) throw new Error(`catalogue ${id}: targetLocales missing`);
    const referenceFlat = locales?.[referenceLocale];
    if (!referenceFlat || typeof referenceFlat !== "object" || Array.isArray(referenceFlat)) throw new Error(`catalogue ${id}: reference locale ${referenceLocale} missing`);
    const localeResults = {};
    let extraCount = 0;
    let missingCount = 0;
    for (const locale of targetLocales) {
      const targetFlat = locales?.[locale];
      if (!targetFlat || typeof targetFlat !== "object" || Array.isArray(targetFlat)) throw new Error(`catalogue ${id}: target locale ${locale} missing`);
      const r = compareCatalogueLocale(referenceFlat, targetFlat);
      localeResults[locale] = {
        checkedKeys: r.checkedKeys,
        extra: r.extra,
        missing: r.missing,
        unknownKeys: r.unknownKeys,
        extraCount: r.extra.length,
        missingCount: r.missing.length,
        unknownKeyCount: r.unknownKeys.length,
      };
      extraCount += r.extra.length;
      missingCount += r.missing.length;
      const totals = (result.totalsByLocale[locale] ??= { extraCount: 0, missingCount: 0, unknownKeyCount: 0 });
      totals.extraCount += r.extra.length;
      totals.missingCount += r.missing.length;
      totals.unknownKeyCount += r.unknownKeys.length;
    }
    result.catalogues.push({ id, referenceLocale, targetLocales: [...targetLocales], locales: localeResults, extraCount, missingCount });
    result.extraCount += extraCount;
    result.missingCount += missingCount;
  }
  return result;
}

/* ----------------------------------------------------------- baseline rules */

const BASELINE_TOP_LEVEL = new Set(["version", "policy", "reference", "entries"]);
const BASELINE_REQUIRED = ["catalogue", "locale", "key", "token", "reference", "reason"];
const BASELINE_ALLOWED = new Set([...BASELINE_REQUIRED, "reviewClass", "status"]);
const WILDCARD_RE = /[*?[\]{}|+\\]/;
const FIELD_PATTERNS = {
  catalogue: /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
  locale: /^[a-z]{2,3}(?:-[A-Za-z0-9]+)?$/,
  key: /^[A-Za-z0-9_][A-Za-z0-9_.:@-]*$/,
  token: /^[A-Za-z0-9_%$<>./:-]+$/,
};

function validateExactField(entry, field, entryIndex) {
  const value = entry[field];
  if (typeof value !== "string" || value.trim() === "") throw new Error(`baseline entry ${entryIndex}: "${field}" must be a non-empty string`);
  if (WILDCARD_RE.test(value)) throw new Error(`baseline entry ${entryIndex}: "${field}" must be an exact value, wildcards are not allowed (${JSON.stringify(value)})`);
  if (value !== value.trim()) throw new Error(`baseline entry ${entryIndex}: "${field}" must not have surrounding whitespace`);
  if (!FIELD_PATTERNS[field].test(value)) throw new Error(`baseline entry ${entryIndex}: "${field}" is not an exact identifier (${JSON.stringify(value)})`);
}

/** Validate the baseline strictly; throws on any wildcard, allow-all or unknown field. */
export function validateBaseline(baseline) {
  if (!baseline || typeof baseline !== "object" || Array.isArray(baseline)) throw new Error("baseline: expected a JSON object");
  for (const k of Object.keys(baseline)) if (!BASELINE_TOP_LEVEL.has(k)) throw new Error(`baseline: unknown top-level field "${k}" (allow-all/wildcard baselines are not supported)`);
  if (baseline.version !== 1) throw new Error('baseline: "version" must be 1');
  if (!Array.isArray(baseline.entries)) throw new Error('baseline: "entries" must be an array');
  const seen = new Set();
  const entries = baseline.entries.map((entry, i) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) throw new Error(`baseline entry ${i}: expected an object`);
    for (const k of Object.keys(entry)) if (!BASELINE_ALLOWED.has(k)) throw new Error(`baseline entry ${i}: unknown field "${k}" (allow-all/wildcard baselines are not supported)`);
    for (const field of BASELINE_REQUIRED) {
      if (field === "reference" || field === "reason") {
        // Evidence text only, never used for matching: free text (may mention {{placeholders}}).
        if (typeof entry[field] !== "string" || entry[field].trim() === "") throw new Error(`baseline entry ${i}: "${field}" must be a non-empty string`);
        continue;
      }
      validateExactField(entry, field, i);
    }
    const spec = Object.hasOwn(CATALOGUE_SPECS, entry.catalogue) ? CATALOGUE_SPECS[entry.catalogue] : undefined;
    if (!spec) throw new Error(`baseline entry ${i}: unknown catalogue "${entry.catalogue}" (every measured catalogue must stay registered and checked)`);
    if (!spec.targetLocales.includes(entry.locale)) throw new Error(`baseline entry ${i}: locale "${entry.locale}" is not a checked target of ${entry.catalogue}`);
    const id = findingId(entry.catalogue, entry.locale, entry.key, entry.token);
    if (seen.has(id)) throw new Error(`baseline entry ${i}: duplicate entry for ${entry.catalogue}/${entry.locale} ${entry.key} token ${JSON.stringify(entry.token)}`);
    seen.add(id);
    return Object.freeze({ ...entry });
  });
  return entries;
}

/** Exact finding identity: catalogue, locale, key and token are all significant. */
export function findingId(catalogue, locale, key, token) {
  return [catalogue, locale, key, token].join("\u0000");
}

/**
 * Apply the shrink-only baseline. Only an exact (catalogue, locale, key,
 * token) entry suppresses a finding. Stale entries (offender already fixed)
 * are reported and allowed; the remove-entry path is the intended shrink.
 */
export function checkAgainstBaseline(report, baseline) {
  const entries = validateBaseline(baseline);
  const byId = new Map(entries.map((entry) => [findingId(entry.catalogue, entry.locale, entry.key, entry.token), entry]));
  const used = new Set();
  const baselined = [];
  const unbaselined = [];
  for (const catalogue of report.catalogues) {
    for (const [locale, loc] of Object.entries(catalogue.locales)) {
      for (const finding of loc.extra) {
        const id = findingId(catalogue.id, locale, finding.key, finding.token);
        const entry = byId.get(id);
        if (entry) {
          used.add(id);
          baselined.push({ catalogue: catalogue.id, locale, ...finding, baseline: entry });
        } else {
          unbaselined.push({ catalogue: catalogue.id, locale, ...finding });
        }
      }
    }
  }
  const staleBaseline = entries.filter((entry) => !used.has(findingId(entry.catalogue, entry.locale, entry.key, entry.token)));
  const errors = unbaselined.map((f) => `${f.catalogue}/${f.locale} extra placeholder ${JSON.stringify(f.token)} in ${f.key} (reference key ${f.referenceKey}, reference tokens [${f.referenceTokens.join(", ")}])`);
  return {
    ok: unbaselined.length === 0,
    errors,
    unbaselined,
    baselined,
    staleBaseline,
    baselineEntries: entries.length,
    activeBaselineEntries: used.size,
    extraCount: report.extraCount,
    missingCount: report.missingCount,
  };
}

/* ------------------------------------------------------------ parse helpers */

/** Parse a JSON locale catalogue into a flat key map; throws on malformed JSON. */
export function parseJsonCatalogue(text, label = "catalogue") {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (err) {
    throw new Error(`${label}: invalid JSON (${err.message})`);
  }
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error(`${label}: expected a JSON object`);
  return flatten(parsed);
}

function readEscapedString(src, state) {
  const quote = src[state.i];
  if (quote !== "'" && quote !== '"') throw new Error(`expected a string literal at offset ${state.i}`);
  let out = "";
  state.i++;
  while (state.i < src.length) {
    const c = src[state.i++];
    if (c === "\\") {
      if (state.i >= src.length) throw new Error("unterminated escape sequence");
      const n = src[state.i++];
      if (n === "n") out += "\n";
      else if (n === "t") out += "\t";
      else if (n === "r") out += "\r";
      else if (n === "u") {
        const hex = src.slice(state.i, state.i + 4);
        if (!/^[0-9a-fA-F]{4}$/.test(hex)) throw new Error(`invalid unicode escape at offset ${state.i}`);
        out += String.fromCharCode(parseInt(hex, 16));
        state.i += 4;
      } else out += n;
    } else if (c === quote) {
      return out;
    } else out += c;
  }
  throw new Error(`unterminated string literal for quote ${quote}`);
}

/**
 * Static parser for a shallow TypeScript string map (`export const frHeld:
 * Record<string, string> = { "key": "value", ... };` or `const en = {...}`).
 * Handles single/double quoted keys and values, backslash escapes and //
 * comments. Throws on anything it cannot parse (never returns a partial map).
 */
export function parseTsStringMap(source, varName) {
  if (typeof source !== "string" || typeof varName !== "string" || varName === "") throw new Error("parseTsStringMap: source and variable name are required");
  const decl = new RegExp(`(?:^|[^\\w$])const\\s+${varName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`);
  const match = decl.exec(source);
  if (!match) throw new Error(`parseTsStringMap: declaration "const ${varName}" not found`);
  const start = match.index + match[0].length;
  const eq = source.indexOf("=", start);
  if (eq < 0) throw new Error(`parseTsStringMap: "=" after const ${varName} not found`);
  const open = source.indexOf("{", eq);
  if (open < 0) throw new Error(`parseTsStringMap: object literal for ${varName} not found`);
  const state = { i: open + 1 };
  const out = {};
  let count = 0;
  for (;;) {
    // skip whitespace, commas and // comments between entries
    for (;;) {
      while (state.i < source.length && /[\s,]/.test(source[state.i])) state.i++;
      if (source[state.i] === "/" && source[state.i + 1] === "/") {
        while (state.i < source.length && source[state.i] !== "\n") state.i++;
        continue;
      }
      break;
    }
    if (state.i >= source.length) throw new Error(`parseTsStringMap: unterminated object literal for ${varName}`);
    if (source[state.i] === "}") { state.i++; break; }
    const key = readEscapedString(source, state);
    while (state.i < source.length && /\s/.test(source[state.i])) state.i++;
    if (source[state.i] !== ":") throw new Error(`parseTsStringMap: expected ":" after key ${JSON.stringify(key)} in ${varName}`);
    state.i++;
    while (state.i < source.length && /\s/.test(source[state.i])) state.i++;
    if (source[state.i] !== "'" && source[state.i] !== '"') throw new Error(`parseTsStringMap: value for key ${JSON.stringify(key)} in ${varName} is not a string literal`);
    out[key] = readEscapedString(source, state);
    count++;
    while (state.i < source.length && /\s/.test(source[state.i])) state.i++;
    if (source[state.i] === ",") state.i++;
    else if (source[state.i] === "}") { state.i++; break; }
    else throw new Error(`parseTsStringMap: unexpected character ${JSON.stringify(source[state.i] ?? "<eof>")} after key ${JSON.stringify(key)} in ${varName}`);
  }
  if (count === 0) throw new Error(`parseTsStringMap: no entries parsed for ${varName}`);
  return out;
}

/** Evaluate a first-party JS module source (Dental/Radiology catalogues) from a data URL; throws on malformed modules. */
export async function importSourceModule(source, label = "module") {
  try {
    return await import(`data:text/javascript;base64,${Buffer.from(String(source)).toString("base64")}`);
  } catch (err) {
    throw new Error(`${label}: cannot evaluate module (${err.message})`);
  }
}

/* --------------------------------------------------------------- real loaders */

function gitShow(dir, filePath, ref = "origin/main") {
  return execFileSync("git", ["-C", dir, "show", `${ref}:${filePath}`], { encoding: "utf8", maxBuffer: 1 << 28 });
}

/** Resolve a sibling checkout directory under the work root; throws when unavailable. */
export function resolveSiblingDir(repoId, workRoot = DEFAULT_WORK_ROOT) {
  const spec = Object.values(CATALOGUE_SPECS).find((s) => s.repo === repoId);
  const dirs = spec?.dirs ?? [];
  for (const d of dirs) {
    const full = path.join(workRoot, d);
    if (existsSync(path.join(full, ".git"))) return full;
  }
  throw new Error(`no checkout for ${repoId}${dirs.length ? ` (looked for ${dirs.join(", ")})` : ""} under ${workRoot}`);
}

/** Load the six measured catalogues (or the requested subset) from the real trees. */
export async function loadRealCatalogues({ clinicRoot = REPO_ROOT, workRoot = DEFAULT_WORK_ROOT, ids = CATALOGUE_IDS } = {}) {
  const out = [];
  for (const id of ids) {
    const spec = Object.hasOwn(CATALOGUE_SPECS, id) ? CATALOGUE_SPECS[id] : undefined;
    if (!spec) throw new Error(`unknown catalogue "${id}" (known: ${CATALOGUE_IDS.join(", ")})`);
    const targetLocales = [...spec.targetLocales];
    if (id === "clinic-web") {
      const dir = path.join(clinicRoot, "apps/web/src/locales");
      const locales = {};
      for (const locale of ["en", "ar", "fr", "es"]) {
        const file = path.join(dir, `${locale}.json`);
        try {
          locales[locale] = parseJsonCatalogue(readFileSync(file, "utf8"), `clinic-web ${locale}: ${file}`);
        } catch (err) {
          if (err instanceof Error && err.message.startsWith("clinic-web ")) throw err;
          throw new Error(`clinic-web ${locale}: cannot read ${file} (${err.message})`);
        }
      }
      out.push({ id, referenceLocale: spec.referenceLocale, targetLocales, locales });
      continue;
    }
    const repoDir = resolveSiblingDir(spec.repo, workRoot);
    if (id === "lab-web" || id === "pharmacy-web") {
      const locations = ["en", ...targetLocales];
      const locales = {};
      for (const locale of locations) {
        const file = `apps/web/src/locales/${locale}.json`;
        locales[locale] = parseJsonCatalogue(gitShow(repoDir, file), `${id} origin/main:${file}`);
      }
      out.push({ id, referenceLocale: spec.referenceLocale, targetLocales, locales });
    } else if (id === "radiology-web") {
      const base = "apps/web/public/i18n";
      const fr = flatten((await importSourceModule(gitShow(repoDir, `${base}/catalog-fr.js`), "radiology-web fr: catalog-fr.js")).FR);
      const es = flatten((await importSourceModule(gitShow(repoDir, `${base}/catalog-es.js`), "radiology-web es: catalog-es.js")).ES);
      if (Object.keys(fr).length === 0 || Object.keys(es).length === 0) throw new Error("radiology-web: empty FR/ES catalogue");
      out.push({ id, referenceLocale: "fr", targetLocales: ["es"], locales: { fr, es } });
    } else if (id === "dental-web") {
      const base = "apps/dental-web/public/js";
      const dict = await importSourceModule(gitShow(repoDir, `${base}/dict.js`), "dental-web: dict.js");
      const frModule = await importSourceModule(gitShow(repoDir, `${base}/dict-fr.js`), "dental-web: dict-fr.js");
      const esModule = await importSourceModule(gitShow(repoDir, `${base}/dict-es.js`), "dental-web: dict-es.js");
      const en = rowsToFlat(dict.ROWS, 1);
      const fr = rowsToFlat(frModule.ROWS_FR, 1);
      const es = rowsToFlat(esModule.ROWS_ES, 1);
      if (Object.keys(en).length === 0 || Object.keys(fr).length === 0 || Object.keys(es).length === 0) throw new Error("dental-web: empty ROWS/ROWS_FR/ROWS_ES catalogue");
      out.push({ id, referenceLocale: "en", targetLocales: ["fr", "es"], locales: { en, fr, es } });
    } else if (id === "passport-held") {
      const runtime = gitShow(repoDir, "apps/passport-ui/src/i18n.tsx");
      const en = parseTsStringMap(runtime, "en");
      const fr = parseTsStringMap(gitShow(repoDir, "apps/passport-ui/src/i18n/fr/held.ts"), "frHeld");
      const es = parseTsStringMap(gitShow(repoDir, "apps/passport-ui/src/i18n/es/held.ts"), "esHeld");
      if (Object.keys(en).length === 0 || Object.keys(fr).length === 0 || Object.keys(es).length === 0) throw new Error("passport-held: empty en/frHeld/esHeld dictionary");
      out.push({ id, referenceLocale: "en", targetLocales: ["fr", "es"], locales: { en, fr, es } });
    }
  }
  return out;
}

/** Load the committed baseline JSON; throws on malformed or missing file. */
export function loadBaseline(filePath = DEFAULT_BASELINE_PATH) {
  let text;
  try {
    text = readFileSync(filePath, "utf8");
  } catch (err) {
    throw new Error(`cannot read baseline ${filePath} (${err.message})`);
  }
  try {
    return JSON.parse(text);
  } catch (err) {
    throw new Error(`baseline ${filePath}: invalid JSON (${err.message})`);
  }
}

/* ------------------------------------------------------------------- output */

function formatTable(report, verdict) {
  const lines = [];
  lines.push("W583-D1 i18n extra-placeholder ratchet — a target placeholder token absent from its reference string fails");
  lines.push("");
  lines.push("catalogue         locale  ref  checked  extra  missing  unknown");
  for (const c of report.catalogues) {
    for (const [locale, loc] of Object.entries(c.locales)) {
      lines.push(`${c.id.padEnd(17)} ${locale.padEnd(6)} ${String(c.referenceLocale).padEnd(4)} ${String(loc.checkedKeys).padStart(7)} ${String(loc.extraCount).padStart(6)} ${String(loc.missingCount).padStart(8)} ${String(loc.unknownKeyCount).padStart(8)}`);
    }
  }
  lines.push("");
  lines.push(`EXTRA placeholders by locale: ${Object.entries(report.totalsByLocale).map(([l, t]) => `${l}=${t.extraCount}`).join(", ")}`);
  lines.push(`MISSING placeholders by locale (reported separately, informational, not gated): ${Object.entries(report.totalsByLocale).map(([l, t]) => `${l}=${t.missingCount}`).join(", ")}`);
  lines.push(`baseline: ${verdict.baselineEntries} entries (active ${verdict.activeBaselineEntries}, stale ${verdict.staleBaseline.length})`);
  if (verdict.baselined.length) {
    lines.push("");
    lines.push("KNOWN (baselined) extra placeholders:");
    for (const f of verdict.baselined) lines.push(`  [known] ${f.catalogue}/${f.locale} ${f.key} token ${JSON.stringify(f.token)} (reference ${f.referenceKey}: ${f.referenceTokens.join(", ") || "none"})`);
  }
  if (verdict.unbaselined.length) {
    lines.push("");
    lines.push("NEW (unbaselined) extra placeholders:");
    for (const f of verdict.unbaselined) lines.push(`  [FAIL] ${f.catalogue}/${f.locale} ${f.key} token ${JSON.stringify(f.token)} not in reference ${f.referenceKey} [${f.referenceTokens.join(", ") || "none"}]`);
  }
  if (verdict.staleBaseline.length) {
    lines.push("");
    lines.push("STALE baseline entries (offender no longer present; remove the entry — allowed shrink-only):");
    for (const e of verdict.staleBaseline) lines.push(`  [stale] ${e.catalogue}/${e.locale} ${e.key} token ${JSON.stringify(e.token)}`);
  }
  const missingSamples = [];
  for (const c of report.catalogues) for (const [locale, loc] of Object.entries(c.locales)) for (const f of loc.missing) missingSamples.push(`${c.id}/${locale} ${f.key} missing ${JSON.stringify(f.token)}`);
  if (missingSamples.length) {
    lines.push("");
    lines.push(`MISSING placeholder findings (separate class, not failing): ${missingSamples.length} (showing up to 8; use --json for all)`);
    for (const line of missingSamples.slice(0, 8)) lines.push(`  [missing] ${line}`);
  }
  lines.push("");
  lines.push(verdict.ok ? `RESULT: PASS — ${verdict.baselined.length} extra finding(s) all baselined, 0 new; ${verdict.missingCount} missing-placeholder finding(s) reported separately` : `RESULT: FAIL — ${verdict.unbaselined.length} new extra-placeholder finding(s) above the shrink-only baseline`);
  return lines.join("\n");
}

/* --------------------------------------------------------------------- CLI */

async function main(argv) {
  let ids = [...CATALOGUE_IDS];
  let baselinePath = DEFAULT_BASELINE_PATH;
  let clinicRoot = REPO_ROOT;
  let workRoot = DEFAULT_WORK_ROOT;
  let json = false;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--json") json = true;
    else if (arg === "--clinic-only") ids = ["clinic-web"];
    else if (arg === "--catalogue") {
      const value = argv[++i];
      if (!value) throw new Error("--catalogue requires a comma-separated list of catalogue ids");
      ids = value.split(",").map((s) => s.trim()).filter(Boolean);
    } else if (arg === "--baseline") {
      baselinePath = path.resolve(argv[++i] ?? "");
      if (!argv[i]) throw new Error("--baseline requires a file path");
    } else if (arg === "--clinic-root") {
      clinicRoot = path.resolve(argv[++i] ?? "");
      if (!argv[i]) throw new Error("--clinic-root requires a directory");
    } else if (arg === "--work-root") {
      workRoot = path.resolve(argv[++i] ?? "");
      if (!argv[i]) throw new Error("--work-root requires a directory");
    } else throw new Error(`unknown argument ${JSON.stringify(arg)}`);
  }
  for (const id of ids) if (!Object.hasOwn(CATALOGUE_SPECS, id)) throw new Error(`unknown catalogue "${id}" (known: ${CATALOGUE_IDS.join(", ")})`);
  if (ids.length === 0) throw new Error("no catalogue selected");
  const catalogues = await loadRealCatalogues({ clinicRoot, workRoot, ids });
  const report = checkCatalogues(catalogues);
  const baseline = loadBaseline(baselinePath);
  const verdict = checkAgainstBaseline(report, baseline);
  if (json) console.log(JSON.stringify({ baseline: path.relative(REPO_ROOT, baselinePath) || baselinePath, report, verdict }, null, 2));
  else console.log(formatTable(report, verdict));
  return verdict.ok ? 0 : 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main(process.argv.slice(2)).then(
    (code) => { process.exitCode = code; },
    (err) => { console.error(`i18n-placeholder-ratchet: ${err.message}`); process.exitCode = 2; },
  );
}
