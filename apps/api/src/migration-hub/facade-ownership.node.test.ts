import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  MH_PLATFORM_OWNERSHIP_KEY,
  readFacadeOwnership,
  stampFacadeOwnership,
} from "./facade-ownership.core";
import {
  MH_DURABLE_OWNER_REPO,
  MH_FACADE_ROLE,
  MIGRATION_HUB_FLAG,
  MIGRATION_HUB_PLATFORM_FLAG,
} from "./migration-hub.constants";

describe("facade-ownership (ADR-211)", () => {
  it("stamps Hub durable ownership and preserves caller assessment fields", () => {
    const now = new Date("2026-12-15T12:00:00.000Z");
    const out = stampFacadeOwnership({ riskTier: "Standard", note: "keep-me" }, now);
    assert.equal(out.riskTier, "Standard");
    assert.equal(out.note, "keep-me");
    const stamp = out[MH_PLATFORM_OWNERSHIP_KEY] as Record<string, unknown>;
    assert.equal(stamp.durableOwnerRepo, MH_DURABLE_OWNER_REPO);
    assert.equal(stamp.clinicRole, MH_FACADE_ROLE);
    assert.equal(stamp.canonicalFlag, MIGRATION_HUB_PLATFORM_FLAG);
    assert.equal(stamp.clinicFlagAlias, MIGRATION_HUB_FLAG);
    assert.equal(stamp.adr, "ADR-211");
    assert.equal(stamp.stampedAt, "2026-12-15T12:00:00.000Z");
  });

  it("overwrites a prior platformOwnership object fail-closed to Hub", () => {
    const out = stampFacadeOwnership({
      platformOwnership: { durableOwnerRepo: "wrong", clinicRole: "permanent" },
    });
    const read = readFacadeOwnership(out);
    assert.ok(read);
    assert.equal(read!.durableOwnerRepo, MH_DURABLE_OWNER_REPO);
    assert.equal(read!.clinicRole, MH_FACADE_ROLE);
  });

  it("readFacadeOwnership rejects missing or wrong stamps", () => {
    assert.equal(readFacadeOwnership(null), null);
    assert.equal(readFacadeOwnership({}), null);
    assert.equal(
      readFacadeOwnership({ platformOwnership: { durableOwnerRepo: "other" } }),
      null,
    );
  });
});
