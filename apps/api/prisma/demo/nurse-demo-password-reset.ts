/** I9 (designated TEST isolation): the Rev 2.3 seed re-sets every nurse-demo login to the published demo password ONLY on an explicit opt-in,
 *  and never where a demo marker is declared. Default is safe: unset or anything but exactly "true" means no reset. */
export function nurseDemoPasswordResetAllowed(env: Record<string, string | undefined> = process.env): boolean {
  if (env.PRISMA_SEED_ENSURE_DEMO_PASSWORDS !== "true") return false;
  return !["KIORLY_ENV", "ENV_TAG", "SEED_TARGET_ENV"].some((k) => /demo/i.test(env[k] ?? ""));
}
