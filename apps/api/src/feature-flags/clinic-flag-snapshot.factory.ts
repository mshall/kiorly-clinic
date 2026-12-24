/**
 * W242 (AH-C4): the Clinic's glue around the shared `@kiorly/flag-snapshot` consumer (backend-components slim pack 0.3.1).
 *
 * What stays here (product policy, not shared behaviour): the DB table mapping of `KiorlyFlagSnapshot`, the live env reading (the old service read every
 * variable at call time, and the `ff*` tests set them after construction), the dev secret (never in production) and the sticky-OFF mode switch
 * `KIORLY_FLAGS_HOLD_EXPIRED_OFF` (default `outage`). Everything else (signed poll, ETag, verification of persisted copies, anti-rollback, last-known-good
 * state machine, breaker, bounded staleness) is the shared module.
 */
import {
  createDbFlagSnapshotStore,
  parseExpiredOffHold,
  parseGateSatisfiedMaxStaleMs,
  parseHardValidityMs,
  parseMaxStaleMs,
  parsePollMs,
  parseStaleMs,
  parseTimeoutMs,
  type FlagSnapshotConsumerConfig,
  type FlagSnapshotStore,
} from "@kiorly/flag-snapshot";
import type { Prisma } from "@prisma/client";
import type { PrismaService } from "../prisma/prisma.service";
import { localOffKeys } from "./flag-local-off";
import { SNAPSHOT_PATH, SNAPSHOT_PRODUCT } from "./kiorly-flag-snapshot";

/** Dev-only fallback of the signing secret; production never uses it (no secret there means a persisted copy is ignored and the poll fails closed). */
export const DEV_FLAGS_SECRET = "ff_dev_secret_change_me";

const clean = (v: string | undefined): string | undefined => v?.trim() || undefined;

/**
 * Live configuration: every property reads its environment variable when it is used, exactly as the old Clinic service did. Nothing here is pinned
 * to defaults the Clinic never had: `expiredOffHold` keeps the Clinic's own three-way switch (`1` always, `0` never, else `outage`).
 */
export function clinicFlagSnapshotConfig(env: NodeJS.ProcessEnv = process.env): FlagSnapshotConsumerConfig {
  const maxStale = () => parseMaxStaleMs(env.KIORLY_FLAGS_MAX_STALE_MS);
  return {
    product: SNAPSHOT_PRODUCT,
    get controlPlaneUrl() {
      return (clean(env.KIORLY_CONTROL_PLANE_URL) ?? clean(env.KIORLY_FLAGS_URL) ?? "").replace(/\/+$/, "") || null;
    },
    snapshotPath: SNAPSHOT_PATH,
    get productKey() {
      return clean(env.KIORLY_FLAGS_PRODUCT_KEY) ?? `ff_${SNAPSHOT_PRODUCT}_dev`;
    },
    get secret() {
      return clean(env.KIORLY_FLAGS_SECRET) ?? (env.NODE_ENV === "production" ? null : DEV_FLAGS_SECRET);
    },
    get pollMs() {
      return parsePollMs(env.KIORLY_FLAGS_POLL_MS);
    },
    get staleMs() {
      return parseStaleMs(env.KIORLY_FLAGS_STALE_ALERT_MS);
    },
    get maxStaleMs() {
      return maxStale();
    },
    get gateSatisfiedMaxStaleMs() {
      return parseGateSatisfiedMaxStaleMs(env.KIORLY_FLAGS_GATE_SATISFIED_MAX_STALE_MS, maxStale());
    },
    get hardValidityMs() {
      return parseHardValidityMs(env.KIORLY_FLAGS_HARD_VALIDITY_MS);
    },
    get timeoutMs() {
      return parseTimeoutMs(env.KIORLY_FLAGS_TIMEOUT_MS);
    },
    get acceptVersionReset() {
      return clean(env.KIORLY_FLAGS_ACCEPT_VERSION_RESET) === SNAPSHOT_PRODUCT;
    },
    get expiredOffHold() {
      return parseExpiredOffHold(env.KIORLY_FLAGS_HOLD_EXPIRED_OFF, "outage");
    },
    breakerThreshold: 3,
    breakerProbeMs: 5 * 60 * 1000,
    backoff: "breaker",
    // The Clinic validated only key and values (the control plane may omit the optional bits on a flag entry).
    strictShape: false,
    get localOff() {
      return localOffKeys(env);
    },
  };
}

/** The `KiorlyFlagSnapshot` row as the shared DB store port: same columns the old service wrote (`touch` moves the age anchor on a 304). */
export function createClinicFlagSnapshotStore(prisma: PrismaService): FlagSnapshotStore {
  const where = { product: SNAPSHOT_PRODUCT };
  return createDbFlagSnapshotStore({
    product: SNAPSHOT_PRODUCT,
    find: () => prisma.kiorlyFlagSnapshot.findUnique({ where }),
    upsert: (w) => {
      const payload = w.payload as { signature?: unknown; generatedAt?: unknown };
      const data = {
        version: w.version,
        etag: w.etag,
        payload: w.payload as Prisma.InputJsonValue,
        signature: typeof payload.signature === "string" ? payload.signature : null,
        generatedAt: new Date(String(payload.generatedAt)),
        fetchedAt: w.fetchedAt,
        lastAttemptAt: w.lastAttemptAt,
        lastError: w.lastError,
      };
      return prisma.kiorlyFlagSnapshot.upsert({ where, create: { product: SNAPSHOT_PRODUCT, ...data }, update: data });
    },
    touch: (patch) =>
      prisma.kiorlyFlagSnapshot.updateMany({
        where,
        data: { lastAttemptAt: patch.lastAttemptAt, lastError: patch.lastError, ...(patch.fetchedAt ? { fetchedAt: patch.fetchedAt } : {}) },
      }),
  });
}
