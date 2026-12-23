import assert from "node:assert/strict";
import { describe, it } from "node:test";
// @ts-expect-error plain .mjs boot module (no types)
import * as boot from "../../../boot-db-secret.mjs";

const secret = JSON.stringify({ username: "u@x", password: "p/w", host: "db.internal", port: 5433, dbname: "app" });

describe("W66 boot DB secret (provider neutral)", () => {
  it("builds the same URL the entrypoint always built", () => {
    const r = boot.databaseUrlFromSecretJson(secret);
    assert.equal(r.url, "postgresql://u%40x:p%2Fw@db.internal:5433/app?schema=public&sslmode=no-verify");
    assert.throws(() => boot.databaseUrlFromSecretJson("{}"), /missing host/);
  });
  it("no ref means DATABASE_URL injection (nothing to fetch); DB_SECRET_ARN wins, DB_SECRET_REF is an alias", () => {
    assert.equal(boot.dbSecretRef({ DATABASE_URL: "postgresql://x" }), undefined);
    assert.equal(boot.dbSecretRef({ DB_SECRET_ARN: " arn:a " }), "arn:a");
    assert.equal(boot.dbSecretRef({ DB_SECRET_REF: "db-secret" }), "db-secret");
  });
  it("default provider is aws-sm and calls GetSecretValue with the ref", async () => {
    const seen: unknown[] = [];
    class Cmd { constructor(public input: unknown) { seen.push(input); } }
    class Client { constructor(public cfg: unknown) { seen.push(cfg); } async send() { return { SecretString: secret }; } }
    const f = boot.createSecretFetcher({ AWS_REGION: "me-central-1" }, { awsModule: { SecretsManagerClient: Client, GetSecretValueCommand: Cmd } });
    assert.equal(await f("arn:x"), secret);
    assert.deepEqual(seen, [{ region: "me-central-1" }, { SecretId: "arn:x" }]);
  });
  it("env provider reads the JSON from the named variable and fails when empty", async () => {
    const f = boot.createSecretFetcher({ SECRETS_PROVIDER: "env", KIORLY_DB: secret });
    assert.equal(await f("KIORLY_DB"), secret);
    await assert.rejects(f("MISSING"), /empty/);
  });
  it("huawei-csms provider asks for the latest version by secret name (fake SDK)", async () => {
    const calls: Record<string, unknown>[] = [];
    class Creds { ak = ""; withAk(a: string) { this.ak = a; return this; } withSk() { return this; } withProjectId() { return this; } }
    class Req {}
    const mod = {
      BasicCredentials: Creds, ShowSecretVersionRequest: Req,
      CsmsClient: { newBuilder: () => ({ withCredential: () => ({ withEndpoint: (e: string) => ({ build: () => ({ showSecretVersion: async (r: Record<string, unknown>) => { calls.push({ ...r, e }); return { version: { secret_string: secret } }; } }) }) }) }) },
    };
    const env = { SECRETS_PROVIDER: "huawei-csms", HUAWEICLOUD_SDK_AK: "a", HUAWEICLOUD_SDK_SK: "s", HUAWEICLOUD_PROJECT_ID: "p", HUAWEICLOUD_CSMS_ENDPOINT: "https://csms.example.test" };
    assert.equal(await boot.createSecretFetcher(env, { csmsModule: mod })("kiorly-db"), secret);
    assert.deepEqual(calls, [{ secretName: "kiorly-db", versionId: "latest", e: "https://csms.example.test" }]);
    await assert.rejects(boot.createSecretFetcher({ SECRETS_PROVIDER: "huawei-csms" }, { csmsModule: mod })("x"), /needs HUAWEICLOUD/);
  });
  it("unknown provider is refused", () => {
    assert.throws(() => boot.createSecretFetcher({ SECRETS_PROVIDER: "azure-kv" }), /not supported/);
  });
});
