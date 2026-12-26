import { declaredEnvironment, declaredEnvironments, isProductionClassName } from "../common/demo-seed-guard";

const NON_PROD = new Set(["dev", "development", "local", "test", "testing", "staging", "stage", "demo", "qa", "sandbox", "preview"]);
/** QA-06 — staging / sales demo profile detection. */
export function isStagingProfile(): boolean {
  return (process.env.KIORLY_ENV ?? "").trim().toLowerCase() === "staging";
}

export function applyStagingEnvDefaults(): void {
  // Staging sandboxes for payments/messaging are configured per provider env vars.
}

export function assertSalesDemoResetAllowed(): void {
  // W598 A-04: fail closed. Only a DECLARED non-production environment (KIORLY_ENV or ENV_TAG) or an explicit development/test NODE_ENV may reset.
  // ALLOW_DEMO_RESET never substitutes for a declaration: NODE_ENV=production plus the override with nothing declared is refused.
  // W626 (PR 723 F1): EVERY declared tag is checked, so KIORLY_ENV=staging with ENV_TAG=pilot or prod-eu cannot pass on the first tag.
  const productionTag = declaredEnvironments().find(isProductionClassName);
  if (productionTag) {
    throw new Error(`Sales demo reset is refused: environment is declared "${productionTag}" (no override applies).`);
  }
  const declared = declaredEnvironment();
  if (declared !== null) {
    if (isStagingProfile()) return;
    if (process.env.ALLOW_DEMO_RESET === "true" && NON_PROD.has(declared)) return;
    throw new Error(`Sales demo reset is disabled in production or when the declared environment "${declared}" is not a known non-production name.`);
  }
  const nodeEnv = (process.env.NODE_ENV ?? "").trim().toLowerCase();
  if (nodeEnv === "development" || nodeEnv === "test") return;
  throw new Error(
    "Sales demo reset is disabled in production or when the environment is undeclared: set KIORLY_ENV (or ENV_TAG) to a non-production name, or run with NODE_ENV=development.",
  );
}
