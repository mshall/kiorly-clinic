/**
 * Clinic sign-in through Passport (founder decision 19 Dec 2026), flag `clinic.passport_signin_v1` (launch-locked, OFF, per organisation).
 * Clinic adds NO verifier: with the flag on, a phone code is never checked here and the second factor of a Passport sign-in is read from the Passport ID token.
 */
export const PASSPORT_SIGNIN_FLAG = "clinic.passport_signin_v1";

/** Passport (not Clinic) proves multi-factor: the MFA assurance level, `mfa` among the methods, and an authentication that is recent. */
export function passportProvesMfa(
  c: { acr?: string; amr?: readonly string[]; authTime?: number },
  nowSeconds: number,
  freshnessSeconds = 300,
): boolean {
  if (typeof c.acr !== "string" || !c.acr.endsWith(":mfa")) return false;
  if (!Array.isArray(c.amr) || !c.amr.includes("mfa")) return false;
  if (typeof c.authTime !== "number" || !Number.isFinite(c.authTime) || c.authTime <= 0) return false;
  const age = nowSeconds - c.authTime;
  return age <= freshnessSeconds && age >= -60;
}
