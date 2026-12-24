/* G01 security-privacy lane: "no unsupported certification claims". Scans every user-facing and public-doc text in this repo (web locales in en/fr/es/ar, public web files,
   legal content, Docs, README, provider-website, business-growth, onboarding and patient-first docs) and fails on an unqualified certification, compliance, accreditation
   or approval claim for a named framework. The allowlist (certification-claims-allowlist.json) is empty: an entry needs an evidence file that exists.
   Evidence: FIXTURE_TESTED (lint plus synthetic positives in four languages). Wording check only, never legal review or a certification statement. */
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, it } from "node:test";
import { applyClaimAllowlist, findCertificationClaims, type ClaimAllow } from "./certification-claims-lint";

const root = join(__dirname, "..", "..", "..", "..");
function walk(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    if (["node_modules", ".git", "dist", "coverage"].includes(name)) continue;
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) out.push(...walk(p));
    else if (st.size < 3_000_000 && /\.(json|md|txt|html|tsx)$/.test(name) && !/package(-lock)?\.json$|openapi|\.test\.tsx$/.test(name)) out.push(p);
  }
  return out;
}
const SCOPE = [
  "apps/web/src/locales", "apps/web/public", "apps/web/index.html", "apps/api/src/legal", "Docs", "README.md",
  "_docs/kiorly-provider-websites", "_docs/business-growth", "_docs/onboarding", "_docs/patient-first", "_docs/kiorly-global-mobile-brand",
];
const files = SCOPE.flatMap((s) => { const p = join(root, s); return existsSync(p) ? (statSync(p).isDirectory() ? walk(p) : [p]) : []; });
const allow = JSON.parse(readFileSync(join(__dirname, "certification-claims-allowlist.json"), "utf8")) as ClaimAllow[];

describe("no unsupported certification claims", () => {
  it("the scan covers the real public text set, including all four locales", () => {
    assert.ok(files.length > 150, `only ${files.length} files scanned`);
    for (const l of ["en", "fr", "es", "ar"]) assert.ok(files.some((f) => f.endsWith(`locales/${l}.json`)), `locale ${l} missing from scan`);
  });

  it("no scanned text claims certification, compliance, accreditation or approval for a named framework without a qualifier", () => {
    const v = files.flatMap((f) => findCertificationClaims(relative(root, f), readFileSync(f, "utf8")));
    const left = applyClaimAllowlist(v, allow, (p) => existsSync(join(root, p)));
    assert.deepEqual(left, []);
  });

  it("every allowlist entry names an evidence file that exists (empty today)", () => {
    for (const a of allow) assert.ok(existsSync(join(root, a.evidencePath)), `${a.file}: evidence ${a.evidencePath} is missing`);
  });

  it("flags unqualified claims in English, French, Spanish and Arabic", () => {
    for (const t of [
      "Kiorly is ISO 27001 certified.",
      "We are HIPAA compliant and SOC 2 Type II audited.",
      "Plateforme certifiée ISO 27001 et conforme au RGPD GDPR.",
      "Plataforma certificada ISO 27001 y SOC 2.",
      "منصة حاصلة على شهادة ISO 27001",
      "Our device is FDA approved.",
      "Product is CE marked and MDR certified.",
    ]) assert.equal(findCertificationClaims("x.md", t).length, 1, t);
  });

  it("accepts honest statements: alignment, readiness, negations and requirements", () => {
    for (const t of [
      "This document maps platform controls to common frameworks, not a certification statement.",
      "External audit required for formal ISO 27001 or SOC 2 attestation.",
      "We do not invent certifications or claim HIPAA compliance.",
      "Readiness checklist for ISO 27001 (no certification claimed).",
      "Nous n’inventons aucune certification ISO 27001.",
      "No afirmamos estar certificados en ISO 27001.",
      "لا نزعم الحصول على شهادة ISO 27001",
      "GDPR alignment, UNVERIFIED until counsel review.",
      "Our pricing is approved by the clinic admin.",
    ]) assert.deepEqual(findCertificationClaims("x.md", t), [], t);
  });

  it("an allowlist entry without existing evidence does not hide a violation, and one with evidence does", () => {
    const v = findCertificationClaims("web/en.json", 'Kiorly is ISO 27001 certified.');
    assert.equal(applyClaimAllowlist(v, [{ file: "web/en.json", contains: "ISO 27001", evidencePath: "" }], () => true).length, 1);
    assert.equal(applyClaimAllowlist(v, [{ file: "web/en.json", contains: "ISO 27001", evidencePath: "missing.pdf" }], () => false).length, 1);
    assert.equal(applyClaimAllowlist(v, [{ file: "web/en.json", contains: "ISO 27001", evidencePath: "cert.pdf" }], () => true).length, 0);
  });
});
