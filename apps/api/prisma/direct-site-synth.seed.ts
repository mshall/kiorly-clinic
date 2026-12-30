/**
 * Q-440 G5 (S11 direct-site API on TEST): the TEST-only issuer of ONE synthetic DIRECT_SITE client and its negative-control organisation.
 * Runs only as the seed contract operation `fixture.direct-site-synth` (infra/lambda/db-seed/seed-contract.mjs, registered in the Demo seed handler)
 * or through prisma/direct-site-synth.cli.ts. Actions:
 *   ensure       tenant B "[TEST] KX E2E Clinic B (removable)" with clinics B1 (allowlisted) and C (not allowlisted), tenant B's org OFF row for
 *                clinic.direct_site_api_v1, and one DIRECT_SITE client "[TEST] S11 synthetic site (removable)" allowlisting clinics A1 (fixture.kx-e2e-org)
 *                and B1 only. The secret issued with it is discarded at once. Idempotent.
 *   verify-pre   signed probes against the served API before the launch gate is recorded; verify-post the same probes after it. A secret is issued in
 *   verify-post  memory for the run only and replaced by an unknown one when the run ends. The result carries status codes only.
 *   retire       deactivates the synthetic client and removes tenant B's org OFF row. A DIRECT_SITE client that is not the synthetic one is never touched:
 *                retire then reports it (FOREIGN_DIRECT_SITE_CLIENT_ACTIVE) instead of claiming zero.
 *   describe     read only: active DIRECT_SITE client count, persisted flag snapshot version and key state, served build id (X-Kiorly-Web-Build-Id).
 *   issue        (G5 J2', REG-S11-G5-TRANSPORT) ensure, but the synthetic client stores a bcrypt cost-12 HASH supplied by the runner instead of an unknown one. The runner keeps
 *                the secret, signs its own probe and calls retire afterwards. Refused (nothing written) while ANY other DIRECT_SITE client is active
 *                (FOREIGN_DIRECT_SITE_CLIENT_ACTIVE) and while the synthetic client is active with a DIFFERENT hash (SYNTHETIC_CLIENT_ACTIVE: no silent rotation of a
 *                live credential; rotate by retire then issue). The same hash while active is a replay of the same request and returns the same ids. Scope, allowlist
 *                (clinics A1 and B1), tenant allowlist, IP allowlist and name are fixed by this code, never by the caller.
 * Declared TEST environments only (production, pilot and anything undeclared are refused before the database or the network is touched).
 * Never switches a flag ON and never writes launch evidence, a control-plane value or an authentication policy: those stay founder-only.
 * The secret NEVER reaches this code (the runner sends a hash); the client key and the synthetic ids appear only in the result of `issue`, which the Lambda
 * returns to the invoker and never logs (infra/lambda/db-seed/seed-contract.mjs directSiteSynthLogLine). Other actions never print a key or a secret.
 */
import { randomBytes } from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import { KIORLY_HEADERS, MARKETPLACE_HMAC_MAX_SKEW_MS, signCanonical, signKiorlyRequest } from "@kiorly/contracts";
import { isProductionClassName } from "../src/common/demo-seed-guard";
import { DIRECT_SITE_CLIENT_KEY_PREFIX, DIRECT_SITE_ERROR, DIRECT_SITE_FLAG_KEY, DIRECT_SITE_SCOPE } from "../src/direct-site/direct-site.constants";
import { generateClientSecret, hashIntegrationSecret } from "../src/integrations/integration-token.contract";
import { KX_E2E_DOCTOR_EMAIL, KX_E2E_EMAIL_DOMAIN, KX_E2E_TENANT_NAME } from "./kx-e2e-org.seed";

export const DIRECT_SITE_SYNTH_ACTIONS = ["ensure", "verify-pre", "verify-post", "retire", "describe", "issue"] as const;
/** bcryptjs output at cost 12. Same pattern in infra/lambda/db-seed/seed-contract.mjs (the Lambda validates first, this code validates again). */
export const DIRECT_SITE_SYNTH_SECRET_HASH_PATTERN = /^\$2[ab]\$12\$[./A-Za-z0-9]{53}$/;
export type DirectSiteSynthAction = (typeof DIRECT_SITE_SYNTH_ACTIONS)[number];
export const DIRECT_SITE_SYNTH_TEST_ENVIRONMENTS: readonly string[] = ["test", "demo", "kx-test"];
/** The live pilot Clinic (clinic-platform-cell). Same list in infra/lambda/db-seed/seed-contract.mjs (a test pins both). */
export const DIRECT_SITE_SYNTH_PILOT_HOSTS: readonly string[] = ["clinics.test.kiorly.com", "d92iz83i79c05.cloudfront.net"];
export const DIRECT_SITE_SYNTH_RESULT_PREFIX = "DIRECT_SITE_SYNTH_RESULT ";

export const SYNTH_CLIENT_NAME = "[TEST] S11 synthetic site (removable)";
export const SYNTH_TENANT_B_NAME = "[TEST] KX E2E Clinic B (removable)";
const TENANT_B_NAME_AR = "[تجريبي] عيادة الاختبار الآلي ب (قابلة للحذف)";
const LICENSE_A1 = "KXE2E-EG-CAI-01";
const LICENSE_B1 = "KXE2E-EG-CAI-B1";
const LICENSE_C = "KXE2E-EG-CAI-C1";
const TEST_TENANT_PREFIX = "[TEST]";
const EMAIL_SUFFIX = `@${KX_E2E_EMAIL_DOMAIN}`;
const ENV_KEYS = ["SEED_TARGET_ENV", "KIORLY_ENV", "ENV_TAG"] as const;
const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]", "::1"]);
const BUILD_ID_HEADER = "x-kiorly-web-build-id";
const CALL_TIMEOUT_MS = 20_000;

type Env = Record<string, string | undefined>;
type Fetch = typeof globalThis.fetch;
export type DirectSiteSynthOptions = { env?: Env; fetch?: Fetch };
export type DirectSiteSynthArgs = { baseUrl?: string; secretHash?: string };
export type DirectSiteSynthResult = { action: string; ok: boolean; code?: string; [field: string]: unknown };

/** A refusal with a stable code. The message never carries a caller value, a secret or a key. */
export class DirectSiteSynthRefusal extends Error {
  constructor(public readonly code: string, message: string) {
    super(message);
    this.name = "DirectSiteSynthRefusal";
  }
}
const refuse = (code: string, message: string): never => {
  throw new DirectSiteSynthRefusal(code, message);
};

function databaseLooksProduction(url: string | undefined): boolean {
  if (!url) return false;
  try {
    const u = new URL(url);
    return /(^|[^a-z0-9])(prod|production|prd|live|pilot)([^a-z0-9]|$)/.test(`${u.hostname} ${u.pathname.replace(/^\//, "")}`.toLowerCase());
  } catch {
    return false;
  }
}

/** Declared TEST environments only: every declaring variable must name one, none may be production-class (pilot included). */
export function assertDirectSiteSynthEnvironment(env: Env): void {
  const names = ENV_KEYS.map((k) => env[k]?.trim().toLowerCase()).filter((v): v is string => Boolean(v));
  if (names.some((n) => isProductionClassName(n))) refuse("ENV_PRODUCTION", "refused: production-class environment");
  if (!names.length) refuse("ENV_UNDECLARED", "refused: the environment is not declared (SEED_TARGET_ENV / KIORLY_ENV / ENV_TAG)");
  if (names.some((n) => !DIRECT_SITE_SYNTH_TEST_ENVIRONMENTS.includes(n))) refuse("ENV_NOT_TEST", "refused: not a declared TEST environment");
  if (databaseLooksProduction(env.DATABASE_URL)) refuse("DB_LOOKS_PRODUCTION", "refused: the database looks like a production database");
}

const productionLabel = (label: string) => isProductionClassName(label) || label.includes("huawei");

/** https TEST host (or plain http on loopback for local runs); never the pilot Clinic, never credentials, never a production-labelled host. */
export function assertTargetBaseUrl(raw: string): URL {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return refuse("TARGET_HOST_REFUSED", "refused: the base URL is not a URL");
  }
  const host = u.hostname.toLowerCase().replace(/\.$/, "");
  const loopback = LOOPBACK_HOSTS.has(host);
  if (u.protocol !== "https:" && !(u.protocol === "http:" && loopback)) refuse("TARGET_HOST_REFUSED", "refused: https only (plain http on loopback only)");
  if (u.username || u.password) refuse("TARGET_HOST_REFUSED", "refused: credentials in the base URL");
  if (DIRECT_SITE_SYNTH_PILOT_HOSTS.includes(host)) refuse("TARGET_HOST_REFUSED", "refused: the pilot Clinic is never a target");
  if (host.split(/[.-]/).some(productionLabel)) refuse("TARGET_HOST_REFUSED", "refused: production-labelled host");
  return u;
}

/** Every allowlisted clinic must belong to a "[TEST]" organisation and carry a kx-e2e.kiorly.test address. */
export async function assertSyntheticAllowlist(prisma: PrismaClient, clinicIds: readonly string[]): Promise<void> {
  if (!clinicIds.length) refuse("NON_TEST_TENANT", "refused: empty allowlist");
  const rows = await prisma.clinic.findMany({ where: { id: { in: [...clinicIds] } }, select: { id: true, email: true, tenant: { select: { name: true } } } });
  if (rows.length !== new Set(clinicIds).size) refuse("NON_TEST_TENANT", "refused: an allowlisted clinic is unknown");
  for (const c of rows) {
    if (!c.tenant.name.startsWith(TEST_TENANT_PREFIX) || !c.email?.toLowerCase().endsWith(EMAIL_SUFFIX)) refuse("NON_TEST_TENANT", "refused: an allowlisted clinic is not synthetic");
  }
}

export function formatResultLine(result: DirectSiteSynthResult): string {
  return `${DIRECT_SITE_SYNTH_RESULT_PREFIX}${JSON.stringify(result)}`;
}

const activeDirectSiteClients = (prisma: PrismaClient) => prisma.platformIntegrationClient.count({ where: { scopes: { has: DIRECT_SITE_SCOPE }, deactivatedAt: null } });
const unknownSecretHash = () => hashIntegrationSecret(generateClientSecret());

async function fixtureA(prisma: PrismaClient) {
  const tenant = await prisma.tenant.findFirst({ where: { name: KX_E2E_TENANT_NAME } });
  const clinic = tenant ? await prisma.clinic.findFirst({ where: { tenantId: tenant.id, licenseNumber: LICENSE_A1 } }) : null;
  if (!tenant || !clinic) return refuse("FIXTURE_A_ABSENT", "fixture.kx-e2e-org (tenant A) is not present");
  return { tenant, clinic };
}

async function fixtureB(prisma: PrismaClient) {
  const tenant = await prisma.tenant.findFirst({ where: { name: SYNTH_TENANT_B_NAME } });
  const clinics = tenant ? await prisma.clinic.findMany({ where: { tenantId: tenant.id, licenseNumber: { in: [LICENSE_B1, LICENSE_C] } } }) : [];
  const b1 = clinics.find((c) => c.licenseNumber === LICENSE_B1);
  const c = clinics.find((x) => x.licenseNumber === LICENSE_C);
  if (!tenant || !b1 || !c) return refuse("FIXTURE_B_ABSENT", "tenant B is not present (run ensure)");
  return { tenant, b1, c };
}

async function ensureClinic(prisma: PrismaClient, tenantId: string, licenseNumber: string, label: { en: string; ar: string; email: string; phone: string }) {
  const found = await prisma.clinic.findFirst({ where: { tenantId, licenseNumber } });
  if (found) return found;
  return prisma.clinic.create({
    data: {
      tenantId, nameEn: label.en, nameAr: label.ar, country: "EG", city: "Cairo",
      addressEn: "Test address, Cairo (throwaway)", addressAr: "عنوان تجريبي، القاهرة", locationUrl: "https://maps.google.com/?q=30.0444,31.2357",
      latitude: 30.0444, longitude: 31.2357, phone: label.phone, email: label.email, licenseNumber, defaultCurrency: "EGP", defaultLanguage: "en",
    },
  });
}

type Provisioned = { a: Awaited<ReturnType<typeof fixtureA>>; b1: { id: string }; c: { id: string }; clientKey: string };

/** Tenant B, its clinics, the org OFF row and the synthetic client (whose secret hash is `secretHash`). Shared by `ensure` (an unknown hash) and `issue` (the runner's). */
async function provision(prisma: PrismaClient, secretHash: string): Promise<Provisioned> {
  const a = await fixtureA(prisma);
  await assertSyntheticAllowlist(prisma, [a.clinic.id]);
  const market = await prisma.market.findFirst({ where: { code: "EG" } });
  if (!market) return refuse("MARKET_ABSENT", "EG market missing");
  const tenantB =
    (await prisma.tenant.findFirst({ where: { name: SYNTH_TENANT_B_NAME } })) ??
    (await prisma.tenant.create({ data: { name: SYNTH_TENANT_B_NAME, nameAr: TENANT_B_NAME_AR, marketId: market.id, baseCurrency: "EGP", defaultLocale: "en", deploymentCell: market.hostCell } }));
  const b1 = await ensureClinic(prisma, tenantB.id, LICENSE_B1, { en: "[TEST] KX E2E Clinic B1", ar: "[تجريبي] عيادة الاختبار ب1", email: `clinic-b1${EMAIL_SUFFIX}`, phone: "201000000197" });
  const cClinic = await ensureClinic(prisma, tenantB.id, LICENSE_C, { en: "[TEST] KX E2E Clinic C (not allowlisted)", ar: "[تجريبي] عيادة الاختبار ج (غير مسموح بها)", email: `clinic-c1${EMAIL_SUFFIX}`, phone: "201000000198" });

  // tenant B's organisation-level OFF for the direct-site flag: the negative control (N1). The only flag row this fixture ever writes, and it is OFF.
  await prisma.tenantFeatureFlag.upsert({
    where: { tenantId_key: { tenantId: tenantB.id, key: DIRECT_SITE_FLAG_KEY } },
    create: { tenantId: tenantB.id, key: DIRECT_SITE_FLAG_KEY, enabled: false, description: "Q-440 G5 synthetic negative control (tenant B org OFF)" },
    update: { enabled: false },
  });

  const allowedClinicIds = [a.clinic.id, b1.id];
  await assertSyntheticAllowlist(prisma, allowedClinicIds);
  const existing = await prisma.platformIntegrationClient.findMany({ where: { name: SYNTH_CLIENT_NAME }, orderBy: { createdAt: "asc" } });
  // `ensure` keeps an unknown hash (verify issues its own secret, in memory, for the length of one run); `issue` stores the runner's hash
  const data = { scopes: [DIRECT_SITE_SCOPE], allowedClinicIds, allowedTenantIds: [], ipAllowlist: [], deactivatedAt: null, secretHash };
  let clientKey: string;
  if (!existing.length) {
    clientKey = `${DIRECT_SITE_CLIENT_KEY_PREFIX}${randomBytes(12).toString("base64url")}`;
    await prisma.platformIntegrationClient.create({ data: { name: SYNTH_CLIENT_NAME, clientKey, ...data } });
  } else {
    clientKey = existing[0]!.clientKey;
    await prisma.platformIntegrationClient.update({ where: { id: existing[0]!.id }, data });
    const extra = existing.slice(1).map((c) => c.id);
    if (extra.length) await prisma.platformIntegrationClient.updateMany({ where: { id: { in: extra } }, data: { deactivatedAt: new Date(), secretHash: await unknownSecretHash() } });
  }
  return { a, b1, c: cClinic, clientKey };
}

async function ensure(prisma: PrismaClient): Promise<DirectSiteSynthResult> {
  await provision(prisma, await unknownSecretHash());
  return { action: "ensure", ok: true, activeDirectSiteClients: await activeDirectSiteClients(prisma), syntheticClientActive: true, tenantBOrgOff: true };
}

/**
 * G5 J2': provision exactly like `ensure`, but store the runner's hash. Order matters (fail closed, nothing written on a refusal):
 *   1. any other active DIRECT_SITE client -> FOREIGN_DIRECT_SITE_CLIENT_ACTIVE (same code `retire` uses);
 *   2. the synthetic client active with a different hash -> SYNTHETIC_CLIENT_ACTIVE (same hash = replay of the same request, proceeds idempotently);
 *   3. organisation A, its doctor and consultation type must exist (read before any write);
 *   4. provision, then read the ids the runner needs.
 * The check in 1 and 2 and the write in 4 are not one transaction: the deploy-aws-demo concurrency group serialises the runner, a manual caller is not bound by it
 * (stated in the design, R5). A race fails closed anyway: the second hash overwrites the first and the first runner's probe gets 401, it never opens access.
 */
async function issue(prisma: PrismaClient, secretHash: string): Promise<DirectSiteSynthResult> {
  const active = await prisma.platformIntegrationClient.findMany({ where: { scopes: { has: DIRECT_SITE_SCOPE }, deactivatedAt: null }, select: { name: true, secretHash: true } });
  if (active.some((c) => c.name !== SYNTH_CLIENT_NAME)) return refuse("FOREIGN_DIRECT_SITE_CLIENT_ACTIVE", "refused: another DIRECT_SITE client is active");
  if (active.some((c) => c.secretHash !== secretHash)) return refuse("SYNTHETIC_CLIENT_ACTIVE", "refused: the synthetic client is active with another credential (retire first)");
  const a = await fixtureA(prisma);
  const doctor = await prisma.user.findFirst({ where: { tenantId: a.tenant.id, email: KX_E2E_DOCTOR_EMAIL } });
  const type = await prisma.appointmentType.findFirst({ where: { tenantId: a.tenant.id, clinicId: a.clinic.id, nameEn: "Consultation" } });
  if (!doctor || !type) return refuse("FIXTURE_A_ABSENT", "fixture.kx-e2e-org has no doctor or consultation type");
  const done = await provision(prisma, secretHash);
  return {
    action: "issue", ok: true, activeDirectSiteClients: await activeDirectSiteClients(prisma), syntheticClientActive: true, tenantBOrgOff: true,
    issued: { clientKey: done.clientKey, clinicIdA: done.a.clinic.id, clinicIdB: done.b1.id, clinicIdC: done.c.id, clinicianId: doctor.id, typeId: type.id },
  };
}

type Probe = { probe: string; status: number; ok: boolean };
type Reply = { status: number; body: Record<string, unknown> };

async function call(fetchFn: Fetch, base: URL, pathAndQuery: string, headers: Record<string, string>): Promise<Reply> {
  try {
    const res = await fetchFn(new URL(pathAndQuery, base), { method: "GET", headers, redirect: "manual", signal: AbortSignal.timeout(CALL_TIMEOUT_MS) });
    let body: Record<string, unknown> = {};
    try {
      const parsed = JSON.parse(await res.text()) as unknown;
      if (parsed && typeof parsed === "object") body = parsed as Record<string, unknown>;
    } catch {
      /* a non-JSON body: the status code alone decides */
    }
    return { status: res.status, body };
  } catch {
    return { status: 0, body: {} };
  }
}

const featureOff = (r: Reply, scope?: string) =>
  r.status === 403 && r.body.code === "FEATURE_DISABLED" && r.body.key === DIRECT_SITE_FLAG_KEY && (scope === undefined || r.body.scope === scope);

async function verify(prisma: PrismaClient, phase: "pre" | "post", base: URL, fetchFn: Fetch): Promise<DirectSiteSynthResult> {
  const a = await fixtureA(prisma);
  const b = await fixtureB(prisma);
  const client = await prisma.platformIntegrationClient.findFirst({ where: { name: SYNTH_CLIENT_NAME, deactivatedAt: null } });
  if (!client) return refuse("SYNTHETIC_CLIENT_ABSENT", "no active synthetic client (run ensure)");
  await assertSyntheticAllowlist(prisma, client.allowedClinicIds);
  const expected = [a.clinic.id, b.b1.id].sort();
  if (client.scopes.length !== 1 || client.scopes[0] !== DIRECT_SITE_SCOPE || client.allowedTenantIds.length || JSON.stringify([...client.allowedClinicIds].sort()) !== JSON.stringify(expected)) {
    refuse("ALLOWLIST_NOT_SYNTHETIC", "refused: the synthetic client does not carry the synthetic allowlist (run ensure)");
  }
  const doctor = await prisma.user.findFirst({ where: { tenantId: a.tenant.id, email: KX_E2E_DOCTOR_EMAIL } });
  const type = await prisma.appointmentType.findFirst({ where: { tenantId: a.tenant.id, clinicId: a.clinic.id, nameEn: "Consultation" } });
  if (!doctor || !type) return refuse("FIXTURE_A_ABSENT", "fixture.kx-e2e-org has no doctor or consultation type");

  const day = 86_400_000;
  const query = new URLSearchParams({ clinicianId: doctor.id, typeId: type.id, from: new Date(Date.now() + day).toISOString(), to: new Date(Date.now() + 2 * day).toISOString() }).toString();
  const slots = (clinicId: string) => `/api/v1/direct/v1/clinics/${encodeURIComponent(clinicId)}/slots`;
  const marketplace = "/marketplace/v1/providers";

  const clientKey = client.clientKey;
  const secret = generateClientSecret();
  await prisma.platformIntegrationClient.update({ where: { id: client.id }, data: { secretHash: await hashIntegrationSecret(secret) } });
  const probes: Probe[] = [];
  try {
    const sign = (path: string, timestamp?: number) => signKiorlyRequest({ clientKey, clientSecret: secret, method: "GET", path, ...(timestamp === undefined ? {} : { timestamp }) });
    const get = (path: string, h: Record<string, string>, withQuery = true) => call(fetchFn, base, withQuery ? `${path}?${query}` : path, h);
    const add = (probe: string, r: Reply, ok: boolean) => probes.push({ probe, status: r.status, ok });

    const p1 = await get(slots(a.clinic.id), sign(slots(a.clinic.id)).headers);
    add("P1-slots-A1", p1, phase === "post" ? p1.status === 200 : featureOff(p1));
    const n1 = await get(slots(b.b1.id), sign(slots(b.b1.id)).headers);
    add("N1-slots-B1-org-off", n1, featureOff(n1, "org"));
    const n2 = await get(slots(b.c.id), sign(slots(b.c.id)).headers);
    add("N2-slots-C-not-allowlisted", n2, n2.status === 403 && n2.body.code === DIRECT_SITE_ERROR.CLINIC_NOT_ALLOWED);

    const wrong = sign(slots(a.clinic.id));
    const n3 = await get(slots(a.clinic.id), { ...wrong.headers, [KIORLY_HEADERS.signature]: signCanonical(generateClientSecret(), wrong.canonical) });
    add("N3-bad-signature", n3, n3.status === 401);
    const once = sign(slots(a.clinic.id)).headers;
    await get(slots(a.clinic.id), once);
    const n4 = await get(slots(a.clinic.id), once);
    add("N4-replayed-nonce", n4, n4.status === 401);
    const n5 = await get(slots(a.clinic.id), sign(slots(a.clinic.id), Date.now() - 2 * MARKETPLACE_HMAC_MAX_SKEW_MS).headers);
    add("N5-stale-timestamp", n5, n5.status === 401);
    const n6 = await get(slots(a.clinic.id), {});
    add("N6-missing-headers", n6, n6.status === 401);
    const n7 = await get(marketplace, sign(marketplace).headers, false);
    add("N7-marketplace-route", n7, n7.status === 403);
  } finally {
    // the run's secret dies with the run
    await prisma.platformIntegrationClient.update({ where: { id: client.id }, data: { secretHash: await unknownSecretHash() } });
  }
  return { action: `verify-${phase}`, ok: true, phase, pass: probes.every((x) => x.ok), probes };
}

async function retire(prisma: PrismaClient): Promise<DirectSiteSynthResult> {
  const done = await prisma.platformIntegrationClient.updateMany({ where: { name: SYNTH_CLIENT_NAME, deactivatedAt: null }, data: { deactivatedAt: new Date(), secretHash: await unknownSecretHash() } });
  const tenantB = await prisma.tenant.findFirst({ where: { name: SYNTH_TENANT_B_NAME } });
  const removed = tenantB ? (await prisma.tenantFeatureFlag.deleteMany({ where: { tenantId: tenantB.id, key: DIRECT_SITE_FLAG_KEY } })).count : 0;
  const active = await activeDirectSiteClients(prisma);
  const result = { action: "retire", ok: active === 0, deactivated: done.count, tenantBOrgOffRemoved: removed, activeDirectSiteClients: active };
  return active === 0 ? result : { ...result, code: "FOREIGN_DIRECT_SITE_CLIENT_ACTIVE" };
}

async function servedBuildId(base: URL | null, fetchFn: Fetch): Promise<string | null> {
  if (!base) return null;
  try {
    const res = await fetchFn(new URL("/api/v1/health/ready", base), { method: "GET", redirect: "manual", signal: AbortSignal.timeout(CALL_TIMEOUT_MS) });
    const id = res.headers.get(BUILD_ID_HEADER)?.trim() ?? "";
    return /^[A-Za-z0-9._-]{1,80}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

async function describeState(prisma: PrismaClient, base: URL | null, env: Env, fetchFn: Fetch): Promise<DirectSiteSynthResult> {
  const tenantB = await prisma.tenant.findFirst({ where: { name: SYNTH_TENANT_B_NAME } });
  const off = tenantB ? await prisma.tenantFeatureFlag.findUnique({ where: { tenantId_key: { tenantId: tenantB.id, key: DIRECT_SITE_FLAG_KEY } } }) : null;
  const row = await prisma.kiorlyFlagSnapshot.findUnique({ where: { product: "kiorly-clinic" } });
  const flags = (row?.payload as { flags?: unknown } | null)?.flags;
  const flag = Array.isArray(flags) ? (flags as { key?: unknown; launchLocked?: unknown; gateSatisfied?: unknown; values?: { global?: unknown } }[]).find((f) => f?.key === DIRECT_SITE_FLAG_KEY) : undefined;
  const version = env.SEED_ARTIFACT_VERSION?.trim();
  return {
    action: "describe",
    ok: true,
    activeDirectSiteClients: await activeDirectSiteClients(prisma),
    syntheticClientActive: (await prisma.platformIntegrationClient.count({ where: { name: SYNTH_CLIENT_NAME, deactivatedAt: null } })) > 0,
    tenantBOrgOff: off?.enabled === false,
    snapshot: {
      present: Boolean(row),
      version: row ? row.version : null,
      fetchedAt: row ? row.fetchedAt.toISOString() : null,
      key: flag
        ? { present: true, launchLocked: flag.launchLocked === true, gateSatisfied: flag.gateSatisfied === true, globalOff: flag.values?.global === "OFF" }
        : { present: false, launchLocked: null, gateSatisfied: null, globalOff: null },
    },
    servedBuildId: await servedBuildId(base, fetchFn),
    seedArtifactVersion: version || null,
  };
}

const REFUSAL_CODES = new Set(["SECRET_HASH_REQUIRED", "SECRET_HASH_MALFORMED", "SECRET_HASH_NOT_ACCEPTED", "BASE_URL_NOT_ACCEPTED", "RUN_ID_MALFORMED", "FOREIGN_DIRECT_SITE_CLIENT_ACTIVE", "SYNTHETIC_CLIENT_ACTIVE", "FIXTURE_A_ABSENT", "UNKNOWN_ACTION", "ENV_PRODUCTION", "ENV_UNDECLARED", "ENV_NOT_TEST", "DB_LOOKS_PRODUCTION", "BASE_URL_REQUIRED", "TARGET_HOST_REFUSED", "NON_TEST_TENANT", "ALLOWLIST_NOT_SYNTHETIC"]);

/**
 * The CLI body (prisma/direct-site-synth.cli.ts only wires it to the process). Env: DIRECT_SITE_SYNTH_ACTION, DIRECT_SITE_SYNTH_BASE_URL,
 * DIRECT_SITE_SYNTH_SECRET_HASH (action issue only; the environment, never argv), DIRECT_SITE_SYNTH_RUN_ID (correlation; validated, not used here).
 * Writes exactly one result line. Exit code: 0 done (verify passed), 2 verify ran and an expectation failed, 3 refused, 1 failed.
 */
export async function runDirectSiteSynthCli(env: Env, write: (line: string) => void, makePrisma: () => PrismaClient, fetchFn?: Fetch): Promise<number> {
  const action = env.DIRECT_SITE_SYNTH_ACTION?.trim() ?? "";
  const baseUrl = env.DIRECT_SITE_SYNTH_BASE_URL?.trim() || undefined;
  const secretHash = env.DIRECT_SITE_SYNTH_SECRET_HASH?.trim() || undefined;
  const runId = env.DIRECT_SITE_SYNTH_RUN_ID?.trim() || undefined;
  let result: DirectSiteSynthResult;
  try {
    assertDirectSiteSynthEnvironment(env);
    if (runId !== undefined && !/^[0-9]{1,20}$/.test(runId)) refuse("RUN_ID_MALFORMED", "refused: the run id is not 1 to 20 digits");
    // the hash is validated again before any database access (the Lambda validated it first)
    checkSecretHashArgs(action, { baseUrl, secretHash });
  } catch (e) {
    result = { action, ok: false, code: e instanceof DirectSiteSynthRefusal ? e.code : "FAILED" };
    write(`${formatResultLine(result)}\n`);
    return 3;
  }
  const prisma = makePrisma();
  try {
    result = await runDirectSiteSynth(prisma, action, { baseUrl, secretHash }, { env, fetch: fetchFn });
  } finally {
    await prisma.$disconnect();
  }
  write(`${formatResultLine(result)}\n`);
  if (result.ok) return result.pass === false ? 2 : 0;
  return REFUSAL_CODES.has(String(result.code)) ? 3 : 1;
}

/** `secretHash` belongs to `issue` alone and must be a cost-12 bcrypt hash; `issue` takes no base URL. Fixed text: the value is never echoed. */
function checkSecretHashArgs(action: string, args: DirectSiteSynthArgs): void {
  if (action !== "issue") {
    if (args.secretHash !== undefined) refuse("SECRET_HASH_NOT_ACCEPTED", "refused: a secret hash is accepted only for action issue");
    return;
  }
  const hash = args.secretHash;
  if (hash === undefined || hash === "") return refuse("SECRET_HASH_REQUIRED", "refused: action issue needs a secret hash");
  if (!DIRECT_SITE_SYNTH_SECRET_HASH_PATTERN.test(hash)) refuse("SECRET_HASH_MALFORMED", "refused: the secret hash is not a bcrypt hash at cost 12");
  if (args.baseUrl !== undefined) refuse("BASE_URL_NOT_ACCEPTED", "refused: action issue takes no base URL");
}

/** Never throws: a refusal or a failure comes back as { ok: false, code } (never an error message, which could carry a database detail). */
export async function runDirectSiteSynth(prisma: PrismaClient, action: string, args: DirectSiteSynthArgs, opts: DirectSiteSynthOptions = {}): Promise<DirectSiteSynthResult> {
  const env = opts.env ?? process.env;
  const fetchFn = opts.fetch ?? globalThis.fetch;
  try {
    if (!(DIRECT_SITE_SYNTH_ACTIONS as readonly string[]).includes(action)) refuse("UNKNOWN_ACTION", "unknown action");
    assertDirectSiteSynthEnvironment(env);
    checkSecretHashArgs(action, args);
    const raw = args.baseUrl?.trim();
    if ((action === "verify-pre" || action === "verify-post") && !raw) refuse("BASE_URL_REQUIRED", "verify needs the base URL of the served TEST API");
    const base = raw && (action === "verify-pre" || action === "verify-post" || action === "describe") ? assertTargetBaseUrl(raw) : null;
    switch (action as DirectSiteSynthAction) {
      case "ensure":
        return await ensure(prisma);
      case "verify-pre":
        return await verify(prisma, "pre", base!, fetchFn);
      case "verify-post":
        return await verify(prisma, "post", base!, fetchFn);
      case "retire":
        return await retire(prisma);
      case "describe":
        return await describeState(prisma, base, env, fetchFn);
      case "issue":
        return await issue(prisma, args.secretHash!);
    }
  } catch (e) {
    return { action, ok: false, code: e instanceof DirectSiteSynthRefusal ? e.code : "FAILED" };
  }
  return { action, ok: false, code: "UNKNOWN_ACTION" };
}
