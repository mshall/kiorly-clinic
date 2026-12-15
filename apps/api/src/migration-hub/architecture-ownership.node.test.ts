/**
 * Fitness: Clinic MH module is a temporary façade after ADR-211.
 * Permanent independent ownership lives in mshall/kiorly-migration-hub.
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import {
  MH_DURABLE_OWNER_REPO,
  MH_FACADE_ROLE,
  MIGRATION_HUB_FLAG,
  MIGRATION_HUB_PLATFORM_FLAG,
} from "./migration-hub.constants";
import { stampFacadeOwnership } from "./facade-ownership.core";

const adr211 = join(__dirname, "../../../../Docs/adr/ADR-211-independent-migration-hub.md");
const adr210 = join(__dirname, "../../../../Docs/adr/ADR-210-migration-hub.md");
const mhDoc = join(__dirname, "../../../../Docs/MIGRATION_HUB.md");
const facadeDoc = join(__dirname, "TEMPORARY_FACADE.md");
const nestEntryFiles = [
  "migration-hub.service.ts",
  "migration-hub.controller.ts",
  "migration-hub.module.ts",
  "index.ts",
] as const;

function listFilesRecursive(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...listFilesRecursive(p));
    else out.push(p);
  }
  return out;
}

describe("Migration Hub ownership (ADR-211)", () => {
  it("ADR-211 exists and supersedes ADR-210 ownership", () => {
    const text = readFileSync(adr211, "utf8");
    assert.match(text, /independent shared platform service/i);
    assert.match(text, /Supersedes.*ADR-210/i);
    assert.match(text, /migration\.hub\.enabled/);
    assert.match(text, /temporary façade/i);
    const adr210Text = readFileSync(adr210, "utf8");
    assert.match(adr210Text, /SUPERSEDED IN PART/i);
  });

  it("Clinic module must not claim permanent microservice prohibition as current policy", () => {
    // Historical ADR-210 still contains the old phrase; supersession must be explicit.
    const supersession = readFileSync(adr211, "utf8");
    assert.match(supersession, /no new microservice/i);
    assert.match(supersession, /insufficient/i);
  });

  it("exports platform flag + durable owner constants for the façade", () => {
    assert.equal(MIGRATION_HUB_PLATFORM_FLAG, "migration.hub.enabled");
    assert.equal(MIGRATION_HUB_FLAG, "clinic.migration_hub_v1");
    assert.equal(MH_DURABLE_OWNER_REPO, "mshall/kiorly-migration-hub");
    assert.equal(MH_FACADE_ROLE, "temporary_facade");
  });

  it("Nest entrypoints declare TEMPORARY_FACADE and fail-closed Hub ownership", () => {
    for (const file of nestEntryFiles) {
      const text = readFileSync(join(__dirname, file), "utf8");
      assert.match(text, /TEMPORARY_FACADE/, `${file} missing TEMPORARY_FACADE header`);
      assert.match(text, /ADR-211/, `${file} missing ADR-211`);
    }
    const service = readFileSync(join(__dirname, "migration-hub.service.ts"), "utf8");
    assert.match(service, /stampFacadeOwnership/);
    assert.match(service, /MIGRATION_HUB_PLATFORM_FLAG/);
    assert.match(service, /do not add new orchestration engines/i);
  });

  it("create path ownership stamp records Hub as durable owner", () => {
    const stamped = stampFacadeOwnership({ hello: true });
    const ownership = stamped.platformOwnership as Record<string, unknown>;
    assert.equal(ownership.durableOwnerRepo, MH_DURABLE_OWNER_REPO);
    assert.equal(ownership.canonicalFlag, MIGRATION_HUB_PLATFORM_FLAG);
    assert.equal(ownership.clinicFlagAlias, MIGRATION_HUB_FLAG);
    assert.equal(ownership.clinicRole, MH_FACADE_ROLE);
  });

  it("Nest façade must not import quarantined connector SDK duplicates", () => {
    const forbidden = [
      "/_quarantine/",
      "connectors/sdk/",
      "connectors/adapters/",
      "connector-sdk-duplicate",
    ];
    for (const file of nestEntryFiles) {
      const text = readFileSync(join(__dirname, file), "utf8");
      for (const needle of forbidden) {
        assert.equal(
          text.includes(needle),
          false,
          `${file} must not import ${needle}`,
        );
      }
    }
    // Live connectors/ must not reintroduce sdk|adapters trees
    assert.equal(existsSync(join(__dirname, "connectors/sdk")), false);
    assert.equal(existsSync(join(__dirname, "connectors/adapters")), false);
    assert.ok(existsSync(join(__dirname, "_quarantine/connector-sdk-duplicate/sdk")));
    assert.ok(existsSync(join(__dirname, "connectors/QUARANTINE.md")));
  });

  it("Docs record PARTIAL façade extraction progress", () => {
    const doc = readFileSync(mhDoc, "utf8");
    assert.match(doc, /PARTIAL/i);
    assert.match(doc, /temporary façade/i);
    assert.match(doc, /migration\.hub\.enabled/);
    assert.match(doc, /mshall\/kiorly-migration-hub/);
    assert.ok(existsSync(facadeDoc));
    const facade = readFileSync(facadeDoc, "utf8");
    assert.match(facade, /TEMPORARY_FACADE/);
    assert.match(facade, /Do not expand/i);
  });

  it("pure cores still used by Nest remain outside quarantine", () => {
    const required = [
      "connectors/connector-catalog.core.ts",
      "orchestration/lifecycle.core.ts",
      "mapping/field-mapping.core.ts",
      "portability/export-manifest.core.ts",
      "readiness/migration-readiness.core.ts",
      "security/job-access.core.ts",
      "validation/completeness-gate.core.ts",
      "facade-ownership.core.ts",
    ];
    for (const rel of required) {
      assert.ok(existsSync(join(__dirname, rel)), `missing Nest-used core ${rel}`);
    }
    // Quarantine should not be empty after SDK move
    const quarantined = listFilesRecursive(join(__dirname, "_quarantine/connector-sdk-duplicate"));
    assert.ok(quarantined.some((p) => p.endsWith("connector-sdk.core.ts")));
  });
});
