/** Stable id of the sign-in error message; the credential fields reference it through aria-describedby. */
export const LOGIN_ERROR_ID = "login-error";

/**
 * Accessibility props for the credential fields (Q-662 / Q-578 F2): mark the fields invalid and point them at the
 * alert only while an error is shown; otherwise return no extra attributes.
 */
export function loginFieldA11y(
  error: string | null | undefined,
  errorId: string = LOGIN_ERROR_ID,
): { "aria-invalid"?: true; "aria-describedby"?: string } {
  if (!error) return {};
  return { "aria-invalid": true, "aria-describedby": errorId };
}
