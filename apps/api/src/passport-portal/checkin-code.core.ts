import { createHash, createHmac, randomInt, timingSafeEqual } from "node:crypto";

/**
 * Two different codes (PASSPORT_SCALE_01 section 05).
 *  - FACILITY code: static, printable, identifies a branch only. It opens a facility context (the check-in page for that branch). It never identifies a patient and grants nothing by itself.
 *  - PERSONAL code: short lived, single use, bound to one appointment, branch and patient. Only its SHA-256 is stored.
 */
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"; // no 0/O/1/I/L
export const PERSONAL_CODE_LENGTH = 8;
export const PERSONAL_CODE_TTL_MS = 10 * 60_000;

export function facilityCode(secret: string, tenantId: string, clinicId: string): string {
  const mac = createHmac("sha256", secret).update(`facility|${tenantId}|${clinicId}`).digest();
  let out = "";
  for (let i = 0; i < 10; i++) out += ALPHABET[mac[i]! % ALPHABET.length];
  return `F-${out.slice(0, 5)}-${out.slice(5)}`;
}

export function verifyFacilityCode(secret: string, tenantId: string, clinicId: string, presented: string): boolean {
  const want = Buffer.from(facilityCode(secret, tenantId, clinicId));
  const got = Buffer.from(String(presented ?? "").trim().toUpperCase());
  return want.length === got.length && timingSafeEqual(want, got);
}

export function newPersonalCode(): string {
  let out = "";
  for (let i = 0; i < PERSONAL_CODE_LENGTH; i++) out += ALPHABET[randomInt(ALPHABET.length)];
  return out;
}

/** Normalised hash; the raw code is never stored or logged. */
export function hashPersonalCode(code: string, pepper: string): string {
  return createHash("sha256").update(`${pepper}|${String(code).replace(/[\s-]/g, "").toUpperCase()}`).digest("hex");
}

export type PersonalCodeRecord = { codeHash: string; clinicId: string; appointmentId: string; expiresAt: Date; usedAt: Date | null; revokedAt: Date | null };
export type PersonalCodeVerdict = "OK" | "EXPIRED" | "USED" | "REVOKED" | "WRONG_BRANCH" | "NOT_FOUND";

/** Order matters: an unknown code and a wrong code give the same NOT_FOUND so the endpoint cannot be used to probe. */
export function verifyPersonalCode(rec: PersonalCodeRecord | null, presentedHash: string, clinicId: string, now: Date): PersonalCodeVerdict {
  if (!rec) return "NOT_FOUND";
  const a = Buffer.from(rec.codeHash);
  const b = Buffer.from(presentedHash);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return "NOT_FOUND";
  if (rec.revokedAt) return "REVOKED";
  if (rec.usedAt) return "USED";
  if (rec.expiresAt.getTime() <= now.getTime()) return "EXPIRED";
  if (rec.clinicId !== clinicId) return "WRONG_BRANCH";
  return "OK";
}
