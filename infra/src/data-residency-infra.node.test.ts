import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { resolveCellDeployConfig } from "./data-cells";

const infraDir = join(__dirname, "..");
const skipCdkSynth = process.env.SKIP_INFRA_CDK_SYNTH === "1" || process.env.GITHUB_ACTIONS === "true";

const synthEnvBase = {
  ...process.env,
  CDK_DEFAULT_ACCOUNT: "111111111111",
  AWS_EC2_METADATA_DISABLED: "true",
};

function synthTemplate(hostCell: string): Record<string, unknown> {
  execFileSync("npm", ["run", "build"], { cwd: infraDir, stdio: "pipe" });
  execFileSync(
    "npx",
    ["cdk", "synth", "-c", `hostCell=${hostCell}`, "-c", "deployRegion=eu-central-1", "--quiet"],
    {
      cwd: infraDir,
      stdio: "pipe",
      env: synthEnvBase,
      timeout: 180_000,
    },
  );
  const stackId = hostCell === "frankfurt" ? "kiorly-clinics-management" : `kiorly-cell-${hostCell}`;
  const templatePath = join(infraDir, "cdk.out", `${stackId}.template.json`);
  return JSON.parse(readFileSync(templatePath, "utf8")) as Record<string, unknown>;
}

function resourcesTagged(template: Record<string, unknown>, key: string, value: string): string[] {
  const resources = template.Resources as Record<string, { Properties?: { Tags?: Array<{ Key: string; Value: string }> } }>;
  const hits: string[] = [];
  for (const [id, res] of Object.entries(resources ?? {})) {
    const tags = res.Properties?.Tags;
    if (tags?.some((t) => t.Key === key && t.Value === value)) hits.push(id);
  }
  return hits;
}

describe("SC-01 data cells registry", () => {
  it("platform/data-cells.json defines frankfurt and uae (AWS) and cairo (Huawei) host cells", () => {
    const path = join(infraDir, "..", "platform", "data-cells.json");
    const reg = JSON.parse(readFileSync(path, "utf8")) as { cells: Record<string, { provider?: string; awsRegion?: string; region?: string }> };
    assert.ok(reg.cells.frankfurt?.awsRegion);
    assert.equal(reg.cells.uae?.awsRegion, "me-central-1");
    assert.equal(reg.cells.cairo?.provider, "huawei");
    assert.equal(reg.cells.cairo?.region, "af-north-1");
    assert.equal(reg.cells.cairo?.awsRegion, undefined);
  });

  it("the CDK resolver refuses a Huawei cell and still resolves AWS cells", () => {
    assert.throws(() => resolveCellDeployConfig("cairo"), /hosted on huawei/);
    assert.equal(resolveCellDeployConfig("frankfurt").awsRegion, "eu-central-1");
    assert.equal(resolveCellDeployConfig("uae").awsRegion, "me-central-1");
    assert.throws(() => resolveCellDeployConfig("uae", "eu-central-1"), /requires AWS region me-central-1/);
  });
});

describe("SC-01 CDK cell tagging", { skip: skipCdkSynth }, () => {
  it("frankfurt stack tags RDS and uploads bucket with KiorlyHostCell", () => {
    const template = synthTemplate("frankfurt");
    const tagged = resourcesTagged(template, "KiorlyHostCell", "frankfurt");
    assert.ok(tagged.some((id) => id.includes("Postgres")), "RDS Postgres must carry host cell tag");
    assert.ok(tagged.some((id) => id.includes("ApiUploads")), "uploads bucket must carry host cell tag");
    const outputs = template.Outputs as Record<string, { Value: string }>;
    assert.equal(outputs.HostCell?.Value, "frankfurt");
    assert.equal(outputs.DataRegion?.Value, "eu-central-1");
  });

  it("ApiUploadsBucket retains live clinic blobs (Dr Ahmed Shall) — no clinical current-version expiry", () => {
    const template = synthTemplate("frankfurt");
    const resources = template.Resources as Record<
      string,
      {
        Type?: string;
        DeletionPolicy?: string;
        UpdateReplacePolicy?: string;
        Properties?: {
          VersioningConfiguration?: { Status?: string };
          LifecycleConfiguration?: {
            Rules?: Array<{
              Id?: string;
              Prefix?: string;
              ExpirationInDays?: number;
              Transitions?: unknown[];
              NoncurrentVersionExpiration?: unknown;
            }>;
          };
        };
      }
    >;
    const uploadsId = Object.keys(resources).find((id) => id.startsWith("ApiUploadsBucket") && resources[id]?.Type === "AWS::S3::Bucket");
    assert.ok(uploadsId, "ApiUploadsBucket must exist");
    const bucket = resources[uploadsId!]!;
    assert.equal(bucket.DeletionPolicy, "Retain", "uploads bucket must RETAIN (never destroy clinic docs)");
    assert.equal(bucket.UpdateReplacePolicy, "Retain");
    assert.equal(bucket.Properties?.VersioningConfiguration?.Status, "Enabled");
    const rules = bucket.Properties?.LifecycleConfiguration?.Rules ?? [];
    const clinicalPrefixes = ["patients/", "encounters/", "operations/"];
    for (const prefix of clinicalPrefixes) {
      const expiring = rules.filter((r) => r.Prefix === prefix && typeof r.ExpirationInDays === "number");
      assert.equal(
        expiring.length,
        0,
        `must not expire current versions under ${prefix} (would delete Dr Ahmed Shall / clinic documents)`,
      );
      const tiering = rules.filter((r) => r.Prefix === prefix && (r.Transitions?.length ?? 0) > 0);
      assert.ok(tiering.length >= 1, `expected Intelligent-Tiering transition for ${prefix}`);
    }
    assert.ok(
      rules.some((r) => r.Id === "expire-imports" && r.Prefix === "imports/" && r.ExpirationInDays === 30),
      "imports/ staging may expire",
    );
    assert.ok(
      rules.some((r) => r.Id === "expire-noncurrent-versions" && r.NoncurrentVersionExpiration),
      "noncurrent version cleanup must remain (does not delete current objects)",
    );
  });

  it("uae stack synthesizes separate stack id and me-central-1 region", () => {
    execFileSync("npm", ["run", "build"], { cwd: infraDir, stdio: "pipe" });
    const synthEnv = {
      ...synthEnvBase,
      CDK_DEFAULT_REGION: "me-central-1",
    };
    execFileSync(
      "npx",
      ["cdk", "synth", "-c", "hostCell=uae", "-c", "deployRegion=me-central-1", "--quiet"],
      { cwd: infraDir, stdio: "pipe", env: synthEnv, timeout: 180_000 },
    );
    const templatePath = join(infraDir, "cdk.out", "kiorly-cell-uae.template.json");
    const template = JSON.parse(readFileSync(templatePath, "utf8")) as Record<string, unknown>;
    const outputs = template.Outputs as Record<string, { Value: string }>;
    assert.equal(outputs.HostCell?.Value, "uae");
    assert.equal(outputs.DataRegion?.Value, "me-central-1");
  });
});