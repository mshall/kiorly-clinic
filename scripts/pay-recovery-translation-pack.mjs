import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { stripTypeScriptTypes } from "node:module";
import { fileURLToPath } from "node:url";

export const TARGET_LANGS = ["ar", "fr", "es"];
export const ALL_LANGS = ["en", "ar", "fr", "es"];
export const MISSING_KEY_MARKER = "MISSING_KEY_IN_TARGET";

export const GLOSSARY_TERMS = [
  { term: "appeal", re: /\bappeals?\b/i },
  { term: "approval", re: /\bapprovals?\b|\bapprove[ds]?\b|\bapproving\b/i },
  { term: "available", re: /\bavailable\b/i },
  { term: "balance", re: /\bbalances?\b/i },
  { term: "consent", re: /\bconsent\b/i },
  { term: "deduction", re: /\bdeductions?\b|\bdeducted\b|\bdeduct\b/i },
  { term: "dispute", re: /\bdisputes?\b|\bdisputed\b/i },
  { term: "hold", re: /\bholds?\b|\bheld\b/i },
  { term: "negative", re: /\bnegative\b/i },
  { term: "payout", re: /\bpayouts?\b/i },
  { term: "pending", re: /\bpending\b/i },
  { term: "reconciliation", re: /\breconcil(?:iation|ed)\b/i },
  { term: "recovery", re: /\brecover(?:y|ies|ed)\b/i },
  { term: "reference", re: /\breferences?\b/i },
  { term: "refund", re: /\brefunds?\b|\brefunded\b/i },
  { term: "reserve", re: /\breserv(?:e|es|ed)\b/i },
  { term: "statement", re: /\bstatements?\b/i },
  { term: "validation", re: /\bvalidat(?:ion|ed|e|es)\b/i },
].sort((a, b) => (a.term < b.term ? -1 : a.term > b.term ? 1 : 0));

export function parseCatalogueJson(text) {
  try {
    const v = JSON.parse(text);
    if (!v || typeof v !== "object" || Array.isArray(v)) throw new Error("root must be an object");
    return v;
  } catch (err) {
    throw new Error(`INVALID_JSON_CATALOGUE: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export function countWithJq(dict) {
  const input = JSON.stringify(dict);
  const out = execFileSync("jq", ["length"], { input, encoding: "utf8", maxBuffer: 10 * 1024 * 1024 }).trim();
  const n = Number(out);
  if (!Number.isInteger(n) || n < 0) throw new Error(`JQ_COUNT_INVALID: ${out}`);
  return n;
}

export function placeholderTokens(text) {
  const m = String(text).match(/\{\{[^}]+\}\}|\{[^{}]+\}/g) ?? [];
  return [...new Set(m)].sort();
}

export function termsInEnglish(text, terms = GLOSSARY_TERMS) {
  const s = String(text);
  return terms.filter((t) => t.re.test(s)).map((t) => t.term).sort();
}

export function parseBmLabelsModule(tsText) {
  const stripped = stripTypeScriptTypes(tsText, { mode: "strip" }).replace(/\bexport\s+(const|function|class)\b/g, "$1");
  let collected = null;
  vm.runInNewContext(`${stripped}\n;__collect({ PROVIDER_PAY_LABELS, PROVIDER_PAY_LABELS_REVIEW_STATUS });`, {
    __collect: (v) => { collected = v; },
  }, { timeout: 2000 });
  if (!collected || !collected.PROVIDER_PAY_LABELS || !collected.PROVIDER_PAY_LABELS_REVIEW_STATUS) {
    throw new Error("BM_LABELS_EXPORTS_MISSING");
  }
  return { labels: collected.PROVIDER_PAY_LABELS, reviewStatus: collected.PROVIDER_PAY_LABELS_REVIEW_STATUS };
}

export function extractOpsBundleReviewStatus(contractTs) {
  const m = contractTs.match(/BUNDLE_REVIEW_STATUS[^\n]*=\s*\{([^}]+)\}/);
  if (!m) throw new Error("OPS_BUNDLE_REVIEW_STATUS_NOT_FOUND");
  const body = m[1];
  const out = {};
  for (const lang of ALL_LANGS) {
    const r = body.match(new RegExp(`\\b${lang}:\\s*"([A-Z_]+)"`));
    if (!r) throw new Error(`OPS_REVIEW_STATUS_MISSING_${lang}`);
    out[lang] = r[1];
  }
  return out;
}

export function buildPackModel(input) {
  const surfaces = input.surfaces.map((s) => {
    const enKeys = Object.keys(s.en).sort();
    const enJqCount = countWithJq(s.en);
    const langSummaries = [];
    const tablesByLang = {};
    const statusByLang = {};
    for (const lang of TARGET_LANGS) {
      const tDict = s.targets[lang];
      if (!tDict || typeof tDict !== "object") throw new Error(`TARGET_DICT_MISSING_${s.id}_${lang}`);
      const targetScriptCount = Object.keys(tDict).length;
      const targetJqCount = countWithJq(tDict);
      const status = s.reviewStatusByLang[lang];
      statusByLang[lang] = status;
      const rows = enKeys.map((k) => {
        const present = Object.prototype.hasOwnProperty.call(tDict, k) && typeof tDict[k] === "string";
        const targetText = present ? tDict[k] : MISSING_KEY_MARKER;
        return {
          key: k,
          enText: String(s.en[k]),
          targetText: String(targetText),
          status,
          placeholdersEn: placeholderTokens(s.en[k]),
          placeholdersTarget: present ? placeholderTokens(tDict[k]) : [],
          terms: termsInEnglish(s.en[k]),
          reviewer: "",
          date: "",
          decision: "",
          missing: !present,
        };
      });
      const missingCount = rows.filter((r) => r.missing).length;
      const extraCount = Object.keys(tDict).filter((k) => !Object.prototype.hasOwnProperty.call(s.en, k)).length;
      langSummaries.push({ lang, enScriptCount: enKeys.length, enJqCount, targetScriptCount, targetJqCount, missingCount, extraCount });
      tablesByLang[lang] = rows;
    }
    const glossary = GLOSSARY_TERMS.map(({ term, re }) => {
      const keys = enKeys.filter((k) => re.test(String(s.en[k])));
      if (!keys.length) return null;
      const perLang = {};
      for (const lang of TARGET_LANGS) {
        const tDict = s.targets[lang];
        const vals = keys.map((k) => (Object.prototype.hasOwnProperty.call(tDict, k) ? String(tDict[k]) : MISSING_KEY_MARKER));
        perLang[lang] = [...new Set(vals)].sort();
      }
      return { term, keys, perLang };
    }).filter(Boolean);

    return {
      id: s.id,
      label: s.label,
      repo: s.repo,
      repoSha: s.repoSha,
      sourcePaths: s.sourcePaths,
      statusNote: s.statusNote ?? "",
      enKeyCount: enKeys.length,
      enJqCount,
      langSummaries,
      tablesByLang,
      statusByLang,
      glossary,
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

export function renderPackMarkdown(model) {
  const lines = [];
  lines.push("# Pay recovery UI translation review pack (W585-K6)");
  lines.push("");
  lines.push("**Nothing in this pack is a review.** Every row's Reviewer, Date and Decision columns are intentionally empty. This script and document review, edit or approve **no** string, and set **no** string to reviewed. No source catalogue was modified.");
  lines.push("");
  lines.push("## 1. Source SHAs and retrieval (immutable `git show <sha>:<path>`)");
  lines.push("");
  lines.push("All catalogue content was read via `git show <full-sha>:<path>` at the exact `origin/main` commit recorded below. Regenerate with `node scripts/pay-recovery-translation-pack.mjs --write _docs/i18n-fr-es/PAY_RECOVERY_UI_TRANSLATION_REVIEW_PACK.md` (output is deterministic: no timestamps inside the file, sorted keys and terms).");
  lines.push("");
  lines.push("| Surface | Repo | Recorded `origin/main` SHA | Source files | Source status basis |");
  lines.push("|---|---|---|---|---|");
  for (const s of model.surfaces) {
    lines.push(`| ${escapeCell(s.label)} | \`${escapeCell(s.repo)}\` | \`${s.repoSha}\` | ${s.sourcePaths.map((p) => `\`${escapeCell(p)}\``).join("<br>")} | ${escapeCell(s.statusNote)} |`);
  }
  lines.push("");
  lines.push("## 2. Who must review (qualification gate)");
  lines.push("");
  lines.push("- Reviewer must be a **qualified human reviewer in financial and legal terminology** for the target language: **Arabic** financial and legal terminology, **French** financial and legal terminology and **Spanish** financial and legal terminology (one qualified person per language or joint sign-off per row).");
  lines.push("- Review is class F financial/legal copy: machine review is never human review. Reviewer enters name/handle in **Reviewer**, UTC date in **Date** and explicit decision (`APPROVE` or `CHANGE: ...`) in **Decision** directly in source files later through their own PR — never by flipping a status here. Terms in section 3 let the reviewer confirm each financial/legal term once per surface before reviewing rows.");
  lines.push("");
  lines.push("## 3. Key-count summary and independent second-method count");
  lines.push("");
  lines.push("Method A is `Object.keys` in this script; Method B is `jq length` run on the same SHA's language JSON. Both numbers are shown and must be equal. `missing` counts English keys absent in target (rendered as rows with `" + MISSING_KEY_MARKER + "`); `extra` counts target-only keys.");
  lines.push("");
  lines.push("| Surface | Language | en Object.keys (A) | en jq length (B) | target Object.keys (A) | target jq length (B) | missing | extra | Source status for language |");
  lines.push("|---|---|---|---|---|---|---|---|---|");
  for (const s of model.surfaces) {
    for (const ls of s.langSummaries) {
      lines.push(`| ${escapeCell(s.label)} | \`${ls.lang}\` | ${ls.enScriptCount} | ${ls.enJqCount} | ${ls.targetScriptCount} | ${ls.targetJqCount} | ${ls.missingCount} | ${ls.extraCount} | ${escapeCell(s.statusByLang[ls.lang])} |`);
    }
  }
  lines.push("");
  lines.push("## 4. Financial and legal term glossary (current translations used on matching keys)");
  for (const s of model.surfaces) {
    lines.push("");
    lines.push(`### ${escapeCell(s.label)}`);
    lines.push("");
    lines.push("| Term (en) | Keys containing term | Current ar strings used | Current fr strings used | Current es strings used |");
    lines.push("|---|---|---|---|---|");
    for (const g of s.glossary) {
      lines.push(`| \`${g.term}\` | ${g.keys.map((k) => `\`${escapeCell(k)}\``).join(", ")} | ${g.perLang.ar.map(escapeCell).join("<br>")} | ${g.perLang.fr.map(escapeCell).join("<br>")} | ${g.perLang.es.map(escapeCell).join("<br>")} |`);
    }
  }
  lines.push("");
  lines.push("## 5. Per-surface, per-language key review sheets (review columns intentionally empty)");
  for (const s of model.surfaces) {
    for (const lang of TARGET_LANGS) {
      lines.push("");
      lines.push(`### ${escapeCell(s.label)} — \`${lang}\` (${s.tablesByLang[lang].length} rows, source status \`${escapeCell(s.statusByLang[lang])}\`)`);
      lines.push("");
      lines.push("| Key | English source | Current target | Source status | Placeholders (en / target) | Financial/legal terms (en) | Reviewer | Date | Decision |");
      lines.push("|---|---|---|---|---|---|---|---|---|");
      for (const r of s.tablesByLang[lang]) {
        const ph = r.placeholdersEn.length || r.placeholdersTarget.length ? `en:${listOrNone(r.placeholdersEn)} -> target:${listOrNone(r.placeholdersTarget)}` : "none";
        const terms = r.terms.length ? r.terms.join(", ") : "none";
        lines.push(`| \`${escapeCell(r.key)}\` | ${escapeCell(r.enText)} | ${escapeCell(r.targetText)} | ${escapeCell(r.status)} | ${escapeCell(ph)} | ${escapeCell(terms)} | ${r.reviewer} | ${r.date} | ${r.decision} |`);
      }
    }
  }
  lines.push("");
  return lines.join("\n") + "\n";
}

export function collectRealInput(gitDirs = {}) {
  const clinicDir = gitDirs.clinic ?? "/Users/shall/Documents/Peraonal/Work/kiorly-clinics-management";
  const bmDir = gitDirs.bm ?? "/Users/shall/Documents/Peraonal/Work/kfb-business-mobile";
  const mkDir = gitDirs.mk ?? "/Users/shall/Documents/Peraonal/Work/kiorly-marketplace";

  const show = (dir, sha, rel) => execFileSync("git", ["-C", dir, "show", `${sha}:${rel}`], { encoding: "utf8", maxBuffer: 20 * 1024 * 1024 });
  const rev = (dir) => execFileSync("git", ["-C", dir, "rev-parse", "origin/main"], { encoding: "utf8" }).trim();

  const clSha = rev(clinicDir);
  const clBase = "apps/web/src/features/pay-recovery";
  const clEn = parseCatalogueJson(show(clinicDir, clSha, `${clBase}/pay-recovery-strings.en.json`));
  const clAr = parseCatalogueJson(show(clinicDir, clSha, `${clBase}/pay-recovery-strings.ar.json`));
  const clFr = parseCatalogueJson(show(clinicDir, clSha, `${clBase}/pay-recovery-strings.fr.json`));
  const clEs = parseCatalogueJson(show(clinicDir, clSha, `${clBase}/pay-recovery-strings.es.json`));
  const clI18nSrc = show(clinicDir, clSha, `${clBase}/pay-recovery-i18n.ts`);
  const clFrEsDraft = /French and Spanish MACHINE_DRAFT/.test(clI18nSrc);
  if (!clFrEsDraft) throw new Error("CLINIC_I18N_DRAFT_COMMENT_MISSING");

  const bmSha = rev(bmDir);
  const bmLabelsSrc = show(bmDir, bmSha, "src/lib/providerPayLabels.ts");
  const bm = parseBmLabelsModule(bmLabelsSrc);

  const mkSha = rev(mkDir);
  const mkBaseRaw = parseCatalogueJson(show(mkDir, mkSha, "apps/ops/src/i18n/payRecovery.json"));
  const mkFrRaw = parseCatalogueJson(show(mkDir, mkSha, "apps/ops/src/i18n/fr/payRecovery.json"));
  const mkEsRaw = parseCatalogueJson(show(mkDir, mkSha, "apps/ops/src/i18n/es/payRecovery.json"));
  const mkContractSrc = show(mkDir, mkSha, "apps/ops/src/i18n/contract.ts");
  const mkStatus = extractOpsBundleReviewStatus(mkContractSrc);

  return {
    surfaces: [
      {
        id: "clinic-web",
        label: "Clinic web (`apps/web` ProviderPayRecoveryPage)",
        repo: "mshall/kiorly-clinic",
        repoSha: clSha,
        sourcePaths: [`${clBase}/pay-recovery-strings.{en,ar,fr,es}.json`, `${clBase}/pay-recovery-i18n.ts`],
        statusNote: "pay-recovery-i18n.ts labels fr and es chunks `MACHINE_DRAFT`; ar and en carry no review-status label in that source file (PR #700 context reported machine-drafted strings; reviewer must verify ar as well)",
        en: clEn,
        targets: { ar: clAr, fr: clFr, es: clEs },
        reviewStatusByLang: { ar: "not stated in source file", fr: "MACHINE_DRAFT", es: "MACHINE_DRAFT" },
      },
      {
        id: "business-mobile",
        label: "Business mobile (`kiorly-business-mobile` provider recovery labels)",
        repo: "mshall/kiorly-business-mobile",
        repoSha: bmSha,
        sourcePaths: ["src/lib/providerPayLabels.ts"],
        statusNote: "source exports `PROVIDER_PAY_LABELS_REVIEW_STATUS` explicitly (all four locales `MACHINE_DRAFT`)",
        en: bm.labels.en,
        targets: { ar: bm.labels.ar, fr: bm.labels.fr, es: bm.labels.es },
        reviewStatusByLang: { ar: bm.reviewStatus.ar, fr: bm.reviewStatus.fr, es: bm.reviewStatus.es },
      },
      {
        id: "marketplace-ops",
        label: "Marketplace ops (`apps/ops` pay-recovery screens)",
        repo: "mshall/kiorly-marketplace",
        repoSha: mkSha,
        sourcePaths: ["apps/ops/src/i18n/payRecovery.json", "apps/ops/src/i18n/fr/payRecovery.json", "apps/ops/src/i18n/es/payRecovery.json", "apps/ops/src/i18n/contract.ts"],
        statusNote: "source `BUNDLE_REVIEW_STATUS` in contract.ts is bundle-level (`ar: SOURCE_APPROVED`, `fr/es: MACHINE_DRAFT`); U11 PR #583 added payRecovery strings later and reported them machine-drafted, so ar needs reviewer attention despite bundle label — shown exactly as source states",
        en: mkBaseRaw.en.recoveryDesk,
        targets: { ar: mkBaseRaw.ar.recoveryDesk, fr: mkFrRaw.recoveryDesk, es: mkEsRaw.recoveryDesk },
        reviewStatusByLang: { ar: mkStatus.ar, fr: mkStatus.fr, es: mkStatus.es },
      },
    ],
  };
}

const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) {
  const args = process.argv.slice(2);
  const writeIdx = args.indexOf("--write");
  const model = buildPackModel(collectRealInput());
  const md = renderPackMarkdown(model);
  if (writeIdx >= 0 && args[writeIdx + 1]) {
    const out = path.resolve(args[writeIdx + 1]);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, md);
    console.log(JSON.stringify({ written: out, bytes: Buffer.byteLength(md, "utf8"), sha256: crypto.createHash("sha256").update(md).digest("hex") }));
  } else {
    process.stdout.write(md);
  }
}
