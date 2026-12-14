import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import {
  CLINIC_FLAG_DEFINITIONS,
  CLINIC_FLAG_KEYS,
  EXTERNAL_PARENT_FLAG_KEYS,
  FEATURE_FLAG_KEYS,
  getFlagDefinition,
  isKnownFeatureFlagKey,
  isKnownOrExternalFlagKey,
  specialtyTemplateFlagKey,
} from "./feature-flag-keys";
import { FLAG_ENFORCEMENT } from "./flag-enforcement";

const SRC = join(process.cwd(), "src");

/**
 * Flags registered here before the kiorex-contracts catalogue has them. ADR-039: `telehealth.video` is proposed in
 * Docs/contracts/telehealth-contract-change.md (a PR against the sibling repo, which this repo must not edit). Remove the key
 * from this list as soon as flags/catalogue.json carries it; the drift test then checks it like every other flag.
 */
<<<<<<< HEAD
export const PENDING_CONTRACT_FLAG_KEYS: readonly string[] = ["telehealth.video", "clinic.session_plans", "clinic.pay_collections", "clinic.radiology_referral_handoff", "clinic.kiorly_pay_gateway", "clinic.workflow_automation", "clinic.enterprise_org", "clinic.enterprise_mpi", "clinic.enterprise_interop", "clinic.prearrival_checkin", "clinic.queue_display_v2", "clinic.agency_requests", "clinic.health_twin_marks", "clinic.ops_depth_v4", "clinic.patient_crm_v1"]; // identity patients.* and dental.* flags are in contracts 1.20.0 and 1.21.0; radiology_referral_handoff awaits a contracts release (other stream) // dental.* are in contracts 1.20.0 (sibling repo); pending only while the vendored tarball is older
=======
export const PENDING_CONTRACT_FLAG_KEYS: readonly string[] = ["telehealth.video", "clinic.session_plans", "clinic.pay_collections", "clinic.radiology_referral_handoff", "clinic.kiorly_pay_gateway", "clinic.workflow_automation", "clinic.enterprise_org", "clinic.prearrival_checkin", "clinic.queue_display_v2", "clinic.agency_requests", "clinic.health_twin_marks", "clinic.ops_depth_v4", "clinic.patient_crm_v1", "clinic.enterprise_mpi", "clinic.enterprise_interop"]; // identity patients.* and dental.* flags are in contracts 1.20.0 and 1.21.0; radiology_referral_handoff awaits a contracts release (other stream) // dental.* are in contracts 1.20.0 (sibling repo); pending only while the vendored tarball is older
>>>>>>> ae6655e4 (fix(flags): resolve merge-conflict markers in ff01 pending-contract list (union of CRM/MPI/interop keys))

function listTs(dir: string, out: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    const f = join(dir, n);
    if (statSync(f).isDirectory()) listTs(f, out);
    else if (n.endsWith(".ts") && !n.endsWith(".node.test.ts") && !n.endsWith(".integration.test.ts")) out.push(f);
  }
  return out;
}

describe("FF01 flag registry", () => {
  it("keeps the five pre-v2 keys", () => {
    for (const k of FEATURE_FLAG_KEYS) assert.ok(isKnownFeatureFlagKey(k), k);
  });

  it("every definition has AR + EN copy, class, scopes and unique key", () => {
    const seen = new Set<string>();
    for (const d of CLINIC_FLAG_DEFINITIONS) {
      assert.ok(!seen.has(d.key), `duplicate ${d.key}`);
      seen.add(d.key);
      assert.ok(d.descriptionEn && d.descriptionAr && d.whenOffEn && d.whenOffAr, d.key);
      assert.ok(/[؀-ۿ]/.test(d.descriptionAr) && /[؀-ۿ]/.test(d.whenOffAr), `${d.key} AR copy`);
      assert.ok(d.scopes.length > 0);
      // contracts 1.70.1: an AI-class flag may be launch-locked too; a Launch-locked class is always locked
      if (d.class === "Launch-locked") assert.equal(d.launchLocked, true, d.key);
      assert.equal(d.launchLocked, d.gate != null, d.key);
    }
  });

  it("dependencies resolve to registered or external parent keys", () => {
    for (const d of CLINIC_FLAG_DEFINITIONS) {
      for (const p of d.dependsOn) assert.ok(isKnownOrExternalFlagKey(p), `${d.key} -> ${p}`);
    }
    assert.ok((EXTERNAL_PARENT_FLAG_KEYS as readonly string[]).includes("kiorex.marketplace"));
  });

  it("specialty template family accepts concrete codes only", () => {
    assert.ok(isKnownFeatureFlagKey(specialtyTemplateFlagKey("DERMATOLOGY")));
    assert.equal(getFlagDefinition("clinic.specialty_templates.dermatology")?.launchLocked, true);
    assert.equal(isKnownFeatureFlagKey("clinic.specialty_templates."), false);
    assert.equal(isKnownFeatureFlagKey("clinic.nope"), false);
  });

  it("matches the pinned @kiorly/contracts flags/catalogue.json (always runs: the catalogue ships in the vendored package)", () => {
    const p = join(dirname(createRequire(join(process.cwd(), "package.json")).resolve("@kiorly/contracts/package.json")), "flags", "catalogue.json");
    assert.ok(existsSync(p), "the pinned contracts package carries flags/catalogue.json");
    const cat = JSON.parse(readFileSync(p, "utf8")) as {
      flags: { key: string; product: string; scopes: string[]; class: string; dependsOn: string[]; launchLocked: boolean }[];
    };
    // Kiorly Nurse is an edition of this codebase (ADR-031): its nurse.* keys (product "kiorly-nurse") live in the same registry.
    const mine = cat.flags.filter((f) => f.product === "kiorly-clinic" || f.product === "kiorly-nurse" || f.product === "kiorly-dental");
    assert.deepEqual(
      mine.map((f) => f.key).sort(),
      CLINIC_FLAG_DEFINITIONS.map((d) => d.key)
        .filter((k) => !PENDING_CONTRACT_FLAG_KEYS.includes(k) || mine.some((f) => f.key === k))
        .sort(),
    );
    for (const f of mine) {
      const d = CLINIC_FLAG_DEFINITIONS.find((x) => x.key === f.key)!;
      assert.deepEqual([...d.scopes], f.scopes, f.key);
      assert.equal(d.class, f.class, f.key);
      assert.deepEqual([...d.dependsOn], f.dependsOn, f.key);
      assert.equal(d.launchLocked, f.launchLocked, f.key);
      assert.equal(d.product, f.product, f.key);
      assert.equal(d.edition ?? undefined, (f as { edition?: string }).edition, f.key);
      // Launch-locked gates are human evidence (GHV1/GHV2/GKN1/GKN2): the registry names them, code never records them.
      const gateIds = (f as { gateIds?: string[] }).gateIds ?? [];
      for (const g of gateIds) assert.ok(d.gate?.includes(g) ?? false, `${f.key} gate text names ${g}`);
    }
  });

  it("unknown flag key referenced in code fails CI", () => {
    const re = /(?:RequiresFeature|requireFeature|flagOn|isEnabled|isEnabledForUser)\s*\(\s*(?:[^,"')]*,\s*)?["']([a-z_.]+)["']/g;
    const bad: string[] = [];
    for (const f of listTs(SRC)) {
      if (f.includes("/feature-flags/")) continue;
      const s = readFileSync(f, "utf8");
      let m: RegExpExecArray | null;
      while ((m = re.exec(s))) {
        if (!isKnownOrExternalFlagKey(m[1]!)) bad.push(`${f.replace(SRC, "")}: ${m[1]}`);
      }
    }
    assert.deepEqual(bad, []);
  });

  it("every registered flag has an enforcement site that exists and references the key", () => {
    for (const d of CLINIC_FLAG_DEFINITIONS) {
      const e = FLAG_ENFORCEMENT[d.key];
      assert.ok(e, `no enforcement entry for ${d.key}`);
      if (e.kind === "pending") continue;
      const base = d.keyPattern ? "clinic.specialty_templates" : d.key;
      const hit = e.files.some((rel) => {
        const s = readFileSync(join(SRC, rel), "utf8");
        return s.includes(base) || (d.keyPattern && s.includes("specialtyTemplateFlagKey"));
      });
      assert.ok(hit, `${d.key} not referenced in ${e.files.join(", ")}`);
    }
    assert.equal(CLINIC_FLAG_KEYS.length, CLINIC_FLAG_DEFINITIONS.length - 1);
  });

  it("Docs/FEATURE_FLAGS.md lists every key", () => {
    const doc = readFileSync(join(process.cwd(), "..", "..", "Docs", "FEATURE_FLAGS.md"), "utf8");
    for (const d of CLINIC_FLAG_DEFINITIONS) assert.ok(doc.includes(d.key), `FEATURE_FLAGS.md missing ${d.key}`);
  });
});
