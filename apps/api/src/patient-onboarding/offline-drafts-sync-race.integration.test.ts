import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { Gender, PatientAcquisitionChannel, PrismaClient, UserRole } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import type { JwtUser } from "../auth/jwt-user";
import { IdentityMatchService } from "../patient-identity/identity-match.service";
import { PatientCreateIdempotencyService } from "../patients/patient-create-idempotency.service";
import { PatientsService } from "../patients/patients.service";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { OfflineDraftsService } from "./offline-drafts.service";

/**
 * W227: two parallel offline-draft syncs with ONE idempotency key must create ONE patient and BOTH callers must get that patient (CREATED + REPLAYED).
 * The old defect: the key row was written after the patient commit, so the twin's possible-match search could find the first request's NEW patient while its key row
 * was still invisible, and the twin answered NEEDS_REVIEW. The first test freezes exactly that interleaving (the first request is held between "patient committed"
 * and "key row written"); the second is a race loop on real concurrency; the third proves genuinely different requests still go to review.
 */
const LETTERS_EN = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const LETTERS_AR = "ابتثجحخدذرزسشصضطظعغفقكلمنهو";
const prisma: PrismaClient = createPrismaClient();
const p = prisma as unknown as PrismaService;
const suffix = `race-${Date.now()}`;
const nonce = () => Math.random().toString(36).slice(2, 10);
const audit = new AuditService(p);
const match = new IdentityMatchService(p);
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
const draft = (o: Partial<Record<string, unknown>> = {}) => ({
  acquisitionChannel: PatientAcquisitionChannel.OTHER, acquisitionOtherDetail: "walk in", firstNameEn: "Nour", lastNameEn: "Fathy", firstNameAr: "نور", lastNameAr: "فتحي",
  gender: Gender.F, phone: phone(), homeBranchId: W.clinicId, ...o,
}) as never;
const mkOffline = (db: PrismaService) => new OfflineDraftsService(patientsSvc, new PatientCreateIdempotencyService(db), match, audit);
const sync = (svc: OfflineDraftsService, key: string, patient: never, extra: Record<string, unknown> = {}) =>
  svc.sync(W.tenantId, W.user, key, { clientDraftId: `draft-${nonce()}${nonce()}`, patient, ...extra } as never);

before(async () => { await prisma.$connect(); W = await world(); tenantIds.push(W.tenantId); });
after(async () => { for (const id of tenantIds) await prisma.tenant.delete({ where: { id } }).catch(() => undefined); await prisma.$disconnect(); });

describe("offline draft sync: parallel requests with one idempotency key (W227)", () => {
  it("DETERMINISTIC: the twin starts after the first patient is committed but before its key row is written: both get the SAME patient, one patient exists", async () => {
    const gated = gatedPrisma();
    const svc = mkOffline(gated.prisma);
    const key = `idem-${nonce()}${nonce()}`;
    const d = draft({ firstNameEn: "Det", lastNameEn: "Twin", firstNameAr: "ديت", lastNameAr: "توين" });
    const h = gated.arm();
    const first = sync(svc, key, d);
    await h.reached; // patient committed, key row NOT yet written
    assert.equal(await prisma.patient.count({ where: { tenantId: W.tenantId, firstNameEn: "Det" } }), 1, "first request's patient is committed");
    const twin = sync(svc, key, d);
    const settled = await Promise.race([twin.then(() => "twin-done"), new Promise((r) => setTimeout(() => r("twin-waiting"), 400))]);
    h.release(); // the twin either already answered (defect) or is waiting for the key (fixed): release the first request now
    const [x, y] = await Promise.all([first, twin]);
    assert.equal(x.status, "CREATED");
    assert.equal(y.status, "REPLAYED", `twin outcome was ${y.status} (${settled}); it must replay the first request's result`);
    assert.equal((y as { patientId: string }).patientId, (x as { patientId: string }).patientId);
    assert.equal(await prisma.patient.count({ where: { tenantId: W.tenantId, firstNameEn: "Det" } }), 1);
  });

  it("RACE LOOP: 25 rounds of two truly parallel syncs: always one patient, and both callers get it", async () => {
    const svc = mkOffline(p);
    for (let i = 0; i < 25; i += 1) {
      const key = `idem-${nonce()}${nonce()}`;
      // distinct names every round, so a round never matches a previous round's patient (that would be a legitimate NEEDS_REVIEW)
      const first = `${LETTERS_EN[i % 26]}${LETTERS_EN[(i * 7 + 3) % 26]}lo${nonce()}`;
      const d = draft({ firstNameEn: first, lastNameEn: `Zq${nonce()}${LETTERS_EN[(i * 5) % 26]}`, firstNameAr: `${LETTERS_AR[i % 28]}${LETTERS_AR[(i * 3 + 1) % 28]}ا${LETTERS_AR[(i * 11 + 5) % 28]}`, lastNameAr: `${LETTERS_AR[(i * 13 + 2) % 28]}${LETTERS_AR[(i * 17 + 7) % 28]}ي${LETTERS_AR[(i + 9) % 28]}` });
      const [x, y] = await Promise.all([sync(svc, key, d), sync(svc, key, d)]);
      assert.deepEqual([x.status, y.status].sort(), ["CREATED", "REPLAYED"], `round ${i}`);
      assert.equal((x as { patientId: string }).patientId, (y as { patientId: string }).patientId, `round ${i}`);
      assert.equal(await prisma.patient.count({ where: { tenantId: W.tenantId, firstNameEn: first } }), 1, `round ${i}`);
    }
  });

  it("different keys for the same person still go to NEEDS_REVIEW (a real possible match is never silently merged), and different keys never wait for each other", async () => {
    const svc = mkOffline(p);
    const d = draft({ firstNameEn: "Dup", lastNameEn: "Person", firstNameAr: "دوب", lastNameAr: "بيرسون", phone: "01077779991", dob: "1990-01-01" });
    const a = await sync(svc, `idem-${nonce()}${nonce()}`, d);
    assert.equal(a.status, "CREATED");
    const b = await sync(svc, `idem-${nonce()}${nonce()}`, d);
    assert.equal(b.status, "NEEDS_REVIEW");
    const many = await Promise.all(Array.from({ length: 6 }, (_, i) => sync(svc, `idem-${nonce()}${nonce()}`, draft({ firstNameEn: `${LETTERS_EN[i * 4]}olo${nonce()}`, lastNameEn: `${LETTERS_EN[i * 4 + 1]}ist${nonce()}`, firstNameAr: `${LETTERS_AR[i * 4]}${LETTERS_AR[i * 4 + 1]}ن`, lastNameAr: `${LETTERS_AR[i * 4 + 2]}${LETTERS_AR[i * 4 + 3]}ر` }))));
    assert.ok(many.every((r) => r.status === "CREATED"));
  });
});
