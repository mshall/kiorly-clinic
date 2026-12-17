#!/usr/bin/env node
/**
 * Builds the per-locale article sources (Markdown, 9-part structure) and the canonical guide JSON from Docs/guides/clinic/src/*.mjs.
 * Every {{l:key}} token is resolved to the label the user actually sees in that locale/edition (fr/es: held-critical keys show English).
 * Fails on an unresolved key. Output: Docs/guides/clinic/articles/<locale>/<guideId>.md, Docs/guides/clinic/guides/<guideId>.json, guides/index.json
 */
import { readdirSync, writeFileSync, mkdirSync, rmSync, readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { label, LOCALES } from "./lib/labels.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const base = path.join(root, "Docs/guides/clinic");
const srcDir = path.join(base, "src");
const SOURCE_VERSION = process.env.KFB_SOURCE_VERSION ?? (await import("node:child_process")).execSync("git -C " + root + " rev-parse --short HEAD").toString().trim();
const BUILT_ON = "2026-12-17";

const H = {
  ar: { s1: "١. هتعمل إيه", who: "مين يستخدمه", result: "النتيجة", s2: "٢. تبدأ منين", path: "المسار", open: "اختصار الفتح", s3: "٣. قبل ما تبدأ", s4: "٤. الخطوات", s5: "٥. لو حالتك مختلفة", s6: "٦. المفروض تشوف إيه", s7: "٧. التصحيح أو الإلغاء أو الرجوع", s8: "٨. مشاكل شائعة", see: "اللي بتشوفه", why: "السبب المحتمل", next: "الخطوة الآمنة", s9: "٩. مواضيع قريبة وأسئلة شائعة", related: "أدلة مرتبطة", faq: "أسئلة شائعة", ver: "آخر تحقق", fb: "ملاحظاتك على الدليل", fbText: "اضغط على زر الملاحظات داخل الدليل أو راسل فريق الدعم.", kinds: { readOnly: "عرض فقط", edit: "تعديل", pendingApproval: "في انتظار موافقة", offline: "بدون إنترنت" }, held: "ملحوظة: بعض أسماء الأزرار تظهر بالإنجليزية في هذه اللغة حتى تتم الموافقة على الترجمة.", draft: "مسودة مترجمة آليًا", review: "تحتاج مراجعة لغوية أصلية" },
  en: { s1: "1. What you will do", who: "Who uses this", result: "Result", s2: "2. Where to start", path: "Path", open: "Open shortcut", s3: "3. Before you start", s4: "4. Steps", s5: "5. If your situation is different", s6: "6. What you should see", s7: "7. Correct, cancel or undo", s8: "8. Common problems", see: "What you see", why: "Likely reason", next: "Safe next step", s9: "9. Related topics and FAQ", related: "Related guides", faq: "FAQ", ver: "Last verified", fb: "Feedback", fbText: "Use the feedback control in the guide or contact support.", kinds: { readOnly: "Read-only", edit: "Edit", pendingApproval: "Pending approval", offline: "Offline" }, held: "Note: some control names are shown in English in this language until the translation is approved.", draft: "Machine draft", review: "Needs native review" },
  fr: { s1: "1. Ce que vous allez faire", who: "Qui l'utilise", result: "Résultat", s2: "2. Par où commencer", path: "Chemin", open: "Raccourci d'ouverture", s3: "3. Avant de commencer", s4: "4. Étapes", s5: "5. Si votre situation est différente", s6: "6. Ce que vous devez voir", s7: "7. Corriger, annuler ou revenir en arrière", s8: "8. Problèmes courants", see: "Ce que vous voyez", why: "Cause probable", next: "Étape suivante sûre", s9: "9. Sujets connexes et FAQ", related: "Guides liés", faq: "FAQ", ver: "Dernière vérification", fb: "Commentaires", fbText: "Utilisez le contrôle de commentaires du guide ou contactez le support.", kinds: { readOnly: "Lecture seule", edit: "Modification", pendingApproval: "En attente d'approbation", offline: "Hors ligne" }, held: "Remarque : certains noms de contrôles restent en anglais dans cette langue jusqu'à l'approbation de la traduction.", draft: "Brouillon de traduction automatique", review: "Relecture par un locuteur natif requise" },
  es: { s1: "1. Qué va a hacer", who: "Quién lo usa", result: "Resultado", s2: "2. Por dónde empezar", path: "Ruta", open: "Atajo de apertura", s3: "3. Antes de empezar", s4: "4. Pasos", s5: "5. Si su situación es distinta", s6: "6. Qué debería ver", s7: "7. Corregir, cancelar o deshacer", s8: "8. Problemas frecuentes", see: "Qué ve", why: "Causa probable", next: "Siguiente paso seguro", s9: "9. Temas relacionados y preguntas frecuentes", related: "Guías relacionadas", faq: "Preguntas frecuentes", ver: "Última verificación", fb: "Comentarios", fbText: "Use el control de comentarios de la guía o contacte con soporte.", kinds: { readOnly: "Solo lectura", edit: "Edición", pendingApproval: "Pendiente de aprobación", offline: "Sin conexión" }, held: "Nota: algunos nombres de controles se muestran en inglés en este idioma hasta que se apruebe la traducción.", draft: "Borrador de traducción automática", review: "Requiere revisión nativa" },
};

const strip = (s) => s.replace(/\s*\{\{[^}]+\}\}\s*/g, " … ").replace(/\s+/g, " ").trim();
export function renderTokens(text, locale, edition, used, errors, where) {
  // labels render in bold; quotes the author put around a label are dropped so the label is not double-marked
  text = text.replace(/["«“]\s*(\{\{l:[\w.-]+\}\})\s*["»”]/g, "$1");
  return text.replace(/\{\{l:([\w.-]+)\}\}/g, (_, key) => {
    const r = label(key, locale, edition);
    if (!r) { errors.push(`${where}: unresolved label ${key} (${locale})`); return `[[${key}]]`; }
    used.set(key, { key, text: strip(r.text), from: r.from, held: r.held });
    return `**${strip(r.text)}**`;
  });
}
const bold = (s) => s; // labels are written inside quotes/bold by the authors' sentences; keep plain text for portability

const files = readdirSync(srcDir).filter((f) => f.endsWith(".mjs") && !f.startsWith("_"));
const guides = [];
for (const f of files) { const m = await import(pathToFileURL(path.join(srcDir, f)).href); for (const g of m.default) guides.push({ ...g, _file: f }); }

const errors = [];
const ids = new Set();
for (const g of guides) { if (ids.has(g.guideId)) errors.push(`duplicate guideId ${g.guideId}`); ids.add(g.guideId); }

for (const l of LOCALES) { rmSync(path.join(base, "articles", l), { recursive: true, force: true }); mkdirSync(path.join(base, "articles", l), { recursive: true }); }
rmSync(path.join(base, "guides"), { recursive: true, force: true }); mkdirSync(path.join(base, "guides"), { recursive: true });

const index = [];
for (const g of guides) {
  const canonical = { schema: "kfb-clinic-guide/1", ...Object.fromEntries(Object.entries(g).filter(([k]) => !["_file", "title", "outcome", "who", "result", "start", "prereq", "steps", "branches", "confirm", "undo", "errors", "related", "faq"].includes(k))), sourceVersion: SOURCE_VERSION, lastVerifiedResult: g.lastVerifiedResult ?? "STATIC_CODE_VERIFIED", locales: {} };
  for (const loc of LOCALES) {
    const h = H[loc];
    const used = new Map();
    const R = (t, where) => renderTokens(t[loc], loc, g.edition, used, errors, `${g.guideId}/${where}`);
    const latin = loc === "fr" || loc === "es";
    const status = latin ? "MACHINE_DRAFT" : "AUTHORED_UNREVIEWED";
    const flagReview = g.needsNativeReview === true || g.riskTier !== "standard";
    const title = R(g.title, "title");
    const lines = [];
    lines.push("---", `guideId: ${g.guideId}`, `locale: ${loc}`, `product: kiorly-clinic${g.edition?.startsWith("nurse") ? " (nurse edition)" : ""}`, `edition: ${g.edition}`, `status: ${status}${flagReview ? " + NEEDS_NATIVE_REVIEW" : ""}`, `riskTier: ${g.riskTier}`, `personas: [${g.personas.join(", ")}]`, `permission: ${g.predicate.tab} / ${g.predicate.level ?? "view"}`, `route: ${g.route}`, `sourceVersion: ${SOURCE_VERSION}`, `lastVerified: ${BUILT_ON} (${g.lastVerifiedResult ?? "STATIC_CODE_VERIFIED"})`, "---", "");
    lines.push(`# ${title}`, "");
    if (latin) lines.push(`> ${h.draft}${flagReview ? " · " + h.review : ""}`, "");
    else if (flagReview) lines.push(`> ${h.review}`, "");
    lines.push(`## ${h.s1}`, "", R(g.outcome, "outcome"), "", `- **${h.who}:** ${R(g.who, "who")}`, `- **${h.result}:** ${R(g.result, "result")}`, "");
    const crumbs = g.start.breadcrumb.map((k) => { const r = label(k, loc, g.edition); if (!r) { errors.push(`${g.guideId}/breadcrumb: ${k}`); return k; } used.set(k, { key: k, text: strip(r.text), from: r.from, held: r.held }); return strip(r.text); });
    lines.push(`## ${h.s2}`, "", `- **${h.path}:** ${crumbs.join(" > ")}`, `- **${h.open}:** ${R(g.start.shortcut, "shortcut")}  \`${g.deepLink}\``, "");
    lines.push(`## ${h.s3}`, "", ...g.prereq.map((p, i) => `- ${R(p, "prereq" + i)}`), "");
    lines.push(`## ${h.s4}`, "");
    g.steps.forEach((s, i) => { lines.push(`${i + 1}. ${R(s.text, s.id)}${s.shot ? `  \n   ![${s.shot}](../../screenshots/${s.shot}.${loc}.png)` : ""}`); });
    lines.push("");
    lines.push(`## ${h.s5}`, "", ...g.branches.map((b, i) => `- **${h.kinds[b.kind]}:** ${R(b.text, "branch" + i)}`), "");
    lines.push(`## ${h.s6}`, "", R(g.confirm, "confirm"), "");
    lines.push(`## ${h.s7}`, "", ...g.undo.map((u, i) => `- ${R(u, "undo" + i)}`), "");
    lines.push(`## ${h.s8}`, "", `| ${h.see} | ${h.why} | ${h.next} |`, "|---|---|---|", ...g.errors.map((e, i) => `| ${R(e.see, "e" + i)} | ${R(e.why, "e" + i)} | ${R(e.next, "e" + i)} |`), "");
    lines.push(`## ${h.s9}`, "", `- **${h.related}:** ${g.related.join(", ") || "-"}`);
    for (const q of g.faq ?? []) lines.push(`- **${R(q.q, "faq")}** ${R(q.a, "faq")}`);
    lines.push(`- **${h.ver}:** ${BUILT_ON} · ${SOURCE_VERSION} · ${g.lastVerifiedResult ?? "STATIC_CODE_VERIFIED"}`, `- **${h.fb}:** ${h.fbText}`, "");
    const heldUsed = [...used.values()].filter((u) => u.held);
    if (heldUsed.length) lines.push(`> ${h.held}`, "");
    writeFileSync(path.join(base, "articles", loc, `${g.guideId}.md`), lines.join("\n"));
    canonical.locales[loc] = { title, status, needsNativeReview: flagReview, heldLabelsShownInEnglish: heldUsed.map((u) => u.key), labelsUsed: [...used.values()].map((u) => ({ key: u.key, text: u.text })), steps: g.steps.map((s) => ({ id: s.id, text: renderTokens(s.text[loc], loc, g.edition, new Map(), [], ""), shot: s.shot ?? null })) };
  }
  canonical.stepLabelKeys = [...new Set(guides.find((x) => x.guideId === g.guideId).steps.flatMap((s) => [...Object.values(s.text).join(" ").matchAll(/\{\{l:([\w.-]+)\}\}/g)].map((m) => m[1])))].sort();
  canonical.allLabelKeys = [...new Set(JSON.stringify([g.steps, g.branches, g.undo, g.start, g.prereq, g.confirm, g.errors]).matchAll(/\{\{l:([\w.-]+)\}\}/g).map((m) => m[1]))].sort();
  canonical.stepIds = g.steps.map((s) => s.id);
  canonical.screenshots = [...new Set(g.steps.map((s) => s.shot).filter(Boolean))];
  writeFileSync(path.join(base, "guides", `${g.guideId}.json`), JSON.stringify(canonical, null, 1));
  index.push({ guideId: g.guideId, module: g.module, edition: g.edition, personas: g.personas, riskTier: g.riskTier, route: g.route, titles: Object.fromEntries(LOCALES.map((l) => [l, canonical.locales[l].title])) });
}
writeFileSync(path.join(base, "guides/index.json"), JSON.stringify({ schema: "kfb-clinic-guide-index/1", sourceVersion: SOURCE_VERSION, count: index.length, guides: index }, null, 1));
if (errors.length) { console.error(errors.join("\n")); process.exit(1); }
console.log(`built ${index.length} guides x ${LOCALES.length} locales`);
