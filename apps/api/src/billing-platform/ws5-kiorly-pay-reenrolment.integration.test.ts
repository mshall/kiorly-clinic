/**
 * WS5 re-enrolment readiness report. Real Postgres, the offline product API.
 * Proves: platform operators only; organisations with a card saved in the Clinic are classed READY (Kiorly Pay saved method ACTIVE with MIT consent), NEEDS_REENROLMENT
 * (none, or only one without consent / not active), FLAG_OFF, UNKNOWN (Kiorly Pay refused); organisations without a legacy card are not listed; no token is exposed;
 * paging by cursor covers every organisation once.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { KiorlyPaymentMethodKind, UserRole } from "@prisma/client";
import { PayApiError } from "@kiorly/pay-contract/client";
import type { JwtUser } from "../auth/jwt-user";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { KiorlyPayReEnrolmentService } from "./kiorly-pay-reenrolment.service";
import { KiorlyPayRefundsService } from "./kiorly-pay-refunds.service";
import { KIORLY_PAY_FLAG } from "./kiorly-payment.service";
import { KiorlyPayGateway, kiorlyPayConfig, MockKiorlyPayApi, setKiorlyPayGatewayForTests } from "./payment-gateways/kiorly-pay.gateway";
import { PaymentGatewayRegistry } from "./payment-gateways/payment-gateway.registry";

const prisma = createPrismaClient();
const svc = prisma as unknown as PrismaService;
const gateway = new KiorlyPayGateway(kiorlyPayConfig({ NODE_ENV: "test" } as NodeJS.ProcessEnv));
setKiorlyPayGatewayForTests(gateway);
const api = gateway.api as MockKiorlyPayApi;
const flagOn = new Set<string>();
const flags = { isEnabled: async (tenantId: string, key: string) => key === KIORLY_PAY_FLAG && flagOn.has(tenantId) } as never;
const gateways = new PaymentGatewayRegistry();
const refunds = new KiorlyPayRefundsService(svc, gateways, flags);
const report = new KiorlyPayReEnrolmentService(svc, gateways, refunds, flags);
const stamp = Date.now();
const tenants: string[] = []; const users: string[] = [];

async function mkUser(role: UserRole, tenantId: string | null, tag: string): Promise<JwtUser> {
  const u = await prisma.user.create({ data: { tenantId, email: `ws5e.${tag}.${stamp}@example.com`, passwordHash: "x", displayName: tag, role } });
  users.push(u.id);
  return { userId: u.id, tenantId, email: u.email, role, additionalRoles: [] } as unknown as JwtUser;
}
async function org(tag: string, o: { legacyCard?: boolean; flag?: boolean } = {}) {
  const market = await prisma.market.findFirstOrThrow({ where: { code: "EG" } });
  const t = await prisma.tenant.create({ data: { name: `WS5E ${tag} ${stamp}`, nameAr: "WS5E", baseCurrency: "EGP", marketId: market.id, deploymentCell: "frankfurt" } });
  tenants.push(t.id);
  if (o.flag !== false) flagOn.add(t.id);
  if (o.legacyCard !== false) await prisma.kiorlyPaymentMethod.create({ data: { tenantId: t.id, provider: "paymob", kind: KiorlyPaymentMethodKind.CARD_TOKEN, tokenRef: `tok_secret_${tag}_${stamp}`, brand: "VISA", last4: "4242", expMonth: 12, expYear: 2030, isDefault: true } });
  return t.id;
}
const saved = (id: string, ownerRef: string, status: "ACTIVE" | "REVOKED" | "EXPIRED", mitAllowed: boolean) =>
  api.savedMethods.set(id, { id, ownerRef, methodFamily: "card", brand: "VISA", last4: "1111", status, mitAllowed, createdAt: new Date().toISOString() } as never);

async function all(user: JwtUser, limit: number) {
  const seen: Awaited<ReturnType<KiorlyPayReEnrolmentService["report"]>>["organisations"] = [];
  let cursor: string | undefined;
  for (let i = 0; i < 1000; i++) {
    const r = await report.report(user, { cursor, limit });
    assert.ok(r.organisations.length <= limit);
    seen.push(...r.organisations);
    if (!r.nextCursor) break;
    cursor = r.nextCursor;
  }
  return seen;
}

describe("WS5 re-enrolment readiness (cards saved in the Clinic before Kiorly Pay)", () => {
  let admin: JwtUser; let platformFinance: JwtUser; let clinicFinance: JwtUser;
  const ids: Record<string, string> = {};
  before(async () => {
    await prisma.$connect();
    admin = await mkUser(UserRole.PLATFORM_SUPER_ADMIN, null, "admin");
    platformFinance = await mkUser(UserRole.FINANCE_OFFICER, null, "pfin");
    ids.ready = await org("ready");
    ids.noConsent = await org("noconsent");
    ids.none = await org("none");
    ids.revoked = await org("revoked");
    ids.flagOff = await org("flagoff", { flag: false });
    ids.noLegacy = await org("nolegacy", { legacyCard: false });
    ids.refused = await org("refused");
    clinicFinance = await mkUser(UserRole.FINANCE_OFFICER, ids.ready, "cfin");
    saved(`sm_ready_${stamp}`, ids.ready, "ACTIVE", true);
    saved(`sm_nc_${stamp}`, ids.noConsent, "ACTIVE", false);
    saved(`sm_rv_${stamp}`, ids.revoked, "EXPIRED", true);
    saved(`sm_nl_${stamp}`, ids.noLegacy, "ACTIVE", true);
  });
  after(async () => {
    for (const id of tenants) await prisma.tenant.delete({ where: { id } }).catch(() => undefined);
    await prisma.user.deleteMany({ where: { id: { in: users } } }).catch(() => undefined);
    setKiorlyPayGatewayForTests(null);
    await prisma.$disconnect();
  });

  it("platform operators only: a clinic's own finance officer is refused", async () => {
    await assert.rejects(report.report(clinicFinance), (e: { response?: { code?: string } }) => e.response?.code === "PLATFORM_FINANCE_REQUIRED");
    await report.report(platformFinance, { limit: 1 });
  });

  it("classes every organisation with a legacy card, never shows a token, and pages through all of them once", async () => {
    const orig = api.listSavedMethods.bind(api);
    api.listSavedMethods = async (orgId, owner) => {
      if ("payerOrgRef" in owner && owner.payerOrgRef === ids.refused) throw new PayApiError(503, { code: "PAY_ENVIRONMENT_REFUSED", message: "x" } as never);
      return orig(orgId, owner);
    };
    try {
      const rows = (await all(admin, 2)).filter((r) => tenants.includes(r.tenantId));
      const by = Object.fromEntries(rows.map((r) => [r.tenantId, r]));
      assert.equal(rows.length, 6, "six organisations with a legacy card, each listed once");
      assert.equal(by[ids.noLegacy], undefined, "an organisation without a card saved in the Clinic is not listed");
      assert.equal(by[ids.ready]!.status, "READY");
      assert.deepEqual(by[ids.ready]!.kiorlyPay, { activeWithMit: 1, other: 0 });
      assert.equal(by[ids.noConsent]!.status, "NEEDS_REENROLMENT", "a saved method without MIT consent cannot renew");
      assert.equal(by[ids.none]!.status, "NEEDS_REENROLMENT");
      assert.equal(by[ids.revoked]!.status, "NEEDS_REENROLMENT", "an expired saved method does not count");
      assert.equal(by[ids.flagOff]!.status, "FLAG_OFF");
      assert.equal(by[ids.flagOff]!.kiorlyPay, null, "Kiorly Pay is not asked while the flag is off");
      assert.equal(by[ids.refused]!.status, "UNKNOWN");
      assert.match(by[ids.refused]!.note ?? "", /503/);
      assert.deepEqual(by[ids.ready]!.legacyCard, { provider: "paymob", brand: "VISA", last4: "4242", expMonth: 12, expYear: 2030 });
      assert.doesNotMatch(JSON.stringify(rows), /tok_secret_/, "the legacy provider token never leaves the Clinic");
      const r = await report.report(admin, { limit: 200 });
      assert.equal(typeof r.tokenChargeEnabled, "boolean");
      assert.equal(Object.values(r.summary).reduce((a, b) => a + b, 0), r.organisations.length);
    } finally {
      api.listSavedMethods = orig;
    }
  });
});
