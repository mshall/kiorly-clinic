import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { signRxStatement, verifyRxJws, sha256Hex } from "@kiorly/erx-core";
import { generateKeyPairSync, sign as nodeSign } from "node:crypto";
import { kmsClientFromAwsSdk, kmsClientFromHuaweiSdk, resolveRxSigner } from "./rx-signer";

describe("eRx signer flag (ADR-066)", () => {
  it("is off by default: no signer, no AWS import", async () => {
    assert.equal(await resolveRxSigner({}), null);
    assert.equal(await resolveRxSigner({ ERX_SIGNER: "off" }), null);
    assert.equal(await resolveRxSigner({ ERX_SIGNER: "something-else" }), null);
  });
  it("aws-kms without the SDK or a key id fails with a clear error and creates nothing", async () => {
    await assert.rejects(() => resolveRxSigner({ ERX_SIGNER: "aws-kms", ERX_SIGNER_KMS_KEY_ID: "alias/x" }), /client-kms|KMS/);
  });
  it("local-dev signs a snapshot digest and the dev key is refused as production", async () => {
    const s = (await resolveRxSigner({ ERX_SIGNER: "local-dev", NODE_ENV: "test" }))!;
    const jws = await signRxStatement(s, { v: 1, rxId: "enc_1", version: 1, issuer: "clinic_1", digestSha256: sha256Hex("x"), signedAt: "2026-11-30T00:00:00.000Z" });
    const jwks = { keys: [await s.publicJwk()] };
    assert.equal(verifyRxJws(jws, jwks).valid, false);
    assert.equal(verifyRxJws(jws, jwks, { allowDevKeys: true }).valid, true);
    await assert.rejects(() => resolveRxSigner({ ERX_SIGNER: "local-dev", NODE_ENV: "production" }));
  });
});

describe("cloud KMS clients (fake SDK modules; no cloud, no key)", () => {
  const kp = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const der = (m: Buffer) => nodeSign("sha256", m, { key: kp.privateKey, dsaEncoding: "der" });
  const pem = kp.publicKey.export({ format: "pem", type: "spki" }) as string;
  const stmt = { v: 1 as const, rxId: "enc_1", version: 1, issuer: "clinic_1", digestSha256: sha256Hex("x"), signedAt: "2026-11-30T00:00:00.000Z" };

  it("aws-kms: Sign RAW ECDSA_SHA_256 and GetPublicKey through the SDK shape", async () => {
    const seen: Record<string, unknown>[] = [];
    class SignCommand { constructor(public i: Record<string, unknown>) { seen.push(i); } }
    class GetPublicKeyCommand { constructor(public i: Record<string, unknown>) { seen.push(i); } }
    class KMSClient { constructor(_c: unknown) {} async send(c: SignCommand | GetPublicKeyCommand) { return c instanceof SignCommand ? { Signature: der(c.i.Message as Buffer) } : { PublicKey: new Uint8Array(kp.publicKey.export({ format: "der", type: "spki" })) }; } }
    const kms = kmsClientFromAwsSdk({ KMSClient, SignCommand, GetPublicKeyCommand }, "eu-west-1");
    const s = (await resolveRxSigner({ ERX_SIGNER: "aws-kms", ERX_SIGNER_KMS_KEY_ID: "alias/x" }, { kms }))!;
    assert.equal(s.kind, "aws-kms");
    const jws = await signRxStatement(s, stmt);
    assert.equal(verifyRxJws(jws, { keys: [await s.publicJwk()] }).valid, true);
    assert.deepEqual([seen[0]!.MessageType, seen[0]!.SigningAlgorithm], ["RAW", "ECDSA_SHA_256"]);
  });

  it("huawei-kms: createSign RAW ECDSA_SHA_256 (base64) and showPublicKey (PEM) through the SDK shape", async () => {
    const calls: Record<string, unknown>[] = [];
    class CreateSignRequest { keyId?: string; body?: Record<string, string> }
    class ShowPublicKeyRequest { body?: Record<string, string> }
    const client = {
      async createSign(r: CreateSignRequest) { calls.push(r.body!); return { signature: der(Buffer.from(r.body!.message!, "base64")).toString("base64") }; },
      async showPublicKey() { return { public_key: pem }; },
    };
    class BasicCredentials { withAk() { return this; } withSk() { return this; } withProjectId() { return this; } }
    const mod = { core: { BasicCredentials }, KmsClient: { newBuilder: () => ({ withCredential: () => ({ withEndpoint: () => ({ build: () => client }) }) }) }, CreateSignRequest, ShowPublicKeyRequest };
    const env = { HUAWEICLOUD_SDK_AK: "ak", HUAWEICLOUD_SDK_SK: "sk", HUAWEICLOUD_PROJECT_ID: "p", HUAWEICLOUD_KMS_ENDPOINT: "https://kms.example" };
    const kms = kmsClientFromHuaweiSdk(mod as never, env);
    const s = (await resolveRxSigner({ ERX_SIGNER: "huawei-kms", ERX_SIGNER_KMS_KEY_ID: "k1" }, { kms }))!;
    assert.equal(s.kind, "huawei-kms");
    const jws = await signRxStatement(s, stmt);
    assert.equal(verifyRxJws(jws, { keys: [await s.publicJwk()] }).valid, true);
    assert.deepEqual([calls[0]!.signing_algorithm, calls[0]!.message_type], ["ECDSA_SHA_256", "RAW"]);
    assert.throws(() => kmsClientFromHuaweiSdk(mod as never, { ...env, HUAWEICLOUD_SDK_SK: "" }), /needs HUAWEICLOUD_SDK_AK/);
    assert.throws(() => kmsClientFromHuaweiSdk({} as never, env), /not recognised/);
  });

  it("huawei-kms without the SDK package fails with a clear error and without a key id the factory refuses", async () => {
    await assert.rejects(() => resolveRxSigner({ ERX_SIGNER: "huawei-kms", ERX_SIGNER_KMS_KEY_ID: "k1" }), /huaweicloud-sdk-kms/);
    await assert.rejects(() => resolveRxSigner({ ERX_SIGNER: "huawei-kms" }, { kms: { signMessage: async () => new Uint8Array(), getPublicKeyDer: async () => new Uint8Array() } }), /KMS_KEY_ID/);
  });
});
