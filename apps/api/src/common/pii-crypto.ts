import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";

/**
 * AES-256-GCM encryption of personal data at rest (HVPRV01 home-visit addresses, CM04 patient address and emergency contact).
 * Key: HOME_VISIT_ADDRESS_ENCRYPTION_KEY (32 bytes, hex or base64); required in production, a fixed dev key otherwise.
 * Ciphertext = base64(iv | tag | data). The caller's AAD (the tenant id, plus a purpose for new uses) is bound in, so a ciphertext copied to another
 * tenant's row, or to a field of another purpose, fails to decrypt.
 */
const ALGO = "aes-256-gcm";
const IV_LEN = 12;
const TAG_LEN = 16;
const SALT = "kiorly-home-visit-address-v1";

function resolveKey(): Buffer {
  const raw = process.env.HOME_VISIT_ADDRESS_ENCRYPTION_KEY?.trim();
  if (raw) {
    const buf = Buffer.from(raw, raw.length >= 64 && /^[0-9a-f]+$/i.test(raw) ? "hex" : "base64");
    if (buf.length < 32) throw new Error("HOME_VISIT_ADDRESS_ENCRYPTION_KEY must decode to at least 32 bytes");
    return buf.subarray(0, 32);
  }
  if (process.env.NODE_ENV === "production") throw new Error("HOME_VISIT_ADDRESS_ENCRYPTION_KEY is required in production");
  return scryptSync("kiorly-dev-home-visit-address", SALT, 32);
}

/** True when `HOME_VISIT_ADDRESS_ENCRYPTION_KEY` is set to a usable key (>= 32 bytes). Never throws; features that must not fall back to the fixed dev key check this first. */
export function piiKeyConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  const raw = env.HOME_VISIT_ADDRESS_ENCRYPTION_KEY?.trim();
  if (!raw) return false;
  return Buffer.from(raw, raw.length >= 64 && /^[0-9a-f]+$/i.test(raw) ? "hex" : "base64").length >= 32;
}

export function encryptJson(value: unknown, aad: string): string {
  const iv = randomBytes(IV_LEN);
  const cipher = createCipheriv(ALGO, resolveKey(), iv);
  cipher.setAAD(Buffer.from(aad, "utf8"));
  const enc = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), enc]).toString("base64");
}

/** null for an empty, malformed or tampered payload, or a wrong AAD. */
export function decryptJson<T>(payload: string | null | undefined, aad: string): T | null {
  if (!payload?.trim()) return null;
  const buf = Buffer.from(payload, "base64");
  if (buf.length < IV_LEN + TAG_LEN + 1) return null;
  try {
    const decipher = createDecipheriv(ALGO, resolveKey(), buf.subarray(0, IV_LEN), { authTagLength: 16 });
    decipher.setAAD(Buffer.from(aad, "utf8"));
    decipher.setAuthTag(buf.subarray(IV_LEN, IV_LEN + TAG_LEN));
    return JSON.parse(Buffer.concat([decipher.update(buf.subarray(IV_LEN + TAG_LEN)), decipher.final()]).toString("utf8")) as T;
  } catch {
    return null;
  }
}
