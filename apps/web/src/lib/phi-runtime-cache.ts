/**
 * S22 revocation limit: the clinic PWA service worker keeps a NetworkFirst runtime cache
 * (`kiorly-today-offline`, configured in `apps/web/vite.config.ts` under `workbox.runtimeCaching`)
 * holding `/api/v1/dashboards/today`, `/api/v1/appointments*` and `/api/v1/patients*` responses —
 * patient names and appointments (PHI). Cache Storage is origin-wide and outlives the signed-in
 * session, so sign-out has to drop it together with the tokens and the encrypted offline drafts.
 *
 * Keep this list in sync with every `options.cacheName` in `vite.config.ts`. The Workbox precache
 * (the static app shell) is deliberately NOT listed: it is not app-owned API data and deleting
 * it would break offline start-up.
 */
export const PHI_RUNTIME_CACHE_NAMES = ["kiorly-today-offline"] as const;

/**
 * Best-effort, fire-and-forget purge of app-owned runtime caches that may hold patient data.
 *
 * Safe where Cache Storage does not exist (SSR, node tests, non-secure contexts) and never
 * rejects: a failed purge must not block or break sign-out. Callers should not await it on the
 * sign-out path.
 */
export function purgePhiRuntimeCaches(): Promise<void> {
  try {
    const storage = typeof caches === "undefined" ? undefined : caches;
    if (!storage || typeof storage.delete !== "function") return Promise.resolve();
    const deletions = PHI_RUNTIME_CACHE_NAMES.map((name) => {
      try {
        return Promise.resolve(storage.delete(name)).catch(() => undefined);
      } catch {
        return Promise.resolve();
      }
    });
    return Promise.all(deletions).then(
      () => undefined,
      () => undefined,
    );
  } catch {
    return Promise.resolve();
  }
}
