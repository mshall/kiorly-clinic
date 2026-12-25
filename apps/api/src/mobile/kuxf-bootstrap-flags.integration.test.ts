/**
 * W404: the staff bootstrap `flags` map carries the KUXF kill switches (`kuxf.deep_links`, `kuxf.barcode`, `kuxf.offline` plus `kuxf.wallet`, `kuxf.nfc`; class Module, default ON)
 * so the staff app can operate them. Real Postgres. Default ON for every organisation; false after an admin override at global (control-plane snapshot) or
 * organisation scope; an override of one key changes nothing else in the map; the four field flags keep their pre-existing values.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { PlanKey } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import { EntitlementsService } from "../entitlements/entitlements.service";
import { buildKit, buildWorld, cleanup, snapshotFor, type World } from "../home-visits/hv-test-kit";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { MobileAlertsService } from "./mobile-alerts.service";
import { MobileEntitlementService } from "./mobile-entitlement.service";
import { MobilePushService } from "./mobile-push.service";
import { MobileUpgradeService } from "./mobile-upgrade.service";
import { MobileService } from "./mobile.service";

const KUXF = ["kuxf.deep_links", "kuxf.barcode", "kuxf.offline", "kuxf.wallet", "kuxf.nfc"] as const;
const FIELD = ["clinic.field_offline", "nurse.family_updates", "clinic.physio_hep_app", "nurse.visit_verification"] as const;
const prisma = createPrismaClient();
const p = prisma as unknown as PrismaService;
const suffix = `${Date.now()}`.slice(-9);

describe("staff bootstrap carries the kuxf.* kill switches (default ON, false after an admin override)", () => {
  let w: World;
  let kit: Awaited<ReturnType<typeof buildKit>>;
  let mobile: MobileService;

  const make = (k: typeof kit) => {
    const audit = new AuditService(p);
    const ent = new MobileEntitlementService(p, new EntitlementsService(p), k.snaps ?? (undefined as never));
    const push = new MobilePushService(p);
    return new MobileService(p, audit, ent, push, new MobileAlertsService(p, audit), {} as never, {} as never, {} as never, new MobileUpgradeService(p, audit, ent, push), k.flags);
  };

  before(async () => {
    await prisma.$connect();
    w = await buildWorld(prisma, `${suffix}kx`, { plan: PlanKey.ENTERPRISE });
    kit = await buildKit(prisma);
    mobile = make(kit);
  });
  after(async () => {
    await cleanup(prisma, w.tenantId);
    await prisma.$disconnect();
  });

  it("every kuxf key is present and true by default; the four field flags are unchanged (OFF for a general clinic)", async () => {
    const b = await mobile.bootstrap(w.clinician.jwt);
    for (const k of KUXF) assert.equal(b.flags[k], true, k);
    for (const k of FIELD) assert.equal(b.flags[k], false, k);
    assert.deepEqual(Object.keys(b.flags).sort(), [...FIELD, ...KUXF].sort());
  });

  it("an organisation override of one key turns only that key false; clearing it restores true", async () => {
    const before = await mobile.bootstrap(w.clinician.jwt);
    await kit.flags.setTenantFlag(w.tenantId, "kuxf.barcode", false);
    const off = await mobile.bootstrap(w.clinician.jwt);
    assert.equal(off.flags["kuxf.barcode"], false);
    assert.deepEqual({ ...off.flags, "kuxf.barcode": true }, before.flags, "nothing else changed");
    await kit.flags.setTenantFlag(w.tenantId, "kuxf.barcode", true);
    assert.deepEqual((await mobile.bootstrap(w.clinician.jwt)).flags, before.flags);
  });

  it("a global OFF from the control-plane snapshot turns each key false for the organisation, and only that key", async () => {
    const base = (await mobile.bootstrap(w.clinician.jwt)).flags;
    for (const k of KUXF) {
      const k2 = await buildKit(prisma, snapshotFor({ off: [k] }));
      const m2 = make(k2);
      const f = (await m2.bootstrap(w.clinician.jwt)).flags;
      assert.equal(f[k], false, `${k} off`);
      assert.deepEqual({ ...f, [k]: true }, base, `${k}: nothing else changed`);
    }
  });

  it("a snapshot that does not list the keys at all (control plane on an older catalogue) leaves them ON", async () => {
    const snap = snapshotFor();
    const k2 = await buildKit(prisma, { ...snap, flags: snap.flags.filter((f) => !f.key.startsWith("kuxf.")) });
    const f = (await make(k2).bootstrap(w.clinician.jwt)).flags;
    for (const k of KUXF) assert.equal(f[k], true, k);
  });
});
