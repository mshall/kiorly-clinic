/**
 * Q-440 G5: the TEST-only DIRECT_SITE issuer `fixture.direct-site-synth` on a real database, against a loopback HTTP server that runs the real
 * DirectSiteAuthGuard, DirectSiteService and MarketplaceAuthGuard (the same classes the API serves).
 * Proves: refusal in production, pilot and undeclared environments with nothing written; refusal of a non-[TEST] tenant; idempotent ensure that never
 * switches a flag ON; verify-pre and verify-post return status codes only (and the expected ones before and after the gate); the secret and the client
 * key never appear in a result, a log line or the CLI output (grep, in process); retire leaves zero active DIRECT_SITE clients
 * and removes tenant B's org OFF row; describe reports the active client count, the persisted snapshot version and key state, and the served build id.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { HttpException, type ExecutionContext } from "@nestjs/common";
import { AppointmentsService } from "../appointments/appointments.service";
import { AuditService } from "../audit/audit.service";
import { ConsentPolicyService } from "../compliance/consent-policy.service";
import { FeatureFlagsService } from "../feature-flags/feature-flags.service";
import { MarketplaceFlagSnapshotService } from "../feature-flags/kiorly-flag-snapshot.service";
import { snapshotFor } from "../home-visits/hv-test-kit";
import { MarketplaceAccessService } from "../marketplace/marketplace-access.service";
import { MarketplaceApiService } from "../marketplace/marketplace-api.service";
import { MarketplaceAuthGuard } from "../marketplace/marketplace-auth.guard";
import { MarketplaceBookingService } from "../marketplace/marketplace-booking.service";
import { MarketplacePatientIntakeService } from "../marketplace/marketplace-patient-intake.service";
import { PlatformIntegrationClientService, type PlatformIntegrationPrincipal } from "../marketplace/platform-integration-client.service";
import { SlotHoldService } from "../marketplace/slot-hold.service";
import { AppointmentOutboxService } from "../messaging/appointment-outbox.service";
import { OutboxEventService } from "../messaging/outbox-event.service";
import { NewPatientService } from "../patients/new-patient.service";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { SlotService } from "../scheduling/slot.service";
import { ensureKxE2eOrg, KX_E2E_TENANT_NAME } from "../../prisma/kx-e2e-org.seed";
import { DIRECT_SITE_FLAG_KEY, DIRECT_SITE_SCOPE } from "./direct-site.constants";
import { DirectSiteAuthGuard } from "./direct-site-auth.guard";
import { DirectSiteClientService } from "./direct-site-client.service";
import { DirectSiteService } from "./direct-site.service";

const prisma = createPrismaClient();
const p = prisma as unknown as PrismaService;
const suffix = `${Date.now()}`;
const TEST_ENV = { ENV_TAG: "test", SEED_ARTIFACT_VERSION: "q440-g5-seed-image" };
const BUILD_ID = "q440g5build0123456789abcdef";
const load = () => import("../../prisma/direct-site-synth.seed");

/** The served API in miniature: real guards and services, HttpException mapped to its status and body exactly like Nest does. */
function apiStack(gateOn: boolean) {
  const audit = new AuditService(p);
  const outbox = new OutboxEventService(p);
  const slots = new SlotService(p, outbox);
  const access = new MarketplaceAccessService(p);
  const holds = new SlotHoldService(p, slots, access);
  const bookings = new MarketplaceBookingService(
    p, access, new MarketplacePatientIntakeService(p), {} as AppointmentsService, new ConsentPolicyService(p, audit), audit, outbox,
    new AppointmentOutboxService(outbox), slots, new NewPatientService(p), { notifyKiorlyBooking: async () => ({ queued: 0 }) } as never,
  );
  const snaps = new MarketplaceFlagSnapshotService(p, {} as never);
  snaps.setSnapshotForTests(snapshotFor({ gates: { [DIRECT_SITE_FLAG_KEY]: gateOn } }));
  const flags = new FeatureFlagsService(p, { resolve: async () => ({ entitlements: new Proxy({}, { get: () => true }) }) } as never, snaps);
  const api = new MarketplaceApiService({} as never, access, { listMarketplaceClinics: async () => [] } as never, p, slots);
  const integration = new PlatformIntegrationClientService(p);
  return {
    direct: new DirectSiteService(p, new DirectSiteClientService(p), flags, api, holds, bookings),
    directGuard: new DirectSiteAuthGuard(integration),
    marketGuard: new MarketplaceAuthGuard(integration),
  };
}

type Seen = { secrets: Set<string>; keys: Set<string>; calls: number };
async function startApi(): Promise<{ url: string; setGate: (on: boolean) => void; seen: Seen; close: () => Promise<void> }> {
  let stack = apiStack(false);
  const seen: Seen = { secrets: new Set(), keys: new Set(), calls: 0 };
  const send = (res: ServerResponse, status: number, body: unknown) => {
    res.writeHead(status, { "content-type": "application/json", "x-kiorly-web-build-id": BUILD_ID });
    res.end(JSON.stringify(body));
  };
  const handle = async (req: IncomingMessage, res: ServerResponse) => {
    seen.calls += 1;
    const s = req.headers["x-kiorly-client-secret"];
    const k = req.headers["x-kiorly-client-key"];
    if (typeof s === "string" && s) seen.secrets.add(s);
    if (typeof k === "string" && k) seen.keys.add(k);
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    const fake = { headers: req.headers, method: req.method, originalUrl: req.url, url: req.url, body: {}, rawBody: undefined, ip: "127.0.0.1", socket: { remoteAddress: "127.0.0.1" } } as unknown as { directSiteClient?: PlatformIntegrationPrincipal };
    const ctx = { switchToHttp: () => ({ getRequest: () => fake }) } as unknown as ExecutionContext;
    try {
      if (url.pathname === "/api/v1/health/ready") return send(res, 200, { status: "ok" });
      const slotsRoute = /^\/api\/v1\/direct\/v1\/clinics\/([^/]+)\/slots$/.exec(url.pathname);
      if (slotsRoute && req.method === "GET") {
        await stack.directGuard.canActivate(ctx);
        const q = Object.fromEntries(url.searchParams);
        return send(res, 200, await stack.direct.listSlots(fake.directSiteClient!, decodeURIComponent(slotsRoute[1]!), { clinicianId: q.clinicianId!, typeId: q.typeId!, from: q.from!, to: q.to! }));
      }
      // main.ts excludes marketplace/v1 from the api/v1 global prefix
      if (url.pathname.startsWith("/marketplace/v1/")) {
        await stack.marketGuard.canActivate(ctx);
        return send(res, 200, { providers: [] });
      }
      return send(res, 404, { statusCode: 404, message: "Not Found" });
    } catch (e) {
      if (e instanceof HttpException) {
        const r = e.getResponse();
        return send(res, e.getStatus(), typeof r === "string" ? { statusCode: e.getStatus(), message: r } : r);
      }
      return send(res, 500, { statusCode: 500, message: "Internal server error" });
    }
  };
  const server: Server = createServer((req, res) => void handle(req, res));
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const port = (server.address() as { port: number }).port;
  return {
    url: `http://127.0.0.1:${port}`,
    setGate: (on) => { stack = apiStack(on); },
    seen,
    close: () => new Promise((r) => server.close(() => r())),
  };
}

/**
 * Every console line and every chunk written to stdout/stderr while `f` runs. Binary chunks are also passed on: the test runner's child process
 * reports results as binary frames on stdout, and swallowing them would hide the previous test's result.
 */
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

const forms = (v: string) => [v, JSON.stringify(v).slice(1, -1), encodeURIComponent(v), Buffer.from(v).toString("base64")];
function assertNoLeak(haystack: string, values: Iterable<string>, where: string) {
  for (const v of values) for (const f of forms(v)) assert.ok(!haystack.includes(f), `${where} contains a secret-bearing value`);
}

const synthClients = () => prisma.platformIntegrationClient.findMany({ where: { name: "[TEST] S11 synthetic site (removable)" } });
const activeDirect = () => prisma.platformIntegrationClient.count({ where: { scopes: { has: DIRECT_SITE_SCOPE }, deactivatedAt: null } });
const tenantB = () => prisma.tenant.findFirst({ where: { name: "[TEST] KX E2E Clinic B (removable)" } });

describe("Q-440 G5 fixture.direct-site-synth (real database, loopback API)", () => {
  let api: Awaited<ReturnType<typeof startApi>>;
  const setAside: string[] = [];
  let nonTestClinicId = "";
  let tenantAId = "";

  before(async () => {
    await ensureKxE2eOrg(prisma, "synthetic-owner-pw-q440-g5-0123", { businessOnly: true });
    tenantAId = (await prisma.tenant.findFirstOrThrow({ where: { name: KX_E2E_TENANT_NAME } })).id;
    // other suites may leave active DIRECT_SITE clients in the shared database: set them aside for this file, restored in after()
    const foreign = await prisma.platformIntegrationClient.findMany({ where: { scopes: { has: DIRECT_SITE_SCOPE }, deactivatedAt: null, NOT: { name: "[TEST] S11 synthetic site (removable)" } }, select: { id: true } });
    setAside.push(...foreign.map((c) => c.id));
    if (setAside.length) await prisma.platformIntegrationClient.updateMany({ where: { id: { in: setAside } }, data: { deactivatedAt: new Date() } });
    const market = await prisma.market.findFirstOrThrow({ where: { code: "EG" } });
    const real = await prisma.tenant.create({ data: { name: `Q440 G5 real-looking organisation ${suffix}`, marketId: market.id, deploymentCell: market.hostCell } });
    nonTestClinicId = (await prisma.clinic.create({
      data: { tenantId: real.id, nameEn: `Q440 G5 clinic ${suffix}`, nameAr: "عيادة", country: "EG", city: "Cairo", addressEn: "x", addressAr: "x", locationUrl: "https://maps.google.com/?q=30.0444,31.2357", phone: "201000000000", email: `clinic-${suffix}@example.test`, licenseNumber: `Q440G5-${suffix}`, defaultCurrency: "EGP", defaultLanguage: "en" },
    })).id;
    api = await startApi();
  });

  after(async () => {
    await api?.close();
    if (setAside.length) await prisma.platformIntegrationClient.updateMany({ where: { id: { in: setAside } }, data: { deactivatedAt: null } });
    await prisma.$disconnect();
  });

  it("refuses production, pilot and undeclared environments and writes nothing", async () => {
    const m = await load();
    const before = { tenants: await prisma.tenant.count(), clients: await prisma.platformIntegrationClient.count(), flags: await prisma.tenantFeatureFlag.count() };
    for (const env of [{ ENV_TAG: "production" }, { ENV_TAG: "prod-eu" }, { KIORLY_ENV: "pilot" }, { SEED_TARGET_ENV: "live" }, {}, { SEED_TARGET_ENV: "clinic-platform-cell" }]) {
      for (const action of ["ensure", "retire", "verify-pre", "verify-post", "describe"] as const) {
        const r = await m.runDirectSiteSynth(prisma, action, { baseUrl: api.url }, { env });
        assert.equal(r.ok, false, `${action} ${JSON.stringify(env)}`);
        assert.match(String(r.code), /^ENV_(PRODUCTION|UNDECLARED|NOT_TEST)$/);
      }
    }
    assert.deepEqual({ tenants: await prisma.tenant.count(), clients: await prisma.platformIntegrationClient.count(), flags: await prisma.tenantFeatureFlag.count() }, before);
    assert.equal(api.seen.calls, 0, "no API call either");
  });

  it("ensure is idempotent, allowlists only the synthetic clinics A1 and B1, and never switches a flag ON", async () => {
    const m = await load();
    const onBefore = await prisma.tenantFeatureFlag.count({ where: { enabled: true } });
    const first = await m.runDirectSiteSynth(prisma, "ensure", {}, { env: TEST_ENV });
    const second = await m.runDirectSiteSynth(prisma, "ensure", {}, { env: TEST_ENV });
    assert.equal(first.ok, true, JSON.stringify(first));
    assert.equal(second.ok, true, JSON.stringify(second));
    const b = await tenantB();
    assert.ok(b && b.name.startsWith("[TEST]"));
    assert.equal(await prisma.tenant.count({ where: { name: "[TEST] KX E2E Clinic B (removable)" } }), 1);
    const bClinics = await prisma.clinic.findMany({ where: { tenantId: b!.id }, orderBy: { licenseNumber: "asc" } });
    assert.equal(bClinics.length, 2, "clinic B1 (allowlisted) and clinic C (not allowlisted)");
    for (const c of bClinics) assert.ok(c.email?.endsWith("@kx-e2e.kiorly.test"));
    const clients = await synthClients();
    assert.equal(clients.length, 1, "one synthetic client, however often ensure runs");
    const c = clients[0]!;
    assert.equal(c.deactivatedAt, null);
    assert.deepEqual(c.scopes, [DIRECT_SITE_SCOPE]);
    assert.deepEqual(c.allowedTenantIds, []);
    const a1 = await prisma.clinic.findFirstOrThrow({ where: { tenantId: tenantAId, licenseNumber: "KXE2E-EG-CAI-01" } });
    const b1 = bClinics.find((x) => x.licenseNumber === "KXE2E-EG-CAI-B1")!;
    assert.deepEqual([...c.allowedClinicIds].sort(), [a1.id, b1.id].sort());
    const off = await prisma.tenantFeatureFlag.findMany({ where: { tenantId: b!.id, key: DIRECT_SITE_FLAG_KEY } });
    assert.equal(off.length, 1);
    assert.equal(off[0]!.enabled, false, "tenant B: org OFF");
    assert.equal(await prisma.tenantFeatureFlag.count({ where: { tenantId: tenantAId, key: DIRECT_SITE_FLAG_KEY } }), 0, "tenant A: no row written");
    assert.equal(await prisma.tenantFeatureFlag.count({ where: { enabled: true } }), onBefore, "no flag switched ON anywhere");
    for (const r of [first, second]) {
      const text = JSON.stringify(r);
      assert.ok(!text.includes(c.clientKey) && !/ic_dsite_/.test(text), "no client key in the result");
    }
  });

  it("refuses a non-[TEST] tenant: allowlist check, and verify on a tampered allowlist makes no call", async () => {
    const m = await load();
    await assert.rejects(m.assertSyntheticAllowlist(prisma, [nonTestClinicId]), (e: { code?: string }) => e.code === "NON_TEST_TENANT");
    const testNamedForeignDomain = await prisma.clinic.create({
      data: { tenantId: (await tenantB())!.id, nameEn: "[TEST] wrong domain", nameAr: "x", country: "EG", city: "Cairo", addressEn: "x", addressAr: "x", locationUrl: "https://maps.google.com/?q=30.0444,31.2357", phone: "201000000001", email: `clinic-${suffix}@example.test`, licenseNumber: `Q440G5-DOM-${suffix}`, defaultCurrency: "EGP", defaultLanguage: "en" },
    });
    await assert.rejects(m.assertSyntheticAllowlist(prisma, [testNamedForeignDomain.id]), (e: { code?: string }) => e.code === "NON_TEST_TENANT");
    await prisma.clinic.delete({ where: { id: testNamedForeignDomain.id } });
    const c = (await synthClients())[0]!;
    await prisma.platformIntegrationClient.update({ where: { id: c.id }, data: { allowedClinicIds: [...c.allowedClinicIds, nonTestClinicId] } });
    const calls = api.seen.calls;
    const r = await m.runDirectSiteSynth(prisma, "verify-pre", { baseUrl: api.url }, { env: TEST_ENV });
    assert.equal(r.ok, false);
    assert.equal(r.code, "NON_TEST_TENANT");
    assert.equal(api.seen.calls, calls, "no API call with a non-[TEST] allowlist");
    assert.equal((await m.runDirectSiteSynth(prisma, "ensure", {}, { env: TEST_ENV })).ok, true);
    assert.ok(!(await synthClients())[0]!.allowedClinicIds.includes(nonTestClinicId), "ensure restores the synthetic allowlist");
  });

  it("verify-pre: status codes only, the expected codes before the gate", async () => {
    const m = await load();
    api.setGate(false);
    const r = await m.runDirectSiteSynth(prisma, "verify-pre", { baseUrl: api.url }, { env: TEST_ENV });
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.deepEqual(Object.keys(r).sort(), ["action", "ok", "pass", "phase", "probes"]);
    const probes = (r as unknown as { probes: { probe: string; status: number; ok: boolean }[] }).probes;
    for (const pr of probes) {
      assert.deepEqual(Object.keys(pr).sort(), ["ok", "probe", "status"]);
      assert.equal(typeof pr.status, "number");
    }
    assert.deepEqual(probes.map((x) => [x.probe, x.status, x.ok]), [
      ["P1-slots-A1", 403, true],
      ["N1-slots-B1-org-off", 403, true],
      ["N2-slots-C-not-allowlisted", 403, true],
      ["N3-bad-signature", 401, true],
      ["N4-replayed-nonce", 401, true],
      ["N5-stale-timestamp", 401, true],
      ["N6-missing-headers", 401, true],
      ["N7-marketplace-route", 403, true],
    ]);
    assert.equal((r as unknown as { pass: boolean }).pass, true);
  });

  it("verify-post: A1 200 after the gate, B1 still 403 (org), C still 403; verify-pre against an open gate does not pass", async () => {
    const m = await load();
    api.setGate(true);
    const post = await m.runDirectSiteSynth(prisma, "verify-post", { baseUrl: api.url }, { env: TEST_ENV });
    assert.equal(post.ok, true, JSON.stringify(post));
    const probes = (post as unknown as { probes: { probe: string; status: number; ok: boolean }[] }).probes;
    assert.deepEqual(probes.slice(0, 3).map((x) => [x.probe, x.status, x.ok]), [["P1-slots-A1", 200, true], ["N1-slots-B1-org-off", 403, true], ["N2-slots-C-not-allowlisted", 403, true]]);
    assert.equal((post as unknown as { pass: boolean }).pass, true);
    const wrong = await m.runDirectSiteSynth(prisma, "verify-pre", { baseUrl: api.url }, { env: TEST_ENV });
    assert.equal((wrong as unknown as { pass: boolean }).pass, false, "the pre expectations fail when the gate is open");
    api.setGate(false);
  });

  it("the secret and the client key never reach a result or a log line, and the secret used by verify is dead afterwards (grep)", async () => {
    const m = await load();
    api.seen.secrets.clear();
    api.seen.keys.clear();
    const { value, out } = await capture(async () => [
      await m.runDirectSiteSynth(prisma, "ensure", {}, { env: TEST_ENV }),
      await m.runDirectSiteSynth(prisma, "verify-pre", { baseUrl: api.url }, { env: TEST_ENV }),
      await m.runDirectSiteSynth(prisma, "describe", { baseUrl: api.url }, { env: TEST_ENV }),
    ]);
    assert.ok(api.seen.secrets.size >= 1 && api.seen.keys.size >= 1, "the check is not vacuous: verify did sign calls");
    const dbKey = (await synthClients())[0]!.clientKey;
    const all = `${out}\n${JSON.stringify(value)}`;
    assertNoLeak(all, [...api.seen.secrets, ...api.seen.keys, dbKey], "in-process output");
    assert.ok(!/ic_dsite_/.test(all));
    const integration = new PlatformIntegrationClientService(p);
    for (const s of api.seen.secrets) await assert.rejects(integration.authenticate(dbKey, s), "the verify secret no longer authenticates");
  });

  it("CLI path: the one line it writes, and every log line on the way, never contain the secret or the client key (grep); verify prints status codes only", async () => {
    const m = await load();
    // in process: the g01 guard keeps child_process out of new test files. The CLI file only wires runDirectSiteSynthCli to process.env and process.stdout.
    assert.match(readFileSync(path.join(process.cwd(), "prisma", "direct-site-synth.cli.ts"), "utf8"), /runDirectSiteSynthCli\(process\.env, \(line\) => process\.stdout\.write\(line\), createPrismaClient\)/);
    const run = (env: Record<string, string>) => capture(() => m.runDirectSiteSynthCli(env, (line) => process.stdout.write(line), () => createPrismaClient()));
    api.seen.secrets.clear();
    api.seen.keys.clear();
    const outs: string[] = [];
    for (const action of ["ensure", "verify-pre", "describe"]) {
      const r = await run({ DATABASE_URL: process.env.DATABASE_URL ?? "", ...TEST_ENV, DIRECT_SITE_SYNTH_ACTION: action, DIRECT_SITE_SYNTH_BASE_URL: api.url });
      assert.equal(r.value, 0, `${action}: ${r.out.slice(0, 300)}`);
      outs.push(r.out);
    }
    assert.ok(api.seen.secrets.size >= 1, "the CLI path signed calls");
    const dbKey = (await synthClients())[0]!.clientKey;
    assertNoLeak(outs.join("\n"), [...api.seen.secrets, ...api.seen.keys, dbKey], "CLI output");
    assert.ok(!/ic_dsite_/.test(outs.join("\n")));
    const line = outs[1]!.split("\n").find((l) => l.startsWith("DIRECT_SITE_SYNTH_RESULT "))!;
    const parsed = JSON.parse(line.slice("DIRECT_SITE_SYNTH_RESULT ".length)) as unknown as { probes: Record<string, unknown>[] };
    for (const pr of parsed.probes) assert.deepEqual(Object.keys(pr).sort(), ["ok", "probe", "status"]);
    let opened = 0;
    const refused = await capture(() => m.runDirectSiteSynthCli({ DATABASE_URL: process.env.DATABASE_URL ?? "", ENV_TAG: "pilot", DIRECT_SITE_SYNTH_ACTION: "ensure" }, (l) => process.stdout.write(l), () => { opened += 1; return createPrismaClient(); }));
    assert.equal(refused.value, 3, "a refusal exits 3");
    assert.equal(opened, 0, "refused before a database client is opened");
    assert.match(refused.out, /"code":"ENV_PRODUCTION"/);
  });

  it("describe reports the active DIRECT_SITE client count, the persisted snapshot version and key state, and the served build id", async () => {
    const m = await load();
    const saved = await prisma.kiorlyFlagSnapshot.findUnique({ where: { product: "kiorly-clinic" } });
    const snap = snapshotFor({ gates: { [DIRECT_SITE_FLAG_KEY]: false } }) as unknown as Record<string, unknown>;
    await prisma.kiorlyFlagSnapshot.upsert({
      where: { product: "kiorly-clinic" },
      create: { product: "kiorly-clinic", version: 4242, payload: { ...snap, version: 4242 } as never, generatedAt: new Date(), fetchedAt: new Date() },
      update: { version: 4242, payload: { ...snap, version: 4242 } as never, generatedAt: new Date(), fetchedAt: new Date() },
    });
    try {
      await m.runDirectSiteSynth(prisma, "ensure", {}, { env: TEST_ENV });
      const r = (await m.runDirectSiteSynth(prisma, "describe", { baseUrl: api.url }, { env: TEST_ENV })) as unknown as Record<string, unknown> & { snapshot: { present: boolean; version: number; key: Record<string, unknown> } };
      assert.equal(r.ok, true, JSON.stringify(r));
      assert.equal(r.activeDirectSiteClients, await activeDirect());
      assert.equal(r.syntheticClientActive, true);
      assert.equal(r.tenantBOrgOff, true);
      assert.equal(r.snapshot.present, true);
      assert.equal(r.snapshot.version, 4242);
      assert.deepEqual(r.snapshot.key, { present: true, launchLocked: true, gateSatisfied: false, globalOff: false });
      assert.equal(r.servedBuildId, BUILD_ID, "build id read from the served API (X-Kiorly-Web-Build-Id)");
      assert.equal(r.seedArtifactVersion, "q440-g5-seed-image");
      const noUrl = (await m.runDirectSiteSynth(prisma, "describe", {}, { env: TEST_ENV })) as Record<string, unknown>;
      assert.equal(noUrl.servedBuildId, null, "no base URL: the served build id is not claimed");
    } finally {
      if (saved) await prisma.kiorlyFlagSnapshot.update({ where: { product: "kiorly-clinic" }, data: { version: saved.version, etag: saved.etag, payload: saved.payload as never, signature: saved.signature, generatedAt: saved.generatedAt, fetchedAt: saved.fetchedAt } });
      else await prisma.kiorlyFlagSnapshot.delete({ where: { product: "kiorly-clinic" } });
    }
    const none = (await m.runDirectSiteSynth(prisma, "describe", {}, { env: TEST_ENV })) as unknown as { snapshot: { present: boolean; version: number | null } };
    if (!saved) assert.deepEqual(none.snapshot, { present: false, version: null, fetchedAt: null, key: { present: false, launchLocked: null, gateSatisfied: null, globalOff: null } });
  });

  it("retire leaves zero active DIRECT_SITE clients and removes tenant B's org OFF row; idempotent; a foreign client is never touched", async () => {
    const m = await load();
    await m.runDirectSiteSynth(prisma, "ensure", {}, { env: TEST_ENV });
    const r = (await m.runDirectSiteSynth(prisma, "retire", {}, { env: TEST_ENV })) as Record<string, unknown>;
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.equal(r.activeDirectSiteClients, 0);
    assert.equal(await activeDirect(), 0, "zero active DIRECT_SITE clients in the database");
    assert.equal(await prisma.tenantFeatureFlag.count({ where: { tenantId: (await tenantB())!.id, key: DIRECT_SITE_FLAG_KEY } }), 0, "tenant B's org OFF row removed");
    const again = (await m.runDirectSiteSynth(prisma, "retire", {}, { env: TEST_ENV })) as Record<string, unknown>;
    assert.equal(again.ok, true);
    assert.equal(again.deactivated, 0);
    assert.equal(again.activeDirectSiteClients, 0);

    await m.runDirectSiteSynth(prisma, "ensure", {}, { env: TEST_ENV });
    const foreign = await new DirectSiteClientService(p).create(`Foreign site ${suffix}`, { clinicIds: [nonTestClinicId] });
    try {
      const blocked = (await m.runDirectSiteSynth(prisma, "retire", {}, { env: TEST_ENV })) as Record<string, unknown>;
      assert.equal(blocked.ok, false);
      assert.equal(blocked.code, "FOREIGN_DIRECT_SITE_CLIENT_ACTIVE");
      assert.equal(blocked.activeDirectSiteClients, 1);
      assert.equal((await prisma.platformIntegrationClient.findUniqueOrThrow({ where: { id: foreign.id } })).deactivatedAt, null, "the foreign client is not touched");
      assert.equal((await synthClients()).filter((c) => c.deactivatedAt === null).length, 0, "the synthetic client is still retired");
      assertNoLeak(JSON.stringify(blocked), [foreign.secret, foreign.clientKey], "retire result");
    } finally {
      await prisma.platformIntegrationClient.update({ where: { id: foreign.id }, data: { deactivatedAt: new Date() } });
    }
  });
});
