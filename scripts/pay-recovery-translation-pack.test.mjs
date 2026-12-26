import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  TARGET_LANGS, MISSING_KEY_MARKER, parseCatalogueJson, placeholderTokens, termsInEnglish,
  parseBmLabelsModule, extractOpsBundleReviewStatus, buildPackModel, renderPackMarkdown,
} from "./pay-recovery-translation-pack.mjs";

function syntheticInput() {
  const enA = { zTerm: "Payout hold with {{count}} review", aTerm: "Appeal reference and deduction statement", k10: "Dispute available balance" };
  const enB = { bTwo: "Second payout statement", aOne: "Recovery reference" };
  return {
    surfaces: [
      {
        id: "synthetic-alpha",
        label: "Synthetic Surface Alpha",
        repo: "mshall/synthetic-alpha",
        repoSha: "1111111111111111111111111111111111111111",
        sourcePaths: ["synthetic/a.json"],
        statusNote: "synthetic status note",
        en: enA,
        targets: {
          ar: { zTerm: "حجز {{count}}", aTerm: "مرجع استئناف", k10: "رصيد متاح" },
          fr: { zTerm: "Réserve {{count}}", k10: "Solde disponible" }, // missing aTerm on purpose
          es: { zTerm: "Retención {{count}}", aTerm: "Referencia de apelación", k10: "Saldo disponible", extraKey: "Solo extra" },
        },
        reviewStatusByLang: { ar: "SOURCE_APPROVED", fr: "MACHINE_DRAFT", es: "MACHINE_DRAFT" },
      },
      {
        id: "synthetic-beta",
        label: "Synthetic Surface Beta",
        repo: "mshall/synthetic-beta",
        repoSha: "2222222222222222222222222222222222222222",
        sourcePaths: ["synthetic/b.ts"],
        statusNote: "synthetic note 2",
        en: enB,
        targets: {
          ar: { bTwo: "دفعتان", aOne: "مرجع استرداد" },
          fr: { bTwo: "Deux versements", aOne: "Référence de recouvrement" },
          es: { bTwo: "Dos pagos", aOne: "Referencia de recuperación" },
        },
        reviewStatusByLang: { ar: "MACHINE_DRAFT", fr: "SOURCE_APPROVED", es: "MACHINE_DRAFT" },
      },
    ],
  };
}

describe("pay-recovery-translation-pack synthetic tests", () => {
  it("includes all target languages and all surfaces with exact key rows and summary counts matching Object.keys and jq", () => {
    assert.deepEqual(TARGET_LANGS, ["ar", "fr", "es"]);
    const model = buildPackModel(syntheticInput());
    assert.equal(model.surfaces.length, 2);
    const md = renderPackMarkdown(model);
    assert.equal(renderPackMarkdown(buildPackModel(syntheticInput())), md, "deterministic render must be byte-identical for identical input");
    assert.ok(md.includes("Synthetic Surface Alpha"));
    assert.ok(md.includes("Synthetic Surface Beta"));
    for (const lang of TARGET_LANGS) assert.ok(md.includes(`\`${lang}\``), `language ${lang} missing`);

    const a = model.surfaces[0];
    assert.equal(a.enKeyCount, 3);
    assert.equal(a.enJqCount, 3);
    const fr = a.langSummaries.find((x) => x.lang === "fr");
    assert.deepEqual(fr, { lang: "fr", enScriptCount: 3, enJqCount: 3, targetScriptCount: 2, targetJqCount: 2, missingCount: 1, extraCount: 0 });
    const es = a.langSummaries.find((x) => x.lang === "es");
    assert.equal(es.extraCount, 1);
    assert.equal(es.targetScriptCount, 4);
    assert.equal(es.targetJqCount, 4);

    // Both independent count numbers rendered in summary rows for every language
    for (const s of model.surfaces) for (const ls of s.langSummaries) {
      assert.equal(ls.enScriptCount, ls.enJqCount);
      assert.equal(ls.targetScriptCount, ls.targetJqCount);
      const summaryLine = `| ${s.label} | \`${ls.lang}\` | ${ls.enScriptCount} | ${ls.enJqCount} | ${ls.targetScriptCount} | ${ls.targetJqCount} | ${ls.missingCount} | ${ls.extraCount} |`;
      assert.ok(md.includes(summaryLine), `summary row missing: ${summaryLine}`);
    }
  });

  it("never swallows a missing key: missing fr key renders MISSING_KEY_IN_TARGET row while key order stays sorted and review columns stay empty", () => {
    const md = renderPackMarkdown(buildPackModel(syntheticInput()));
    const lines = md.split("\n");
    const frSectionStart = lines.findIndex((l) => l.includes("Synthetic Surface Alpha — `fr`"));
    assert.ok(frSectionStart > 0, "fr section missing");
    const frRows = lines.slice(frSectionStart).filter((l) => l.startsWith("| `")).slice(0, 3);
    assert.equal(frRows.length, 3);
    const keys = frRows.map((l) => l.split("|")[1].trim().replace(/`/g, ""));
    assert.deepEqual(keys, ["aTerm", "k10", "zTerm"], "keys must be sorted with Object.keys().sort() order");
    assert.ok(frRows[0].includes(MISSING_KEY_MARKER), "missing key marker must be present in row, never swallowed");

    const sec5 = md.slice(md.indexOf("## 5. Per-surface"));
    const keyRows = sec5.split("\n").filter((l) => l.startsWith("| `"));
    assert.equal(keyRows.length, 15, "expected exact total key rows (3 keys x 3 langs + 2 keys x 3 langs)");
    for (const l of keyRows) assert.ok(l.endsWith("|  |  |  |"), `review columns must be empty on row: ${l.slice(0, 80)}`);
  });

  it("preserves source review status verbatim per surface and language (never mislabels SOURCE_APPROVED as MACHINE_DRAFT or reverse)", () => {
    const model = buildPackModel(syntheticInput());
    const md = renderPackMarkdown(model);
    assert.equal(model.surfaces[0].statusByLang.ar, "SOURCE_APPROVED");
    assert.equal(model.surfaces[0].statusByLang.fr, "MACHINE_DRAFT");
    assert.equal(model.surfaces[1].statusByLang.fr, "SOURCE_APPROVED");
    assert.ok(md.includes("`ar` | SOURCE_APPROVED |") || md.includes("| SOURCE_APPROVED |"), "SOURCE_APPROVED status missing");
    assert.ok(md.includes("`es` (3 rows, source status `MACHINE_DRAFT`)"), "per-language heading status missing");
    assert.ok(md.includes("| SOURCE_APPROVED |"), "row status cell must carry exact source status");
    const betaFrIdx = md.indexOf("Synthetic Surface Beta — `fr`");
    const betaFrRows = md.slice(betaFrIdx).split("\n").filter((l) => l.startsWith("| `")).slice(0, 2);
    assert.equal(betaFrRows.length, 2);
    for (const r of betaFrRows) assert.ok(r.includes("| SOURCE_APPROVED |"), "beta fr rows must carry SOURCE_APPROVED not MACHINE_DRAFT");
  });

  it("extracts placeholders and financial/legal glossary terms with translations currently used, and review qualification + non-review text", () => {
    const md = renderPackMarkdown(buildPackModel(syntheticInput()));
    assert.deepEqual(placeholderTokens("A {{count}} and {name} and {{count}}"), ["{name}", "{{count}}"].sort());
    assert.ok(placeholderTokens("Payout hold {{count}}").includes("{{count}}"));
    assert.ok(termsInEnglish("Payout hold with deduction statement").includes("payout"));
    assert.ok(termsInEnglish("Payout hold with deduction statement").includes("hold"));
    assert.ok(md.includes("Nothing in this pack is a review"));
    assert.ok(md.includes("Arabic") && md.includes("French") && md.includes("Spanish"));
    assert.ok(md.includes("financial and legal terminology"));
    assert.ok(md.includes("1111111111111111111111111111111111111111") && md.includes("2222222222222222222222222222222222222222"));
  });

  it("parseCatalogueJson throws on invalid JSON instead of swallowing errors", () => {
    assert.throws(() => parseCatalogueJson("{not valid json"), /INVALID_JSON_CATALOGUE/);
    assert.throws(() => parseCatalogueJson("[1,2]"), /INVALID_JSON_CATALOGUE/);
    assert.deepEqual(parseCatalogueJson('{"a":"b"}'), { a: "b" });
  });

  it("pure parsers handle BM TS module and ops contract review status without network", () => {
    const ts = `export interface ProviderPayLabels { readonly title: string; }\nexport const PROVIDER_PAY_LABELS: Readonly<Record<string, ProviderPayLabels>> = Object.freeze({ en: Object.freeze({ title: "Hello" }), ar: Object.freeze({ title: "مرحبا" }) });\nexport const PROVIDER_PAY_LABELS_REVIEW_STATUS: Record<string, string> = Object.freeze({ en: "MACHINE_DRAFT", ar: "MACHINE_DRAFT" });`;
    const parsed = parseBmLabelsModule(ts);
    assert.equal(parsed.labels.en.title, "Hello");
    assert.equal(parsed.labels.ar.title, "مرحبا");
    assert.equal(parsed.reviewStatus.ar, "MACHINE_DRAFT");
    const st = extractOpsBundleReviewStatus('export const BUNDLE_REVIEW_STATUS: X = { ar: "SOURCE_APPROVED", en: "SOURCE_APPROVED", fr: "MACHINE_DRAFT", es: "MACHINE_DRAFT" };');
    assert.deepEqual(st, { ar: "SOURCE_APPROVED", en: "SOURCE_APPROVED", fr: "MACHINE_DRAFT", es: "MACHINE_DRAFT" });
  });
});
