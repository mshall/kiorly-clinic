/**
 * P20-R002: opaque, short-lived QR challenges. The QR carries a random secret and nothing else: no patient id, no MRN, no name, no purpose, no resource.
 * Only a keyed hash of the secret is stored. Redemption is one atomic compare-and-set in the database; this file holds the pure parts.
 */
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { CHALLENGE_FAIL_MAX, CHALLENGE_TTL_DEFAULT_SECONDS, CHALLENGE_TTL_MAX_SECONDS } from "./passport-consent.constants";

export const CHALLENGE_PREFIX = "kqc_";
export const newChallengeSecret = (): string => `${CHALLENGE_PREFIX}${randomBytes(32).toString("base64url")}`;
export const newChallengeId = (): string => `chl_${randomBytes(9).toString("base64url")}`;
export const looksLikeChallenge = (s: unknown): s is string => typeof s === "string" && /^kqc_[A-Za-z0-9_-]{43}$/.test(s);
export const hashChallenge = (secret: string, pepper: string): string => createHmac("sha256", pepper).update(`challenge|${secret}`).digest("hex");
export const sameHash = (a: string, b: string): boolean => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };
/** Binding digest of a value that must match at redemption (recipient, session). Stored instead of the raw session id. */
export const bindDigest = (value: string, pepper: string): string => createHmac("sha256", pepper).update(`bind|${value}`).digest("hex").slice(0, 32);
export const clampTtlSeconds = (n: number | undefined): number => Math.max(30, Math.min(CHALLENGE_TTL_MAX_SECONDS, Math.floor(n ?? CHALLENGE_TTL_DEFAULT_SECONDS)));

/** Safe to put in a log line: the secret is never present, only a short digest that cannot be reversed. */
export const logHandle = (secret: string): string => `chlh_${createHash("sha256").update(secret).digest("hex").slice(0, 8)}`;
/** Removes anything that looks like a challenge secret from a string before it can reach a log or an error. */
export const scrubSecrets = (s: string): string => s.replace(/kqc_[A-Za-z0-9_-]{20,}/g, "kqc_[redacted]");

export type RedeemRow = { status: "ACTIVE" | "REDEEMED" | "REVOKED" | "EXPIRED"; expiresAt: Date; recipientUserId: string; sessionDigest: string; subjectVersion: number };
export type RedeemCheck = { ok: true } | { ok: false; reason: "NOT_ACTIVE" | "EXPIRED" | "WRONG_RECIPIENT" | "WRONG_SESSION" | "STALE_VERSION" };
/** Every failure is reported to the caller as the same neutral answer; the reason is for the access history only. */
export function checkRedeem(row: RedeemRow, ctx: { now: Date; userId: string; sessionDigest: string; currentVersion: number }): RedeemCheck {
  if (row.status !== "ACTIVE") return { ok: false, reason: "NOT_ACTIVE" };
  if (row.expiresAt.getTime() <= ctx.now.getTime()) return { ok: false, reason: "EXPIRED" };
  if (row.recipientUserId !== ctx.userId) return { ok: false, reason: "WRONG_RECIPIENT" };
  if (row.sessionDigest !== ctx.sessionDigest) return { ok: false, reason: "WRONG_SESSION" };
  if (row.subjectVersion !== ctx.currentVersion) return { ok: false, reason: "STALE_VERSION" };
  return { ok: true };
}
export const tooManyFailures = (failuresInWindow: number): boolean => failuresInWindow >= CHALLENGE_FAIL_MAX;
