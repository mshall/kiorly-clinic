/**
 * Designated-TEST environment as INJECTED configuration (Q-836, plan G-B). There is no default: the host, function name, environment name and evidence
 * age cap all come from the run record. Which stack is the designated Clinic TEST is the founder's decision REG-AHC2-DESIGNATED-TEST-ENV; until it is
 * answered nobody can honestly fill this in, and the code refuses to guess. Demo is NOT TEST for formal acceptance (REG-DEMO-NOT-TEST).
 * Pure functions, no I/O, no AWS, no host call.
 */
export class ConfigError extends Error {}

export const PILOT_HOST = "clinics.test.kiorly.com";
export const MAX_AGE_CAP_MS = 86_400_000;
const NAME_RE = /^[a-z0-9][a-z0-9._-]{1,62}$/i;
const FN_RE = /^[A-Za-z0-9_-]{3,140}$/;
const HOST_RE = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/;
const PROD_LABEL = /(^|[-_.])(prod|production|live|pilot|prd|demo)([-_.]|$)/i;

export function normalizeHost(input) {
  let h = String(input ?? "").trim();
  if (!h) return "";
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(h)) { try { h = new URL(h).hostname; } catch { return ""; } }
  return h.toLowerCase().replace(/\.$/, "");
}

export function isPilotOrProductionHost(host) {
  const h = String(host ?? "").toLowerCase();
  if (h === PILOT_HOST || h.endsWith(`.${PILOT_HOST}`)) return true;
  if (h === "kiorly.com" || (h.endsWith(".kiorly.com") && !h.endsWith(".test.kiorly.com"))) return true;
  return h.split(".").some((l) => PROD_LABEL.test(l));
}

/** Validates the injected record and returns a frozen { name, host, functionName, maxEvidenceAgeMs }. Throws ConfigError, never returns a default. */
export function parseDesignatedEnv(cfg) {
  if (!cfg || typeof cfg !== "object" || Array.isArray(cfg)) throw new ConfigError("designated environment config is required (injected; no default exists)");
  const allowed = new Set(["name", "host", "functionName", "maxEvidenceAgeMs"]);
  for (const k of Object.keys(cfg)) if (!allowed.has(k)) throw new ConfigError(`unknown designated environment field '${k.slice(0, 30)}'`);
  const { name, host, functionName, maxEvidenceAgeMs } = cfg;
  if (typeof name !== "string" || !NAME_RE.test(name)) throw new ConfigError("name is required (letters, digits, . _ -)");
  if (PROD_LABEL.test(name) || /demo|prod|live|pilot/i.test(name)) throw new ConfigError("name refused: Demo, pilot and production-class environments are never the designated TEST");
  if (typeof host !== "string" || host !== host.trim() || /[@/:\s*]/.test(host) || !HOST_RE.test(host.toLowerCase())) throw new ConfigError("host must be a bare DNS name (no scheme, userinfo, port, path, wildcard)");
  if (isPilotOrProductionHost(host.toLowerCase())) throw new ConfigError("host refused: pilot or production-class host");
  if (typeof functionName !== "string" || !FN_RE.test(functionName)) throw new ConfigError("functionName must be one exact function name (no wildcard, no path)");
  if (!Number.isInteger(maxEvidenceAgeMs) || maxEvidenceAgeMs <= 0 || maxEvidenceAgeMs > MAX_AGE_CAP_MS) throw new ConfigError(`maxEvidenceAgeMs must be an integer from 1 to ${MAX_AGE_CAP_MS}`);
  return Object.freeze({ name, host: host.toLowerCase(), functionName, maxEvidenceAgeMs });
}

/** Preflight-style comparison of an intended target against the injected designated pair. Returns { ok, failed: ["HOST"|"FUNCTION"] }. */
export function checkDesignatedTarget(designated, { host, functionName } = {}) {
  const failed = [];
  if (normalizeHost(host) !== designated.host) failed.push("HOST");
  if (functionName !== designated.functionName) failed.push("FUNCTION");
  return { ok: failed.length === 0, failed };
}
