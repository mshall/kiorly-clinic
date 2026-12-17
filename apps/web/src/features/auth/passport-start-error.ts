/**
 * "Sign in with Kiorly Passport" could not start. The API answers 503 with code PASSPORT_SIGN_IN_UNAVAILABLE when the
 * Passport service cannot be reached; the login page then hides the Passport option and offers the password form.
 * Duck-typed (no imports) so it is unit-testable with `node --test`.
 */
export const PASSPORT_UNAVAILABLE_CODE = "PASSPORT_SIGN_IN_UNAVAILABLE";

export function isPassportUnavailable(e: unknown): boolean {
  if (!e || typeof e !== "object") return false;
  const { status, body } = e as { status?: unknown; body?: unknown };
  if (status !== 503 || !body || typeof body !== "object") return false;
  const b = body as { code?: unknown; message?: unknown };
  const nested = b.message && typeof b.message === "object" ? (b.message as { code?: unknown }).code : undefined;
  return b.code === PASSPORT_UNAVAILABLE_CODE || nested === PASSPORT_UNAVAILABLE_CODE;
}
