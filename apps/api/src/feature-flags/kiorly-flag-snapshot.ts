/**
 * FF03 — Kiorly control-plane snapshot contract helpers (see kiorly-contracts/openapi/kiorly-control-plane.v1.openapi.json).
 * Pure functions only; the poller lives in `kiorly-flag-snapshot.service.ts`.
 */
import { SNAPSHOT_PATH as SHARED_SNAPSHOT_PATH, diffSnapshots as sharedDiffSnapshots } from "@kiorly/flag-snapshot";
import { createHmac, timingSafeEqual } from "node:crypto";
import {
  marketplaceCanonicalString,
  sha256BodyHex,
  signMarketplaceRequest,
} from "../marketplace/marketplace-hmac";
import type { FlagClass, FlagScopeName } from "./feature-flag-keys";

export const SNAPSHOT_PRODUCT = "kiorly-clinic";
/** The shared consumer owns the route constant (W242); the Clinic keeps its own name for it. */
export const SNAPSHOT_PATH = SHARED_SNAPSHOT_PATH;

export type SnapshotFlagValues = {
  global?: "OFF";
  markets?: Record<string, "OFF">;
  orgs?: Record<string, "OFF">;
};

export type SnapshotFlag = {
  key: string;
  class: FlagClass;
  scopes: FlagScopeName[];
  dependsOn: string[];
  launchLocked: boolean;
  gateSatisfied: boolean;
  values: SnapshotFlagValues;
  expiresAt?: string;
};

export type FlagSnapshot = {
  product: string;
  version: number;
  generatedAt: string;
  flags: SnapshotFlag[];
  signature: string;
};

/** Deterministic JSON with recursively sorted object keys (no whitespace). */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map((v) => canonicalJson(v ?? null)).join(",")}]`;
  if (value && typeof value === "object") {
    const rec = value as Record<string, unknown>;
    const keys = Object.keys(rec)
      .filter((k) => rec[k] !== undefined)
      .sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(rec[k])}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

/** base64url HMAC-SHA256 over the canonical JSON of the snapshot without its `signature` field. */
export function signSnapshot(secret: string, snapshot: Omit<FlagSnapshot, "signature"> | FlagSnapshot): string {
  const { signature: _ignored, ...rest } = snapshot as FlagSnapshot;
  return createHmac("sha256", secret).update(canonicalJson(rest)).digest("base64url");
}

export function verifySnapshot(secret: string, snapshot: FlagSnapshot): boolean {
  if (typeof snapshot.signature !== "string" || !snapshot.signature) return false;
  const a = Buffer.from(signSnapshot(secret, snapshot));
  const b = Buffer.from(snapshot.signature);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function signControlPlaneRequest(input: {
  secret: string;
  timestamp: string;
  nonce: string;
  method: string;
  path: string;
  body?: Buffer;
}): string {
  return signMarketplaceRequest(
    input.secret,
    marketplaceCanonicalString({
      timestamp: input.timestamp,
      nonce: input.nonce,
      method: input.method,
      path: input.path,
      bodySha256: sha256BodyHex(input.body),
    }),
  );
}

/** `sha256=<hex HMAC(secret, `${timestamp}.${rawBody}`)>` — flag.changed webhook scheme. */
export function signFlagWebhook(secret: string, timestampSeconds: string, rawBody: string | Buffer): string {
  const h = createHmac("sha256", secret);
  h.update(`${timestampSeconds}.`);
  h.update(rawBody);
  return `sha256=${h.digest("hex")}`;
}

export function verifyFlagWebhook(
  secret: string,
  timestampSeconds: string,
  rawBody: string | Buffer,
  signature: string,
): boolean {
  const expected = Buffer.from(signFlagWebhook(secret, timestampSeconds, rawBody));
  const given = Buffer.from(signature ?? "");
  return expected.length === given.length && timingSafeEqual(expected, given);
}

export type SnapshotChange = {
  key: string;
  scope: FlagScopeName | "gate";
  scopeId: string | null;
  from: string;
  to: string;
};

/** Diff of explicit OFF values, gate evidence and OFF expiry between two snapshots (previous may be null): the shared implementation (W242). */
export function diffSnapshots(prev: FlagSnapshot | null, next: FlagSnapshot): SnapshotChange[] {
  return sharedDiffSnapshots(prev as never, next as never) as SnapshotChange[];
}
