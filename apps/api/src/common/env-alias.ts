/**
 * Naming migration (one brand: Kiorly). Configuration keys are now KIORLY_*; deployments that still write the
 * retired KIOREX_* spelling keep working: before any module reads its configuration, every KIOREX_<NAME> that has no
 * KIORLY_<NAME> twin is mirrored to KIORLY_<NAME>. A KIORLY_ value always wins. Names only are touched, values are
 * copied verbatim and never logged. Import this file first in every process entry point.
 */
const LEGACY_PREFIX = "KIOREX_";
const PREFIX = "KIORLY_";

export function applyKiorlyEnvAliases(env: NodeJS.ProcessEnv = process.env): string[] {
  const mirrored: string[] = [];
  for (const key of Object.keys(env)) {
    if (!key.startsWith(LEGACY_PREFIX)) continue;
    const next = PREFIX + key.slice(LEGACY_PREFIX.length);
    if (env[next] === undefined && env[key] !== undefined) {
      env[next] = env[key];
      mirrored.push(next);
    }
  }
  return mirrored;
}

applyKiorlyEnvAliases();
