/**
 * Q-440 section 6 gap G4 — per-key snapshot authority on declared non-production test environments.
 *
 * `KIORLY_FLAGS_MANAGED_KEYS` is a comma-separated list of flag KEYS (names only, never values or secrets). It is honoured ONLY when the runtime
 * declares a non-production test environment through `KIORLY_ENV` / `ENV_TAG` (same declaration as the unmanaged launch-locked unlock, D-C).
 * In that mode the listed keys take their effective state from the signed Kiorly snapshot (absent, unsigned, stale or cold = OFF); every other key
 * keeps today's behaviour (unmanaged defaults / DB layers). Production, pilot and undeclared environments ignore the variable completely.
 *
 * Pure helpers (no I/O, no env cache): a typo or unknown key never changes behaviour; the variable alone never opens anything.
 */
import { isKnownOrExternalFlagKey } from "./feature-flag-keys";
import { unmanagedUnlockEnvDeclared } from "./unmanaged-env-declaration";

export const MANAGED_KEYS_ENV = "KIORLY_FLAGS_MANAGED_KEYS";

const EMPTY: ReadonlySet<string> = new Set();

/** Split, trim and de-duplicate the configured key names. Unknown names are dropped at use time, never treated as flags. */
export function parseManagedKeys(raw: string | undefined): string[] {
  if (typeof raw !== "string") return [];
  return [...new Set(raw.split(",").map((s) => s.trim()).filter((s) => s.length > 0))];
}

/** The keys that carry snapshot authority in this environment; empty unless a test environment is declared and the list names known flags. */
export function managedKeysForEnv(env: Record<string, string | undefined> = process.env): ReadonlySet<string> {
  if (!unmanagedUnlockEnvDeclared(env)) return EMPTY;
  const keys = parseManagedKeys(env[MANAGED_KEYS_ENV]).filter((k) => isKnownOrExternalFlagKey(k));
  return keys.length ? new Set(keys) : EMPTY;
}

/** True when per-key snapshot mode is active (a test environment is declared AND at least one known key is listed). */
export function perKeySnapshotMode(env: Record<string, string | undefined> = process.env): boolean {
  return managedKeysForEnv(env).size > 0;
}
