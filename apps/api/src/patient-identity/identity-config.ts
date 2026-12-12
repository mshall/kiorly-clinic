import { randomBytes } from "node:crypto";
import type { HmacKey } from "@kiorly/patient-identity";

/**
 * Registration link signing keys: PATIENT_REG_LINK_KEYS = JSON array [{ "kid": "k2", "secret": "..." }, { "kid": "k1", "secret": "..." }].
 * The FIRST entry signs new links; every entry verifies, so a rotation adds a new first key and keeps the old one until its links are retired.
 * Removing a key (or listing it in PATIENT_REG_LINK_REVOKED_KIDS) kills every link signed with it. Each secret must be at least 16 bytes.
 * A development default exists only when NODE_ENV is not "production". In production a missing or invalid ring NEVER stops the Clinic from starting
 * (`tryLoadRegistrationKeyring` returns null and the self-registration / invite actions answer 503 REGISTRATION_KEYS_NOT_CONFIGURED);
 * `loadRegistrationKeyring` is the strict form that throws and is kept for tests and tooling.
 */
export interface RegistrationKeyring { signing: HmacKey; verifying: HmacKey[]; revokedKids: string[] }

export const REGISTRATION_KEYS_NOT_CONFIGURED = "REGISTRATION_KEYS_NOT_CONFIGURED";

const DEV_KEY: HmacKey = { kid: "dev1", secret: "dev-only-registration-link-key-not-for-production" };

export function loadRegistrationKeyring(env: NodeJS.ProcessEnv = process.env): RegistrationKeyring {
  const raw = env.PATIENT_REG_LINK_KEYS?.trim();
  const production = env.NODE_ENV === "production";
  const revokedKids = (env.PATIENT_REG_LINK_REVOKED_KIDS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if (!raw) {
    if (production) throw new Error("PATIENT_REG_LINK_KEYS is required in production (JSON array of { kid, secret })");
    return { signing: DEV_KEY, verifying: [DEV_KEY], revokedKids };
  }
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { throw new Error("PATIENT_REG_LINK_KEYS must be valid JSON"); }
  if (!Array.isArray(parsed) || parsed.length === 0) throw new Error("PATIENT_REG_LINK_KEYS must be a non-empty JSON array of { kid, secret }");
  const keys: HmacKey[] = [];
  for (const k of parsed) {
    const kid = (k as { kid?: unknown })?.kid, secret = (k as { secret?: unknown })?.secret;
    if (typeof kid !== "string" || !kid.trim() || typeof secret !== "string" || Buffer.byteLength(secret, "utf8") < 16) {
      throw new Error("PATIENT_REG_LINK_KEYS entries need a kid and a secret of at least 16 bytes");
    }
    keys.push({ kid: kid.trim(), secret });
  }
  if (new Set(keys.map((k) => k.kid)).size !== keys.length) throw new Error("PATIENT_REG_LINK_KEYS has a duplicate kid");
  const usable = keys.filter((k) => !revokedKids.includes(k.kid));
  if (!usable.length) throw new Error("PATIENT_REG_LINK_KEYS: every key is revoked");
  return { signing: usable[0]!, verifying: keys, revokedKids };
}

/** Version of the self-registration consent notice shown on the public page. The wording itself is NEEDS_HUMAN (counsel); this tag only records which text the patient saw. */
export const REGISTRATION_CONSENT_NOTICE_VERSION = "draft-1-needs-legal";

/** Pending submissions older than this are expired and their form data deleted (data minimisation). */
export function submissionRetentionDays(env: NodeJS.ProcessEnv = process.env): number {
  const n = Number(env.PATIENT_REG_SUBMISSION_TTL_DAYS);
  return Number.isInteger(n) && n >= 1 && n <= 90 ? n : 7;
}

const QUEUE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // no 0/O/1/I/L
export function newQueueRef(): string {
  const b = randomBytes(6);
  let out = "";
  for (let i = 0; i < 6; i += 1) out += QUEUE_ALPHABET[b[i]! % QUEUE_ALPHABET.length];
  return out;
}

export const FLAG_IDENTITY_MATCH = "patients.identity_match";
export const FLAG_SELF_REGISTRATION = "patients.self_registration";
export const FLAG_VOICE_DRAFT = "patients.voice_draft";
export const FLAG_ID_OCR_DRAFT = "patients.id_ocr_draft";


export type KeyringLoad = { keyring: RegistrationKeyring; problem: null } | { keyring: null; problem: "MISSING" | "INVALID" };

/**
 * Non-throwing loader used at boot. Production with no key (or an unusable one) gives `keyring: null` and a problem code; it never includes values.
 * Outside production a missing key falls back to the development key, an INVALID one is still reported as a problem (a typo should be noticed).
 */
export function tryLoadRegistrationKeyring(env: NodeJS.ProcessEnv = process.env): KeyringLoad {
  const raw = env.PATIENT_REG_LINK_KEYS?.trim();
  const production = env.NODE_ENV === "production";
  if (!raw && production) return { keyring: null, problem: "MISSING" };
  try {
    return { keyring: loadRegistrationKeyring(env), problem: null };
  } catch {
    return { keyring: null, problem: "INVALID" };
  }
}
