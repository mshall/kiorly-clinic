import {
  activeKey, buildJwks, handoffContentDigest, detachJws, jwksCacheControl, publicOnlyJwk, retainUntil, signRxStatement, achievedTrust, sha256Hex,
  type JsonWebKeyEs256, type PublishedKey, type RxSigner, type RxSignedStatement,
} from "@kiorly/erx-core";
import { Prisma, type PrismaClient } from "@prisma/client";
import { resolveRxSigner } from "./rx-signer";
import { prescriptionIssuedData } from "./rx-snapshot";

/**
 * eRx signature storage and the sign-off hook (ADR-066). Off unless `ERX_SIGNER` selects a signer. With it off nothing here touches the database or any cloud.
 * One detached ES256 JWS per snapshot version over `{v, rxId, version, issuer, digestSha256, signedAt}` (ids and a digest, never content).
 * `signedAt` is the snapshot's `issuedAt`, so a verifier rebuilds the statement from the event it received and nothing else.
 */

type Db = PrismaClient | Prisma.TransactionClient;
export type RxSignerKind = "LOCAL_DEV" | "AWS_KMS" | "HUAWEI_KMS";
const KIND: Record<RxSigner["kind"], RxSignerKind> = { "local-dev": "LOCAL_DEV", "aws-kms": "AWS_KMS", "huawei-kms": "HUAWEI_KMS" };

export class ErxSigningError extends Error {
  readonly code = "ERX_SIGNING_FAILED";
  constructor(readonly reason: string, cause?: unknown) { super(`eRx signing failed: ${reason}`); this.cause = cause; }
}

/** The id the hand-off event uses: the encounter id for version 1, `<encounterId>:v<N>` for later versions. */
export const rxIdFor = (encounterId: string, version: number): string => (version === 1 ? encounterId : `${encounterId}:v${version}`);

let memo: { key: string; signer: RxSigner | null } | null = null;
/** Process-wide signer for the current environment; rebuilt when the relevant environment values change. Null while off. */
export async function getRxSigner(env: NodeJS.ProcessEnv = process.env): Promise<RxSigner | null> {
  const key = [env.ERX_SIGNER, env.ERX_SIGNER_KMS_KEY_ID, env.ERX_SIGNER_KID, env.NODE_ENV].join("|");
  if (memo?.key === key) return memo.signer;
  const signer = await resolveRxSigner(env);
  memo = { key, signer };
  return signer;
}
export function resetRxSignerForTests(): void { memo = null; jwkMemo.clear(); }
/** Test seam: install a signer without going through the environment. */
export function setRxSignerForTests(signer: RxSigner | null, env: NodeJS.ProcessEnv = process.env): void {
  memo = { key: [env.ERX_SIGNER, env.ERX_SIGNER_KMS_KEY_ID, env.ERX_SIGNER_KID, env.NODE_ENV].join("|"), signer };
}

const jwkMemo = new Map<string, JsonWebKeyEs256>();
async function publicJwkOf(signer: RxSigner): Promise<JsonWebKeyEs256> {
  const hit = jwkMemo.get(signer.kid);
  if (hit) return hit;
  const jwk = publicOnlyJwk((await signer.publicJwk()) as unknown as Record<string, unknown>);
  jwkMemo.set(signer.kid, jwk);
  return jwk;
}

/**
 * Makes sure the signer's public key is in the registry and ACTIVE. A signer with a new kid retires every other ACTIVE key (rotation); the retired keys stay published
 * for the retention floor so old prescriptions keep verifying. Idempotent and safe under concurrency (unique kid).
 */
export async function ensureSigningKey(db: Db, signer: RxSigner, now = new Date()): Promise<void> {
  const jwk = await publicJwkOf(signer);
  const row = await db.erxSigningKey.findUnique({ where: { kid: signer.kid } });
  if (row) {
    if (row.status !== "ACTIVE") throw new ErxSigningError("the configured signing key was retired; configure the active key");
    const stored = row.publicJwk as unknown as JsonWebKeyEs256;
    if (stored.x !== jwk.x || stored.y !== jwk.y) throw new ErxSigningError("the key id is already registered with a different public key; every key needs its own kid");
    return;
  }
  await db.erxSigningKey.updateMany({ where: { status: "ACTIVE", kid: { not: signer.kid } }, data: { status: "RETIRED", retiredAt: now } });
  await db.erxSigningKey.upsert({
    where: { kid: signer.kid },
    create: { kid: signer.kid, signerKind: KIND[signer.kind], publicJwk: jwk as unknown as Prisma.InputJsonValue, status: "ACTIVE", createdAt: now },
    update: {},
  });
}

export interface SignableSnapshot { id: string; tenantId: string; encounterId: string; version: number; digestSha256: string; issuedAt: Date; canonicalJson: string }

/** Hand-off content digest of a snapshot, built exactly as `handoffToPharmacy` builds the event (patient reference and consent token are not part of it). */
export function contentDigestOfSnapshot(snap: SignableSnapshot, o: { clinicId: string; prescriberId: string }): string {
  return handoffContentDigest(prescriptionIssuedData(snap, { prescriptionId: rxIdFor(snap.encounterId, snap.version), encounterId: snap.encounterId, clinicId: o.clinicId, patientRef: "", prescriberId: o.prescriberId, consentToken: "" }));
}

/** Signs one snapshot and stores the detached JWS. Throws `ErxSigningError` on any failure (the caller decides whether that blocks issuing). */
export async function signSnapshot(db: Db, signer: RxSigner, snap: SignableSnapshot, issuer: string, o: { prescriberId: string }, now = new Date()) {
  try {
    await ensureSigningKey(db, signer, now);
    const contentSha256 = contentDigestOfSnapshot(snap, { clinicId: issuer, prescriberId: o.prescriberId });
    const statement: RxSignedStatement = { v: 1, rxId: rxIdFor(snap.encounterId, snap.version), version: snap.version, issuer, digestSha256: snap.digestSha256, signedAt: snap.issuedAt.toISOString(), contentSha256 };
    const jws = await signRxStatement(signer, statement);
    const kind = KIND[signer.kind];
    return await db.prescriptionSignature.create({
      data: {
        tenantId: snap.tenantId, snapshotId: snap.id, encounterId: snap.encounterId, version: snap.version, rxId: statement.rxId, issuer, digestSha256: snap.digestSha256, contentSha256,
        kid: signer.kid, alg: "ES256", signerKind: kind, trustLevel: achievedTrust({ signature: kind === "LOCAL_DEV" ? "DEV_KEY" : "MANAGED_KEY", hasToken: true }),
        jwsDetached: detachJws(jws), signedAt: snap.issuedAt, retainUntil: retainUntil(now),
      },
    });
  } catch (e) {
    if (e instanceof ErxSigningError) throw e;
    throw new ErxSigningError(e instanceof Error ? e.message.slice(0, 200) : "unknown", e);
  }
}

/** The `signature` block of the PrescriptionIssued event for a snapshot, or null when it is not signed (level L1). */
export async function signatureBlockFor(db: Db, snapshotId: string, jwksUrl: string | null, eventData: Record<string, unknown>) {
  const s = await db.prescriptionSignature.findUnique({ where: { snapshotId } });
  if (!s) return null;
  // The signature covers the hand-off content. If the event about to be sent is not byte for byte that content (a code change since sign-off), it goes out UNSIGNED (level L1) rather than with a signature that cannot verify.
  if (!s.contentSha256 || s.contentSha256 !== handoffContentDigest(eventData)) return null;
  return {
    jws: s.jwsDetached, kid: s.kid, alg: "ES256" as const, digestSha256: s.digestSha256, contentSha256: s.contentSha256, version: s.version, issuer: s.issuer, signedAt: s.signedAt.toISOString(),
    ...(jwksUrl ? { jwksUrl } : {}), trustLevel: s.trustLevel === "L2" ? "L2" : "L1",
  };
}

/** Public URL of the key set, from `ERX_JWKS_PUBLIC_URL` (the deployment's public host). Null when not configured. */
export const jwksPublicUrl = (env: NodeJS.ProcessEnv = process.env): string | null => env.ERX_JWKS_PUBLIC_URL?.trim() || null;
export const jwksEnabled = (env: NodeJS.ProcessEnv = process.env): boolean => ["1", "true", "on"].includes((env.ERX_JWKS_ENABLED ?? "").trim().toLowerCase());

/** The key set to publish: public keys only, ACTIVE first, retired keys kept for the 10 year floor. */
export async function loadJwks(db: Db, now = new Date()): Promise<{ keys: JsonWebKeyEs256[] }> {
  const rows = await db.erxSigningKey.findMany({ orderBy: { createdAt: "desc" } });
  const keys: PublishedKey[] = rows.map((r) => ({ jwk: r.publicJwk as unknown as JsonWebKeyEs256, status: r.status === "ACTIVE" ? "ACTIVE" : "RETIRED", createdAt: r.createdAt.toISOString(), retiredAt: r.retiredAt?.toISOString() ?? null }));
  return buildJwks(keys, now);
}
export { activeKey, jwksCacheControl };
export const jwksEtag = (jwks: { keys: JsonWebKeyEs256[] }): string => `"${sha256Hex(JSON.stringify(jwks)).slice(0, 32)}"`;

/**
 * Retention floor (10 years, FAILSAFE_DEFAULTS.retentionYearsFloor): an encounter that holds an issued prescription snapshot, and its signatures, cannot be hard deleted before
 * `retainUntil` of its newest snapshot. Returns true when something is held. Cancelled and superseded versions are held too (they are part of the record).
 */
export async function rxRetentionHold(db: Db, tenantId: string, encounterId: string, now = new Date()): Promise<boolean> {
  const snaps = await db.prescriptionSnapshot.findMany({ where: { tenantId, encounterId }, select: { issuedAt: true } });
  return snaps.some((s) => now.getTime() < retainUntil(s.issuedAt).getTime());
}
