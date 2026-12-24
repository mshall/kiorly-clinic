import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { Gender, PatientAcquisitionChannel, PrismaClient, UserRole } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import type { JwtUser } from "../auth/jwt-user";
import { PatientCreateIdempotencyService } from "./patient-create-idempotency.service";
import { PatientsService } from "./patients.service";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";

/**
 * W238: POST /patients with an Idempotency-Key goes through `PatientCreateIdempotencyService.run` (find key, create patient, insert key row). Two parallel requests with
 * ONE key must create ONE patient and both callers must get it (CREATED + replayed), also when the twin's body passes the phone guard (confirmed shared phone / other
 * phone) and also when it hits the phone guard (it then used to rely on a 120 ms sleep to find the first request's key row). The deterministic tests hold the first
 * request after the patient commit and before the key row write, the exact interleaving of the defect.
 */
const prisma: PrismaClient = createPrismaClient();
const p = prisma as unknown as PrismaService;
const suffix = `pidem-${Date.now()}`;
const nonce = () => Math.random().toString(36).slice(2, 10);
const audit = new AuditService(p);
const navTabs = { assertMutateTab: async () => undefined, assertDeleteTab: async () => undefined, assertViewTab: async () => undefined } as never;
const patientsSvc = new PatientsService(p, {} as never, navTabs, {} as never, audit);

/** A prisma view whose key-row insert waits for `gate` (only when armed): holds the first request between "patient committed" and "key written". */
function gatedPrisma(): { prisma: PrismaService; arm: () => { reached: Promise<void>; release: () => void } } {
  let armed: { reached: () => void; gate: Promise<void> } | null = null;
  const table = new Proxy(p.patientCreateIdempotency, {
    get(t, k) {
      if (k !== "create") return Reflect.get(t, k).bind?.(t) ?? Reflect.get(t, k);
      return async (...a: unknown[]) => {
        const a0 = armed;
        if (a0) { armed = null; a0.reached(); await a0.gate; }
        return (t.create as (...x: unknown[]) => unknown)(...a);
      };
    },
  });
  const view = new Proxy(p, { get: (t, k) => (k === "patientCreateIdempotency" ? table : typeof Reflect.get(t, k) === "function" ? (Reflect.get(t, k) as (...x: unknown[]) => unknown).bind(t) : Reflect.get(t, k)) }) as PrismaService;
  return {
    prisma: view,
    arm: () => {
      let reached!: () => void, release!: () => void;
      const reachedP = new Promise<void>((r) => (reached = r));
      const gate = new Promise<void>((r) => (release = r));
      armed = { reached, gate };
      return { reached: reachedP, release };
    },
  };
}

type World = { tenantId: string; clinicId: string; user: JwtUser };
let W: World;
const tenantIds: string[] = [];
let phoneSeq = 0;
const phone = () => `+2010${String(8_000_000 + ++phoneSeq * 17 + Math.floor(Math.random() * 9)).padStart(8, "0")}`;
async function world(): Promise<World> {
  const market = await prisma.market.findFirstOrThrow({ where: { code: "EG" } });
  const tenant = await prisma.tenant.create({ data: { name: `RACE ${suffix}`, deploymentCell: "frankfurt", marketId: market.id } });
  const clinic = await prisma.clinic.create({
    data: { tenantId: tenant.id, nameEn: "Branch R", nameAr: "فرع ر", country: "EG", city: "Cairo", addressEn: "St", addressAr: "شارع", locationUrl: "https://maps.example/r", phone: "+201000000097", email: `b-${suffix}@example.com`, licenseNumber: "RACE", defaultCurrency: "EGP" },
  });
  const u = await prisma.user.create({ data: { tenantId: tenant.id, email: `u-${suffix}@example.com`, passwordHash: "x", displayName: "U race", role: UserRole.GROUP_ADMIN } });
  return { tenantId: tenant.id, clinicId: clinic.id, user: { userId: u.id, tenantId: tenant.id, email: u.email, role: UserRole.GROUP_ADMIN, additionalRoles: [], isTenantOwner: true } };
}
const dto = (o: Partial<Record<string, unknown>> = {}) => ({
  acquisitionChannel: PatientAcquisitionChannel.OTHER, acquisitionOtherDetail: "walk in", firstNameEn: "Nour", lastNameEn: "Fathy", firstNameAr: "نور", lastNameAr: "فتحي",
  gender: Gender.F, phone: phone(), homeBranchId: W.clinicId, ...o,
}) as never;
/** Exactly what `PatientsController.create` does for a request with an Idempotency-Key. */
const post = (idem: PatientCreateIdempotencyService, key: string, body: never) =>
  idem.run(W.tenantId, W.user, key, () => patientsSvc.create(W.tenantId, body, W.user), (id) => patientsSvc.getById(W.tenantId, id, W.user));
const count = (firstNameEn: string) => prisma.patient.count({ where: { tenantId: W.tenantId, firstNameEn } });

before(async () => { await prisma.$connect(); W = await world(); tenantIds.push(W.tenantId); });
after(async () => { for (const id of tenantIds) await prisma.tenant.delete({ where: { id } }).catch(() => undefined); await prisma.$disconnect(); });

describe("POST /patients idempotency: parallel requests with one key (W238)", () => {
  it("DETERMINISTIC: twin passes the guards (other phone) while the first is between patient commit and key write: replayed, ONE patient", async () => {
    const gated = gatedPrisma();
    const idem = new PatientCreateIdempotencyService(gated.prisma);
    const key = `idem-${nonce()}${nonce()}`;
    const h = gated.arm();
    const first = post(idem, key, dto({ firstNameEn: "PDetA" }));
    await h.reached;
    assert.equal(await count("PDetA"), 1, "first patient is committed, key row not yet written");
    const twin = post(idem, key, dto({ firstNameEn: "PDetA" })); // different phone: no guard stops it
    const settled = await Promise.race([twin.then(() => "twin-done", () => "twin-failed"), new Promise((r) => setTimeout(() => r("twin-waiting"), 400))]);
    h.release();
    const [x, y] = await Promise.all([first, twin]);
    assert.equal(x.replayed, false);
    assert.equal(y.replayed, true, `twin state was ${settled}; it must replay the first request's patient`);
    assert.equal(y.patient.id, x.patient.id);
    assert.equal(await count("PDetA"), 1, "exactly one patient");
  });

  it("DETERMINISTIC: twin with the SAME body (phone guard rejects it) while the first has no key row yet: replayed, no error, no sleep needed", async () => {
    const gated = gatedPrisma();
    const idem = new PatientCreateIdempotencyService(gated.prisma);
    const key = `idem-${nonce()}${nonce()}`;
    const body = dto({ firstNameEn: "PDetB" });
    const h = gated.arm();
    const first = post(idem, key, body);
    await h.reached;
    const twin = post(idem, key, body);
    const settled = await Promise.race([twin.then(() => "twin-done", () => "twin-failed"), new Promise((r) => setTimeout(() => r("twin-waiting"), 400))]);
    h.release();
    const [x, y] = await Promise.all([first, twin.catch((e: Error) => e)]);
    assert.ok(!(y instanceof Error), `twin state was ${settled}: ${(y as Error).message}`);
    assert.equal(y.replayed, true);
    assert.equal(y.patient.id, x.patient.id);
    assert.equal(await count("PDetB"), 1);
  });

  it("DETERMINISTIC: a different key is never blocked by a held key", async () => {
    const gated = gatedPrisma();
    const idem = new PatientCreateIdempotencyService(gated.prisma);
    const h = gated.arm();
    const held = post(idem, `idem-${nonce()}${nonce()}`, dto({ firstNameEn: "PDetC" }));
    await h.reached;
    const other = await Promise.race([post(idem, `idem-${nonce()}${nonce()}`, dto({ firstNameEn: "PDetD" })), new Promise<string>((r) => setTimeout(() => r("blocked"), 3000))]);
    assert.notEqual(other, "blocked", "other key must complete while the first key is held");
    assert.equal((other as { replayed: boolean }).replayed, false);
    h.release();
    await held;
  });

  it("RACE LOOP: 25 rounds of two parallel posts with one key (same body): always one patient, both callers get it", async () => {
    const idem = new PatientCreateIdempotencyService(p);
    for (let i = 0; i < 25; i += 1) {
      const key = `idem-${nonce()}${nonce()}`;
      const first = `PLoop${nonce()}`;
      const body = dto({ firstNameEn: first });
      const [x, y] = await Promise.all([post(idem, key, body), post(idem, key, body)]);
      assert.deepEqual([x.replayed, y.replayed].sort(), [false, true], `round ${i}`);
      assert.equal(x.patient.id, y.patient.id, `round ${i}`);
      assert.equal(await count(first), 1, `round ${i}`);
    }
  });

  it("same key from a different staff member is a different key (no cross-user replay); sequential replay still works", async () => {
    const idem = new PatientCreateIdempotencyService(p);
    const key = `idem-${nonce()}${nonce()}`;
    const a = await post(idem, key, dto({ firstNameEn: "PSeq" }));
    const b = await post(idem, key, dto({ firstNameEn: "PSeq" }));
    assert.equal(a.replayed, false); assert.equal(b.replayed, true); assert.equal(b.patient.id, a.patient.id);
    const u2 = await prisma.user.create({ data: { tenantId: W.tenantId, email: `u2-${nonce()}@example.com`, passwordHash: "x", displayName: "U2", role: UserRole.GROUP_ADMIN } });
    const other = await idem.run(W.tenantId, { ...W.user, userId: u2.id }, key, () => patientsSvc.create(W.tenantId, dto({ firstNameEn: "PSeq2" }), W.user), (id) => patientsSvc.getById(W.tenantId, id, W.user));
    assert.equal(other.replayed, false);
    assert.notEqual(other.patient.id, a.patient.id);
  });

  it("run inside an already held key lock (offline-draft sync) does not lock again: no deadlock, one patient, a failure inside still releases the key", async () => {
    const idem = new PatientCreateIdempotencyService(p);
    const key = `idem-${nonce()}${nonce()}`;
    const r = await Promise.race([idem.withKeyLock(W.tenantId, W.user, key, () => post(idem, key, dto({ firstNameEn: "PNest" }))), new Promise<string>((x) => setTimeout(() => x("deadlock"), 5000))]);
    assert.notEqual(r, "deadlock");
    assert.equal(await count("PNest"), 1);
    const bad = `idem-${nonce()}${nonce()}`;
    await assert.rejects(post(idem, bad, dto({ firstNameEn: "PFail", phone: "1" })));
    const again = await post(idem, bad, dto({ firstNameEn: "PFail" }));
    assert.equal(again.replayed, false);
  });
});
