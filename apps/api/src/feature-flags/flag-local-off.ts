/**
 * AH-C4 G5/G6 helpers (control-plane independence). Pure, no I/O.
 *
 * G6 break-glass: `KIORLY_FLAGS_LOCAL_OFF` is a comma-separated list of flag KEYS (names only, never values or secrets)
 * that an operator forces OFF at global scope while the origin is unreachable. It only narrows: it can switch a flag
 * OFF, never ON, and never opens a launch-locked or MFA-gated gate. Unset or empty = no effect.
 *
 * G5 kill switch (opt-in, default unchanged): with `KIORLY_FLAGS_HOLD_EXPIRED_OFF=1` an OFF whose `expiresAt` passed stays OFF
 * on the consumer until a newer verified snapshot lifts it (the origin sweep already flips expired OFFs to ON and bumps the
 * version, so online behaviour is identical). Unset keeps the contracts-evaluator parity (consumer-clock revert); unsetting
 * the variable is the rollback. Default stays unchanged because Clinic parity with the contracts evaluator (E06) is a
 * shared contract; making hold-expired the default needs a contracts change plus owner/founder decision (see w118 notes).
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

/** True when an expired OFF must be held until a newer verified snapshot (G5 opt-in). */
export function holdExpiredOffEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.KIORLY_FLAGS_HOLD_EXPIRED_OFF === "1";
}
