import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import { appRunnerPhysicalNames } from "./apprunner-physical-names";

const __dirname = dirname(fileURLToPath(import.meta.url));

describe("App Runner infra naming", () => {
  it("keeps frankfurt legacy connector/config names (match live stack)", () => {
    assert.deepEqual(appRunnerPhysicalNames("frankfurt"), {
      vpcConnectorName: "kiorly-clinic-connector",
      autoScalingName: "kiorly-api-autoscale",
      observabilityName: "kiorly-api-observability",
    });
    assert.equal(appRunnerPhysicalNames("cairo").vpcConnectorName, "kiorly-conn-cairo");
  });

  it("gives a separate demo environment its own names, never the live ones", () => {
    const d = appRunnerPhysicalNames("frankfurt", "demo");
    const live = appRunnerPhysicalNames("frankfurt");
    assert.deepEqual(d, {
      vpcConnectorName: "kiorly-conn-frankfurt-demo",
      autoScalingName: "kiorly-api-as-frankfurt-demo",
      observabilityName: "kiorly-api-obs-frankfurt-demo",
    });
    for (const v of Object.values(d)) assert.ok(v.length <= 32, `${v} exceeds the App Runner 32 char limit`);
    for (const k of Object.keys(d) as (keyof typeof d)[]) assert.notEqual(d[k], live[k]);
  });

  it("wires appRunnerPhysicalNames and sorts public subnet ids in the stack", () => {
    const src = readFileSync(join(__dirname, "kiorly-clinics-management-stack.ts"), "utf8");
    assert.ok(src.includes("appRunnerPhysicalNames(hostCell, envSlug)"));
    assert.ok(!src.includes("kiorly-conn-${appRunnerResourceSuffix}"));
    assert.ok(src.includes(".sort()"), "public subnet ids should be sorted to avoid spurious replacement");
  });
});
describe("Demo test environment isolation (envSlug)", () => {
  const src = readFileSync(join(__dirname, "kiorly-clinics-management-stack.ts"), "utf8");
  it("loads no wiring (no shared secrets or Passport links) and no OpenAI secret in the demo stack", () => {
    assert.ok(src.includes("isDemoEnv ? null : loadClinicEnvConfig("));
    assert.ok(src.includes("const openAiSecret = isDemoEnv"));
  });
  it("makes the demo database and uploads destroyable, and the live ones unchanged", () => {
    assert.ok(src.includes("isDemoEnv ? cdk.RemovalPolicy.DESTROY : cdk.RemovalPolicy.RETAIN"));
    assert.ok(src.includes("isDemoEnv ? cdk.RemovalPolicy.DESTROY : cdk.RemovalPolicy.SNAPSHOT"));
    assert.ok(src.includes("deletionProtection: !isDemoEnv"));
  });
  it("runs the demo-data seed entry only in the demo stack", () => {
    assert.ok(src.includes('cmd: [isDemoEnv ? "demo-seed-v2.handler" : "seed-v2.handler"]'));
    assert.ok(src.includes('DEMO_SEED_ALLOWED: "true"'));
  });
  it("main.ts appends the slug to the stack id and validates it", () => {
    const main = readFileSync(join(__dirname, "main.ts"), "utf8");
    assert.ok(main.includes("`${cellConfig.stackId}-${envSlug}`"));
    assert.ok(main.includes("invalid envSlug"));
  });
});
