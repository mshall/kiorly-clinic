import assert from "node:assert/strict";
import { describe, it, test } from "node:test";
import fs, { existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
// ci-required's aggregate logic self-test checks out only scripts/ci (sparse); the K6 core and config live in scripts/.
// Full-checkout jobs (CI test / static) run all 7 tests; the sparse aggregate job skips them cleanly via the repo's sparse-skip idiom.
const CONFIG_URL = new URL("../business-journey-translation-pack.config.mjs", import.meta.url);
const CORE_URL = new URL("../pay-recovery-translation-pack.mjs", import.meta.url);
const SPARSE_OK = existsSync(fileURLToPath(CONFIG_URL)) && existsSync(fileURLToPath(CORE_URL));
const cfg = SPARSE_OK ? await import(CONFIG_URL.href) : null;
const coreMod = SPARSE_OK ? await import(CORE_URL.href) : null;
const {
  BUSINESS_JOURNEY_TERMS, EXPECTED_TERM_NAMES, BUSINESS_JOURNEY_SURFACES, RECORDED_CLINIC_SHA,
  extractLiteralTKeys, isExcludedClassFKey, flattenEn, flattenTargetPresent, getBySegments,
  jqRawLeafCount, assertCountsMatch, deriveSourceReviewStatus, collectBusinessJourneyInput,
  buildBusinessJourneyModel, renderBusinessJourneyPack, assertPackInvariants, buildBusinessJourneyMarkdown, sha256Hex, journeyTermsForText,
} = cfg ?? {};
const { MISSING_KEY_MARKER } = coreMod ?? {};

const CONFIG_PATH = fileURLToPath(new URL("../business-journey-translation-pack.config.mjs", import.meta.url));

function writeJson(p, v) {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, JSON.stringify(v, null, 2));
}

function makeFixtureRepo() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "k4-tpack-"));
  execFileSync("git", ["init", "-q"], { cwd: dir });
  execFileSync("git", ["config", "user.name", "Fixture"], { cwd: dir });
  execFileSync("git", ["config", "user.email", "fixture@example.invalid"], { cwd: dir });

  const en = {
    signup: { title: "Create provider account", branchRole: "Choose branch and role {{org}}", safeNote: "Verification code sent" },
    clinics: { add: "Add branch", staffPerm: "Staff permission for role" },
    admin: { users: "Staff users", perm: "Permission to verify provider", verif: "Verification status" },
    common: { ok: "OK" },
    nurse: { safety: { timerHelp: "Hold timer during clinical care" } },
  };
  const ar = {
    signup: { title: "إنشاء حساب مقدم الخدمة", branchRole: "اختر الفرع والدور {{org}}" },
    clinics: { add: "إضافة فرع", staffPerm: "صلاحية الموظف للدور" },
    admin: { users: "المستخدمون", perm: "صلاحية التحقق", verif: "حالة التحقق" },
    common: { ok: "حسناً" },
    nurse: { safety: { timerHelp: "نص التايمر السريري" } },
  };
  const fr = {
    signup: { title: "Créer un compte" }, // branchRole intentionally missing -> MISSING_KEY_IN_TARGET
    clinics: { add: "Ajouter une succursale", staffPerm: "Permission du personnel" },
    admin: { users: "Utilisateurs", perm: "Autorisation", verif: "Statut de vérification" },
    common: { ok: "OK" },
    nurse: { safety: { timerHelp: "Aide minuterie" } },
  };
  const es = JSON.parse(JSON.stringify(en));

  for (const [l, obj] of [["en", en], ["ar", ar], ["fr", fr], ["es", es]]) writeJson(path.join(dir, `apps/web/src/locales/${l}.json`), obj);

  fs.mkdirSync(path.join(dir, "apps/web/src/lib"), { recursive: true });
  fs.writeFileSync(path.join(dir, "apps/web/src/lib/i18n.ts"), "// French and Spanish (W2-CL-WEB): lazy chunk; Arabic catalogue loaded directly\n");
  fs.writeFileSync(path.join(dir, "apps/web/src/lib/i18n-critical.ts"), "// French and Spanish catalogues still carry a MACHINE_DRAFT translation; NATIVE_CRITICAL_APPROVED\n");

  const srcByPath = {
    "apps/web/src/features/signup/signup-page.tsx": `export const x = () => [t("signup.title"), t('signup.branchRole'), t("nurse.safety.timerHelp"), t(dynamicKey), i18n.t("signup.safeNote")];`,
    "apps/web/src/features/clinics/clinics-page.tsx": `const a = t('clinics.add'); const b = t("clinics.staffPerm"); const c = t(otherVar);`,
    "apps/web/src/features/clinics/add-clinic-dialog.tsx": `const d = t("clinics.add"); const e = t("common.ok");`,
    "apps/web/src/features/admin/admin-org-users-panel.tsx": `const f = t("admin.users"); const g = t("admin.perm"); const h = t("admin.verif");`,
  };
  for (const s of BUSINESS_JOURNEY_SURFACES) {
    for (const f of s.files) {
      const p = path.join(dir, f);
      fs.mkdirSync(path.dirname(p), { recursive: true });
      fs.writeFileSync(p, srcByPath[f] ?? 't("common.ok");');
    }
  }
  execFileSync("git", ["add", "."], { cwd: dir });
  execFileSync("git", ["commit", "-qm", "fixture"], { cwd: dir });
  const sha = execFileSync("git", ["rev-parse", "HEAD"], { cwd: dir, encoding: "utf8" }).trim();
  return { dir, sha, cleanup: () => fs.rmSync(dir, { recursive: true, force: true }) };
}

test("sparse checkout guard is computed relative to test file URL", () => {
  assert.equal(typeof SPARSE_OK, "boolean");
  if (SPARSE_OK) assert.ok(existsSync(fileURLToPath(CONFIG_URL)));
});

describe("business journey translation pack config (W592-K4)", { skip: !SPARSE_OK && "K6 core and K4 config outside sparse scripts/ci checkout" }, () => {
  it("declares the exact six required terms and matches word families", () => {
    assert.deepEqual(BUSINESS_JOURNEY_TERMS.map((t) => t.term), EXPECTED_TERM_NAMES);
    assert.equal(BUSINESS_JOURNEY_TERMS.length, 6);
    const byTerm = Object.fromEntries(BUSINESS_JOURNEY_TERMS.map((t) => [t.term, t.re]));
    assert.ok(byTerm.branch.test("two branches")); assert.ok(byTerm.branch.test("one branch")); assert.ok(!byTerm.branch.test("branchless"));
    assert.ok(byTerm.permission.test("permissions")); assert.ok(byTerm.provider.test("Provider")); assert.ok(byTerm.role.test("roles"));
    assert.ok(byTerm.staff.test("staff")); assert.ok(!byTerm.staff.test("staffing2")); assert.ok(byTerm.verification.test("Verification"));
  });

  it("extracts literal t() keys, skips member .t() calls, counts dynamic calls and excludes class F keys", () => {
    const r = extractLiteralTKeys(`t("a.b") + t('c.d') + t("a.b") + t(dyn) + i18n.t("member.key") + t("nurse.safety.timerHelp") + t("nurse.safety.other")`);
    assert.deepEqual(r.keys, ["a.b", "c.d"]);
    assert.deepEqual(r.excludedClassFKeys, ["nurse.safety.other", "nurse.safety.timerHelp"]);
    assert.equal(r.nonLiteralTCallCount, 1);
    assert.equal(isExcludedClassFKey("nurse.safety.timerHelp"), true);
    assert.equal(isExcludedClassFKey("nurse.safety.timerHelpExtra".replace("Extra", "")), true);
    assert.equal(isExcludedClassFKey("clinics.timerHelp"), false);
  });

  it("resolves nested keys strictly and counts raw JSON leaves with jq", () => {
    const en = { a: { b: "hello {{n}}" } };
    assert.deepEqual(flattenEn(en, ["a.b"]), { "a.b": "hello {{n}}" });
    assert.throws(() => flattenEn(en, ["a.missing"]), /EN_KEY_MISSING_OR_NONSTRING/);
    assert.deepEqual(flattenTargetPresent({ a: { b: "x" } }, ["a.b", "a.c"]), { "a.b": "x" });
    assert.equal(getBySegments(en, ["a", "b"]), "hello {{n}}");
    assert.equal(jqRawLeafCount(JSON.stringify(en), [["a", "b"], ["a", "missing"]]), 1);
    assert.equal(assertCountsMatch("x", 3, 3), 3);
    assert.throws(() => assertCountsMatch("x", 3, 2), /COUNT_MISMATCH_x/);
  });

  it("derives source-stated statuses and fails closed if source markers are absent", () => {
    const st = deriveSourceReviewStatus("French and Spanish (W2-CL-WEB)", "MACHINE_DRAFT");
    assert.equal(st.fr, "MACHINE_DRAFT"); assert.equal(st.es, "MACHINE_DRAFT"); assert.ok(st.ar.startsWith("no status label in source"));
    assert.throws(() => deriveSourceReviewStatus("French and Spanish (W2-CL-WEB)", "no marker"), /SOURCE_STATUS_MARKER_MISSING/);
  });

  it("builds the pack from a git fixture at an exact SHA with missing rows, class F exclusion, all six terms and empty review columns", () => {
    const fx = makeFixtureRepo();
    try {
      const input = collectBusinessJourneyInput({ repoDir: fx.dir, sha: fx.sha });
      const model = buildBusinessJourneyModel(input);
      const md = renderBusinessJourneyPack(model);
      assert.ok(assertPackInvariants(model, md));
      assert.equal(model.surfaces.length, 3);
      assert.equal(model.surfaces[0].enKeyCount, 2, "timerHelp excluded from s03 literal keys");
      assert.equal(model.surfaces[0].meta.excludedClassFCount, 1);
      const frSummary = model.surfaces[0].langSummaries.find((x) => x.lang === "fr");
      assert.equal(frSummary.missingCount, 1);
      assert.ok(md.includes(MISSING_KEY_MARKER));
      assert.ok(!md.includes("| `nurse.safety.timerHelp` |"));
      for (const s of model.surfaces) {
        assert.equal(s.termGlossary.length, 6);
        for (const l of ["ar", "fr", "es"]) {
          for (const r of s.tablesByLang[l]) {
            assert.equal(r.reviewer, ""); assert.equal(r.date, ""); assert.equal(r.decision, "");
            assert.notEqual(r.status, "REVIEWED");
          }
        }
      }
      // row terms come from K4 journey terms, not K6 pay terms
      assert.deepEqual(journeyTermsForText("Payout hold for provider branch"), ["branch", "provider"]);
    } finally {
      fx.cleanup();
    }
  });

  it("produces byte-identical output across two in-memory runs and two CLI --write runs", () => {
    const fx = makeFixtureRepo();
    try {
      const a = buildBusinessJourneyMarkdown({ repoDir: fx.dir, sha: fx.sha });
      const b = buildBusinessJourneyMarkdown({ repoDir: fx.dir, sha: fx.sha });
      assert.equal(sha256Hex(a.md), sha256Hex(b.md));
      const out1 = path.join(fx.dir, "pack1.md");
      const out2 = path.join(fx.dir, "pack2.md");
      execFileSync(process.execPath, [CONFIG_PATH, "--repo", fx.dir, "--sha", fx.sha, "--write", out1], { encoding: "utf8" });
      execFileSync(process.execPath, [CONFIG_PATH, "--repo", fx.dir, "--sha", fx.sha, "--write", out2], { encoding: "utf8" });
      assert.equal(Buffer.compare(fs.readFileSync(out1), fs.readFileSync(out2)), 0);
      assert.equal(fs.readFileSync(out1, "utf8"), a.md);
    } finally {
      fx.cleanup();
    }
  });

  it("pins a 40-hex recorded SHA constant and rejects malformed SHAs", () => {
    assert.match(RECORDED_CLINIC_SHA, /^[0-9a-f]{40}$/);
    assert.throws(() => collectBusinessJourneyInput({ repoDir: os.tmpdir(), sha: "abc" }), /SHA_NOT_40_HEX/);
  });
});
