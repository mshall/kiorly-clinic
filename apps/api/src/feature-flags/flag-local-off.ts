/**
 * AH-C4 G5/G6 helpers (control-plane independence). Pure, no I/O.
 *
 * G6 break-glass: `KIORLY_FLAGS_LOCAL_OFF` is a comma-separated list of flag KEYS (names only, never values or secrets)
 * that an operator forces OFF at global scope while the origin is unreachable. It only narrows: it can switch a flag
 * OFF, never ON, and never opens a launch-locked or MFA-gated gate. Unset or empty = no effect.
 *
 * G5 kill switch: an OFF whose `expiresAt` passed stays OFF on the consumer until a newer verified snapshot lifts it (the origin sweep flips
 * expired OFFs to ON and bumps the version, so online behaviour is identical). Modes of `KIORLY_FLAGS_HOLD_EXPIRED_OFF`:
 *   - unset (default since V20.2 s11): hold ONLY while the snapshot cannot be confirmed (cache state STALE or EXPIRED, i.e. an outage), so a flag an
 *     administrator switched off never turns back ON on this process's clock during an outage; with a fresh snapshot the contracts-evaluator
 *     parity (E06) is unchanged;
 *   - `1`: always hold (W118 opt-in);
 *   - `0`: never hold (the rollback to the pre-V20.2 behaviour).
 */
let cachedRaw: string | undefined;
let cachedSet: ReadonlySet<string> = new Set();

export function parseLocalOffKeys(raw: string | undefined): ReadonlySet<string> {
  if (!raw) return new Set();
  return new Set(
    raw
      .split(",")
      .map((k) => k.trim())
      .filter((k) => /^[a-z0-9][a-z0-9._-]{0,127}$/i.test(k)),
  );
}

export function localOffKeys(env: NodeJS.ProcessEnv = process.env): ReadonlySet<string> {
  const raw = env.KIORLY_FLAGS_LOCAL_OFF;
  if (env === process.env) {
    if (raw !== cachedRaw) {
      cachedRaw = raw;
      cachedSet = parseLocalOffKeys(raw);
    }
    return cachedSet;
  }
  return parseLocalOffKeys(raw);
}

export function isLocallyOff(key: string, env: NodeJS.ProcessEnv = process.env): boolean {
  return localOffKeys(env).has(key);
}

export type HoldExpiredOffMode = "always" | "never" | "outage";

export function holdExpiredOffMode(env: NodeJS.ProcessEnv = process.env): HoldExpiredOffMode {
  const v = env.KIORLY_FLAGS_HOLD_EXPIRED_OFF?.trim();
  return v === "1" ? "always" : v === "0" ? "never" : "outage";
}

/** True when an expired OFF must be held until a newer verified snapshot (G5): always, never, or only while the snapshot cannot be confirmed. */
export function holdExpiredOffEnabled(cacheState: string | null | undefined, env: NodeJS.ProcessEnv = process.env): boolean {
  const mode = holdExpiredOffMode(env);
  return mode === "always" || (mode === "outage" && (cacheState === "STALE" || cacheState === "EXPIRED"));
}
