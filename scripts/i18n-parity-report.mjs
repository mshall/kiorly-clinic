/**
 * i18n-parity-report.mjs — read-only translation parity measurement (task BK-03).
 *
 * Measures, per package and per locale, how many translation keys are missing
 * in `kiorly-ui-components` and the Clinic web app, split by flow class
 * (clinical, financial, legal, onboarding, other).
 *
 * Held (T3) determination is an exact port of the runtime filter
 * `apps/web/src/lib/i18n-critical.ts` (`isCriticalKey`, CODE-READ): those keys
 * are never served in fr/es; users see the approved English source plus the
 * `LatinReviewNotice` (see `apps/web/src/lib/i18n.ts`). Held keys are therefore
 * an intentional, signposted fallback, not a silent one. Onboarding and "other"
 * keys carry no such hold: their fr/es text is served as machine-draft.
 *
 * Machine-draft basis: `_docs/i18n-fr-es/NEEDS_NATIVE_REVIEW_QUEUE.md` states
 * every fr/es catalogue string is MACHINE_DRAFT (CODE-READ). The JSON
 * catalogues carry no per-value marker (a search finds only content words such
 * as the "Draft" status), so per-key draft status is UNVERIFIED; per-module
 * markers (MACHINE_DRAFT / NEEDS_HUMAN / REVIEW_PENDING) in inline TS sources
 * are counted separately.
 *
 * Read-only: no file writes, no network. Inline feature catalogues absent from
 * the sparse worktree are read via `git show origin/main:<path>`.
 *
 * Reproduce:  node scripts/i18n-parity-report.mjs
 * Optional:   node scripts/i18n-parity-report.mjs <path-to-kiorly-ui-components>
 */

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

const REPO_ROOT = fileURLToPath(new URL("..", import.meta.url));
const UI_COMPONENTS_ROOT =
  process.argv[2] ?? "/Users/shall/Documents/Peraonal/Work/kiorly-ui-components";
const LOCALE_DIR = "apps/web/src/locales";
const FEATURES_DIR = "apps/web/src/features";
const PACKS_TS = "src/strings/packs.ts";
const DRAFT_MARKER_RE = /MACHINE_DRAFT|NEEDS_HUMAN|REVIEW_PENDING/g;

const PLURAL_SUFFIXES = new Set(["zero", "one", "two", "few", "many", "other"]);

/* ---------------------------------------------------------------- key diff */

/** Flatten a nested catalogue object into a dot-key map of leaf values. */
export function flatten(obj, prefix = "", out = {}) {
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v !== null && typeof v === "object" && !Array.isArray(v)) flatten(v, key, out);
    else out[key] = v;
  }
  return out;
}

/** Strip a trailing ICU plural category (`daysLeft_one`, `daysLeft_many`) so
 * catalogues that use different plural-category sets still compare equal. */
export function normalizePluralKey(key) {
  const segs = key.split(".");
  const last = segs[segs.length - 1];
  const m = last.match(/^(.*)[._]([a-z]+)$/);
  if (m && PLURAL_SUFFIXES.has(m[2]) && m[1]) segs[segs.length - 1] = m[1];
  return segs.join(".");
}

/** Diff a flattened base catalogue against a flattened target catalogue.
 * Returns sorted, deterministic arrays; nothing is written. */
export function diffKeys(baseFlat, targetFlat) {
  const baseNorm = new Map();
  for (const k of Object.keys(baseFlat)) {
    const n = normalizePluralKey(k);
    if (!baseNorm.has(n)) baseNorm.set(n, k);
  }
  const targetByNorm = new Map();
  for (const k of Object.keys(targetFlat)) {
    const n = normalizePluralKey(k);
    if (!targetByNorm.has(n)) targetByNorm.set(n, k);
  }
  const targetNorm = new Set(targetByNorm.keys());
  const missingInTarget = [];
  const extraInTarget = [];
  const extraPluralVariants = [];
  const emptyInTarget = [];
  const sameValue = [];
  for (const [n, baseKey] of baseNorm) {
    if (!targetNorm.has(n)) {
      missingInTarget.push(baseKey);
      continue;
    }
    const tk = targetByNorm.get(n);
    const tv = targetFlat[tk];
    if (typeof tv !== "string" || tv.trim() === "") emptyInTarget.push(tk);
    else if (tv === baseFlat[baseKey]) sameValue.push(tk);
  }
  for (const tk of Object.keys(targetFlat)) {
    const n = normalizePluralKey(tk);
    if (baseNorm.has(n) && !Object.prototype.hasOwnProperty.call(baseFlat, tk)) {
      extraPluralVariants.push(tk);
    } else if (!baseNorm.has(n)) {
      extraInTarget.push(tk);
    }
  }
  const sort = (a) => a.sort();
  return {
    baseKeys: Object.keys(baseFlat).length,
    targetKeys: Object.keys(targetFlat).length,
    missingInTarget: sort(missingInTarget),
    extraInTarget: sort(extraInTarget),
    extraPluralVariants: sort(extraPluralVariants),
    emptyInTarget: sort(emptyInTarget),
    sameValue: sort(sameValue),
  };
}

/* ------------------------------ held rule (exact port of i18n-critical.ts)
 * CODE-READ from `apps/web/src/lib/i18n-critical.ts@origin/main`: namespaces
 * and TOKEN_CLASSES copied verbatim; `isCriticalKey` and `keyTokens` are
 * behaviour-preserving ports. A held key is never served in fr/es (the UI
 * shows the approved English source plus LatinReviewNotice).
 */

const CLINIC_NAMESPACES = [
  "lab-orders", "radiology-referrals", "identity", "plan-billing", "pay",
  "credits", "labOrders", "radiologyReferrals", "pid", "planBilling",
];

const TOKEN_CLASSES = {
  consent: ["consent", "guardian", "majority", "privacy", "terms", "gdpr", "erasure", "deletion", "withdraw"],
  financial: ["price", "pricing", "invoice", "refund", "billing", "payment", "pay", "receipt", "deposit", "fee", "charge", "balance", "statement", "settlement", "commission", "tax", "vat", "credit", "topup", "subscription", "quote", "amountdue"],
  clinical: ["diagnosis", "prescription", "rx", "erx", "dose", "dosage", "allergy", "emergency", "discharge", "finding", "findings", "laterality", "medication", "dispense", "specimen", "referral", "abnormal", "vitals", "result", "results", "critical"],
  legal: ["legal", "liability", "disclaimer", "licence", "license", "compliance"],
};

const flatSeg = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
const NS_FLAT = new Set(CLINIC_NAMESPACES.map(flatSeg));

export function keyTokens(key) {
  return key
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

/** True when the runtime T3 filter holds this key back in fr/es. Exact port. */
export function isCriticalKey(key) {
  const first = flatSeg(key.split(".")[0] ?? "");
  if (NS_FLAT.has(first)) return true;
  const tokens = new Set(keyTokens(key));
  const stems = new Set([...tokens, ...[...tokens].map((t) => t.replace(/s$/, ""))]);
  for (const list of Object.values(TOKEN_CLASSES)) {
    if (list.some((t) => stems.has(t))) return true;
  }
  return false;
}

const NAMESPACE_CLASS = {
  laborders: "clinical",
  radiologyreferrals: "clinical",
  pid: "clinical",
  identity: "legal", // consent/identity, counsel-reviewed per the queue
  planbilling: "financial",
  pay: "financial",
  credits: "financial",
};

/** Flow class of a held key under the repo rule (consent folds into legal). */
export function heldClass(key) {
  const first = flatSeg(key.split(".")[0] ?? "");
  if (NAMESPACE_CLASS[first]) return NAMESPACE_CLASS[first];
  const tokens = new Set(keyTokens(key));
  const stems = new Set([...tokens, ...[...tokens].map((t) => t.replace(/s$/, ""))]);
  for (const [cls, list] of Object.entries(TOKEN_CLASSES)) {
    if (list.some((t) => stems.has(t))) return cls === "consent" ? "legal" : cls;
  }
  return null;
}

/* --------------------------------------------- semantic flow classification
 * Extends the repo rule with documented derivations (label UNVERIFIED): the
 * financial/clinical/legal token lists are extended with obvious domain words
 * the runtime filter does NOT hold (they are served as machine-draft, which is
 * itself a finding), and the onboarding class is defined here from namespaces
 * `onboarding | signup | prearrival | mfaEnroll` plus onboarding tokens.
 */

const EXTENDED_TOKENS = {
  clinical: ["clinical", "clinic", "lab", "labs", "laboratory", "radiology", "drug", "symptom", "encounter", "treatment", "triage", "chronic", "wound", "rehab", "physio", "therapy", "nurse", "maternity", "loinc", "vitals", "result", "results", "referral", "specimen", "medication", "prescription", "diagnosis", "emergency", "discharge", "allergy", "dosage", "dose"],
  financial: ["insurance", "claim", "dunning", "installment", "expense", "cash", "accountant", "accounting", "money", "salary", "unpaid", "profit", "loss", "cost", "revenue", "payout", "discount", "fee", "deposit", "invoice", "billing", "payment", "pay", "price", "pricing", "refund", "receipt", "charge", "balance", "statement", "settlement", "commission", "tax", "vat", "credit", "topup", "subscription", "quote", "amountdue"],
  legal: ["waiver", "compliant", "datarequest", "recordshare", "minor", "minors", "retention", "statutory", "regulation", "regulatory", "consent", "guardian", "majority", "privacy", "terms", "gdpr", "erasure", "deletion", "withdraw", "legal", "liability", "disclaimer", "licence", "license", "compliance"],
};

const ONBOARDING_NAMESPACES = new Set(["onboarding", "signup", "prearrival", "mfaenroll"]);
const ONBOARDING_TOKENS = new Set(["onboarding", "welcome", "gettingstarted", "signup", "invitation", "invite"]);

/** Semantic flow class of any catalogue key: clinical | financial | legal |
 * onboarding | other. Held keys keep their repo-rule class. */
export function classify(key) {
  const first = flatSeg(key.split(".")[0] ?? "");
  if (ONBOARDING_NAMESPACES.has(first)) return "onboarding";
  const held = heldClass(key);
  if (held) return held;
  const tokens = new Set(keyTokens(key));
  const stems = new Set([...tokens, ...[...tokens].map((t) => t.replace(/s$/, ""))]);
  let onboarding = false;
  for (const [cls, list] of Object.entries(EXTENDED_TOKENS)) {
    if (list.some((t) => stems.has(t))) return cls;
  }
  for (const t of stems) if (ONBOARDING_TOKENS.has(t)) onboarding = true;
  return onboarding ? "onboarding" : "other";
}

export function countByClass(keys, classifier = classify) {
  const counts = { clinical: 0, financial: 0, legal: 0, onboarding: 0, other: 0 };
  for (const k of keys) counts[classifier(k)] += 1;
  return counts;
}

/* ----------------------------------------------------- TS object extraction */

function matchBrace(src, openIdx) {
  let depth = 0;
  let i = openIdx;
  while (i < src.length) {
    const ch = src[i];
    if (ch === '"' || ch === "'" || ch === "`") {
      i = skipString(src, i);
      continue;
    }
    if (ch === "/" && src[i + 1] === "/") {
      while (i < src.length && src[i] !== "\n") i++;
      continue;
    }
    if (ch === "/" && src[i + 1] === "*") {
      i = src.indexOf("*/", i + 2) + 2;
      if (i < 2) throw new Error("unterminated block comment");
      continue;
    }
    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) return i;
    }
    i++;
  }
  throw new Error("unbalanced braces");
}

function skipString(src, quoteIdx) {
  const quote = src[quoteIdx];
  let i = quoteIdx + 1;
  while (i < src.length) {
    if (src[i] === "\\") i += 2;
    else if (src[i] === quote) return i + 1;
    else i++;
  }
  throw new Error("unterminated string");
}

/** Minimal tolerant parser for TS object/array literals: unquoted or quoted
 * keys, string/number/boolean/null values, nesting, trailing `as` casts. */
function parseLiteral(src) {
  let i = 0;
  const ws = () => {
    for (;;) {
      while (i < src.length && /\s/.test(src[i])) i++;
      if (src[i] === "/" && src[i + 1] === "/") {
        while (i < src.length && src[i] !== "\n") i++;
      } else if (src[i] === "/" && src[i + 1] === "*") {
        i = src.indexOf("*/", i + 2) + 2;
      } else break;
    }
  };
  const skipCast = () => {
    if (!/^as\b/.test(src.slice(i))) return;
    let angle = 0;
    while (i < src.length) {
      const ch = src[i];
      if (ch === "<") angle++;
      else if (ch === ">") angle--;
      else if (angle === 0 && (ch === "," || ch === "}" || ch === "]" || ch === "\n")) return;
      i++;
    }
  };
  const parseString = (quote) => {
    let out = "";
    i++;
    while (i < src.length) {
      if (src[i] === "\\") {
        out += src[i + 1];
        i += 2;
      } else if (src[i] === quote) {
        i++;
        return out;
      } else {
        out += src[i];
        i++;
      }
    }
    throw new Error("unterminated string");
  };
  const parseKey = () => {
    ws();
    if (src[i] === '"' || src[i] === "'") return parseString(src[i]);
    const m = src.slice(i).match(/^[\w$-]+/);
    if (!m) throw new Error(`unsupported key at offset ${i}`);
    i += m[0].length;
    return m[0];
  };
  const parseObject = () => {
    const obj = {};
    i++;
    for (;;) {
      ws();
      if (src[i] === "}") {
        i++;
        return obj;
      }
      const key = parseKey();
      ws();
      if (src[i] !== ":") throw new Error(`expected ':' at offset ${i}`);
      i++;
      obj[key] = parseValue();
      ws();
      skipCast();
      ws();
      if (src[i] === ",") i++;
    }
  };
  const parseArray = () => {
    const arr = [];
    i++;
    for (;;) {
      ws();
      if (src[i] === "]") {
        i++;
        return arr;
      }
      arr.push(parseValue());
      ws();
      skipCast();
      ws();
      if (src[i] === ",") i++;
    }
  };
  const parseValue = () => {
    ws();
    const ch = src[i];
    if (ch === "{") return parseObject();
    if (ch === "[") return parseArray();
    if (ch === '"' || ch === "'" || ch === "`") return parseString(ch);
    const m = src.slice(i).match(/^(true|false|null|-?\d+(?:\.\d+)?)/);
    if (!m) throw new Error(`unsupported literal at offset ${i}`);
    i += m[0].length;
    return m[0] === "null" ? null : m[0] === "true" ? true : m[0] === "false" ? false : Number(m[0]);
  };
  return parseValue();
}

const LOCALE_KEYS = new Set(["ar", "en", "fr", "es"]);

function looksLikeLocaleRecord(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const keys = Object.keys(value);
  return keys.includes("en") && keys.every((k) => LOCALE_KEYS.has(k));
}

/** Parse the wording exports of a feature strings/i18n TS source.
 * Returns { enExports: {name: object}, localeRecords: {name: object} } where
 * enExports are `XxxEn` / `en` / `EN` object literals and localeRecords are
 * `Record<locale, strings>` maps keyed by ar/en/fr/es. */
export function parseWordings(tsSource) {
  const enExports = {};
  const localeRecords = {};
  const re = /(?:export\s+)?const\s+(\w+)\s*(?::[^=]+)?=\s*\{/g;
  let m;
  while ((m = re.exec(tsSource)) !== null) {
    const name = m[1];
    const isEnName = name.endsWith("En") || name === "en" || name === "EN";
    let value;
    try {
      const end = matchBrace(tsSource, m.index + m[0].length - 1);
      value = parseLiteral(tsSource.slice(m.index + m[0].length - 1, end + 1));
    } catch {
      continue; // unparseable export: not wording we can measure
    }
    if (!value || typeof value !== "object" || Array.isArray(value)) continue;
    if (isEnName) enExports[name] = value;
    else if (looksLikeLocaleRecord(value)) localeRecords[name] = value;
  }
  return { enExports, localeRecords };
}

/** Extract the quoted keys of a packs.ts object (`"common.close": "Close"`). */
export function parsePackKeys(tsSource, exportName) {
  const exportRe = new RegExp(`export\\s+const\\s+${exportName}\\s*(?::[^=]+)?=\\s*\\{`);
  const em = exportRe.exec(tsSource);
  if (!em) return null;
  const end = matchBrace(tsSource, em.index + em[0].length - 1);
  const body = tsSource.slice(em.index, end + 1);
  const keys = [];
  const re = /"((?:[^"\\]|\\.)+)"\s*:/g;
  let m;
  while ((m = re.exec(body)) !== null) keys.push(m[1]);
  return keys;
}

/* ------------------------------------------------------------- data sources */

function gitShow(path) {
  try {
    return execFileSync("git", ["show", `origin/main:${path}`], {
      cwd: REPO_ROOT,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      maxBuffer: 32 * 1024 * 1024,
    });
  } catch {
    return null;
  }
}

function gitLsTreeFeatures() {
  const out = execFileSync("git", ["ls-tree", "-r", "--name-only", "origin/main", "--", FEATURES_DIR], {
    cwd: REPO_ROOT,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  return out.split("\n").filter(Boolean);
}

function readJson(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

/* -------------------------------------------------------------------- report */

function perLocale(en, target, { machineDraft }) {
  const diff = diffKeys(en, target);
  const enNorm = [...new Set(Object.keys(en).map(normalizePluralKey))];
  const targetNormSet = new Set(Object.keys(target).map(normalizePluralKey));
  const present = enNorm.filter((k) => targetNormSet.has(k));
  const missingSet = new Set(diff.missingInTarget.map(normalizePluralKey));
  const emptySet = new Set(diff.emptyInTarget.map(normalizePluralKey));
  const byClass = {};
  for (const cls of ["clinical", "financial", "legal", "onboarding", "other"]) {
    const clsPresent = present.filter((k) => classify(k) === cls);
    const clsHeld = clsPresent.filter(isCriticalKey);
    byClass[cls] = {
      present: clsPresent.length,
      heldByRepoRule: clsHeld.length,
      servedMachineDraft: machineDraft ? clsPresent.length - clsHeld.length : null,
      missing: clsPresent.filter((k) => missingSet.has(k)).length,
      empty: clsPresent.filter((k) => emptySet.has(k)).length,
    };
  }
  return {
    ...diff,
    presentNormalized: present.length,
    machineDraftServedTotal: machineDraft ? present.length - present.filter(isCriticalKey).length : null,
    heldByRepoRuleTotal: present.filter(isCriticalKey).length,
    byClass,
    machineDraftBasis: machineDraft
      ? "all fr/es strings are MACHINE_DRAFT at catalogue level per NEEDS_NATIVE_REVIEW_QUEUE.md (CODE-READ); no per-value marker in the catalogue (UNVERIFIED per-key)"
      : "not applicable: ar is outside the fr/es machine-draft programme (NEEDS_NATIVE_REVIEW_QUEUE.md covers fr/es only)",
  };
}

function measureMainCatalogue() {
  const en = flatten(readJson(`${REPO_ROOT}${LOCALE_DIR}/en.json`));
  const locales = {};
  for (const loc of ["fr", "es", "ar"]) {
    const target = flatten(readJson(`${REPO_ROOT}${LOCALE_DIR}/${loc}.json`));
    locales[loc] = perLocale(en, target, { machineDraft: loc === "fr" || loc === "es" });
  }
  return { enLeaves: Object.keys(en).length, locales };
}

function measureUiComponents() {
  const src = readFileSync(`${UI_COMPONENTS_ROOT}/${PACKS_TS}`, "utf8");
  const enKeys = parsePackKeys(src, "en");
  const arKeys = parsePackKeys(src, "ar") ?? [];
  const arMissing = enKeys.filter((k) => !arKeys.includes(k));
  return {
    packsFile: `${UI_COMPONENTS_ROOT}/${PACKS_TS}`,
    packKeys: enKeys.length,
    packKeysByClass: countByClass(enKeys),
    ar: { packKeys: arKeys.length, missingVsEn: arMissing },
    // packs.ts ships en and ar only; there are no fr/es packs at all:
    fr: { packKeys: 0, missingVsEn: [...enKeys].sort() },
    es: { packKeys: 0, missingVsEn: [...enKeys].sort() },
    draftNote:
      "en/ar packs are authored shared wording (packs.ts docstring, CODE-READ); no fr/es packs exist, so every fr/es lookup falls back to English silently (no LatinReviewNotice mechanism in this package)",
  };
}

function measureInlineModules() {
  const files = gitLsTreeFeatures();
  const tsModules = files.filter((p) => /-(i18n|strings)\.ts$/.test(p));
  const modules = [];
  for (const tsPath of tsModules) {
    const base = tsPath.replace(/\.ts$/, "");
    const folder = tsPath.slice(FEATURES_DIR.length + 1).split("/")[0];
    const tsSource = gitShow(tsPath);
    if (tsSource === null) continue;
    const markers = [...new Set(tsSource.match(DRAFT_MARKER_RE) ?? [])];
    let enFlat = {};
    let localeRecord = null;
    let parseNote = "";
    try {
      const { enExports, localeRecords } = parseWordings(tsSource);
      const enNames = Object.keys(enExports);
      if (enNames.length === 0) {
        parseNote = "no wording export (registrar or key map)";
      } else {
        for (const n of enNames) Object.assign(enFlat, flatten(enExports[n]));
      }
      const recNames = Object.keys(localeRecords);
      if (recNames.length > 0) {
        localeRecord = localeRecords[recNames[0]];
        enFlat = flatten(localeRecord.en ?? {});
      }
    } catch (err) {
      parseNote = `parse error: ${err.message}`;
    }
    const frPath = `${base}.fr.json`;
    const esPath = `${base}.es.json`;
    const frSource = gitShow(frPath);
    const esSource = gitShow(esPath);
    const frFlat = localeRecord
      ? localeRecord.fr
        ? flatten(localeRecord.fr)
        : null
      : frSource
        ? flatten(JSON.parse(frSource))
        : null;
    const esFlat = localeRecord
      ? localeRecord.es
        ? flatten(localeRecord.es)
        : null
      : esSource
        ? flatten(JSON.parse(esSource))
        : null;
    const module = {
      module: base,
      folder,
      kind: Object.keys(enFlat).length > 0 || frFlat || esFlat ? "wording" : "support",
      enKeys: Object.keys(enFlat).length,
      enParseNote: parseNote,
      draftMarkersInSource: markers,
      hasFrCatalogue: frFlat !== null,
      hasEsCatalogue: esFlat !== null,
      catalogueForm: localeRecord ? "locale-record-in-ts" : "sibling-json",
    };
    if (frFlat) {
      module.fr = diffKeys(enFlat, frFlat);
      module.fr.heldByRepoRule = Object.keys(frFlat).filter((k) => isCriticalKey(`${folder}.${k}`)).length;
      module.fr.byClass = countByClass(Object.keys(frFlat).map((k) => `${folder}.${k}`));
    }
    if (esFlat) {
      module.es = diffKeys(enFlat, esFlat);
      module.es.heldByRepoRule = Object.keys(esFlat).filter((k) => isCriticalKey(`${folder}.${k}`)).length;
      module.es.byClass = countByClass(Object.keys(esFlat).map((k) => `${folder}.${k}`));
    }
    if (module.kind === "wording" && !frFlat) {
      module.frEnglishOnly = Object.keys(enFlat).length; // silent English fallback for every key
    }
    if (module.kind === "wording" && !esFlat) {
      module.esEnglishOnly = Object.keys(enFlat).length;
    }
    modules.push(module);
  }
  modules.sort((a, b) => a.module.localeCompare(b.module));
  return modules;
}

function buildReport() {
  const revision = execFileSync("git", ["rev-parse", "origin/main"], {
    cwd: REPO_ROOT,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
  const ui = measureUiComponents();
  const main = measureMainCatalogue();
  const modules = measureInlineModules();
  const wording = modules.filter((m) => m.kind === "wording");
  const support = modules.filter((m) => m.kind === "support");
  const totals = {
    wordingModules: wording.length,
    supportModules: support.length,
    enKeysInWordingModules: wording.reduce((a, m) => a + m.enKeys, 0),
    withFrCatalogue: wording.filter((m) => m.hasFrCatalogue).length,
    withEsCatalogue: wording.filter((m) => m.hasEsCatalogue).length,
    englishOnlyModules: wording.filter((m) => !m.hasFrCatalogue && !m.hasEsCatalogue).length,
    englishOnlyEnKeys: wording.filter((m) => !m.hasFrCatalogue && !m.hasEsCatalogue).reduce((a, m) => a + m.enKeys, 0),
    missingVsEn: {
      fr: wording.reduce((a, m) => a + (m.fr ? m.fr.missingInTarget.length : 0), 0),
      es: wording.reduce((a, m) => a + (m.es ? m.es.missingInTarget.length : 0), 0),
    },
  };
  return {
    task: "BK-03",
    revision,
    generatedBy: "scripts/i18n-parity-report.mjs (read-only; no writes; no network)",
    heldRuleBasis:
      "exact port of apps/web/src/lib/i18n-critical.ts isCriticalKey (CODE-READ); held keys fall back to approved English with LatinReviewNotice (apps/web/src/lib/i18n.ts)",
    classificationBasis:
      "semantic classes: repo held rule plus extended documented token lists and onboarding namespaces (derivation UNVERIFIED; canonical critical-keys.json of the workspace is not available in this environment)",
    queueCrossCheck: {
      source: "_docs/i18n-fr-es/NEEDS_NATIVE_REVIEW_QUEUE.md (22-23 Dec 2026 snapshot)",
      queueHeldOfKeys: "947 of 6,819 (UNVERIFIED rule-derived)",
      note: "held count here is MEASURED with the repo's own runtime filter at the measured revision; denominator differs from the queue snapshot by revision drift",
    },
    uiComponents: ui,
    clinicMainCatalogue: main,
    clinicInlineModules: { totals, modules },
  };
}

function printSummary(report) {
  const lines = [];
  lines.push(`i18n parity measurement (read-only) — revision ${report.revision}`);
  const ui = report.uiComponents;
  lines.push(
    `[kiorly-ui-components] en pack keys: ${ui.packKeys} | ar missing: ${ui.ar.missingVsEn.length}/${ui.packKeys}` +
      ` | fr packs: ${ui.fr.packKeys} -> missing ${ui.fr.missingVsEn.length}/${ui.packKeys}` +
      ` | es packs: ${ui.es.packKeys} -> missing ${ui.es.missingVsEn.length}/${ui.packKeys}` +
      ` | classes: ${JSON.stringify(ui.packKeysByClass)}`,
  );
  const main = report.clinicMainCatalogue;
  lines.push(`[clinic web main catalogue] en leaves: ${main.enLeaves}`);
  for (const loc of ["fr", "es", "ar"]) {
    const l = main.locales[loc];
    lines.push(
      `  ${loc}: leaves ${l.targetKeys} | missing vs en ${l.missingInTarget.length}` +
        ` | empty ${l.emptyInTarget.length} | extra plural variants ${l.extraPluralVariants.length}` +
        ` | identical to en ${l.sameValue.length} | held by repo rule ${l.heldByRepoRuleTotal}` +
        ` | served machine-draft ${l.machineDraftServedTotal}`,
    );
    lines.push(`      by class: ${JSON.stringify(l.byClass)}`);
  }
  const t = report.clinicInlineModules;
  lines.push(
    `[clinic inline feature modules] wording: ${t.totals.wordingModules} | support: ${t.totals.supportModules}` +
      ` | en keys: ${t.totals.enKeysInWordingModules} | with fr: ${t.totals.withFrCatalogue}` +
      ` | with es: ${t.totals.withEsCatalogue} | English-only modules: ${t.totals.englishOnlyModules}` +
      ` (en keys ${t.totals.englishOnlyEnKeys}) | missing vs en: fr ${t.totals.missingVsEn.fr}, es ${t.totals.missingVsEn.es}`,
  );
  for (const mod of t.modules) {
    if (mod.kind !== "wording") continue;
    lines.push(
      `  ${mod.module}: en ${mod.enKeys} (${mod.catalogueForm})` +
        ` | fr ${mod.hasFrCatalogue ? `missing ${mod.fr.missingInTarget.length} held ${mod.fr.heldByRepoRule}` : `ENGLISH-ONLY (${mod.frEnglishOnly} keys)`}` +
        ` | es ${mod.hasEsCatalogue ? `missing ${mod.es.missingInTarget.length} held ${mod.es.heldByRepoRule}` : `ENGLISH-ONLY (${mod.esEnglishOnly} keys)`}` +
        ` | markers: ${mod.draftMarkersInSource.join(",") || "none"}`,
    );
  }
  return lines.join("\n");
}

const isMain =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
  const report = buildReport();
  console.log(printSummary(report));
  console.log("\n--- JSON ---");
  console.log(JSON.stringify(report, null, 2));
}
