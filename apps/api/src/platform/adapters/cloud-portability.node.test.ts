import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { EnvSecretsAdapter, secretsAdapterFromEnv, AwsSecretsManagerAdapter } from "./secrets.adapter";
import { s3ClientConfig, s3CompatOptionsFromEnv } from "./s3-compat.config";
import { S3UploadBlobStorage } from "./object-storage.s3.adapter";

describe("W66 cloud portability seams (defaults unchanged)", () => {
  it("S3 options: default is AWS S3 with SSE AES256", () => {
    assert.deepEqual(s3CompatOptionsFromEnv({}), { sse: "AES256" });
    assert.deepEqual(s3ClientConfig("eu-central-1", s3CompatOptionsFromEnv({})), { region: "eu-central-1" });
  });
  it("S3 options: endpoint, path style and SSE none are read from env; bad values are refused", () => {
    const o = s3CompatOptionsFromEnv({ S3_ENDPOINT: "https://obs.example.test", S3_FORCE_PATH_STYLE: "true", S3_SSE: "none" });
    assert.deepEqual(o, { endpoint: "https://obs.example.test", forcePathStyle: true, sse: "none" });
    assert.deepEqual(s3ClientConfig("r", o), { region: "r", endpoint: "https://obs.example.test", requestChecksumCalculation: "WHEN_REQUIRED", responseChecksumValidation: "WHEN_REQUIRED", forcePathStyle: true });
    assert.throws(() => s3CompatOptionsFromEnv({ S3_ENDPOINT: "obs.example.test" }));
    assert.throws(() => s3CompatOptionsFromEnv({ S3_SSE: "kms" }));
  });
  it("S3UploadBlobStorage accepts the options without contacting any network", () => {
    assert.ok(new S3UploadBlobStorage("b", "r", { endpoint: "https://obs.example.test", forcePathStyle: true, sse: "none" }));
  });
  it("secrets: SECRETS_PROVIDER selects aws-sm (default) or env; unknown providers fail loudly", async () => {
    assert.ok(secretsAdapterFromEnv({}) instanceof AwsSecretsManagerAdapter);
    const a = secretsAdapterFromEnv({ SECRETS_PROVIDER: "env", KIORLY_TURN_SECRET: " v1 " });
    assert.ok(a instanceof EnvSecretsAdapter);
    assert.equal(await a.getSecret("kiorly/turn-secret"), "v1");
    assert.equal(await a.getSecret("missing"), null);
    assert.throws(() => secretsAdapterFromEnv({ SECRETS_PROVIDER: "azure-kv" }), /no adapter yet/);
  });
});
