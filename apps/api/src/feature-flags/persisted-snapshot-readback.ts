/**
 * Q-795 (S11 P1): read-only readback of the persisted `kiorly-clinic` snapshot row (`KiorlyFlagSnapshot`, FF03 fail-static cache).
 * Reports what the row actually holds for one key; never derives a value from the local flag definition and never writes.
 * Only an explicit `true` counts for launchLocked and gateSatisfied. For `clinic.direct_site_api_v1` a healthy row reads
 * launchLocked true, gateSatisfied false until the founder's gate record (F-a).
 */
export const PERSISTED_SNAPSHOT_PRODUCT = "kiorly-clinic";

export interface PersistedSnapshotRow {
  version: number;
  fetchedAt: Date;
  payload: unknown;
}

/** The only Prisma surface used: a single read. A narrower type than PrismaClient keeps the path provably read only. */
export interface PersistedSnapshotReader {
  kiorlyFlagSnapshot: { findUnique(args: { where: { product: string } }): Promise<PersistedSnapshotRow | null> };
}

export interface PersistedSnapshotKeyReadback {
  present: boolean;
  version: number | null;
  fetchedAt: string | null;
  key: { present: boolean; launchLocked: boolean | null; gateSatisfied: boolean | null; globalOff: boolean | null };
}

type RowFlag = { key?: unknown; launchLocked?: unknown; gateSatisfied?: unknown; values?: { global?: unknown } | null };

export async function readPersistedSnapshotKey(db: PersistedSnapshotReader, key: string): Promise<PersistedSnapshotKeyReadback> {
  const row = await db.kiorlyFlagSnapshot.findUnique({ where: { product: PERSISTED_SNAPSHOT_PRODUCT } });
  const payload = row?.payload as { flags?: unknown } | null | undefined;
  const flags = payload && typeof payload === "object" ? payload.flags : undefined;
  const flag = Array.isArray(flags) ? (flags as RowFlag[]).find((f) => f?.key === key) : undefined;
  return {
    present: Boolean(row),
    version: row ? row.version : null,
    fetchedAt: row ? row.fetchedAt.toISOString() : null,
    key: flag
      ? { present: true, launchLocked: flag.launchLocked === true, gateSatisfied: flag.gateSatisfied === true, globalOff: flag.values?.global === "OFF" }
      : { present: false, launchLocked: null, gateSatisfied: null, globalOff: null },
  };
}
