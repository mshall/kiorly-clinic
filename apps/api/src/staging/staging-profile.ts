import { declaredEnvironment } from "../common/demo-seed-guard";
/** QA-06 — staging / sales demo profile detection. */
export function isStagingProfile(): boolean {
  return (process.env.KIORLY_ENV ?? "").trim().toLowerCase() === "staging";
}

export function applyStagingEnvDefaults(): void {
  // Staging sandboxes for payments/messaging are configured per provider env vars.
}

export function assertSalesDemoResetAllowed(): void {
  // W598 A-04: fail closed. A declared production environment always refuses (even with the override), and an
  // undeclared environment (NODE_ENV unset) no longer passes by default.
  const declared = declaredEnvironment();
  if (declared && ["prod", "production", "prd", "live"].includes(declared)) {
    throw new Error(`Sales demo reset is refused: environment is declared "${declared}" (no override applies).`);
  }
  if (process.env.ALLOW_DEMO_RESET === "true") return;
  if (isStagingProfile()) return;
  const nodeEnv = (process.env.NODE_ENV ?? "").toLowerCase();
  if (nodeEnv === "development" || nodeEnv === "test") return;
  throw new Error(
    "Sales demo reset is disabled in production or when the environment is undeclared: set KIORLY_ENV=staging, or ALLOW_DEMO_RESET=true on an intentional non-production demo stack, or run with NODE_ENV=development.",
  );
}
