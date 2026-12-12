/**
 * Wave 2 (world-class Nurse and Physio rows, contracts 1.56.0): org-scoped flags never reach general clinics.
 *  - every flag with an orgScope evaluates OFF (out of org scope) for a general clinic (CLINIC edition, pack not enabled), as for Dr Ahmed's live organisation,
 *    even on a plan that INCLUDES pack_physio (Enterprise): only an explicitly enabled pack (tenant override, unexpired) puts an organisation in scope;
 *  - Nurse-edition flags are ON for a NURSE organisation and OFF for a physiotherapy clinic; physio-pack flags the other way round; clinic.field_offline for both;
 *  - an org-level OFF still wins inside the scope; no organisation = OFF (fail closed);
 *  - the Clinic registry carries exactly the pinned contracts' orgScope, class, scopes and lock for these keys, and the Clinic's decision equals the contracts' evaluateFlag.
 * Pure, offline (stubbed Prisma, no database).
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { evaluateFlag, FLAG_CATALOGUE } from "@kiorly/contracts";
import { CLINIC_FLAG_DEFINITIONS } from "./feature-flag-keys";
import { FeatureFlagsService } from "./feature-flags.service";
import type { FlagSnapshot } from "./kiorex-flag-snapshot";
import { MarketplaceFlagSnapshotService } from "./kiorex-flag-snapshot.service";

delete process.env.KIOREX_CONTROL_PLANE_URL;
delete process.env.KIOREX_FLAGS_URL;

const SCOPED = CLINIC_FLAG_DEFINITIONS.filter((d) => d.orgScope);
type Org = { id: string; edition: "CLINIC" | "NURSE"; entitlements: Record<string, unknown>; overrides: { key: string; valueJson: unknown; expiresAt: Date | null }[] };
// a general clinic on a plan that INCLUDES pack_physio (Enterprise) but never enabled the pack: still a general clinic, sees no change
const GENERAL: Org = { id: "t_general", edition: "CLINIC", entitlements: { pack_physio: true, pack_dermatology: true, telehealth_video: true }, overrides: [] };
const NURSE: Org = { id: "t_nurse", edition: "NURSE", entitlements: {}, overrides: [] };
const PHYSIO: Org = { id: "t_physio", edition: "CLINIC", entitlements: { pack_physio: true }, overrides: [{ key: "pack_physio", valueJson: true, expiresAt: null }] };
const PHYSIO_FALSE: Org = { id: "t_physio_off", edition: "CLINIC", entitlements: { pack_physio: false }, overrides: [{ key: "pack_physio", valueJson: false, expiresAt: null }] };
const PHYSIO_EXPIRED: Org = { id: "t_physio_exp", edition: "CLINIC", entitlements: { pack_physio: true }, overrides: [{ key: "pack_physio", valueJson: true, expiresAt: new Date(Date.now() - 1000) }] };

function service(org: Org, snapshot?: FlagSnapshot) {
  const prisma = {
    tenant: { findUnique: async () => ({ id: org.id, edition: org.edition, whatsAppRemindersEnabled: true, market: { code: "EG", featureFlags: [], featureDefaults: {} }, tenantFeatureFlags: [] }) },
    featureFlag: { findMany: async () => [] },
    tenantEntitlementOverride: { findMany: async () => org.overrides },
  };
  const snaps = new MarketplaceFlagSnapshotService(prisma as never, {} as never);
  if (snapshot) snaps.setSnapshotForTests(snapshot);
  return new FeatureFlagsService(prisma as never, { resolve: async () => ({ entitlements: org.entitlements }) } as never, snaps);
}
const snapshotFor = (keys: string[], orgs: Record<string, "OFF"> = {}): FlagSnapshot =>
  ({ version: 1, issuedAt: new Date().toISOString(), flags: keys.map((key) => ({ key, values: { orgs }, launchLocked: key.endsWith("dictation"), gateSatisfied: true, dependsOn: [] })) }) as unknown as FlagSnapshot;

describe("wave 2: Nurse and Physio flags never reach general clinics (orgScope, contracts 1.56.0)", () => {
  it("registers every org-scoped Nurse and Physio flag of the pinned contracts, with the same scope, class, scopes and lock", () => {
    const pinned = (FLAG_CATALOGUE as unknown as { key: string; product: string; orgScope?: { editions?: string[]; packs?: string[] }; class: string; scopes: string[]; launchLocked: boolean; dependsOn: string[] }[]).filter(
      (f) => f.orgScope && (f.product === "kiorly-clinic" || f.product === "kiorly-nurse"),
    );
    assert.equal(pinned.length, 36); // contracts 1.62.0 (FC-WC): clinic.group_sessions left the org-scoped set
    assert.deepEqual(SCOPED.map((d) => d.key).sort(), pinned.map((f) => f.key).sort());
    for (const f of pinned) {
      const d = SCOPED.find((x) => x.key === f.key)!;
      assert.deepEqual({ editions: d.orgScope?.editions ?? [], packs: d.orgScope?.packs ?? [] }, { editions: f.orgScope?.editions ?? [], packs: f.orgScope?.packs ?? [] }, f.key);
      assert.equal(d.class, f.class, f.key);
      assert.deepEqual([...d.scopes], f.scopes, f.key);
      assert.equal(d.launchLocked, f.launchLocked, f.key);
      assert.deepEqual([...d.dependsOn], f.dependsOn, f.key);
    }
  });

  for (const [label, snapshot] of [["no snapshot", undefined], ["snapshot ON everywhere", snapshotFor(SCOPED.map((d) => d.key))]] as const) {
    it(`${label}: a general clinic evaluates every org-scoped flag OFF (out of org scope), whatever its plan`, async () => {
      const svc = service(GENERAL, snapshot);
      for (const d of SCOPED) {
        const r = await svc.evaluate(GENERAL.id, d.key);
        assert.equal(r.effective, false, d.key);
        assert.equal(r.outOfOrgScope, true, d.key);
        assert.equal(r.scope, "org", d.key);
      }
      const view = await svc.listForTenant(GENERAL.id);
      for (const d of SCOPED) assert.equal(view.find((v) => v.key === d.key)?.effective, false, `listed ${d.key}`);
    });

    it(`${label}: Nurse flags only for NURSE organisations, physio flags only for pack_physio, field mode for both`, async () => {
      const nurse = service(NURSE, snapshot);
      const physio = service(PHYSIO, snapshot);
      const physioOff = service(PHYSIO_FALSE, snapshot);
      const physioExpired = service(PHYSIO_EXPIRED, snapshot);
      for (const d of SCOPED) {
        const forNurse = (d.orgScope?.editions ?? []).includes("NURSE");
        const forPhysio = (d.orgScope?.packs ?? []).includes("pack_physio");
        const locked = d.launchLocked && !snapshot; // launch-locked without a snapshot stays OFF in scope too
        assert.equal((await nurse.evaluate(NURSE.id, d.key)).effective, forNurse && !locked, `nurse ${d.key}`);
        assert.equal((await physio.evaluate(PHYSIO.id, d.key)).effective, forPhysio && !locked, `physio ${d.key}`);
        assert.equal((await physioOff.evaluate(PHYSIO_FALSE.id, d.key)).effective, false, `pack_physio=false ${d.key}`);
        assert.equal((await physioExpired.evaluate(PHYSIO_EXPIRED.id, d.key)).effective, false, `expired pack ${d.key}`);
      }
      assert.equal((await nurse.evaluate(NURSE.id, "clinic.field_offline")).effective, true);
      assert.equal((await physio.evaluate(PHYSIO.id, "clinic.field_offline")).effective, true);
    });
  }

  it("an org OFF still wins inside the scope; no organisation is out of scope (fail closed)", async () => {
    const svc = service(NURSE, snapshotFor(["nurse.assessments"], { [NURSE.id]: "OFF" }));
    const r = await svc.evaluate(NURSE.id, "nurse.assessments");
    assert.equal(r.effective, false);
    assert.equal(r.outOfOrgScope, undefined);
    assert.equal((await service(NURSE).evaluate(null, "clinic.physio_outcomes")).effective, false);
  });

  it("the Clinic decision equals @kiorly/contracts evaluateFlag for every org-scoped key and organisation kind", async () => {
    for (const org of [GENERAL, NURSE, PHYSIO, PHYSIO_FALSE, PHYSIO_EXPIRED]) {
      const svc = service(org, snapshotFor(SCOPED.map((d) => d.key)));
      const packs = org.overrides.filter((o) => o.valueJson === true && !(o.expiresAt && o.expiresAt <= new Date())).map((o) => o.key); // the Clinic's definition of an active pack
      const snap = { flags: SCOPED.map((d) => ({ key: d.key, values: {}, launchLocked: d.launchLocked, gateSatisfied: true, dependsOn: [] })) };
      for (const d of SCOPED) {
        const oracle = evaluateFlag(snap as never, d.key, { orgId: org.id, market: "EG", edition: org.edition, packs });
        assert.equal((await svc.evaluate(org.id, d.key)).effective, oracle.enabled, `${org.id} ${d.key}`);
      }
    }
  });

  it("FC-WC (contracts 1.62.0): group classes, digital forms, insurance claims, feedback, credential alerts and data requests are ON for a general clinic, not out of scope", async () => {
    const svc = service(GENERAL);
    const payload = await svc.listForTenant(GENERAL.id);
    for (const k of ["clinic.group_sessions", "clinic.digital_forms", "clinic.insurance_claims", "clinic.feedback", "clinic.credential_alerts", "clinic.data_requests"]) {
      const d = CLINIC_FLAG_DEFINITIONS.find((x) => x.key === k)!;
      assert.equal(d.orgScope, undefined, k);
      assert.equal(d.launchLocked, false, k);
      assert.equal(payload.find((v) => v.key === k)?.effective, true, `payload ${k}`);
      assert.equal((await svc.evaluate(GENERAL.id, k)).effective, true, `evaluate ${k}`);
    }
    for (const k of ["clinic.session_plans", "nurse.dictation", "clinic.physio_dictation"]) assert.equal((await svc.evaluate(GENERAL.id, k)).effective, false, `still OFF ${k}`);
  });

  it("every nurse.* key (scoped or older edition-only), every clinic.physio_* and clinic.field_offline is OFF for a general clinic in the /feature-flags/effective payload and in evaluate()", async () => {
    const keys = CLINIC_FLAG_DEFINITIONS.map((d) => d.key).filter((k) => k.startsWith("nurse.") || k.startsWith("clinic.physio_") || k === "clinic.field_offline");
    assert.ok(keys.length >= 43, String(keys.length));
    for (const snapshot of [undefined, snapshotFor(CLINIC_FLAG_DEFINITIONS.map((d) => d.key))]) {
      const svc = service(GENERAL, snapshot);
      const payload = await svc.listForTenant(GENERAL.id); // what GET /feature-flags/effective serves to the web
      for (const k of keys) {
        assert.equal(payload.find((v) => v.key === k)?.effective, false, `payload ${k}`);
        assert.equal((await svc.evaluate(GENERAL.id, k)).effective, false, `evaluate ${k}`);
      }
    }
  });
});

