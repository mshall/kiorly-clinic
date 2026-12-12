import { createPublicKey } from "node:crypto";
import { createRxSigner, type KmsLikeClient, type RxSigner } from "@kiorly/erx-core";

/**
 * eRx signer wiring (ADR-066, backlog P1-5). `ERX_SIGNER` is `off` unless set, and then nothing signs, no key is read, no cloud SDK is imported.
 *  - `local-dev`: in-memory key, refused in production, its key id starts with `dev-` and verifiers refuse it.
 *  - `aws-kms`: `ERX_SIGNER_KMS_KEY_ID` is an asymmetric ECC_NIST_P256 SIGN_VERIFY key a human created (tofu module `infra/tofu/modules/erx-signing-kms-aws`); needs `@aws-sdk/client-kms`.
 *  - `huawei-kms`: `ERX_SIGNER_KMS_KEY_ID` is an asymmetric EC_P256 DEW/KMS key (`infra/tofu/modules/erx-signing-kms-huawei`); needs `@huaweicloud/huaweicloud-sdk-kms`.
 *    Credentials come from the deployment environment (`HUAWEICLOUD_SDK_AK`, `HUAWEICLOUD_SDK_SK`, `HUAWEICLOUD_PROJECT_ID`, `HUAWEICLOUD_KMS_ENDPOINT`), which a CSMS secret
 *    can populate at deploy time; this code never reads or stores a secret itself.
 * Neither SDK is a dependency of this project: each is imported only when its mode is selected, and a missing package is a clear startup error. Adding one is a deliberate step once the key exists.
 */

type Sdk = Record<string, unknown>;
type Ctor = new (arg: Record<string, unknown>) => unknown;
type Sender = { send(cmd: unknown): Promise<Record<string, unknown>> };

async function loadSdk(name: string, mode: string): Promise<Sdk> {
  const moduleName = name; // computed so the build never requires the package while the flag is off
  try { return (await import(moduleName)) as Sdk; }
  catch { throw new Error(`ERX_SIGNER=${mode} needs the package ${name} (not installed). Add it deliberately when the KMS key exists.`); }
}

/** AWS KMS client from the already imported SDK module (the test passes a fake). */
export function kmsClientFromAwsSdk(mod: Sdk, region?: string): KmsLikeClient {
  const kms = new (mod.KMSClient as new (c: { region?: string }) => Sender)({ region });
  const Sign = mod.SignCommand as Ctor;
  const Get = mod.GetPublicKeyCommand as Ctor;
  return {
    async signMessage(keyId, message) {
      const out = await kms.send(new Sign({ KeyId: keyId, Message: message, MessageType: "RAW", SigningAlgorithm: "ECDSA_SHA_256" }));
      if (!(out.Signature instanceof Uint8Array)) throw new Error("KMS Sign returned no signature");
      return out.Signature;
    },
    async getPublicKeyDer(keyId) {
      const out = await kms.send(new Get({ KeyId: keyId }));
      if (!(out.PublicKey instanceof Uint8Array)) throw new Error("KMS GetPublicKey returned no key");
      return out.PublicKey;
    },
  };
}

export async function awsKmsClient(region = process.env.AWS_REGION): Promise<KmsLikeClient> {
  return kmsClientFromAwsSdk(await loadSdk("@aws-sdk/client-kms", "aws-kms"), region);
}

/**
 * Huawei DEW/KMS client from the SDK module `@huaweicloud/huaweicloud-sdk-kms` (v3): `KmsClient.newBuilder().withCredential(BasicCredentials).withEndpoint().build()`,
 * `createSign({ key_id, message (base64), signing_algorithm "ECDSA_SHA_256", message_type "RAW" })` -> `signature` (base64), `showPublicKey({ key_id })` -> `public_key` (PEM).
 * The SDK's exact class names are the one thing to confirm against the real package when the key exists (listed in the handoff); the adapter keeps them in this one function.
 */
export function kmsClientFromHuaweiSdk(mod: Sdk, env: NodeJS.ProcessEnv = process.env): KmsLikeClient {
  const core = (mod.core ?? mod) as Sdk;
  const Creds = (core.BasicCredentials ?? mod.BasicCredentials) as (new () => { withAk(a: string): { withSk(s: string): { withProjectId(p: string): unknown } } }) | undefined;
  const KmsClient = mod.KmsClient as { newBuilder(): { withCredential(c: unknown): { withEndpoint(e: string): { build(): Record<string, (req: unknown) => Promise<Record<string, unknown>>> } } } } | undefined;
  if (!Creds || !KmsClient) throw new Error("Huawei KMS SDK shape not recognised (BasicCredentials/KmsClient missing)");
  const ak = env.HUAWEICLOUD_SDK_AK, sk = env.HUAWEICLOUD_SDK_SK, project = env.HUAWEICLOUD_PROJECT_ID, endpoint = env.HUAWEICLOUD_KMS_ENDPOINT;
  if (!ak || !sk || !project || !endpoint) throw new Error("ERX_SIGNER=huawei-kms needs HUAWEICLOUD_SDK_AK, HUAWEICLOUD_SDK_SK, HUAWEICLOUD_PROJECT_ID and HUAWEICLOUD_KMS_ENDPOINT");
  const client = KmsClient.newBuilder().withCredential(new Creds().withAk(ak).withSk(sk).withProjectId(project)).withEndpoint(endpoint).build();
  const Req = (n: string) => {
    const C = mod[n] as (new () => Record<string, unknown>) | undefined;
    if (!C) throw new Error(`Huawei KMS SDK request class ${n} missing`);
    return new C();
  };
  return {
    async signMessage(keyId, message) {
      const req = Req("CreateSignRequest") as Record<string, unknown>;
      req.keyId = keyId;
      req.body = { message: message.toString("base64"), signing_algorithm: "ECDSA_SHA_256", message_type: "RAW" };
      const out = await client.createSign(req);
      const sig = (out.signature ?? (out.body as Record<string, unknown> | undefined)?.signature) as string | undefined;
      if (typeof sig !== "string" || !sig) throw new Error("Huawei KMS Sign returned no signature");
      return Buffer.from(sig, "base64");
    },
    async getPublicKeyDer(keyId) {
      const req = Req("ShowPublicKeyRequest") as Record<string, unknown>;
      req.body = { key_id: keyId };
      const out = await client.showPublicKey(req);
      const pem = (out.publicKey ?? out.public_key ?? (out.body as Record<string, unknown> | undefined)?.public_key) as string | undefined;
      if (typeof pem !== "string" || !pem.includes("BEGIN")) throw new Error("Huawei KMS GetPublicKey returned no PEM key");
      return createPublicKey(pem).export({ format: "der", type: "spki" });
    },
  };
}

export async function huaweiKmsClient(env: NodeJS.ProcessEnv = process.env): Promise<KmsLikeClient> {
  return kmsClientFromHuaweiSdk(await loadSdk("@huaweicloud/huaweicloud-sdk-kms", "huawei-kms"), env);
}

/** Returns null while the flag is off (the default). `deps.kms` lets tests inject a client without any SDK. */
export async function resolveRxSigner(env: NodeJS.ProcessEnv = process.env, deps: { kms?: KmsLikeClient } = {}): Promise<RxSigner | null> {
  const mode = (env.ERX_SIGNER ?? "off").trim().toLowerCase();
  if (mode === "aws-kms") return createRxSigner(env, { kms: deps.kms ?? (await awsKmsClient(env.AWS_REGION)) });
  if (mode === "huawei-kms") return createRxSigner(env, { kms: deps.kms ?? (await huaweiKmsClient(env)) });
  return createRxSigner(env);
}
