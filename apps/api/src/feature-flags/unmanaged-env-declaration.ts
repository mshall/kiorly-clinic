/**
 * D-C (founder directive 23 Dec 2026): a default ON never overrides a launch gate.
 *
 * The unmanaged unlock (`FeatureFlagsService.UNMANAGED_DEFAULT_ON`) opens launch-locked product flags on a deployment that has no
 * control plane. It is allowed ONLY when the runtime explicitly declares a non-production test environment through `KIORLY_ENV`
 * (or `ENV_TAG`, the tag OpenTofu sets). Missing, unknown, production, pilot or live declarations keep every launch-locked flag CLOSED.
 *
 * Declared today: the Clinic demo/test stack sets `KIORLY_ENV=<envSlug>` (infra/src/kiorly-clinics-management-stack.ts) and the unit
 * and integration test runners set `ENV_TAG=test` (not `KIORLY_ENV`: that variable also selects the TURN secret name, the MFA enforcement mode and the staging profile, so CI must not change it). The live pilot / platform-cell stack never sets it.
 */
const ENV_VARS = ["KIORLY_ENV", "ENV_TAG"] as const;

/** Explicit non-production test environments (a name outside this set, including "pilot" and "production", does not unlock). */
export const UNMANAGED_UNLOCK_ENVIRONMENTS: ReadonlySet<string> = new Set(["test", "testing", "demo", "local", "dev", "development", "qa", "sandbox", "preview"]);

export function unmanagedUnlockEnvDeclared(env: Record<string, string | undefined> = process.env): boolean {
  const values = ENV_VARS.map((k) => env[k]?.trim().toLowerCase()).filter((v): v is string => Boolean(v));
  if (values.length === 0) return false;
  return values.every((v) => UNMANAGED_UNLOCK_ENVIRONMENTS.has(v));
}
