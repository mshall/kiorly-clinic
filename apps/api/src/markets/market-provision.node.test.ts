import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MarketProvisionService } from "./market-provision.service";

describe("MarketProvisionService (SC-01)", () => {
  const svc = new MarketProvisionService();

  it("Egypt market reuses shared frankfurt stack", () => {
    const r = svc.resolveProvision("eu-central-1", "frankfurt");
    assert.equal(r.mode, "shared");
    assert.equal(r.dataRegion, "eu-central-1");
  });

  it("cairo cell (Huawei) requires a Huawei deploy via OpenTofu, not the AWS script", () => {
    const r = svc.resolveProvision("af-north-1", "cairo");
    assert.equal(r.mode, "deploy_required");
    assert.match(r.message, /Huawei/);
    assert.match(r.message, /af-north-1/);
    assert.doesNotMatch(r.message, /KIORLY_HOST_CELL=cairo/);
  });

  it("uae cell (AWS) requires an AWS deploy in me-central-1", () => {
    const r = svc.resolveProvision("me-central-1", "uae");
    assert.equal(r.mode, "deploy_required");
    assert.match(r.message, /KIORLY_HOST_CELL=uae/);
    assert.match(r.message, /me-central-1/);
  });
});