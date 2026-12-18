/** SC-04 — privileged MFA in every production-like environment (not only AWS App Runner).
 *
 * Enforcement mode (`PRIVILEGED_MFA_ENFORCE`, case-insensitive, trimmed):
 *   - `on` / legacy `true` : enforce the privileged-MFA policy, including each account's
 *     per-account enrollment grace (see `mfaGraceExpired` + `checkPrivilegedMfa`).
 *   - `grace`              : explicit safe-rollout value. Enforces the same policy: a privileged
 *     user without MFA is allowed during their recorded per-account enrollment grace only and is
 *     blocked with `401 MFA_SETUP_REQUIRED` after that grace expires. `on` and `grace` share the
 *     same enforcement semantics today; `grace` exists so operators/reviews can state the rollout
 *     phase explicitly in configuration and audit metadata.
 *   - `off`                : no privileged-MFA enforcement. FOUNDER-ONLY decision; never commit or
 *     set this value by default. In a production-like deploy an explicit `off` is honoured (it is
 *     the deliberate switch) and is logged/audited at startup (`PRIVILEGED_MFA_DISABLED_EXPLICIT`).
 *   - legacy `false`       : mapped to `off` outside production-like deploys. Inside a
 *     production-like deploy the legacy boolean is NOT an explicit switch and is IGNORED (the
 *     policy stays in `on`); startup logs a warning and writes `PRIVILEGED_MFA_DISABLE_IGNORED`.
 *     Only the explicit `off` token disables enforcement there.
 *   - unset / unknown      : today's default — production-like → `on`, anything else → `off`.
 *
 * Values are read from `process.env` at call time (so tests/startup checks observe the current
 * configuration); nothing here mutates the environment.
 */

export type PrivilegedMfaMode = "on" | "grace" | "off";

/** Default per-account enrollment grace window, in days. */
export const PRIVILEGED_MFA_GRACE_DAYS = 7;
/** Sanity clamp for `PRIVILEGED_MFA_GRACE_DAYS`. */
export const PRIVILEGED_MFA_GRACE_DAYS_MIN = 1;
export const PRIVILEGED_MFA_GRACE_DAYS_MAX = 30;

/** Staging / production deploy (or AWS) — never local/dev/test. */
export function isProductionLikeDeploy(): boolean {
  const env = (process.env.KIORLY_ENV ?? process.env.NODE_ENV ?? "").trim().toLowerCase();
  if (env === "test" || env === "development" || env === "dev") return false;
  if (process.env.KIORLY_DEPLOY_TARGET?.trim() === "local") return false;

  if (env === "staging" || env === "production" || env === "prod") return true;

  const nodeProd = process.env.NODE_ENV === "production";
  if (!nodeProd) return false;

  return Boolean(
    process.env.KIORLY_DEPLOY_TARGET?.trim() === "aws" ||
      process.env.AWS_EXECUTION_ENV?.trim() ||
      process.env.AWS_REGION?.trim(),
  );
}

/** @deprecated use isProductionLikeDeploy — kept for call sites / audits. */
export function isAwsProductionDeploy(): boolean {
  return isProductionLikeDeploy();
}

function rawEnforceFlag(): string {
  return (process.env.PRIVILEGED_MFA_ENFORCE ?? "").trim().toLowerCase();
}

/**
 * Pure table for the explicit `PRIVILEGED_MFA_ENFORCE` tokens. Returns `null` for unset or
 * unrecognised input so callers can fall back to the environment default. Legacy booleans are
 * accepted: `true` → `on`, `false` → `off` (production-like handling of legacy `false` is applied
 * by `privilegedMfaMode()`, which ignores it there).
 */
export function normalizePrivilegedMfaMode(raw: string | null | undefined): PrivilegedMfaMode | null {
  const value = (raw ?? "").trim().toLowerCase();
  if (value === "on" || value === "true") return "on";
  if (value === "grace") return "grace";
  if (value === "off" || value === "false") return "off";
  return null;
}

/** Effective enforcement mode (see the module header for semantics). */
export function privilegedMfaMode(): PrivilegedMfaMode {
  const raw = rawEnforceFlag();
  const normalized = normalizePrivilegedMfaMode(raw);
  const productionLike = isProductionLikeDeploy();
  if (normalized === "off") {
    // A legacy boolean `false` is not an explicit switch: keep enforcing in production-like
    // deploys and let PrivilegedMfaPolicyService audit the ignored attempt. Explicit `off` is the
    // founder-only deliberate switch and is honoured everywhere.
    if (productionLike && raw === "false") return "on";
    return "off";
  }
  if (normalized === "on" || normalized === "grace") return normalized;
  return productionLike ? "on" : "off";
}

/**
 * True when an operator relied on the legacy `PRIVILEGED_MFA_ENFORCE=false` boolean in a
 * production-like deploy. That value is ignored there (enforcement stays active, mode resolves to
 * `on`) and is warned/audited at startup as `PRIVILEGED_MFA_DISABLE_IGNORED`. To deliberately
 * disable enforcement in production the founder must use the explicit `off` token.
 */
export function privilegedMfaDisableAttemptInProduction(): boolean {
  return isProductionLikeDeploy() && rawEnforceFlag() === "false";
}

/** True when enforcement is explicitly switched off with the founder-only `off` token in a production-like deploy. */
export function privilegedMfaExplicitOffInProduction(): boolean {
  return isProductionLikeDeploy() && rawEnforceFlag() === "off";
}

/** True when privileged-MFA policy is active (`on` or `grace`); false only for `off`. */
export function privilegedMfaEnforced(): boolean {
  return privilegedMfaMode() !== "off";
}

function parseGraceDays(raw: string | undefined): number {
  if (!raw?.trim()) return PRIVILEGED_MFA_GRACE_DAYS;
  const parsed = Number(raw.trim());
  if (!Number.isFinite(parsed)) return PRIVILEGED_MFA_GRACE_DAYS;
  return Math.min(
    PRIVILEGED_MFA_GRACE_DAYS_MAX,
    Math.max(PRIVILEGED_MFA_GRACE_DAYS_MIN, Math.round(parsed)),
  );
}

/** Per-account enrollment grace length in days (`PRIVILEGED_MFA_GRACE_DAYS`, default 7, clamped 1..30). */
export function privilegedMfaGraceDays(): number {
  return parseGraceDays(process.env.PRIVILEGED_MFA_GRACE_DAYS);
}

/**
 * Grace window measured from the recorded per-account grace start (`User.mfaGraceStartedAt`), NOT
 * from account creation. Callers pass `privilegedMfaGraceDays()` for the configured length.
 */
export function mfaGraceExpired(graceStartedAt: Date, now = new Date(), graceDays = PRIVILEGED_MFA_GRACE_DAYS): boolean {
  const ends = graceStartedAt.getTime() + graceDays * 86_400_000;
  return now.getTime() >= ends;
}

function normalizePath(rawPath: string): string {
  let path = (rawPath ?? "").split(/[?#]/)[0] ?? "";
  // Decode percent-encoding (twice) so encoded slashes/dot segments cannot hide a non-exempt route.
  for (let i = 0; i < 2; i += 1) {
    try {
      const decoded = decodeURIComponent(path);
      if (decoded === path) break;
      path = decoded;
    } catch {
      break;
    }
  }
  path = path.replace(/\\/g, "/").replace(/\/{2,}/g, "/");
  const segments: string[] = [];
  for (const segment of path.split("/")) {
    if (segment === "." || segment === "") continue;
    if (segment === "..") {
      segments.pop();
      continue;
    }
    segments.push(segment);
  }
  return `/${segments.join("/")}`.toLowerCase();
}

/** True for the narrow enrollment/session paths exempt from privileged-MFA enforcement. */
export function isPrivilegedMfaExemptPath(rawPath: string): boolean {
  const p = normalizePath(rawPath);
  if (p === "/api/v1/auth/me" || p.startsWith("/api/v1/auth/me/")) return true;
  if (p.startsWith("/api/v1/auth/mfa/")) return true;
  if (p === "/api/v1/auth/otp" || p.startsWith("/api/v1/auth/otp/")) return true;
  return false;
}

/**
 * Exact email allowlist for synthetic post-deploy smoke accounts (`PRIVILEGED_MFA_SMOKE_EMAILS`,
 * comma-separated). Only complete literal mailbox addresses are accepted; domain-only entries and
 * wildcards are ignored. Never put a real admin/owner address here — the exemption is audited
 * (`auth.mfa_smoke_exemption_used`) every time it is used and must stay limited to the dedicated
 * synthetic smoke account. Prefer enrolling that account in MFA where practical.
 */
export function privilegedMfaSmokeEmails(): string[] {
  const raw = process.env.PRIVILEGED_MFA_SMOKE_EMAILS ?? "";
  const out: string[] = [];
  for (const part of raw.split(",")) {
    const value = part.trim().toLowerCase();
    if (!value) continue;
    if (value.includes("*") || !/^[^\s@*]+@[^\s@*]+$/.test(value)) continue;
    if (!out.includes(value)) out.push(value);
  }
  return out;
}

/** True only when `email` exactly matches (case-insensitively) an entry in `PRIVILEGED_MFA_SMOKE_EMAILS`. */
export function isPrivilegedMfaSmokeExempt(email: string | null | undefined): boolean {
  const normalized = (email ?? "").trim().toLowerCase();
  if (!normalized) return false;
  return privilegedMfaSmokeEmails().includes(normalized);
}

/** Billing / money routes that owners must not hit without MFA after the grace period. */
export function isBillingMfaPath(path: string): boolean {
  const p = path.split("?")[0] ?? "";
  return (
    p.startsWith("/api/v1/billing") ||
    p.startsWith("/api/v1/kiorly") ||
    p.includes("/billing/") ||
    p.startsWith("/api/v1/subscriptions") ||
    p.startsWith("/api/v1/plans") ||
    p.startsWith("/api/v1/revenue") ||
    p.startsWith("/api/v1/expenses")
  );
}
