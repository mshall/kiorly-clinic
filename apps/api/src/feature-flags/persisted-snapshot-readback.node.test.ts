/**
 * Q-795 (S11 P1): read path for the persisted `kiorly-clinic` snapshot row. Read only: no write path, no flag value change.
 * Offline, synthetic, no network, no database (a stand-in reader returns the row).
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DIRECT_SITE_FLAG_KEY } from "../direct-site/direct-site.constants";
import { getFlagDefinition } from "./feature-flag-keys";
import { readPersistedSnapshotKey, type PersistedSnapshotReader, type PersistedSnapshotRow } from "./persisted-snapshot-readback";

const NOW = new Date("2026-12-30T10:00:00.000Z");
const row = (flags: unknown, o: Partial<PersistedSnapshotRow> = {}): PersistedSnapshotRow => ({ version: 7, fetchedAt: NOW, payload: { flags }, ...o });
const reader = (r: PersistedSnapshotRow | null): PersistedSnapshotReader & { calls: unknown[] } => {
  const calls: unknown[] = [];
  return { calls, kiorlyFlagSnapshot: { findUnique: async (a: unknown) => (calls.push(a), r) } } as never;
};

describe("Q-795 readPersistedSnapshotKey", () => {
  it("reads launchLocked true and gateSatisfied false for the direct-site key from the kiorly-clinic row", async () => {
    const def = getFlagDefinition(DIRECT_SITE_FLAG_KEY)!;
    const r = reader(row([{ key: DIRECT_SITE_FLAG_KEY, launchLocked: def.launchLocked, gateSatisfied: false, values: { global: "OFF" } }]));
    const out = await readPersistedSnapshotKey(r, DIRECT_SITE_FLAG_KEY);
    assert.deepEqual(r.calls, [{ where: { product: "kiorly-clinic" } }]);
    assert.deepEqual(out, { present: true, version: 7, fetchedAt: NOW.toISOString(), key: { present: true, launchLocked: true, gateSatisfied: false, globalOff: true } });
  });
  it("no row: present false, key fields null", async () => {
    assert.deepEqual(await readPersistedSnapshotKey(reader(null), DIRECT_SITE_FLAG_KEY), { present: false, version: null, fetchedAt: null, key: { present: false, launchLocked: null, gateSatisfied: null, globalOff: null } });
  });
  it("row without the key (or malformed payload): key absent, never invented from the local definition", async () => {
    for (const p of [row([]), row([{ key: "other" }]), row("x" as never), { version: 1, fetchedAt: NOW, payload: null }]) {
      const out = await readPersistedSnapshotKey(reader(p as PersistedSnapshotRow), DIRECT_SITE_FLAG_KEY);
      assert.equal(out.present, true);
      assert.deepEqual(out.key, { present: false, launchLocked: null, gateSatisfied: null, globalOff: null });
    }
  });
  it("only an explicit true counts: a truthy string is not launchLocked or gateSatisfied", async () => {
    const out = await readPersistedSnapshotKey(reader(row([{ key: DIRECT_SITE_FLAG_KEY, launchLocked: "true", gateSatisfied: "true" }])), DIRECT_SITE_FLAG_KEY);
    assert.deepEqual(out.key, { present: true, launchLocked: false, gateSatisfied: false, globalOff: false });
  });
  it("reads only: the reader exposes findUnique and nothing else is called", async () => {
    const r = reader(row([]));
    await readPersistedSnapshotKey(r, DIRECT_SITE_FLAG_KEY);
    assert.deepEqual(Object.keys(r.kiorlyFlagSnapshot), ["findUnique"]);
  });
});
