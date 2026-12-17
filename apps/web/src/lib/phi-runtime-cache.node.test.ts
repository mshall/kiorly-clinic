import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { PHI_RUNTIME_CACHE_NAMES, purgePhiRuntimeCaches } from "./phi-runtime-cache";

const globalWithCaches = globalThis as { caches?: unknown };
const hadOwnCaches = Object.prototype.hasOwnProperty.call(globalThis, "caches");
const originalCaches = globalWithCaches.caches;
const EXPECTED_NAMES: string[] = [...PHI_RUNTIME_CACHE_NAMES];

function setCaches(value: unknown): void {
  Object.defineProperty(globalThis, "caches", { value, configurable: true, writable: true });
}

afterEach(() => {
  if (hadOwnCaches) setCaches(originalCaches);
  else delete globalWithCaches.caches;
});

test("the sign-out purge targets the Workbox NetworkFirst PHI cache and never the static precache", () => {
  assert.ok(PHI_RUNTIME_CACHE_NAMES.includes("kiorly-today-offline"));
  for (const name of PHI_RUNTIME_CACHE_NAMES) assert.doesNotMatch(name, /precache/i);
});

test("only app-owned PHI runtime caches are deleted; the Workbox precache and unrelated caches survive", async () => {
  const precache = "workbox-precache-v2-https://clinic.kiorly.test/";
  const unrelated = "some-unrelated-cache";
  const live = new Set<string>([precache, unrelated, ...PHI_RUNTIME_CACHE_NAMES]);
  const deleted: string[] = [];
  setCaches({
    delete: async (name: string) => {
      deleted.push(name);
      return live.delete(name);
    },
  });

  await purgePhiRuntimeCaches();

  assert.deepEqual(deleted.sort(), [...EXPECTED_NAMES].sort());
  assert.ok(!live.has("kiorly-today-offline"), "the cached patient/appointment responses must be gone");
  assert.ok(live.has(precache), "the offline app shell must be kept");
  assert.ok(live.has(unrelated), "caches the app does not own must be left alone");
});

test("no Cache Storage (SSR, node, non-secure context): safe no-op that still resolves", async () => {
  delete globalWithCaches.caches;
  await assert.doesNotReject(purgePhiRuntimeCaches());

  setCaches(undefined);
  await assert.doesNotReject(purgePhiRuntimeCaches());

  setCaches({});
  await assert.doesNotReject(purgePhiRuntimeCaches());
});

test("throwing or rejecting Cache Storage never breaks sign-out and every PHI cache is still attempted", async () => {
  const attempts: string[] = [];
  setCaches({
    delete(name: string) {
      attempts.push(name);
      if (attempts.length === 1) throw new Error("cache storage blocked");
      return Promise.reject(new Error(`delete denied: ${name}`));
    },
  });
  await assert.doesNotReject(purgePhiRuntimeCaches());
  assert.deepEqual(attempts, EXPECTED_NAMES);

  attempts.length = 0;
  setCaches({
    delete(name: string) {
      attempts.push(name);
      return Promise.reject(new Error(`delete denied: ${name}`));
    },
  });
  await assert.doesNotReject(purgePhiRuntimeCaches());
  assert.deepEqual(attempts, EXPECTED_NAMES);
});
