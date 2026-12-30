import { LOGIN_ERROR_ID } from "./login-error-a11y";

/**
 * Sign-in error message (Q-662 / Q-578 F2): role="alert" announces a failed sign-in, and the id lets the
 * email/password fields say they are invalid (aria-invalid + aria-describedby). Renders nothing without an error.
 */
export function LoginError({ error, id = LOGIN_ERROR_ID }: { error: string | null | undefined; id?: string }) {
  if (!error) return null;
  return (
    <p id={id} role="alert" className="text-sm text-destructive">
      {error}
    </p>
  );
}
