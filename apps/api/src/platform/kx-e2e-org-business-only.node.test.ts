/**
 * kx-e2e-org seed, Business-only opt-in (W287). FIXTURE_TESTED: a recording stand-in for the Prisma client, no database, no network.
 * Default behaviour stays the original (a LIVE Marketplace listing and marketplace-bookable types); businessOnly creates neither.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ensureKxE2eOrg, kxE2eOptionsFromEnv } from "../../prisma/kx-e2e-org.seed";

type Call = { model: string; method: string; args: any };
function fakePrisma() {
  const calls: Call[] = [];
  const model = (name: string) => new Proxy({}, {
    get: (_t, method: string) => async (args: any) => {
      calls.push({ model: name, method, args });
      if (name === "market" && method === "findFirst") return { id: "m1", code: "EG", hostCell: "cell-1" };
      if (name === "plan" && method === "findFirst") return { id: "p1" };
      if (method === "findFirst" || method === "findUnique") return null;
      if (method === "create") return { id: `${name}-id`, isActive: true, marketplaceBookable: args?.data?.marketplaceBookable, ...args?.data };
      return { id: `${name}-id`, count: 1 };
    },
  });
  const prisma = new Proxy({}, { get: (_t, name: string) => (name === "$disconnect" ? async () => undefined : model(name)) });
  return { prisma: prisma as any, calls };
}
const PW = "x".repeat(24);
const log = console.log; // the seed logs one line; keep test output clean
const quiet = async (f: () => Promise<void>) => { console.log = () => undefined; try { await f(); } finally { console.log = log; } };

describe("kx-e2e-org seed: Business-only opt-in", () => {
  it("default run keeps the original behaviour: appointment types marketplace-bookable and a LIVE listing", async () => {
    const { prisma, calls } = fakePrisma();
    await quiet(() => ensureKxE2eOrg(prisma, PW));
    const types = calls.filter((c) => c.model === "appointmentType" && c.method === "create");
    assert.equal(types.length, 2);
    assert.ok(types.every((c) => c.args.data.marketplaceBookable === true));
    const listing = calls.filter((c) => c.model === "marketplaceListing" && c.method === "create");
    assert.equal(listing.length, 1);
    assert.equal(listing[0].args.data.status, "LIVE");
  });
  it("businessOnly creates no Marketplace listing and no marketplace-bookable type, and touches no listing at all", async () => {
    const { prisma, calls } = fakePrisma();
    await quiet(() => ensureKxE2eOrg(prisma, PW, { businessOnly: true }));
    assert.equal(calls.filter((c) => c.model === "marketplaceListing").length, 0, "no marketplaceListing call of any kind");
    const types = calls.filter((c) => c.model === "appointmentType" && c.method === "create");
    assert.equal(types.length, 2);
    assert.ok(types.every((c) => c.args.data.marketplaceBookable === false));
    // the tenant, clinic, owner and provider are still created
    for (const m of ["tenant", "clinic", "user", "clinicianVerification", "tenantFeatureFlag"]) assert.ok(calls.some((c) => c.model === m && c.method !== "findFirst" && c.method !== "findUnique"), `${m} written`);
  });
  it("the opt-in comes only from KX_E2E_BUSINESS_ONLY=1|true", () => {
    assert.equal(kxE2eOptionsFromEnv({}).businessOnly, false);
    assert.equal(kxE2eOptionsFromEnv({ KX_E2E_BUSINESS_ONLY: "" }).businessOnly, false);
    assert.equal(kxE2eOptionsFromEnv({ KX_E2E_BUSINESS_ONLY: "0" }).businessOnly, false);
    assert.equal(kxE2eOptionsFromEnv({ KX_E2E_BUSINESS_ONLY: "1" }).businessOnly, true);
    assert.equal(kxE2eOptionsFromEnv({ KX_E2E_BUSINESS_ONLY: "TRUE" }).businessOnly, true);
  });
  it("the Lambda forwards the opt-in only for businessOnly === true (W597: strict contract, executor + legacy mapping)", async () => {
    const fs = await import("node:fs");
    const path = await import("node:path");
    const dir = path.resolve(__dirname, "../../../../infra/lambda/db-seed");
    const exec = fs.readFileSync(path.join(dir, "seed-exec.mjs"), "utf8");
    assert.match(exec, /KX_E2E_BUSINESS_ONLY: args\.businessOnly === true \? "1" : ""/);
    const contract = fs.readFileSync(path.join(dir, "seed-contract.mjs"), "utf8");
    assert.match(contract, /businessOnly: event\.kxE2eBusinessOnly/);
    assert.match(contract, /businessOnly: \{ validate: arg\.boolean \}/);
  });
});
