#!/usr/bin/env node
/**
 * Q-216 — FR/ES NEEDS_NATIVE_REVIEW pack generator (docs-only tooling).
 *
 * Reads, read-only:
 *  - apps/web/src/locales/en.json, fr.json, es.json (Clinic web catalogues)
 *  - apps/web/src/lib/i18n-critical.ts (the authoritative held-key predicate; executed, not copied)
 *  - _docs/i18n-fr-es/native-review-pack-inputs-2026-12-28.json (committed, read-only snapshot of the
 *    platform comms copy and fr/es emergency keyword lists; see the snapshot for exact provenance)
 *
 * Writes one deterministic Markdown pack per locale under _docs/i18n-fr-es/.
 * Writes no locale file, changes no flag or gate, records no approval. Every Reviewer cell is blank.
 *
 * Usage (from the Clinic repository root):
 *   node scripts/i18n-native-review-pack.mjs --check   # verify the committed packs are current (default)
 *   node scripts/i18n-native-review-pack.mjs --write   # regenerate both packs
 *   node --test scripts/i18n-native-review-pack.test.mjs
 */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import crypto from "node:crypto";
import { stripTypeScriptTypes } from "node:module";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(HERE, "..");
export const SNAPSHOT_REL = "_docs/i18n-fr-es/native-review-pack-inputs-2026-12-28.json";
export const OUTPUTS = {
  fr: "_docs/i18n-fr-es/NEEDS_NATIVE_REVIEW_PACK_FR_2026-12-28.md",
  es: "_docs/i18n-fr-es/NEEDS_NATIVE_REVIEW_PACK_ES_2026-12-28.md",
};
export const LOCALE_META = {
  fr: { name: "French", article: "French", nativeRole: "native French reader", termsConst: "EMERGENCY_TERMS_FR", guidanceField: "messageFr" },
  es: { name: "Spanish", article: "Spanish", nativeRole: "native Spanish reader", termsConst: "EMERGENCY_TERMS_ES", guidanceField: "messageEs" },
};
export const MISSING_KEY_MARKER = "MISSING_KEY_IN_TARGET";

/** Display order of the four catalogue risk classes (the order requested by Q-216). */
export const RISK_CLASS_DISPLAY = ["clinical", "consent", "financial", "legal"];
/** Primary-class precedence when a key matches several token classes (keeps one row per key). */
export const CLASS_PRECEDENCE = ["consent", "financial", "clinical", "legal"];
export const CLASS_META = {
  clinical: { label: "Clinical", nativeRole: "native clinical reader", domainOwner: "clinical lead" },
  consent: { label: "Consent", nativeRole: "native reader", domainOwner: "counsel" },
  financial: { label: "Financial", nativeRole: "native reader", domainOwner: "finance" },
  legal: { label: "Legal", nativeRole: "native reader", domainOwner: "counsel" },
  messaging: { label: "Messaging", nativeRole: "native reader", domainOwner: "none beyond the native reader" },
};
/** Domain display order for Part B (platform comms copy). */
export const COMMS_DOMAIN_DISPLAY = ["clinical", "consent", "financial", "messaging"];

/**
 * Mirror of TOKEN_CLASSES in apps/web/src/lib/i18n-critical.ts (not exported there) plus the workspace
 * universalTokenClasses lists (kiorly-workspace _docs/i18n-fr-es/critical-keys.json). Used only to group
 * an already-held key into a risk class; held membership itself is decided by the real isCriticalKey.
 */
export const TOKEN_CLASSES = {
  consent: ["consent", "guardian", "majority", "privacy", "terms", "gdpr", "erasure", "deletion", "withdraw"],
  financial: ["price", "pricing", "invoice", "refund", "billing", "payment", "pay", "receipt", "deposit", "fee", "charge", "balance", "statement", "settlement", "commission", "tax", "vat", "credit", "topup", "subscription", "quote", "amountdue"],
  clinical: ["diagnosis", "prescription", "rx", "erx", "dose", "dosage", "allergy", "emergency", "discharge", "finding", "findings", "laterality", "medication", "dispense", "specimen", "referral", "abnormal", "vitals", "result", "results", "critical"],
  legal: ["legal", "liability", "disclaimer", "licence", "license", "compliance"],
};
/** Namespace fallback only for held keys that match no token class (at the recorded revision: 2 labOrders keys). */
export const NAMESPACE_CLASS = {
  laborders: "clinical",
  radiologyreferrals: "clinical",
  identity: "consent",
  pid: "consent",
  planbilling: "financial",
  pay: "financial",
  credits: "financial",
};

const DOC_BASELINE = { date: "22-23 Dec 2026", held: 947, keys: 6819 };

const flatNs = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, "");

export function sha256(text) {
  return crypto.createHash("sha256").update(text).digest("hex");
}

export function sha256File(absPath) {
  return sha256(fs.readFileSync(absPath));
}

/** Flatten a nested locale object to dotted keys; leaves keep their exact value. */
export function flattenCatalogue(obj, prefix = "", out = {}) {
  for (const [k, v] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object") flattenCatalogue(v, full, out);
    else out[full] = v;
  }
  return out;
}

/** Load the real isCriticalKey/keyTokens from the Clinic TypeScript source (types stripped in memory). */
export function loadCriticalRulesFromText(src) {
  const js = stripTypeScriptTypes(src, { mode: "strip" }).replace(/\bexport\s+(const|function|class)\b/g, "$1");
  let captured = null;
  vm.runInNewContext(`${js}\n;__collect({ isCriticalKey, keyTokens });`, { __collect: (v) => { captured = v; } }, { timeout: 2000 });
  if (!captured || typeof captured.isCriticalKey !== "function" || typeof captured.keyTokens !== "function") {
    throw new Error("CRITICAL_RULES_NOT_CAPTURED");
  }
  return captured;
}

export function loadRealInputs(repoRoot = REPO_ROOT) {
  const snapshotAbs = path.join(repoRoot, SNAPSHOT_REL);
  const snapshotRaw = fs.readFileSync(snapshotAbs, "utf8");
  const snapshot = JSON.parse(snapshotRaw);
  if (snapshot.schema !== "kiorly.i18n.native-review-pack-inputs/1") throw new Error(`UNEXPECTED_SNAPSHOT_SCHEMA: ${snapshot.schema}`);
  const clinicFiles = snapshot.clinic.localeFiles;
  const catalogues = {};
  for (const loc of ["en", "fr", "es"]) {
    const rel = `apps/web/src/locales/${loc}.json`;
    const abs = path.join(repoRoot, rel);
    const actual = sha256File(abs);
    const recorded = clinicFiles[rel]?.sha256;
    if (!recorded || recorded !== actual) throw new Error(`INPUT_DRIFT: ${rel} sha256 ${actual} != snapshot ${recorded ?? "(missing)"}`);
    catalogues[loc] = JSON.parse(fs.readFileSync(abs, "utf8"));
  }
  const criticalRel = "apps/web/src/lib/i18n-critical.ts";
  const criticalSrc = fs.readFileSync(path.join(repoRoot, criticalRel), "utf8");
  const actualCritical = sha256(criticalSrc);
  const recordedCritical = clinicFiles[criticalRel]?.sha256;
  if (!recordedCritical || recordedCritical !== actualCritical) throw new Error(`INPUT_DRIFT: ${criticalRel} sha256 ${actualCritical} != snapshot ${recordedCritical ?? "(missing)"}`);
  return { snapshot, snapshotSha256: sha256(snapshotRaw), catalogues, rules: loadCriticalRulesFromText(criticalSrc) };
}

/** Classify an already-held key into its primary risk class + the other classes it also matches. */
export function classifyHeldKey(key, rules) {
  if (!rules.isCriticalKey(key)) return null;
  const tokens = rules.keyTokens(key);
  const stems = new Set([...tokens, ...tokens.map((t) => t.replace(/s$/, ""))]);
  let classes = CLASS_PRECEDENCE.filter((c) => TOKEN_CLASSES[c].some((t) => stems.has(t)));
  let basis = "token";
  if (!classes.length) {
    const ns = flatNs(key.split(".")[0] ?? "");
    const cls = NAMESPACE_CLASS[ns];
    if (!cls) throw new Error(`UNCLASSIFIED_CRITICAL_KEY: ${key}`);
    classes = [cls];
    basis = "namespace";
  }
  return { primary: classes[0], also: classes.slice(1), basis };
}

/** Held catalogue rows for one target locale, sorted by source key. */
export function buildCatalogueRows(en, target, rules) {
  const enFlat = flattenCatalogue(en);
  const targetFlat = flattenCatalogue(target);
  const rows = [];
  for (const key of Object.keys(enFlat).sort()) {
    if (!rules.isCriticalKey(key)) continue;
    const cls = classifyHeldKey(key, rules);
    const enText = enFlat[key];
    const machine = targetFlat[key];
    if (typeof enText !== "string" || enText.trim() === "") throw new Error(`EMPTY_ENGLISH_SOURCE: ${key}`);
    rows.push({
      key,
      en: enText,
      machine: typeof machine === "string" && machine.trim() !== "" ? machine : MISSING_KEY_MARKER,
      primary: cls.primary,
      also: cls.also,
      basis: cls.basis,
    });
  }
  return rows;
}

const FIELD_ORDER = { text: 0, subject: 1 };

/** Build the deterministic document model for one locale from the real inputs. */
export function buildPackModel(locale, { snapshot, catalogues, rules }) {
  const meta = LOCALE_META[locale];
  if (!meta) throw new Error(`UNKNOWN_LOCALE: ${locale}`);
  const rows = buildCatalogueRows(catalogues.en, catalogues[locale], rules);
  const byClass = {};
  for (const cls of RISK_CLASS_DISPLAY) byClass[cls] = rows.filter((r) => r.primary === cls);

  const commsItems = snapshot.comms.items.filter((it) => it[locale] && typeof it[locale].text === "string");
  const groups = COMMS_DOMAIN_DISPLAY.map((domain) => {
    const domainRows = commsItems
      .filter((it) => it.domain === domain)
      .sort((a, b) => (a.template === b.template ? FIELD_ORDER[a.field] - FIELD_ORDER[b.field] : a.template < b.template ? -1 : 1))
      .map((it) => ({
        sourceKey: it.sourceKey,
        templateKey: it.templateKey,
        template: it.template,
        field: it.field,
        domain: it.domain,
        channels: it.channels,
        maxLength: it.maxLength,
        en: it.en,
        machine: it[locale].text,
        review: it[locale].review,
        vendorStatus: it[locale].vendorStatus ?? null,
      }));
    return { domain, label: CLASS_META[domain].label, templateCount: new Set(domainRows.map((r) => r.template)).size, rows: domainRows };
  }).filter((g) => g.rows.length > 0);

  const status = snapshot.emergency.status[locale];
  const anchorsByCat = snapshot.emergency.terms.en;
  const localeTerms = snapshot.emergency.terms[locale];
  const categories = snapshot.emergency.categories.map((category) => {
    const anchors = anchorsByCat[category] ?? [];
    return {
      category,
      anchors,
      rows: (localeTerms[category] ?? []).map((term, i) => ({
        sourceRef: `${meta.termsConst}.${category}[${i}]`,
        category,
        en: anchors.join("; "),
        machine: term,
      })),
    };
  });
  const g = snapshot.emergency.guidance;
  const guidance = {
    sourceKey: `EMERGENCY_GUIDANCE.${meta.guidanceField}`,
    en: g.en,
    machine: g[locale],
    status: `${status.status} · tier ${status.tier} · approver: ${status.approver}`,
    number: g.number,
    service: g.service,
    bookingBlocked: g.bookingBlocked,
  };

  const flatCounts = { en: Object.keys(flattenCatalogue(catalogues.en)).length, fr: Object.keys(flattenCatalogue(catalogues.fr)).length, es: Object.keys(flattenCatalogue(catalogues.es)).length };
  const commsTotal = groups.reduce((n, gr) => n + gr.rows.length, 0);
  const keywordTotal = categories.reduce((n, c) => n + c.rows.length, 0);
  return {
    locale,
    meta,
    snapshot,
    clinicRef: snapshot.clinic.readRef,
    snapshotSha256: undefined, // filled by caller when available
    catalogue: {
      rows,
      byClass,
      counts: Object.fromEntries(RISK_CLASS_DISPLAY.map((c) => [c, byClass[c].length])),
      total: rows.length,
      multiClass: rows.filter((r) => r.also.length > 0).length,
      namespaceFallback: rows.filter((r) => r.basis === "namespace").length,
      missingTarget: rows.filter((r) => r.machine === MISSING_KEY_MARKER).length,
      flatCounts,
      baseline: DOC_BASELINE,
    },
    comms: { groups, total: commsTotal, templateCount: new Set(groups.flatMap((g) => g.rows.map((r) => r.template))).size },
    emergency: { status, categories, guidance, keywordTotal },
    grandTotal: rows.length + commsTotal + keywordTotal + 1,
  };
}

/** Escape one table-cell value so pipes, angle brackets and newlines cannot break the row. */
export function mdCell(value) {
  return String(value)
    .replace(/\r\n?/g, "\n")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\|/g, "\\|")
    .replace(/\n/g, "<br>");
}

function table(L, headers, rows, numericFirst = false) {
  L.push(`| ${headers.join(" | ")} |`);
  L.push(`| ${headers.map((_, i) => (numericFirst && i === 0 ? "---:" : "---")).join(" | ")} |`);
  for (const r of rows) L.push(`| ${r.join(" | ")} |`);
  L.push("");
}

/** Render one locale's review pack Markdown from a model built by buildPackModel. */
export function renderPackMarkdown(model) {
  const { locale, meta, catalogue, comms, emergency } = model;
  const guidance = emergency.guidance;
  const name = meta.name;
  const snap = model.snapshot;
  const L = [];
  const P = (s = "") => L.push(s);

  P(`# ${name} native review pack — Clinic T3 copy (\`NEEDS_NATIVE_REVIEW\`)`);
  P("");
  P("> **NOT REVIEWED. Every `Reviewer` cell in this file is blank.** This is a review queue, not a review. Clinic catalogue rows remain `MACHINE_DRAFT` machine text; outbound rows keep the source status shown (`MACHINE_DRAFT` or `NEEDS_NATIVE_REVIEW`); emergency rows are `NEEDS_HUMAN` (tier T3). Nothing here is `HUMAN_REVIEWED` or `NATIVE_CRITICAL_APPROVED`, and no row is claimed as native-reviewed.");
  P(">");
  P("> **Flags stay OFF; no locale file is edited; no review status is written.** This pack edits no `apps/web/src/locales/*.json`, no server template, no flag definition or value and records no gate. `platform.i18n_fr`, `platform.i18n_es` and `clinic.comms_via_hub` are `Launch-locked` in the Clinic key mirror and stay OFF (see section 8). T3 copy stays held behind the runtime critical-key filter until a native reviewer and the domain owner sign it.");
  P("");
  P("## 1. What this pack is");
  P("");
  P(`One file per locale for queue row Q-216: a **NEEDS_NATIVE_REVIEW** pack for ${name}. It covers the three requested review areas for Clinic: Clinic web T3 catalogue copy (clinical, consent, financial, legal), the WhatsApp / outbound template vendor-approval queue, and the emergency keyword lists plus emergency guidance copy.`);
  P("");
  P("- **Part A — Clinic web T3 catalogue.** Every key held by `isCriticalKey` in `apps/web/src/lib/i18n-critical.ts` at the recorded revision, grouped by primary risk class, one row per key: source key, English source text, " + name + " machine text, other classes the key also matches, and an empty Reviewer field.");
  P("- **Part B — WhatsApp / outbound template vendor-approval queue.** Read-only snapshot of the shared platform comms copy for the Clinic product prefix (`clinic.*`), one row per template field (`text`, `subject`), with source review status and vendor-approval status.");
  P("- **Part C — Emergency keywords and guidance copy.** Read-only snapshot of the " + name + " emergency keyword list by category, its English category anchors, and the emergency guidance copy.");
  P("");
  P("This pack is **not** a gate, a sign-off, a status flip or a translation update. Review decisions stay human; no source review status is changed by this file or by the generator.");
  P("");
  P("### Rows in this file");
  P("");
  table(L, ["Part", "Review area", "Rows", "Source status of the machine text", "Who must review"], [
    ["A", `Clinic web T3 catalogue — Clinical (A1)`, `${catalogue.counts.clinical}`, "`MACHINE_DRAFT` (catalogue) / held", `clinical lead + ${meta.nativeRole}`],
    ["A", `Clinic web T3 catalogue — Consent (A2)`, `${catalogue.counts.consent}`, "`MACHINE_DRAFT` (catalogue) / held", `counsel + ${meta.nativeRole}`],
    ["A", `Clinic web T3 catalogue — Financial (A3)`, `${catalogue.counts.financial}`, "`MACHINE_DRAFT` (catalogue) / held", `finance + ${meta.nativeRole}`],
    ["A", `Clinic web T3 catalogue — Legal (A4)`, `${catalogue.counts.legal}`, "`MACHINE_DRAFT` (catalogue) / held", `counsel + ${meta.nativeRole}`],
    ["A", "**Subtotal Part A**", `**${catalogue.total}**`, "", ""],
    ["B", "WhatsApp / outbound template copy — Clinical domain (B1)", `${comms.groups.find((g) => g.domain === "clinical")?.rows.length ?? 0}`, "`NEEDS_NATIVE_REVIEW` + `VENDOR_APPROVAL_PENDING` on text", `clinical lead + ${meta.nativeRole}; vendor approval separate`],
    ["B", "WhatsApp / outbound template copy — Consent domain (B2)", `${comms.groups.find((g) => g.domain === "consent")?.rows.length ?? 0}`, "`NEEDS_NATIVE_REVIEW` + `VENDOR_APPROVAL_PENDING` on text", `counsel + ${meta.nativeRole}; vendor approval separate`],
    ["B", "WhatsApp / outbound template copy — Financial domain (B3)", `${comms.groups.find((g) => g.domain === "financial")?.rows.length ?? 0}`, "`NEEDS_NATIVE_REVIEW` + `VENDOR_APPROVAL_PENDING` on text", `finance + ${meta.nativeRole}; vendor approval separate`],
    ["B", "WhatsApp / outbound template copy — Messaging domain (B4)", `${comms.groups.find((g) => g.domain === "messaging")?.rows.length ?? 0}`, "`MACHINE_DRAFT` + `VENDOR_APPROVAL_PENDING` on text", `${meta.nativeRole}; vendor approval separate`],
    ["B", "**Subtotal Part B**", `**${comms.total}**`, "", ""],
    ["C", "Emergency keywords by category (C1–C9)", `${emergency.keywordTotal}`, "`NEEDS_HUMAN`, tier T3", `fr: CMO; es: native clinical reviewer (source approver: ${emergency.status.approver})`],
    ["C", "Emergency guidance copy (C10)", "1", "`NEEDS_HUMAN`, tier T3", `fr: CMO; es: native clinical reviewer`],
    ["C", "**Subtotal Part C**", `**${emergency.keywordTotal + 1}**`, "", ""],
    ["", "**Total rows in this file**", `**${model.grandTotal}**`, "", ""],
  ]);
  P("");
  P("## 2. Sources read (immutable snapshot)");
  P("");
  P(`Snapshot file: \`${SNAPSHOT_REL}\`${model.snapshotSha256 ? ` (SHA-256 \`${model.snapshotSha256}\`)` : ""}. The snapshot is committed next to this pack; it holds the read-only cross-repo copy and the recorded Clinic file hashes. No Marketplace, backend-components or Clinic runtime file was edited by this pack.`);
  P("");
  P("### 2.1 Clinic inputs (this repository)");
  P("");
  const clinicInputs = [
    ["`apps/web/src/locales/en.json`", catalogue.flatCounts.en],
    ["`apps/web/src/locales/fr.json`", catalogue.flatCounts.fr],
    ["`apps/web/src/locales/es.json`", catalogue.flatCounts.es],
    ["`apps/web/src/lib/i18n-critical.ts`", "held-key predicate `isCriticalKey`"],
  ];
  table(L, ["File", "Flattened keys at the recorded revision", "SHA-256 recorded in the snapshot"], clinicInputs.map(([file, keys]) => {
    const bare = file.replace(/`/g, "");
    return [file, String(keys), `\`${snap.clinic.localeFiles[bare]?.sha256 ?? "(missing)"}\``];
  }));
  P(`Recorded Clinic revision: \`mshall/kiorly-clinic\` \`${snap.clinic.readRef}\` (origin/main at read time). The generator verifies the four file hashes above before rendering; it aborts on drift instead of mixing revisions.`);
  P("");
  P("### 2.2 Cross-repo gate inputs (read-only snapshot)");
  P("");
  P(`\`@kiorly/platform\` \`${snap.platform.version}\` built from \`mshall/kiorly-backend-components\` \`${snap.platform.ref}\`, pinned by \`mshall/kiorly-marketplace\` \`libs.lock.json\` at \`${snap.platform.pinnedBy.ref}\`. Only the copy for product prefix \`clinic\` is listed.`);
  P("");
  table(L, ["Input", "File read", "File SHA-256", "Platform source file (SHA-256)"], [
    ["Comms copy (`commsSourceItems()`, 20 Clinic templates × 2 fields)", `\`dist/comms/comms-templates.i18n.js\``, `\`${snap.platform.extractedFrom.comms.sha256}\``, `\`${snap.platform.extractedFrom.comms.sourceFile}\` (\`${snap.platform.extractedFrom.comms.sourceSha256}\`)`],
    ["Emergency lexicon + guidance (`EMERGENCY_TERMS_FR` / `_ES`, `EMERGENCY_GUIDANCE`, English anchors of the module-level list)", `\`dist/safety/emergency.js\``, `\`${snap.platform.extractedFrom.emergency.sha256}\``, `\`${snap.platform.extractedFrom.emergency.sourceFile}\` (\`${snap.platform.extractedFrom.emergency.sourceSha256}\`)`],
  ]);
  P("");
  P("## 3. Counts at a glance");
  P("");
  const flatTotal = catalogue.flatCounts[locale];
  P(`- Clinic web catalogue at the recorded revision: **${catalogue.total} held keys** of **${catalogue.flatCounts.en}** flat English keys (flat ${name}: **${flatTotal}**, which includes extra plural-suffix entries). All held keys are present and non-empty in ${name}: **${catalogue.missingTarget} missing**.`);
  P(`- Queue document baseline (\`NEEDS_NATIVE_REVIEW_QUEUE.md\`, ${catalogue.baseline.date}) recorded 947 held of 6,819 keys. Measured here on the recorded origin/main: **${catalogue.total} held**; the difference is snapshot drift since 23 Dec, not a change made by this pack.`);
  P(`- Risk-class grouping: **${catalogue.multiClass}** keys match more than one token class and appear once under their primary class with the other classes in \`Also matches\`; **${catalogue.namespaceFallback}** keys (\`labOrders.loadError\`, \`labOrders.emptyHint\`) fall back to the \`labOrders\` surface namespace and primary class \`clinical\`.`);
  P("");
  table(L, ["Section", "Risk class / domain", "Keys or rows", "Share of Part A"], [
    ["A1", "Clinical", `${catalogue.counts.clinical}`, `${((catalogue.counts.clinical / catalogue.total) * 100).toFixed(1)}%`],
    ["A2", "Consent", `${catalogue.counts.consent}`, `${((catalogue.counts.consent / catalogue.total) * 100).toFixed(1)}%`],
    ["A3", "Financial", `${catalogue.counts.financial}`, `${((catalogue.counts.financial / catalogue.total) * 100).toFixed(1)}%`],
    ["A4", "Legal", `${catalogue.counts.legal}`, `${((catalogue.counts.legal / catalogue.total) * 100).toFixed(1)}%`],
    ["", "**Part A total**", `**${catalogue.total}**`, "100.0%"],
  ]);
  P("");
  table(L, ["Part B domain", "Templates", "Rows (text + subject)", "Source review status"], comms.groups.map((g) => [
    g.domain,
    `${g.templateCount}`,
    `${g.rows.length}`,
    [...new Set(g.rows.map((r) => r.review))].map((s) => `\`${s}\``).join(", "),
  ]));
  P("");
  table(L, ["Part C emergency category", `${name} keywords`, "English anchors", "Source status"], emergency.categories.map((c) => [
    `\`${c.category}\``,
    `${c.rows.length}`,
    `${c.anchors.length}`,
    `\`${emergency.status.status}\` · ${emergency.status.tier}`,
  ]));
  P("");
  P(`Part C total: **${emergency.keywordTotal} ${name} keywords** + **1 guidance message**.`);
  P("");
  P("## 4. Reviewer field and sign-off rules");
  P("");
  P("**Every data row ends with one empty `Reviewer` field.** A reviewer records `name — role — YYYY-MM-DD (UTC) — APPROVE` or `CHANGE: …`. A blank cell means pending. Filling a cell in a generated file does not change any status; decisions belong to the human review process and are applied later in the source repository by its owner. Machine review is never native or clinical sign-off.");
  P("");
  P(`| Risk area | Native language reviewer | Domain owner sign-off |`);
  P(`| --- | --- | --- |`);
  P(`| A1 Clinical | ${meta.nativeRole} | clinical lead |`);
  P(`| A2 Consent | ${meta.nativeRole} | counsel |`);
  P(`| A3 Financial | ${meta.nativeRole} | finance |`);
  P(`| A4 Legal | ${meta.nativeRole} | counsel |`);
  P(`| B1–B4 WhatsApp / outbound templates | ${meta.nativeRole}, then vendor (Meta) approval for WhatsApp text | clinical lead (clinical), counsel (consent), finance (financial); messaging domain: native reader |`);
  P(`| C1–C10 Emergency keywords and guidance | fr: CMO; es: native clinical reviewer | CMO + native clinical reviewer per source \`EMERGENCY_LEXICON_STATUS\` |`);
  P("");
  P("**Primary class rule.** A key is requested by `isCriticalKey` from `apps/web/src/lib/i18n-critical.ts` (executed by the generator). Token classes use the same token lists as `TOKEN_CLASSES` in that file and the workspace `universalTokenClasses`; keys that match only a Clinic surface namespace use the namespace fallback. When tokens match several classes, the key is listed once under the first matching class of `consent > financial > clinical > legal`, and `Also matches` names the other classes whose domain owner must also sign.");
  P("");
  P("## 5. Part A — Clinic web catalogue T3 strings");
  P("");
  P(`Held keys from \`apps/web/src/locales/en.json\`; English text is copied verbatim from \`en.json\`, machine text verbatim from \`${locale}.json\`. No text is edited or improved here. \`Also matches\` lists other risk classes whose domain owner must also sign (\`—\` = none).`);
  P("");
  let sec = 0;
  for (const cls of RISK_CLASS_DISPLAY) {
    sec += 1;
    const cm = CLASS_META[cls];
    const classRows = catalogue.byClass[cls];
    P(`### A${sec}. ${cm.label} — ${classRows.length} keys (${name} rows)`);
    P("");
    P(`Reviewer discipline: ${cm.domainOwner} + ${meta.nativeRole}.`);
    P("");
    table(L, ["#", "Source key", "English text (source)", `Machine text (${name})`, "Also matches", "Reviewer"], classRows.map((r, i) => [
      String(i + 1),
      `\`${r.key}\``,
      mdCell(r.en),
      mdCell(r.machine),
      r.also.length ? r.also.join(", ") : "—",
      "",
    ]), true);
  }
  P("## 6. Part B — WhatsApp and outbound template vendor-approval queue");
  P("");
  P("These rows are **not** Clinic catalogue keys. Clinic web `fr.json` / `es.json` carry no outbound template bodies; the source copy lives in the shared platform comms templates and is snapshotted here for the Clinic product prefix `clinic.*` (20 templates × 2 fields = 40 rows per locale). `Source key` is `<templateKey>.<field>`; `templateKey` is the key in `COMMS_TEMPLATES` for product `kiorly-clinic`.");
  P("");
  P("State copied from the snapshot source: every `text` field carries `vendorStatus: VENDOR_APPROVAL_PENDING` — Meta/WhatsApp vendor approval is a human step and nothing is submitted by this pack; `subject` fields are EMAIL/PUSH only and carry no vendor status. Clinical-, consent- and financial-domain templates are `NEEDS_NATIVE_REVIEW`; messaging-domain templates are `MACHINE_DRAFT`. Machine text is copied verbatim; no vendor or native approval is recorded here.");
  P("");
  P("Clinic-side hold (CODE-READ of this repository at the recorded revision): `apps/api/src/messaging/email-templates.ts` is `en`/`ar` only; Prisma `MessageTemplate` has `bodyEn`/`bodyAr` only; registration invite wording is `ar`/`en` only (`invite-templates.ts` `pickLocale`: fr/es recipients get the approved English source); the comms-hub mapping passes `ar`/`en`; `Docs/COMMS_HUB_CLINIC.md` lists \"Template copy as a hub seed file (`clinic.*`)\" as not done yet. Until reviewed and vendor-approved copy exists, outbound fr/es delivery stays on the approved source and the messaging switches stay OFF.");
  P("");
  sec = 0;
  for (const g of comms.groups) {
    sec += 1;
    P(`### B${sec}. ${g.label}-domain templates — ${g.templateCount} template${g.templateCount === 1 ? "" : "s"}, ${g.rows.length} rows`);
    P("");
    table(L, ["#", "Source key", "English text (source)", `Machine text (${name})`, "Source review status", "Vendor approval", "Reviewer"], g.rows.map((r, i) => [
      String(i + 1),
      `\`${r.sourceKey}\``,
      mdCell(r.en),
      mdCell(r.machine),
      `\`${r.review}\``,
      r.vendorStatus ? `\`${r.vendorStatus}\`` : `not applicable (channels: ${r.channels.join(", ")}; no vendorStatus in source)`,
      "",
    ]), true);
  }
  P("## 7. Part C — Emergency keywords and guidance copy");
  P("");
  P(`Not Clinic catalogue keys. Read-only snapshot of the \`@kiorly/platform\` ${snap.platform.version} emergency detection data at the pin in section 2.2: \`${meta.termsConst}\` by category, the English anchors of the module-level source list for the same category, and \`EMERGENCY_GUIDANCE\` copy. Source status for ${name}: \`${emergency.status.status}\`, tier ${emergency.status.tier}, approver \`${emergency.status.approver}\`.`);
  P("");
  P("Emergency detection is a safety control, never a feature flag (ADR-025); the number `123` is data and is never translated. The keyword lists are machine-drafted software data, not clinically approved; every Reviewer cell is blank.");
  P("");
  sec = 0;
  for (const c of emergency.categories) {
    sec += 1;
    P(`### C${sec}. \`${c.category}\` — ${c.rows.length} ${name} keywords`);
    P("");
    P(`English anchors for this category: ${c.anchors.map((a) => `\`${a}\``).join(", ")}.`);
    P("");
    table(L, ["#", "Source ref", "English text (category anchors)", `Machine text (${name})`, "Reviewer"], c.rows.map((r, i) => [
      String(i + 1),
      `\`${r.sourceRef}\``,
      mdCell(r.en),
      mdCell(r.machine),
      "",
    ]), true);
  }
  sec += 1;
  P(`### C${sec}. Emergency guidance copy — 1 row`);
  P("");
  P(`Source status: \`${guidance.status}\`. The number \`${guidance.number}\` (${guidance.service}) is fixed data, never translated; booking is blocked for emergencies (\`${guidance.bookingBlocked}\`).`);
  P("");
  table(L, ["Source key", "English text (source)", `Machine text (${name})`, "Source status", "Reviewer"], [[
    `\`${guidance.sourceKey}\``,
    mdCell(guidance.en),
    mdCell(guidance.machine),
    `\`${emergency.status.status}\` · ${emergency.status.tier} · approver: ${emergency.status.approver}`,
    "",
  ]]);
  P("## 8. Flags, hold, and what this pack does not do");
  P("");
  P("| Check | State in this pack | Evidence |");
  P("| --- | --- | --- |");
  P("| Flags | unchanged; stay OFF | `platform.i18n_fr`, `platform.i18n_es` and `clinic.comms_via_hub` are `class: \"Launch-locked\"`, `launchLocked: true` in `apps/api/src/feature-flags/feature-flag-keys.ts`; the platform flags await founder gate `PLATFORM-LANGUAGE-ROLLOUT` (FOUNDER_GATE_EVIDENCE_PACK.md §1, §2A); comms hub is launch-locked and OFF (Docs/COMMS_HUB_CLINIC.md) |");
  P("| Locale files | not edited | the generator reads `apps/web/src/locales/{en,fr,es}.json` read-only and verifies their SHA-256 against the snapshot; the pack changes no runtime, locale or template file |");
  P("| Native review status | none claimed | every `Reviewer` cell is blank; no row is `HUMAN_REVIEWED` or `NATIVE_CRITICAL_APPROVED`; source labels are copied verbatim (`MACHINE_DRAFT` / `NEEDS_NATIVE_REVIEW` / `NEEDS_HUMAN`) |");
  P("| T3 hold | unchanged | `apps/web/src/lib/i18n-critical.ts` `filterCritical` keeps T3 keys out of the served French/Spanish resource; approved English or Arabic source shows instead until native + domain sign-off |");
  P("| Vendor approval | not requested, not recorded | Part B `vendorStatus` is copied as `VENDOR_APPROVAL_PENDING`; Meta approval is a human step outside this pack |");
  P("| Emergency keywords | not approved | `NEEDS_HUMAN`, tier T3; approver `CMO and a native clinical reviewer` for fr/es; Reviewer blank |");
  P("");
  P("## 9. Regenerate and verify");
  P("");
  P("Output is deterministic: no timestamps or clock values inside this file, keys sorted, counts measured from the inputs. From the Clinic repository root:");
  P("");
  P("```bash");
  P("node scripts/i18n-native-review-pack.mjs --check");
  P("node scripts/i18n-native-review-pack.mjs --write");
  P("node --test scripts/i18n-native-review-pack.test.mjs");
  P("```");
  P("");
  P(`Inputs: \`apps/web/src/locales/{en,fr,es}.json\`, \`apps/web/src/lib/i18n-critical.ts\` and \`${SNAPSHOT_REL}\`. The generator aborts if a Clinic input file hash differs from the snapshot: refresh the snapshot only when the recorded revision moves, never by editing this generated pack.`);
  P("");
  return L.join("\n");
}

/** Build both packs from real repository inputs. Returns { fr, es } with markdown + sha256. */
export function generateAll(repoRoot = REPO_ROOT) {
  const inputs = loadRealInputs(repoRoot);
  const out = {};
  for (const locale of Object.keys(LOCALE_META)) {
    const model = buildPackModel(locale, inputs);
    model.snapshotSha256 = inputs.snapshotSha256;
    const markdown = renderPackMarkdown(model);
    out[locale] = { rel: OUTPUTS[locale], markdown, sha256: sha256(markdown), model };
  }
  return out;
}

const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) {
  const args = process.argv.slice(2);
  const write = args.includes("--write");
  const rootIdx = args.indexOf("--root");
  const repoRoot = rootIdx >= 0 && args[rootIdx + 1] ? path.resolve(args[rootIdx + 1]) : REPO_ROOT;
  const packs = generateAll(repoRoot);
  if (write) {
    for (const locale of Object.keys(packs)) {
      const abs = path.join(repoRoot, packs[locale].rel);
      fs.mkdirSync(path.dirname(abs), { recursive: true });
      fs.writeFileSync(abs, packs[locale].markdown);
    }
    console.log(JSON.stringify({
      written: Object.fromEntries(Object.entries(packs).map(([l, p]) => [l, { path: p.rel, bytes: Buffer.byteLength(p.markdown, "utf8"), sha256: p.sha256, rows: p.model.grandTotal }])),
    }, null, 2));
  } else {
    let ok = true;
    const status = {};
    for (const locale of Object.keys(packs)) {
      const abs = path.join(repoRoot, packs[locale].rel);
      const existing = fs.existsSync(abs) ? fs.readFileSync(abs, "utf8") : null;
      const match = existing === packs[locale].markdown;
      if (!match) ok = false;
      status[locale] = { path: packs[locale].rel, exists: existing !== null, match, rows: packs[locale].model.grandTotal, bytes: Buffer.byteLength(packs[locale].markdown, "utf8"), sha256: packs[locale].sha256 };
    }
    console.log(JSON.stringify({ check: ok ? "OK" : "STALE", packs: status }, null, 2));
    if (!ok) process.exitCode = 1;
  }
}
