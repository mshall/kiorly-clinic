import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import {
  REPO_ROOT, OUTPUTS, LOCALE_META, SNAPSHOT_REL, RISK_CLASS_DISPLAY, MISSING_KEY_MARKER,
  flattenCatalogue, mdCell, classifyHeldKey, buildPackModel, renderPackMarkdown, loadRealInputs, generateAll, sha256,
} from "./i18n-native-review-pack.mjs";

/** Split a Markdown table line on unescaped pipes; returns the cells without the outer empty parts. */
function tableCells(line) {
  return line.split(/(?<!\\)\|/).slice(1, -1).map((c) => c.trim());
}

/** Every data row of every table whose last column header is exactly "Reviewer" must end in an empty Reviewer cell. */
function reviewerRows(markdown) {
  const lines = markdown.split("\n");
  const rows = [];
  for (let i = 0; i < lines.length; i += 1) {
    if (!/^\| .* \| Reviewer \|$/.test(lines[i])) continue;
    let j = i + 1;
    if (!/^\| .*---.*\|$/.test(lines[j])) throw new Error(`TABLE_SEPARATOR_MISSING at line ${j + 1}`);
    j += 1;
    while (j < lines.length && lines[j].startsWith("|")) {
      const cells = tableCells(lines[j]);
      rows.push({ line: j + 1, cells, reviewer: cells[cells.length - 1] });
      j += 1;
    }
    i = j - 1;
  }
  return rows;
}

describe("Q-216 native review pack — real inputs", () => {
  it("loads the snapshot and verifies the Clinic input file hashes", () => {
    const inputs = loadRealInputs(REPO_ROOT);
    assert.equal(inputs.snapshot.schema, "kiorly.i18n.native-review-pack-inputs/1");
    assert.equal(inputs.snapshot.clinic.readRef.length, 40);
    assert.equal(inputs.snapshot.platform.version, "0.86.0");
    assert.equal(inputs.snapshot.platform.ref, "e2ef7bbd47a84cef9762b240bf61bb89b971d598");
    assert.equal(inputs.snapshot.platform.pinnedBy.ref, "b755cff63a0fa7b25b57abc90c4374197d8cf57c");
    assert.equal(inputs.snapshot.comms.items.length, 40);
    // Read-only: loading inputs changed no locale file.
    for (const loc of ["en", "fr", "es"]) {
      const rel = `apps/web/src/locales/${loc}.json`;
      assert.equal(sha256(fs.readFileSync(path.join(REPO_ROOT, rel))), inputs.snapshot.clinic.localeFiles[rel].sha256);
    }
  });

  it("produces both packs with the measured counts and no missing target strings", () => {
    const packs = generateAll(REPO_ROOT);
    assert.deepEqual(Object.keys(packs), ["fr", "es"]);
    const expected = {
      fr: { clinical: 272, consent: 50, financial: 597, legal: 46, keywords: 97, rows: 1103 },
      es: { clinical: 272, consent: 50, financial: 597, legal: 46, keywords: 109, rows: 1115 },
    };
    for (const locale of ["fr", "es"]) {
      const { model } = packs[locale];
      assert.equal(model.catalogue.total, 965);
      for (const cls of RISK_CLASS_DISPLAY) assert.equal(model.catalogue.counts[cls], expected[locale][cls], `${locale} ${cls}`);
      assert.equal(model.catalogue.missingTarget, 0);
      assert.equal(model.catalogue.multiClass, 23);
      assert.equal(model.catalogue.namespaceFallback, 2);
      assert.equal(model.catalogue.flatCounts.en, 6844);
      assert.equal(model.catalogue.flatCounts.fr, 6864);
      assert.equal(model.catalogue.flatCounts.es, 6864);
      assert.equal(model.comms.total, 40);
      assert.equal(model.comms.templateCount, 20);
      assert.equal(model.emergency.keywordTotal, expected[locale].keywords);
      assert.equal(model.grandTotal, expected[locale].rows);
      assert.equal(packs[locale].model.catalogue.rows.filter((r) => r.machine === MISSING_KEY_MARKER).length, 0);
      // The three cross-repo gate inputs are complete for this locale.
      for (const g of model.comms.groups) for (const r of g.rows) assert.ok(r.machine && r.en && r.review, `${locale} comms ${r.sourceKey}`);
      for (const c of model.emergency.categories) {
        assert.ok(c.anchors.length > 0, `anchors ${c.category}`);
        for (const r of c.rows) assert.ok(r.machine && r.en, `${locale} emergency ${r.sourceRef}`);
      }
      assert.ok(model.emergency.guidance.en.startsWith("NEEDS_HUMAN_APPROVAL"));
      assert.ok(model.emergency.guidance.machine.startsWith("NEEDS_HUMAN_APPROVAL"));
    }
  });

  it("is deterministic and the committed pack files are current (byte-identical)", () => {
    const first = generateAll(REPO_ROOT);
    const second = generateAll(REPO_ROOT);
    for (const locale of ["fr", "es"]) {
      assert.equal(first[locale].sha256, second[locale].sha256);
      const committed = fs.readFileSync(path.join(REPO_ROOT, OUTPUTS[locale]), "utf8");
      assert.equal(sha256(committed), first[locale].sha256, `${locale} committed pack is stale; run --write`);
      assert.equal(committed, first[locale].markdown);
    }
  });

  it("lists every held key exactly once and lists no non-held key", () => {
    const inputs = loadRealInputs(REPO_ROOT);
    const enFlat = flattenCatalogue(inputs.catalogues.en);
    const held = Object.keys(enFlat).filter((k) => inputs.rules.isCriticalKey(k)).sort();
    assert.equal(held.length, 965);
    for (const locale of ["fr", "es"]) {
      const model = buildPackModel(locale, inputs);
      const listed = model.catalogue.rows.map((r) => r.key).sort();
      assert.deepEqual(listed, held);
      assert.equal(new Set(listed).size, listed.length);
      const fromSections = RISK_CLASS_DISPLAY.flatMap((cls) => model.catalogue.byClass[cls].map((r) => r.key));
      assert.equal(fromSections.length, held.length);
      assert.deepEqual([...fromSections].sort(), held);
    }
  });

  for (const locale of ["fr", "es"]) {
    it(`${locale}: every Reviewer cell is blank, rows are grouped by risk class, and no review status is claimed`, () => {
      const packs = generateAll(REPO_ROOT);
      const { markdown, model } = packs[locale];
      const rows = reviewerRows(markdown);
      assert.equal(rows.length, model.grandTotal, `${locale}: one Reviewer cell per data row`);
      for (const r of rows) assert.equal(r.reviewer, "", `${locale}: Reviewer must be blank at line ${r.line}`);
      // Part A classes appear as sections in the requested order with all keys.
      const lines = markdown.split("\n");
      for (const [i, cls] of RISK_CLASS_DISPLAY.entries()) {
        assert.ok(lines.some((l) => l.startsWith(`### A${i + 1}. `)), `A${i + 1} heading`);
        assert.equal(model.catalogue.byClass[cls].length, model.catalogue.counts[cls]);
        assert.ok(lines.includes(`### A${i + 1}. ${["Clinical", "Consent", "Financial", "Legal"][i]} — ${model.catalogue.counts[cls]} keys (${LOCALE_META[locale].name} rows)`));
      }
      // The pack says what it is not.
      assert.ok(markdown.includes("NOT REVIEWED. Every `Reviewer` cell in this file is blank."));
      assert.ok(markdown.includes("Flags stay OFF; no locale file is edited; no review status is written."));
      assert.ok(!/APPROVED\s*\|$/.test(markdown));
    });
  }

  for (const locale of ["fr", "es"]) {
    it(`${locale}: emergency routing renders the snapshot approver for keywords and guidance`, () => {
      const packs = generateAll(REPO_ROOT);
      const { snapshot } = loadRealInputs(REPO_ROOT);
      const approver = snapshot.emergency.status[locale].approver;
      assert.equal(approver, "CMO and a native clinical reviewer");
      const { markdown, model } = packs[locale];
      assert.equal(model.emergency.status.approver, approver);

      const lines = markdown.split("\n");
      const summaryKeywords = lines.find((l) => l.startsWith("| C | Emergency keywords by category (C1–C9) |"));
      const summaryGuidance = lines.find((l) => l.startsWith("| C | Emergency guidance copy (C10) |"));
      const signOff = lines.find((l) => l.startsWith("| C1–C10 Emergency keywords and guidance |"));
      assert.ok(summaryKeywords, `${locale}: C1–C9 summary row missing`);
      assert.ok(summaryGuidance, `${locale}: C10 summary row missing`);
      assert.ok(signOff, `${locale}: C1–C10 sign-off row missing`);
      assert.equal(tableCells(summaryKeywords).at(-1), approver, `${locale}: C1–C9 routing cell must render the snapshot approver`);
      assert.equal(tableCells(summaryGuidance).at(-1), approver, `${locale}: C10 routing cell must render the snapshot approver`);
      assert.equal(tableCells(signOff)[1], approver, `${locale}: C1–C10 reviewer cell must render the snapshot approver`);

      assert.ok(markdown.includes(`approver \`${approver}\` for fr/es`), `${locale}: emergency hold row must render the snapshot approver`);
      assert.ok(!markdown.includes("fr: CMO; es: native clinical reviewer"), `${locale}: understated emergency routing must not appear`);
      const generatorSrc = fs.readFileSync(path.join(REPO_ROOT, "scripts/i18n-native-review-pack.mjs"), "utf8");
      assert.ok(!generatorSrc.includes("fr: CMO; es: native clinical reviewer"), "generator must not hard-code understated emergency routing");
      assert.ok(!generatorSrc.includes(approver), "generator must render the emergency approver from the snapshot, not hard-code it");
    });
  }
});

describe("Q-216 native review pack — classification and escaping", () => {
  it("groups a held key by primary class precedence and reports the other matching classes", () => {
    const inputs = loadRealInputs(REPO_ROOT);
    const rules = inputs.rules;
    const cls = (key) => classifyHeldKey(key, rules);
    assert.deepEqual({ ...cls("legal.patientPrivacyNotice") }, { primary: "consent", also: ["legal"], basis: "token" });
    assert.deepEqual({ ...cls("admin.billing.kiorly.referral.title") }, { primary: "financial", also: ["clinical"], basis: "token" });
    assert.deepEqual({ ...cls("rxShare.errorConsent") }, { primary: "consent", also: ["clinical"], basis: "token" });
    assert.deepEqual({ ...cls("invoices.doc.missing.legalName") }, { primary: "financial", also: ["legal"], basis: "token" });
    assert.deepEqual({ ...cls("labOrders.loadError") }, { primary: "clinical", also: [], basis: "namespace" });
    assert.deepEqual({ ...cls("nurse.safety.emergency") }, { primary: "clinical", also: [], basis: "token" });
    assert.equal(cls("nav.home"), null);
  });

  it("builds rows only for held keys, with a missing-target marker when needed", () => {
    const inputs = loadRealInputs(REPO_ROOT);
    const en = { "legal.patientPrivacyNotice": "Patient privacy notice", "rxShare.errorConsent": "The patient has not agreed.", "nav.home": "Home" };
    const fr = { "legal.patientPrivacyNotice": "Avis de confidentialité des patients", "rxShare.errorConsent": "Le patient n'a pas donné son accord.", "nav.home": "Accueil" };
    const rows = (function build(enObj, frObj) {
      // Reuse the real builder through a minimal set of catalogues.
      const model = buildPackModel("fr", { ...inputs, catalogues: { en: enObj, fr: frObj, es: frObj } });
      return model.catalogue.rows;
    })(en, fr);
    assert.deepEqual(rows.map((r) => r.key), ["legal.patientPrivacyNotice", "rxShare.errorConsent"]);
    assert.deepEqual(rows.map((r) => r.primary), ["consent", "consent"]);
    assert.deepEqual(rows.map((r) => r.also), [["legal"], ["clinical"]]);
    assert.equal(rows[0].machine, "Avis de confidentialité des patients");
    // en fallback: an empty/missing target shows the marker, never the English source silently.
    const missing = buildPackModel("fr", { ...inputs, catalogues: { en, fr: { ...fr, "rxShare.errorConsent": "" }, es: fr } }).catalogue.rows;
    assert.equal(missing.find((r) => r.key === "rxShare.errorConsent").machine, MISSING_KEY_MARKER);
  });

  it("escapes Markdown table hazards without changing the shown text", () => {
    assert.equal(mdCell("a | b"), "a \\| b");
    assert.equal(mdCell("line 1\nline 2"), "line 1<br>line 2");
    assert.equal(mdCell("a < b & c > d"), "a &lt; b &amp; c &gt; d");
    assert.equal(mdCell("{{count}} …"), "{{count}} …");
  });

  it("keeps the platform snapshot statuses verbatim: vendor approval pending on text, none approved", () => {
    const { snapshot } = loadRealInputs(REPO_ROOT);
    const textItems = snapshot.comms.items.filter((i) => i.field === "text");
    const subjectItems = snapshot.comms.items.filter((i) => i.field === "subject");
    assert.equal(textItems.length, 20);
    assert.equal(subjectItems.length, 20);
    for (const it of textItems) {
      assert.equal(it.fr.vendorStatus, "VENDOR_APPROVAL_PENDING");
      assert.equal(it.es.vendorStatus, "VENDOR_APPROVAL_PENDING");
      assert.ok(["MACHINE_DRAFT", "NEEDS_NATIVE_REVIEW"].includes(it.fr.review));
      assert.ok(["MACHINE_DRAFT", "NEEDS_NATIVE_REVIEW"].includes(it.es.review));
    }
    for (const it of subjectItems) {
      assert.equal(it.fr.vendorStatus, undefined);
      assert.equal(it.es.vendorStatus, undefined);
    }
    assert.deepEqual(snapshot.emergency.status.fr, { status: "NEEDS_HUMAN", tier: "T3", approver: "CMO and a native clinical reviewer" });
    assert.deepEqual(snapshot.emergency.status.es, { status: "NEEDS_HUMAN", tier: "T3", approver: "CMO and a native clinical reviewer" });
    assert.equal(snapshot.emergency.number, "123");
    assert.equal(snapshot.emergency.guidance.bookingBlocked, true);
  });
});
