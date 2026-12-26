import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  TARGET_LANGS, MISSING_KEY_MARKER, parseCatalogueJson, countWithJq, placeholderTokens, termsInEnglish, buildPackModel,
} from "./pay-recovery-translation-pack.mjs";

export const CONFIG_ID = "business-journey-ui-translation-v1";
export const RECORDED_CLINIC_SHA = "2c8972f41d2158d6126c34dc513bda1d41994c6e";
export const LOCALE_REL_BASE = "apps/web/src/locales";
export const EXPECTED_TERM_NAMES = ["branch", "permission", "provider", "role", "staff", "verification"];

export const BUSINESS_JOURNEY_TERMS = [
  { term: "branch", re: /\bbranch(?:es)?\b/i },
  { term: "permission", re: /\bpermissions?\b/i },
  { term: "provider", re: /\bproviders?\b/i },
  { term: "role", re: /\broles?\b/i },
  { term: "staff", re: /\bstaff\b/i },
  { term: "verification", re: /\bverifications?\b/i },
].sort((a, b) => (a.term < b.term ? -1 : a.term > b.term ? 1 : 0));

export const CLASS_F_EXCLUDED_EXACT = ["nurse.safety.timerHelp"];
export const CLASS_F_EXCLUDED_PREFIXES = ["nurse.safety."];

export const BUSINESS_JOURNEY_SURFACES = [
  {
    id: "s03-register-provider",
    journeyStep: "S03",
    label: "S03 register provider (signup screen)",
    files: ["apps/web/src/features/signup/signup-page.tsx"],
  },
  {
    id: "s05-branches",
    journeyStep: "S05",
    label: "S05 branches (clinics list and add-branch dialog)",
    files: ["apps/web/src/features/clinics/clinics-page.tsx", "apps/web/src/features/clinics/add-clinic-dialog.tsx"],
  },
  {
    id: "s06-staff",
    journeyStep: "S06",
    label: "S06 staff and permissions (admin organisation users panel)",
    files: ["apps/web/src/features/admin/admin-org-users-panel.tsx"],
  },
];

const T_CALL_RE = /(?<![\w$.])t\(/g;
const T_LITERAL_RE = /(?<![\w$.])t\(\s*(["'])([^"']+)\1/g;

export function isExcludedClassFKey(key) {
  const k = String(key);
  return CLASS_F_EXCLUDED_EXACT.includes(k) || CLASS_F_EXCLUDED_PREFIXES.some((p) => k.startsWith(p));
}

export function extractLiteralTKeys(tsSource) {
  const text = String(tsSource);
  const totalCalls = (text.match(T_CALL_RE) ?? []).length;
  const found = new Set();
  let literalMatches = 0;
  for (const m of text.matchAll(T_LITERAL_RE)) {
    literalMatches += 1;
    found.add(m[2]);
  }
  const included = [];
  const excluded = [];
  for (const k of [...found].sort()) {
    if (isExcludedClassFKey(k)) excluded.push(k);
    else included.push(k);
  }
  return {
    keys: included,
    excludedClassFKeys: excluded,
    totalTCallCount: totalCalls,
    literalTMatchCount: literalMatches,
    nonLiteralTCallCount: Math.max(0, totalCalls - literalMatches),
  };
}

export function getBySegments(obj, segs) {
  let cur = obj;
  for (const s of segs) {
    if (cur === null || typeof cur !== "object" || !Object.prototype.hasOwnProperty.call(cur, s)) return undefined;
    cur = cur[s];
  }
  return cur;
}

export function flattenEn(enCat, keys) {
  const out = {};
  for (const k of keys) {
    const v = getBySegments(enCat, k.split("."));
    if (typeof v !== "string") throw new Error(`EN_KEY_MISSING_OR_NONSTRING:${k}`);
    out[k] = v;
  }
  return out;
}

export function flattenTargetPresent(cat, keys) {
  const out = {};
  for (const k of keys) {
    const v = getBySegments(cat, k.split("."));
    if (typeof v === "string") out[k] = v;
  }
  return out;
}

export function jqRawLeafCount(jsonText, pathsArray) {
  const out = execFileSync("jq", ["--argjson", "paths", JSON.stringify(pathsArray), '[$paths[] as $p | getpath($p) | select(type == "string")] | length'], {
    input: jsonText, encoding: "utf8", maxBuffer: 16 * 1024 * 1024,
  }).trim();
  const n = Number(out);
  if (!Number.isInteger(n) || n < 0) throw new Error(`JQ_RAW_COUNT_INVALID:${out}`);
  return n;
}

export function assertCountsMatch(label, methodA, methodB) {
  if (methodA !== methodB) throw new Error(`COUNT_MISMATCH_${label}: Object.keys=${methodA} jq=${methodB}`);
  return methodA;
}

export function deriveSourceReviewStatus(i18nTs, criticalTs) {
  if (!criticalTs.includes("MACHINE_DRAFT")) throw new Error("SOURCE_STATUS_MARKER_MISSING_MACHINE_DRAFT");
  if (!i18nTs.includes("French and Spanish (W2-CL-WEB)")) throw new Error("SOURCE_STATUS_MARKER_MISSING_LATIN_CHUNK");
  return {
    ar: "no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label)",
    fr: "MACHINE_DRAFT",
    es: "MACHINE_DRAFT",
  };
}

export function defaultRepoDir() {
  return path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
}

export function collectBusinessJourneyInput({ repoDir = defaultRepoDir(), sha = RECORDED_CLINIC_SHA } = {}) {
  if (!/^[0-9a-f]{40}$/.test(sha)) throw new Error(`SHA_NOT_40_HEX:${sha}`);
  const show = (rel) => execFileSync("git", ["-C", repoDir, "show", `${sha}:${rel}`], { encoding: "utf8", maxBuffer: 32 * 1024 * 1024 });
  const cat = (lang) => parseCatalogueJson(show(`${LOCALE_REL_BASE}/${lang}.json`));
  const enFull = cat("en");
  const targetFull = { ar: cat("ar"), fr: cat("fr"), es: cat("es") };
  const reviewStatusByLang = deriveSourceReviewStatus(show("apps/web/src/lib/i18n.ts"), show("apps/web/src/lib/i18n-critical.ts"));

  const surfaces = BUSINESS_JOURNEY_SURFACES.map((spec) => {
    const keySet = new Set();
    const excludedSet = new Set();
    let nonLiteralTCallCount = 0;
    for (const f of spec.files) {
      const r = extractLiteralTKeys(show(f));
      for (const k of r.keys) keySet.add(k);
      for (const k of r.excludedClassFKeys) excludedSet.add(k);
      nonLiteralTCallCount += r.nonLiteralTCallCount;
    }
    const keys = [...keySet].sort();
    const en = flattenEn(enFull, keys);
    const targets = Object.fromEntries(TARGET_LANGS.map((l) => [l, flattenTargetPresent(targetFull[l], keys)]));
    const pathsArray = keys.map((k) => k.split("."));
    const rawJson = Object.fromEntries(["en", ...TARGET_LANGS].map((l) => [l, show(`${LOCALE_REL_BASE}/${l}.json`)]));
    const enJqRaw = jqRawLeafCount(rawJson.en, pathsArray);
    assertCountsMatch(`${spec.id}_en_raw_jq`, Object.keys(en).length, enJqRaw);
    const targetJqRaw = {};
    for (const l of TARGET_LANGS) {
      const n = jqRawLeafCount(rawJson[l], pathsArray);
      assertCountsMatch(`${spec.id}_${l}_raw_jq`, Object.keys(targets[l]).length, n);
      targetJqRaw[l] = n;
    }
    return {
      id: spec.id,
      journeyStep: spec.journeyStep,
      label: spec.label,
      repo: "mshall/kiorly-clinic",
      repoSha: sha,
      sourcePaths: [...spec.files, `${LOCALE_REL_BASE}/{en,ar,fr,es}.json`, "apps/web/src/lib/i18n.ts", "apps/web/src/lib/i18n-critical.ts"],
      statusNote: `Status read from source loader comments at SHA: fr/es carry MACHINE_DRAFT draft text; per i18n-critical.ts T3 (clinical, consent, financial, legal) keys are held out of the live fr/es store (filterCritical) and fall back to English until NATIVE_CRITICAL_APPROVED (drafts remain in catalogue JSON for review). ar has no MACHINE_DRAFT label in source and is loaded directly. Screen files listed define the exact literal t() keys included.`,
      en,
      targets,
      reviewStatusByLang,
      meta: {
        nonLiteralTCallCount,
        excludedClassFCount: excludedSet.size,
        jqRawEnCount: enJqRaw,
        jqRawTargetCount: targetJqRaw,
      },
    };
  });
  return { surfaces };
}

export function sha256Hex(text) {
  return crypto.createHash("sha256").update(text).digest("hex");
}

export function journeyTermsForText(text) {
  return termsInEnglish(text, BUSINESS_JOURNEY_TERMS);
}

function buildTermGlossary(targets, enKeys, rowsByKeyEn) {
  return BUSINESS_JOURNEY_TERMS.map(({ term, re }) => {
    const keys = enKeys.filter((k) => re.test(rowsByKeyEn[k]));
    const perLang = {};
    for (const l of TARGET_LANGS) {
      const t = targets[l];
      const vals = keys.map((k) => (Object.prototype.hasOwnProperty.call(t, k) ? String(t[k]) : MISSING_KEY_MARKER));
      perLang[l] = [...new Set(vals)].sort();
    }
    return { term, keys, perLang };
  });
}

export function buildBusinessJourneyModel(input) {
  const core = buildPackModel(input);
  const metaById = new Map(input.surfaces.map((s) => [s.id, { meta: s.meta, journeyStep: s.journeyStep, repoSha: s.repoSha, en: s.en, targets: s.targets }]));
  const surfaces = core.surfaces.map((s) => {
    const extra = metaById.get(s.id);
    if (!extra || !extra.meta) throw new Error(`SURFACE_META_MISSING:${s.id}`);
    const enKeys = Object.keys(extra.en).sort();
    return {
      ...s,
      journeyStep: extra.journeyStep,
      meta: extra.meta,
      termGlossary: buildTermGlossary(extra.targets, enKeys, extra.en),
    };
  });
  return { surfaces };
}

function escapeCell(v) {
  return String(v).replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
}

function listOrNone(arr) {
  return arr.length ? arr.map((x) => `\`${x}\``).join(", ") : "none";
}

export function assertPackInvariants(model, md) {
  if (model.surfaces.length !== BUSINESS_JOURNEY_SURFACES.length) throw new Error("SURFACE_COUNT_CHANGED");
  const names = BUSINESS_JOURNEY_TERMS.map((t) => t.term);
  if (JSON.stringify(names) !== JSON.stringify(EXPECTED_TERM_NAMES)) throw new Error(`TERMS_CHANGED:${names.join(",")}`);
  for (const s of model.surfaces) {
    assertCountsMatch(`${s.id}_enA_vs_jq`, s.enKeyCount, s.enJqCount);
    assertCountsMatch(`${s.id}_enA_vs_rawjq`, s.enKeyCount, s.meta.jqRawEnCount);
    for (const ls of s.langSummaries) {
      assertCountsMatch(`${s.id}_${ls.lang}_A_vs_jq`, ls.targetScriptCount, ls.targetJqCount);
      assertCountsMatch(`${s.id}_${ls.lang}_A_vs_rawjq`, ls.targetScriptCount, s.meta.jqRawTargetCount[ls.lang]);
    }
    for (const l of TARGET_LANGS) {
      const st = s.statusByLang[l];
      if (l === "fr" || l === "es") {
        if (st !== "MACHINE_DRAFT") throw new Error(`TARGET_STATUS_NOT_SOURCE_DRAFT:${s.id}:${l}:${st}`);
      } else if (st !== "no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label)") {
        throw new Error(`AR_STATUS_CHANGED:${s.id}:${st}`);
      }
      for (const r of s.tablesByLang[l]) {
        if (isExcludedClassFKey(r.key)) throw new Error(`CLASS_F_KEY_IN_ROWS:${r.key}`);
        if (r.reviewer !== "" || r.date !== "" || r.decision !== "") throw new Error(`REVIEW_COLUMN_FILLED:${r.key}`);
      }
    }
  }
  let reviewRowLines = 0;
  for (const line of md.split("\n")) {
    if (line.startsWith("| `nurse.safety.")) throw new Error(`CLASS_F_ROW_RENDERED:${line.slice(0, 40)}`);
    if (line.endsWith("|  |  |  |")) {
      reviewRowLines += 1;
      if (!line.startsWith("| `") || (line.match(/(?<!\\)\|/g) ?? []).length !== 10) throw new Error(`REVIEW_ROW_COLUMN_COUNT:${line.slice(0, 60)}`);
      for (const forbidden of ["| REVIEWED |", "| SOURCE_APPROVED |", "| NATIVE_CRITICAL_APPROVED |"]) {
        if (line.includes(forbidden)) throw new Error(`ROW_MARKED_REVIEWED:${forbidden}`);
      }
    }
  }
  if (reviewRowLines !== model.surfaces.reduce((acc, s) => acc + s.enKeyCount * TARGET_LANGS.length, 0)) {
    throw new Error(`REVIEW_ROW_TOTAL_MISMATCH:${reviewRowLines}`);
  }
  return true;
}

export function renderBusinessJourneyPack(model) {
  const lines = [];
  lines.push("# Business journey UI translation review pack (W592-K4)");
  lines.push("");
  lines.push("**Nothing in this pack is a review.** Every row's Reviewer, Date and Decision columns are intentionally empty. This pack edits no string, changes no catalogue and sets no string or key to reviewed. All target statuses are the source-stated statuses only.");
  lines.push("");
  lines.push("## 1. Scope, exclusions and deterministic reproduction");
  lines.push("");
  lines.push("Inventory covers ONLY the literal static `t(\"...\")` / `t('...')` keys (not preceded by `.` or an identifier character) in the named screen source files below, resolved to dotted string leaves in `apps/web/src/locales/en.json`. Dynamic/non-literal `t()` calls (variables or templates) are counted and reported per surface as NOT inventoried. Class F clinical-safety keys under `nurse.safety.` (including `nurse.safety.timerHelp`) are explicitly excluded and never appear as review rows.");
  lines.push("");
  lines.push(`Default recorded Clinic SHA is pinned in \`RECORDED_CLINIC_SHA\` = \`${model.surfaces[0]?.repoSha ?? ""}\`, so two runs of the command below produce identical bytes (no timestamps in output, sorted keys, terms and strings):`);
  lines.push("");
  lines.push("```bash");
  lines.push("node scripts/business-journey-translation-pack.config.mjs --write _docs/i18n-fr-es/BUSINESS_JOURNEY_UI_TRANSLATION_REVIEW_PACK.md");
  lines.push("```");
  lines.push("");
  lines.push("The K6 generator core `scripts/pay-recovery-translation-pack.mjs` is NOT modified: this config imports its pure helpers (`buildPackModel`, `countWithJq`, `placeholderTokens`, `termsInEnglish`, `parseCatalogueJson`) and adds the K4 surface selection, K4 six-term glossary, source-status mapping and `jq` raw-file count verification.");
  lines.push("");
  lines.push("| Journey step | Surface | Screen files read at recorded SHA | Literal en keys | Non-literal t() calls (not inventoried) | Class F keys excluded (count) |");
  lines.push("|---|---|---|---|---|---|");
  for (const s of model.surfaces) {
    const files = BUSINESS_JOURNEY_SURFACES.find((x) => x.id === s.id)?.files ?? [];
    lines.push(`| ${escapeCell(s.journeyStep)} | ${escapeCell(s.label)} | ${files.map((f) => `\`${escapeCell(f)}\``).join("<br>")} | ${s.enKeyCount} | ${s.meta.nonLiteralTCallCount} | ${s.meta.excludedClassFCount} |`);
  }
  lines.push("");
  lines.push("## 2. Recorded source SHAs");
  lines.push("");
  lines.push("| Surface | Repo | Recorded `origin/main` SHA | Source files |");
  lines.push("|---|---|---|---|");
  for (const s of model.surfaces) {
    lines.push(`| ${escapeCell(s.label)} | \`${escapeCell(s.repo)}\` | \`${s.repoSha}\` | ${s.sourcePaths.map((p) => `\`${escapeCell(p)}\``).join("<br>")} |`);
  }
  lines.push("");
  lines.push("## 3. Source-stated status and reviewer qualification gate");
  lines.push("");
  for (const s of model.surfaces) {
    lines.push(`- **${escapeCell(s.label)}**: ${escapeCell(s.statusNote)}`);
  }
  lines.push("- Review must be done by qualified human reviewers for **Arabic**, **French** and **Spanish** (clinical/business terminology per row's class; class F financial/legal/clinical items stay on the class F human list). Machine review is not human review. Reviewers write their handle, UTC date and `APPROVE` / `CHANGE: ...` in **Reviewer**, **Date**, **Decision** through their own PR later; no status is flipped in this pack.");
  lines.push("");
  lines.push("## 4. Key-count summary: Object.keys vs independent jq on raw JSON at recorded SHA");
  lines.push("");
  lines.push("Method A is `Object.keys` on the flat selected dictionaries (`en` count = inventoried English keys; `target` count = keys present as strings in target). Method B is `jq --argjson paths <segment arrays> '[$paths[] as $p | getpath($p) | select(type == \"string\")] | length'` run on the RAW catalogue JSON from `git show <sha>:apps/web/src/locales/<lang>.json`. K6's `countWithJq` (`jq length` on the flat dict) is a third check inside `buildPackModel`. All three must be equal or generation fails.");
  lines.push("");
  lines.push("| Surface | Language | en Object.keys (A) | en jq raw (B) | target Object.keys (A) | target jq raw (B) | missing in target | extra in target | Source status for language |");
  lines.push("|---|---|---|---|---|---|---|---|---|");
  for (const s of model.surfaces) {
    for (const ls of s.langSummaries) {
      lines.push(`| ${escapeCell(s.label)} | \`${ls.lang}\` | ${ls.enScriptCount} | ${s.meta.jqRawEnCount} | ${ls.targetScriptCount} | ${s.meta.jqRawTargetCount[ls.lang]} | ${ls.missingCount} | ${ls.extraCount} | ${escapeCell(s.statusByLang[ls.lang])} |`);
    }
  }
  lines.push("");
  lines.push("## 5. Journey term glossary (provider, branch, staff, role, permission, verification)");
  for (const s of model.surfaces) {
    lines.push("");
    lines.push(`### ${escapeCell(s.label)}`);
    lines.push("");
    lines.push("| Term (en) | Matching key count | Matching keys | Current ar strings | Current fr strings | Current es strings |");
    lines.push("|---|---|---|---|---|---|");
    for (const g of s.termGlossary) {
      lines.push(`| \`${g.term}\` | ${g.keys.length} | ${listOrNone(g.keys)} | ${g.perLang.ar.length && g.keys.length ? g.perLang.ar.map(escapeCell).join("<br>") : "none"} | ${g.perLang.fr.length && g.keys.length ? g.perLang.fr.map(escapeCell).join("<br>") : "none"} | ${g.perLang.es.length && g.keys.length ? g.perLang.es.map(escapeCell).join("<br>") : "none"} |`);
    }
  }
  lines.push("");
  lines.push("## 6. Per-surface, per-language review sheets (review columns intentionally empty)");
  for (const s of model.surfaces) {
    for (const l of TARGET_LANGS) {
      lines.push("");
      lines.push(`### ${escapeCell(s.label)} — \`${l}\` (${s.tablesByLang[l].length} rows, source status \`${escapeCell(s.statusByLang[l])}\`)`);
      lines.push("");
      lines.push("| Key | English source | Current target | Source status | Placeholders (en / target) | Journey terms (en) | Reviewer | Date | Decision |");
      lines.push("|---|---|---|---|---|---|---|---|---|");
      for (const r of s.tablesByLang[l]) {
        const ph = r.placeholdersEn.length || r.placeholdersTarget.length ? `en:${listOrNone(r.placeholdersEn)} -> target:${listOrNone(r.placeholdersTarget)}` : "none";
        const terms = journeyTermsForText(r.enText);
        const tCell = terms.length ? terms.join(", ") : "none";
        lines.push(`| \`${escapeCell(r.key)}\` | ${escapeCell(r.enText)} | ${escapeCell(r.targetText)} | ${escapeCell(r.status)} | ${escapeCell(ph)} | ${escapeCell(tCell)} | ${r.reviewer} | ${r.date} | ${r.decision} |`);
      }
    }
  }
  return lines.join("\n") + "\n";
}

export function buildBusinessJourneyMarkdown(opts = {}) {
  const input = collectBusinessJourneyInput(opts);
  const model = buildBusinessJourneyModel(input);
  const md = renderBusinessJourneyPack(model);
  assertPackInvariants(model, md);
  return { model, md };
}

const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) {
  const args = process.argv.slice(2);
  const val = (flag) => { const i = args.indexOf(flag); return i >= 0 ? args[i + 1] : undefined; };
  const opts = {};
  if (val("--repo")) opts.repoDir = path.resolve(val("--repo"));
  if (val("--sha")) opts.sha = val("--sha");
  const { md, model } = buildBusinessJourneyMarkdown(opts);
  const w = val("--write");
  if (w) {
    const out = path.resolve(w);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, md);
    console.log(JSON.stringify({
      written: out, bytes: Buffer.byteLength(md, "utf8"), sha256: sha256Hex(md),
      surfaces: model.surfaces.map((s) => ({ id: s.id, enKeys: s.enKeyCount, statuses: s.statusByLang })),
    }));
  } else {
    process.stdout.write(md);
  }
}
