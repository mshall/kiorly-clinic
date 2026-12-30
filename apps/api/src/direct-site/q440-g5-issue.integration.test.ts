/**
 * G5 J2' (design rev 1, review record 92a30d21a, REG-S11-G5-TRANSPORT): action `issue` of fixture.direct-site-synth on a real database.
 * The runner computes bcrypt(secret, 12) itself and sends the HASH; the seed stores it verbatim and never sees the secret.
 * Proves: the stored hash authenticates through the REAL DirectSiteAuthGuard with the secret and with nothing else; `issued` ids are the real synthetic ids;
 * scope, allowlist and name are fixed by code (not by the caller); a foreign active DIRECT_SITE client refuses `issue` and nothing is written; an active
 * synthetic client refuses a DIFFERENT hash (no silent rotation of a live credential) and accepts the SAME hash (replay); retire revokes the credential
 * and is idempotent; no flag is ever switched ON; the hash never appears in a result, a log line or the CLI output.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { UnauthorizedException, type ExecutionContext } from "@nestjs/common";
import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import { signKiorlyRequest } from "@kiorly/contracts";
import { verifyIntegrationSecret } from "../integrations/integration-token";
import { PlatformIntegrationClientService } from "../marketplace/platform-integration-client.service";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { ensureKxE2eOrg, KX_E2E_DOCTOR_EMAIL, KX_E2E_TENANT_NAME } from "../../prisma/kx-e2e-org.seed";
import { DIRECT_SITE_FLAG_KEY, DIRECT_SITE_SCOPE } from "./direct-site.constants";
import { DirectSiteAuthGuard } from "./direct-site-auth.guard";

const prisma = createPrismaClient();
const p = prisma as unknown as PrismaService;
const TEST_ENV = { ENV_TAG: "test", SEED_ARTIFACT_VERSION: "g5j2-seed-image" };
const NAME = "[TEST] S11 synthetic site (removable)";
const load = () => import("../../prisma/direct-site-synth.seed");
const newSecret = () => randomBytes(32).toString("base64url");
const hashOf = (secret: string) => bcrypt.hash(secret, 12);

type Issued = { clientKey: string; clinicIdA: string; clinicIdB: string; clinicIdC: string; clinicianId: string; typeId: string };
const issuedOf = (r: unknown) => (r as { issued: Issued }).issued;
const synthClients = () => prisma.platformIntegrationClient.findMany({ where: { name: NAME } });
const activeDirect = () => prisma.platformIntegrationClient.count({ where: { scopes: { has: DIRECT_SITE_SCOPE }, deactivatedAt: null } });

/** The real guard, called with a signed request exactly like the API would. Returns the HTTP-ish outcome. */
async function probe(clientKey: string, secret: string, clinicId: string): Promise<"OK" | "401" | "403" | "OTHER"> {
  const guard = new DirectSiteAuthGuard(new PlatformIntegrationClientService(p));
  const path = `/api/v1/direct/v1/clinics/${clinicId}/slots`;
  const signed = signKiorlyRequest({ clientKey, clientSecret: secret, method: "GET", path });
  const fake = { headers: Object.fromEntries(Object.entries(signed.headers).map(([k, v]) => [k.toLowerCase(), v])), method: "GET", originalUrl: path, url: path, body: {}, rawBody: undefined, ip: "127.0.0.1", socket: { remoteAddress: "127.0.0.1" } };
  const ctx = { switchToHttp: () => ({ getRequest: () => fake }) } as unknown as ExecutionContext;
  try {
    return (await guard.canActivate(ctx)) ? "OK" : "OTHER";
  } catch (e) {
    if (e instanceof UnauthorizedException) return "401";
    return (e as { status?: number }).status === 403 ? "403" : "OTHER";
  }
}

async function capture<T>(f: () => Promise<T>): Promise<{ value: T; out: string }> {
  const lines: string[] = [];
  const keep = { log: console.log, error: console.error, warn: console.warn, info: console.info, so: process.stdout.write, se: process.stderr.write };
  const sink = (...a: unknown[]) => { lines.push(a.map((x) => (typeof x === "string" ? x : JSON.stringify(x))).join(" ")); };
  const tap = (stream: NodeJS.WriteStream, original: typeof process.stdout.write) =>
    ((c: unknown, ...rest: unknown[]) => {
      lines.push(typeof c === "string" ? c : Buffer.from(c as Uint8Array).toString("utf8"));
      return typeof c === "string" ? true : (original as (...a: unknown[]) => boolean).call(stream, c, ...rest);
    }) as typeof process.stdout.write;
  console.log = console.error = console.warn = console.info = sink;
  process.stdout.write = tap(process.stdout, keep.so);
  process.stderr.write = tap(process.stderr, keep.se);
  try {
    return { value: await f(), out: lines.join("\n") };
  } finally {
    Object.assign(console, { log: keep.log, error: keep.error, warn: keep.warn, info: keep.info });
    process.stdout.write = keep.so;
    process.stderr.write = keep.se;
  }
}

describe("G5 J2' fixture.direct-site-synth issue (real database, real DirectSiteAuthGuard)", () => {
  const setAside: string[] = [];
  let foreignId = "";

  before(async () => {
    await ensureKxE2eOrg(prisma, "synthetic-owner-pw-g5j2-0123456789", { businessOnly: true });
    const foreign = await prisma.platformIntegrationClient.findMany({ where: { scopes: { has: DIRECT_SITE_SCOPE }, deactivatedAt: null, NOT: { name: NAME } }, select: { id: true } });
    setAside.push(...foreign.map((c) => c.id));
    if (setAside.length) await prisma.platformIntegrationClient.updateMany({ where: { id: { in: setAside } }, data: { deactivatedAt: new Date() } });
    const m = await load();
    assert.equal((await m.runDirectSiteSynth(prisma, "retire", {}, { env: TEST_ENV })).ok, true, "start from zero active DIRECT_SITE clients");
  });

  after(async () => {
    const m = await load();
    await m.runDirectSiteSynth(prisma, "retire", {}, { env: TEST_ENV });
    if (foreignId) await prisma.platformIntegrationClient.deleteMany({ where: { id: foreignId } });
    if (setAside.length) await prisma.platformIntegrationClient.updateMany({ where: { id: { in: setAside } }, data: { deactivatedAt: null } });
    await prisma.$disconnect();
  });

  it("T1/T4/T30 issue stores the runner's hash verbatim: the secret authenticates through the real guard, a wrong secret does not, the ids are the real synthetic ids", async () => {
    const m = await load();
    const secret = newSecret();
    const hash = await hashOf(secret);
    assert.ok(await verifyIntegrationSecret(secret, hash), "a runner-computed hash verifies exactly like a server-computed one");
    const onBefore = await prisma.tenantFeatureFlag.count({ where: { enabled: true } });
    const r = await m.runDirectSiteSynth(prisma, "issue", { secretHash: hash }, { env: TEST_ENV });
    assert.equal(r.ok, true, JSON.stringify(r));
    const issued = issuedOf(r);
    const clients = await synthClients();
    assert.equal(clients.length, 1);
    const c = clients[0]!;
    assert.equal(c.secretHash, hash, "the hash is stored verbatim");
    assert.equal(c.clientKey, issued.clientKey);
    assert.equal(c.deactivatedAt, null);
    assert.deepEqual(c.scopes, [DIRECT_SITE_SCOPE]);
    assert.deepEqual(c.allowedTenantIds, []);
    assert.deepEqual(c.ipAllowlist, []);
    assert.deepEqual([...c.allowedClinicIds].sort(), [issued.clinicIdA, issued.clinicIdB].sort(), "allowlist = clinics A1 and B1, fixed by code");
    assert.ok(!c.allowedClinicIds.includes(issued.clinicIdC), "clinic C is never allowlisted");
    // the issued ids are the real fixture rows
    const tenantA = await prisma.tenant.findFirstOrThrow({ where: { name: KX_E2E_TENANT_NAME } });
    const a1 = await prisma.clinic.findFirstOrThrow({ where: { tenantId: tenantA.id, licenseNumber: "KXE2E-EG-CAI-01" } });
    const doctor = await prisma.user.findFirstOrThrow({ where: { tenantId: tenantA.id, email: KX_E2E_DOCTOR_EMAIL } });
    const type = await prisma.appointmentType.findFirstOrThrow({ where: { tenantId: tenantA.id, clinicId: a1.id, nameEn: "Consultation" } });
    assert.equal(issued.clinicIdA, a1.id);
    assert.equal(issued.clinicianId, doctor.id);
    assert.equal(issued.typeId, type.id);
    // authentication: the secret works, anything else does not
    assert.equal(await probe(issued.clientKey, secret, issued.clinicIdA), "OK");
    assert.equal(await probe(issued.clientKey, newSecret(), issued.clinicIdA), "401");
    assert.equal(await probe(issued.clientKey, hash, issued.clinicIdA), "401", "the hash itself is not a credential");
    assert.equal(await activeDirect(), 1);
    assert.equal(await prisma.tenantFeatureFlag.count({ where: { enabled: true } }), onBefore, "no flag switched ON");
    assert.equal(await prisma.tenantFeatureFlag.count({ where: { tenantId: tenantA.id, key: DIRECT_SITE_FLAG_KEY } }), 0, "tenant A: no flag row written");
  });

  it("T25 replay: the same hash while active is accepted and leaves one client and the same ids; the first secret still works", async () => {
    const m = await load();
    const [c] = await synthClients();
    const issuedBefore = { clientKey: c!.clientKey };
    const again = await m.runDirectSiteSynth(prisma, "issue", { secretHash: c!.secretHash }, { env: TEST_ENV });
    assert.equal(again.ok, true, JSON.stringify(again));
    assert.equal(issuedOf(again).clientKey, issuedBefore.clientKey);
    assert.equal((await synthClients()).length, 1);
    assert.equal(await activeDirect(), 1);
  });

  it("T2/T29 a DIFFERENT hash while the synthetic client is active is refused (SYNTHETIC_CLIENT_ACTIVE) and the live credential is untouched", async () => {
    const m = await load();
    const [before] = await synthClients();
    const other = await hashOf(newSecret());
    const r = await m.runDirectSiteSynth(prisma, "issue", { secretHash: other }, { env: TEST_ENV });
    assert.equal(r.ok, false);
    assert.equal(r.code, "SYNTHETIC_CLIENT_ACTIVE");
    assert.ok(!("issued" in r), "nothing issued");
    const [after2] = await synthClients();
    assert.equal(after2!.secretHash, before!.secretHash, "stored hash unchanged");
    assert.equal(after2!.deactivatedAt, null);
  });

  it("T3/T24 retire revokes: counts 0, the issued secret stops authenticating, the stored hash is not the issued one; retire twice is idempotent", async () => {
    const m = await load();
    const [live] = await synthClients();
    const first = await m.runDirectSiteSynth(prisma, "retire", {}, { env: TEST_ENV });
    assert.equal(first.ok, true, JSON.stringify(first));
    assert.equal(first.activeDirectSiteClients, 0);
    const [dead] = await synthClients();
    assert.notEqual(dead!.secretHash, live!.secretHash, "the issued hash is replaced by an unknown one");
    assert.ok(dead!.deactivatedAt);
    const second = await m.runDirectSiteSynth(prisma, "retire", {}, { env: TEST_ENV });
    assert.equal(second.ok, true);
    assert.equal(second.deactivated, 0);
    assert.equal(second.activeDirectSiteClients, 0);
  });

  it("T2 after retire a new hash is accepted, the previous secret no longer verifies (rotation by retire, never in place)", async () => {
    const m = await load();
    const s1 = newSecret();
    const s2 = newSecret();
    const r1 = await m.runDirectSiteSynth(prisma, "issue", { secretHash: await hashOf(s1) }, { env: TEST_ENV });
    assert.equal(r1.ok, true, JSON.stringify(r1));
    assert.equal((await m.runDirectSiteSynth(prisma, "retire", {}, { env: TEST_ENV })).ok, true);
    const r2 = await m.runDirectSiteSynth(prisma, "issue", { secretHash: await hashOf(s2) }, { env: TEST_ENV });
    assert.equal(r2.ok, true, JSON.stringify(r2));
    const key = issuedOf(r2);
    assert.equal(await probe(key.clientKey, s2, key.clinicIdA), "OK");
    assert.equal(await probe(key.clientKey, s1, key.clinicIdA), "401", "the first secret stopped verifying");
    assert.equal((await synthClients()).length, 1, "still one synthetic row");
    assert.equal((await m.runDirectSiteSynth(prisma, "retire", {}, { env: TEST_ENV })).activeDirectSiteClients, 0);
    assert.equal(await probe(key.clientKey, s2, key.clinicIdA), "401", "deactivated");
  });

  it("T15 a foreign active DIRECT_SITE client refuses issue; nothing is written and the foreign client is untouched", async () => {
    const m = await load();
    const foreign = await prisma.platformIntegrationClient.create({
      data: { name: `G5 foreign direct-site client ${Date.now()}`, clientKey: `ic_dsite_foreign${randomBytes(6).toString("hex")}`, secretHash: await hashOf(newSecret()), scopes: [DIRECT_SITE_SCOPE], allowedClinicIds: [], allowedTenantIds: [], ipAllowlist: [] },
    });
    foreignId = foreign.id;
    const synthBefore = await synthClients();
    const r = await m.runDirectSiteSynth(prisma, "issue", { secretHash: await hashOf(newSecret()) }, { env: TEST_ENV });
    assert.equal(r.ok, false);
    assert.equal(r.code, "FOREIGN_DIRECT_SITE_CLIENT_ACTIVE");
    assert.ok(!("issued" in r));
    assert.deepEqual((await synthClients()).map((c) => [c.id, c.secretHash, c.deactivatedAt]), synthBefore.map((c) => [c.id, c.secretHash, c.deactivatedAt]), "synthetic row unchanged");
    const after2 = await prisma.platformIntegrationClient.findUniqueOrThrow({ where: { id: foreign.id } });
    assert.equal(after2.deactivatedAt, null);
    assert.equal(after2.secretHash, foreign.secretHash);
    await prisma.platformIntegrationClient.delete({ where: { id: foreign.id } });
    foreignId = "";
  });

  it("T13 a tampered synthetic allowlist (non-[TEST] clinic) is repaired by issue, never extended: the stored allowlist is code-defined", async () => {
    const m = await load();
    const market = await prisma.market.findFirstOrThrow({ where: { code: "EG" } });
    const real = await prisma.tenant.create({ data: { name: `G5J2 real-looking organisation ${Date.now()}`, marketId: market.id, deploymentCell: market.hostCell } });
    const stray = await prisma.clinic.create({
      data: { tenantId: real.id, nameEn: "G5J2 stray", nameAr: "x", country: "EG", city: "Cairo", addressEn: "x", addressAr: "x", locationUrl: "https://maps.google.com/?q=30.0444,31.2357", phone: "201000000009", email: `g5j2-${Date.now()}@example.test`, licenseNumber: `G5J2-${Date.now()}`, defaultCurrency: "EGP", defaultLanguage: "en" },
    });
    const r0 = await m.runDirectSiteSynth(prisma, "issue", { secretHash: await hashOf(newSecret()) }, { env: TEST_ENV });
    assert.equal(r0.ok, true, JSON.stringify(r0));
    await m.runDirectSiteSynth(prisma, "retire", {}, { env: TEST_ENV });
    const [row] = await synthClients();
    await prisma.platformIntegrationClient.update({ where: { id: row!.id }, data: { allowedClinicIds: [...row!.allowedClinicIds, stray.id], scopes: [DIRECT_SITE_SCOPE, "MARKETPLACE"], allowedTenantIds: [real.id], ipAllowlist: ["203.0.113.9"] } });
    const hash = await hashOf(newSecret());
    const r = await m.runDirectSiteSynth(prisma, "issue", { secretHash: hash }, { env: TEST_ENV });
    assert.equal(r.ok, true, JSON.stringify(r));
    const [fixed] = await synthClients();
    assert.ok(!fixed!.allowedClinicIds.includes(stray.id));
    assert.deepEqual(fixed!.scopes, [DIRECT_SITE_SCOPE]);
    assert.deepEqual(fixed!.allowedTenantIds, []);
    assert.deepEqual(fixed!.ipAllowlist, []);
    assert.equal(fixed!.secretHash, hash);
    await m.runDirectSiteSynth(prisma, "retire", {}, { env: TEST_ENV });
    await prisma.clinic.delete({ where: { id: stray.id } });
    await prisma.tenant.delete({ where: { id: real.id } });
  });

  it("T8 production, pilot and undeclared environments refuse issue and write nothing", async () => {
    const m = await load();
    const hash = await hashOf(newSecret());
    const before = { tenants: await prisma.tenant.count(), clients: await prisma.platformIntegrationClient.count(), active: await activeDirect() };
    for (const env of [{ ENV_TAG: "production" }, { KIORLY_ENV: "pilot" }, { SEED_TARGET_ENV: "live" }, {}, { SEED_TARGET_ENV: "clinic-platform-cell" }]) {
      const r = await m.runDirectSiteSynth(prisma, "issue", { secretHash: hash }, { env });
      assert.equal(r.ok, false, JSON.stringify(env));
      assert.match(String(r.code), /^ENV_(PRODUCTION|UNDECLARED|NOT_TEST)$/);
    }
    assert.deepEqual({ tenants: await prisma.tenant.count(), clients: await prisma.platformIntegrationClient.count(), active: await activeDirect() }, before);
  });

  it("issue needs the synthetic organisation A: without it, FIXTURE_A_ABSENT and no client is created", async () => {
    const m = await load();
    const tenantA = await prisma.tenant.findFirstOrThrow({ where: { name: KX_E2E_TENANT_NAME } });
    await prisma.tenant.update({ where: { id: tenantA.id }, data: { name: `${KX_E2E_TENANT_NAME} (renamed by test)` } });
    try {
      const rowsBefore = await synthClients();
      const r = await m.runDirectSiteSynth(prisma, "issue", { secretHash: await hashOf(newSecret()) }, { env: TEST_ENV });
      assert.equal(r.ok, false);
      assert.equal(r.code, "FIXTURE_A_ABSENT");
      assert.equal((await synthClients()).length, rowsBefore.length);
      assert.equal(await activeDirect(), 0);
    } finally {
      await prisma.tenant.update({ where: { id: tenantA.id }, data: { name: KX_E2E_TENANT_NAME } });
    }
  });

  it("the hash never reaches a log line, a result or the CLI output; the CLI line carries the issued ids for the handler to project", async () => {
    const m = await load();
    const hash = await hashOf(newSecret());
    const lines: string[] = [];
    const { value: code, out } = await capture(() => m.runDirectSiteSynthCli({ ...TEST_ENV, DIRECT_SITE_SYNTH_ACTION: "issue", DIRECT_SITE_SYNTH_SECRET_HASH: hash, DIRECT_SITE_SYNTH_RUN_ID: "26120001" }, (l) => lines.push(l), () => createPrismaClient()));
    assert.equal(code, 0, lines.join("\n"));
    assert.equal(lines.length, 1);
    assert.ok(!lines[0]!.includes(hash), "CLI output");
    assert.ok(!out.includes(hash), "log lines");
    assert.ok(lines[0]!.startsWith(m.DIRECT_SITE_SYNTH_RESULT_PREFIX));
    const parsed = JSON.parse(lines[0]!.slice(m.DIRECT_SITE_SYNTH_RESULT_PREFIX.length)) as { action: string; ok: boolean; issued?: Issued };
    assert.equal(parsed.action, "issue");
    assert.ok(parsed.issued?.clientKey.startsWith("ic_dsite_"));
    // the other actions never emit `issued`
    for (const action of ["ensure", "describe", "retire"] as const) {
      const r = await m.runDirectSiteSynth(prisma, action, {}, { env: TEST_ENV });
      assert.ok(!("issued" in r), action);
    }
    assert.equal((await m.runDirectSiteSynth(prisma, "retire", {}, { env: TEST_ENV })).activeDirectSiteClients, 0);
  });
});
