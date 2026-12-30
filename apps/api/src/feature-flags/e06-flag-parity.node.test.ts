/**
 * E06 flag gate parity, Clinic copy (Phase 0 estimate-engine test pass). Lab (shared engine) and Pharmacy (contracts) carry the same matrix against
 * the contract oracle; the oracle of the first matrix here is an independent reference model of KX-08 "How the effective
 * value is computed": any OFF at global, market (case-insensitive) or org wins and is ignored once expired; a launch-locked flag needs gate evidence;
 * every parent must be effective. The EFFECTIVE decision must match on every combination. Pure, offline, no database.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { evaluateFlag } from "@kiorly/contracts";
import { flagGate } from "@kiorly/engines";
import { FeatureFlagsService } from "./feature-flags.service";
import type { FlagSnapshot, SnapshotFlag } from "./kiorly-flag-snapshot";
import { MarketplaceFlagSnapshotService } from "./kiorly-flag-snapshot.service";

delete process.env.KIORLY_CONTROL_PLANE_URL;
delete process.env.KIORLY_FLAGS_URL;

const PARENT = "clinic.kiorly_listing";
const CHILD = "clinic.commission_settlement"; // depends on PARENT; the matrix makes it launch-locked through the snapshot row
const FUTURE = new Date(Date.now() + 86_400_000).toISOString();
const PAST = new Date(Date.now() - 86_400_000).toISOString();
type Values = { global?: "OFF"; markets?: Record<string, "OFF">; orgs?: Record<string, "OFF"> };
const variants: Array<[string, Values | undefined]> = [
  ["none", undefined],
  ["global OFF", { global: "OFF" }],
  ["market EG OFF", { markets: { EG: "OFF" } }],
  ["market eg OFF (lower)", { markets: { eg: "OFF" } }],
  ["org t1 OFF", { orgs: { t1: "OFF" } }],
  ["other market OFF", { markets: { SA: "OFF" } }],
  ["other org OFF", { orgs: { zz: "OFF" } }],
];

function service(market: string, snapshot: FlagSnapshot) {
  const prisma = {
    tenant: { findUnique: async () => ({ id: "t1", whatsAppRemindersEnabled: true, market: { code: market, featureFlags: [], featureDefaults: {} }, tenantFeatureFlags: [] }) },
    featureFlag: { findMany: async () => [] },
  };
  const snaps = new MarketplaceFlagSnapshotService(prisma as never, {} as never);
  snaps.setSnapshotForTests(snapshot);
  return new FeatureFlagsService(prisma as never, { resolve: async () => ({ entitlements: {} }) } as never, snaps);
}

const row = (key: string, over: Partial<SnapshotFlag>): SnapshotFlag => ({ key, class: "Module", scopes: ["global", "market", "org"], dependsOn: [], launchLocked: false, gateSatisfied: false, values: {}, ...over });

/** Independent reference model. */
function offByValues(v: Values | undefined, market: string, org: string, expiresAt?: string): boolean {
  if (!v) return false;
  if (expiresAt && Date.parse(expiresAt) <= Date.now()) return false;
  if (v.global === "OFF") return true;
  if (Object.entries(v.markets ?? {}).some(([m, x]) => m.toUpperCase() === market.toUpperCase() && x === "OFF")) return true;
  return v.orgs?.[org] === "OFF";
}

describe("E06 Clinic flag gate equals the reference model on every combination", () => {
  it("effective decision identical for the whole matrix", async () => {
    let n = 0;
    const diffs: string[] = [];
    for (const [pn, pv] of variants) for (const [cn, cv] of variants) for (const gate of [false, true]) for (const exp of [undefined, FUTURE, PAST]) for (const market of ["EG", "SA", "eg"]) {
      const snapshot: FlagSnapshot = {
        product: "kiorly-clinic", version: 1, generatedAt: new Date().toISOString(), signature: "x",
        flags: [row(PARENT, { values: pv ?? {}, ...(exp ? { expiresAt: exp } : {}) }), row(CHILD, { dependsOn: [PARENT], launchLocked: true, gateSatisfied: gate, values: cv ?? {}, ...(exp ? { expiresAt: exp } : {}) })],
      };
      const svc = service(market, snapshot);
      const parentOff = offByValues(pv, market, "t1", exp);
      const childOff = offByValues(cv, market, "t1", exp);
      const expected = { [PARENT]: !parentOff, [CHILD]: !childOff && gate && !parentOff } as Record<string, boolean>;
      // item 5 (G-P1-04): the SHARED engine gate (@kiorly/engines flagGate, the one Lab uses) is a second oracle over the same snapshot
      const defs = snapshot.flags.map((f) => ({ key: f.key, dependsOn: f.dependsOn ?? [], launchLocked: Boolean(f.launchLocked) }));
      for (const key of [PARENT, CHILD]) {
        const got = await svc.isEnabled("t1", key);
        const shared = flagGate.evaluate(snapshot as never, defs, key, { orgId: "t1", market }).enabled;
        n++;
        if (got !== expected[key] || shared !== expected[key]) diffs.push(`${key} :: parent ${pn} | child ${cn} | gate ${gate} | exp ${exp ? (exp === PAST ? "past" : "future") : "-"} | market ${market} :: clinic=${got} shared=${shared} model=${expected[key]}`);
      }
    }
    assert.ok(n > 1500, `matrix too small: ${n}`);
    assert.deepEqual(diffs.slice(0, 5), [], `${diffs.length} divergences of ${n}`);
  });
});

/**
 * Q-440 G3: for `clinic.direct_site_api_v1` the oracle is `@kiorly/contracts` `evaluateFlag` with its catalogue code defaults. With no snapshot, or a
 * snapshot that does not carry the key, the contracts catalogue must mark the key launch-locked or the two answers diverge (Clinic OFF, contracts ON).
 */
describe("E06 clinic.direct_site_api_v1: Clinic resolver equals contracts evaluateFlag", () => {
  const KEY = "clinic.direct_site_api_v1";
  const states: Array<[string, boolean | null]> = [["no snapshot", null], ["key absent", null], ["gate unrecorded", false], ["gate recorded", true]];

  it("effective decision identical, and OFF everywhere until the gate is recorded", async () => {
    const before = process.env.ENV_TAG;
    let n = 0;
    const diffs: string[] = [];
    const openWithoutGate: string[] = [];
    try {
      for (const env of ["test", "production"]) {
        process.env.ENV_TAG = env;
        for (const [sn, gate] of states) for (const [vn, v] of variants) for (const exp of [undefined, FUTURE, PAST]) for (const market of ["EG", "SA", "eg"]) {
          const flags = sn === "no snapshot" ? null : sn === "key absent" ? [row(PARENT, {})] : [row(KEY, { class: "Launch-locked", launchLocked: true, gateSatisfied: gate === true, values: v ?? {}, ...(exp ? { expiresAt: exp } : {}) })];
          const snapshot: FlagSnapshot | null = flags ? { product: "kiorly-clinic", version: 1, generatedAt: new Date().toISOString(), signature: "x", flags } : null;
          const got = await service(market, snapshot as FlagSnapshot).isEnabled("t1", KEY);
          const oracle = evaluateFlag(snapshot as never, KEY, { market, orgId: "t1" }).enabled;
          n++;
          const label = `env ${env} | ${sn} | ${vn} | exp ${exp ? (exp === PAST ? "past" : "future") : "-"} | market ${market}`;
          if (got !== oracle) diffs.push(`${label} :: clinic=${got} contracts=${oracle}`);
          if (gate !== true && (got || oracle)) openWithoutGate.push(label);
        }
      }
    } finally {
      if (before === undefined) delete process.env.ENV_TAG;
      else process.env.ENV_TAG = before;
    }
    assert.ok(n >= 500, `matrix too small: ${n}`);
    assert.deepEqual(openWithoutGate.slice(0, 5), [], `${openWithoutGate.length} combinations open without the recorded gate`);
    assert.deepEqual(diffs.slice(0, 5), [], `${diffs.length} divergences of ${n}`);
  });
});
