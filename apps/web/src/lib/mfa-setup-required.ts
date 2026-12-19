/** Pure helpers for the forced privileged-MFA enrollment flow (no React, unit-testable). */

export const MFA_SETUP_PATH = "/mfa-setup";

/** True when an API error body is the 401 `MFA_SETUP_REQUIRED` answer (grace expired). */
export function isMfaSetupRequiredBody(body: unknown): boolean {
  if (!body || typeof body !== "object") return false;
  const b = body as { errorCode?: unknown; message?: unknown };
  if (b.errorCode === "MFA_SETUP_REQUIRED") return true;
  if (b.message && typeof b.message === "object") {
    return (b.message as { errorCode?: unknown }).errorCode === "MFA_SETUP_REQUIRED";
  }
  return false;
}

/** Only same-origin in-app paths may be used as the post-enrollment return target. */
export function safeReturnPath(raw: unknown): string {
  if (typeof raw !== "string") return "/";
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) return "/";
  const base = raw.split(/[?#]/)[0] ?? "/";
  if (base === MFA_SETUP_PATH || base.startsWith(`${MFA_SETUP_PATH}/`)) return "/";
  if (base === "/login" || base.startsWith("/login/")) return "/";
  return raw;
}

export type GraceRemaining = { expired: boolean; days: number; hours: number; minutes: number; totalMs: number };

/** Countdown to the end of the per-account grace. `null` end means no recorded grace. */
export function graceRemaining(endsAtIso: string | null | undefined, now: number = Date.now()): GraceRemaining | null {
  if (!endsAtIso) return null;
  const end = Date.parse(endsAtIso);
  if (!Number.isFinite(end)) return null;
  const totalMs = Math.max(0, end - now);
  const mins = Math.floor(totalMs / 60_000);
  return {
    expired: end <= now,
    days: Math.floor(mins / 1440),
    hours: Math.floor((mins % 1440) / 60),
    minutes: mins % 60,
    totalMs,
  };
}

/** Digits only, max 6. */
export function normalizeTotpInput(raw: string): string {
  return raw.replace(/\D/g, "").slice(0, 6);
}
