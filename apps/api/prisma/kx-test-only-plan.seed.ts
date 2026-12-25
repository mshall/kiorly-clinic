/**
 * Synthetic TEST_ONLY pricing fixture (W529, founder decision 25 Dec 2026, scenario S16 of the Business-without-Marketplace journey).
 *
 * Purpose: validate the subscription / entitlement lifecycle (priced seat preview and change, plan upgrade, scheduled downgrade, add-on)
 * without depending on a real Kiorly price. The fixture is ISOLATED by construction, with no change to a commercial table shape:
 *   - its own Market `TEST_ONLY` (status DRAFT, never launched, never the market of a real organisation), currency `XTS` (the ISO 4217 code
 *     reserved for testing, not a real currency), `commercialConfig.testOnly = true`;
 *   - PlanPrice rows (cohortKey `TEST_ONLY`) for the EXISTING LITE and PRO plans in that market ONLY, deterministic values below. Every price
 *     lookup in the Clinic resolves by the organisation's own market, so no organisation of a real market can ever see or pick these prices;
 *   - its own synthetic organisation `[TEST_ONLY] ...` (e-mail domain kx-test-only.kiorly.test) on that market. No payment method, no PSP
 *     account, no commission rate, no Marketplace row, no invoice, no debt is created;
 *   - NOT a Kiorly price: the amounts are arbitrary numbers chosen for determinism and are denominated in XTS.
 * Never part of the base seed: only the explicit action of `kx-test-only-plan.cli.ts` (the db-seed Lambda payload `kxTestOnlyPlan`). Idempotent.
 * Refuses to run when the database holds a LIVE Egypt market organisation count we cannot tell apart? No: it only touches rows it created (market
 * code TEST_ONLY, tenant name prefix `[TEST_ONLY]`).
 */
import { ClinicalSpecialty, PrismaClient, UserRole, type Prisma } from "@prisma/client";
import * as bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";

export const TEST_ONLY_MARKET_CODE = "TEST_ONLY";
export const TEST_ONLY_CURRENCY = "XTS";
export const TEST_ONLY_COHORT_KEY = "TEST_ONLY";
export const TEST_ONLY_TENANT_NAME = "[TEST_ONLY] KX Pricing Fixture (removable)";
export const TEST_ONLY_EMAIL_DOMAIN = "kx-test-only.kiorly.test";
export const TEST_ONLY_OWNER_EMAIL = `owner@${TEST_ONLY_EMAIL_DOMAIN}`;
export const TEST_ONLY_APPLICANT_EMAIL = `applicant@${TEST_ONLY_EMAIL_DOMAIN}`;
const LICENSE = "KXTESTONLY-01";

/** Deterministic synthetic prices (XTS, not a Kiorly price). Extra clinician seats are priced so a seat change has a visible proration. */
export const TEST_ONLY_PRICES = [
  { planKey: "LITE", interval: "MONTHLY", amount: "100.00", includedClinicians: 1, extraClinicianAmount: "40.00" },
  { planKey: "LITE", interval: "ANNUAL", amount: "1000.00", includedClinicians: 1, extraClinicianAmount: "400.00" },
  { planKey: "PRO", interval: "MONTHLY", amount: "250.00", includedClinicians: 2, extraClinicianAmount: "60.00" },
  { planKey: "PRO", interval: "ANNUAL", amount: "2500.00", includedClinicians: 2, extraClinicianAmount: "600.00" },
] as const;

export async function ensureTestOnlyPricingFixture(prisma: PrismaClient, ownerPassword: string): Promise<{ tenantId: string; marketId: string }> {
  if (!ownerPassword || ownerPassword.length < 16) throw new Error("kx-test-only-plan: owner password (>= 16 characters) is required");
  const eg = await prisma.market.findFirst({ where: { code: "EG" } });
  if (!eg) throw new Error("kx-test-only-plan: EG market missing (used only as the shape of the synthetic market, never modified)");

  let market = await prisma.market.findFirst({ where: { code: TEST_ONLY_MARKET_CODE } });
  if (!market) {
    // Clone the SHAPE of EG (settings an organisation needs to function); never the status, the commercial config or the currency.
    const { id: _id, createdAt: _c, updatedAt: _u, launchedAt: _l, code: _code, nameEn: _n, nameAr: _na, status: _s, defaultCurrency: _dc, commercialConfig: _cc, paymentMethods: _pm, ...shape } = eg;
    market = await prisma.market.create({
      data: {
        ...(shape as Prisma.MarketUncheckedCreateInput),
        code: TEST_ONLY_MARKET_CODE,
        nameEn: "[TEST_ONLY] Synthetic pricing market (not a Kiorly market)",
        nameAr: "[للاختبار فقط] سوق تسعير تجريبي (ليس سوقا لكيورلي)",
        status: "DRAFT",
        defaultCurrency: TEST_ONLY_CURRENCY,
        paymentMethods: [],
        commercialConfig: { testOnly: true, note: "Synthetic fixture, never a Kiorly price" },
      },
    });
  }

  for (const p of TEST_ONLY_PRICES) {
    const plan = await prisma.plan.findFirst({ where: { key: p.planKey } });
    if (!plan) throw new Error(`kx-test-only-plan: plan ${p.planKey} missing (run the plan seed first)`);
    const existing = await prisma.planPrice.findFirst({ where: { planId: plan.id, marketId: market.id, interval: p.interval, cohortKey: TEST_ONLY_COHORT_KEY } });
    if (!existing) {
      await prisma.planPrice.create({
        data: {
          planId: plan.id, marketId: market.id, currency: TEST_ONLY_CURRENCY, interval: p.interval, unit: "PER_CLINICIAN",
          amount: p.amount, includedClinicians: p.includedClinicians, extraClinicianAmount: p.extraClinicianAmount, cohortKey: TEST_ONLY_COHORT_KEY, priceVersion: 1,
        },
      });
    }
  }

  let tenant = await prisma.tenant.findFirst({ where: { name: TEST_ONLY_TENANT_NAME } });
  if (!tenant) {
    tenant = await prisma.tenant.create({
      data: { name: TEST_ONLY_TENANT_NAME, nameAr: "[للاختبار فقط] مؤسسة تسعير تجريبية (قابلة للحذف)", marketId: market.id, baseCurrency: TEST_ONLY_CURRENCY, defaultLocale: "en", deploymentCell: market.hostCell },
    });
  }
  const lite = await prisma.plan.findFirst({ where: { key: "LITE" } });
  const litePrice = lite ? await prisma.planPrice.findFirst({ where: { planId: lite.id, marketId: market.id, interval: "MONTHLY", cohortKey: TEST_ONLY_COHORT_KEY } }) : null;
  if (lite && litePrice && !(await prisma.subscription.findUnique({ where: { tenantId: tenant.id } }))) {
    await prisma.subscription.create({
      data: {
        tenantId: tenant.id, planId: lite.id, planPriceId: litePrice.id, status: "ACTIVE", interval: "MONTHLY", clinicianSeats: 1,
        currentPeriodStart: new Date(), currentPeriodEnd: new Date(Date.now() + 30 * 86_400_000),
      },
    });
  }
  if (!(await prisma.clinic.findFirst({ where: { tenantId: tenant.id, licenseNumber: LICENSE } }))) {
    await prisma.clinic.create({
      data: {
        tenantId: tenant.id, nameEn: "[TEST_ONLY] KX Pricing Fixture Clinic", nameAr: "[للاختبار فقط] عيادة تسعير تجريبية", country: "EG", city: "Cairo",
        addressEn: "Synthetic address (throwaway)", addressAr: "عنوان تجريبي", locationUrl: "https://maps.google.com/?q=30.0444,31.2357", latitude: 30.0444, longitude: 31.2357, phone: "201000000198", email: `clinic@${TEST_ONLY_EMAIL_DOMAIN}`, licenseNumber: LICENSE,
        defaultCurrency: TEST_ONLY_CURRENCY, defaultLanguage: "en", clinicalSpecialty: ClinicalSpecialty.POLYCLINIC,
      },
    });
  }
  const hash = await bcrypt.hash(ownerPassword, 10);
  const owner = await prisma.user.findFirst({ where: { tenantId: tenant.id, email: TEST_ONLY_OWNER_EMAIL } });
  if (owner) await prisma.user.update({ where: { id: owner.id }, data: { passwordHash: hash, isTenantOwner: true, deactivatedAt: null } });
  else await prisma.user.create({ data: { tenantId: tenant.id, email: TEST_ONLY_OWNER_EMAIL, passwordHash: hash, displayName: "[TEST_ONLY] Pricing Owner", role: UserRole.GROUP_ADMIN, isTenantOwner: true } });
  // S04: a synthetic applicant clinician who can sign in (same password as the owner) and has NOT been verified: documents are uploaded and submitted by the journey
  const applicant = await prisma.user.findFirst({ where: { tenantId: tenant.id, email: TEST_ONLY_APPLICANT_EMAIL } });
  if (applicant) await prisma.user.update({ where: { id: applicant.id }, data: { passwordHash: hash, deactivatedAt: null } });
  else await prisma.user.create({ data: { tenantId: tenant.id, email: TEST_ONLY_APPLICANT_EMAIL, passwordHash: hash, displayName: "[TEST_ONLY] Applicant", role: UserRole.PHYSICIAN } });
  // two clinician users so a seat change from 1 to 2 has someone to keep, and the reconcile has a choice to make
  for (const n of [1, 2]) {
    const email = `doctor${n}@${TEST_ONLY_EMAIL_DOMAIN}`;
    if (!(await prisma.user.findFirst({ where: { tenantId: tenant.id, email } }))) {
      await prisma.user.create({ data: { tenantId: tenant.id, email, passwordHash: await bcrypt.hash(randomBytes(32).toString("hex"), 10), displayName: `[TEST_ONLY] Doctor ${n}`, role: UserRole.PHYSICIAN } });
    }
  }
  await prisma.user.updateMany({ where: { tenantId: tenant.id, deactivatedAt: { not: null } }, data: { deactivatedAt: null } });
  console.log(`kx-test-only-plan: ensured synthetic market ${market.id} (${TEST_ONLY_CURRENCY}), tenant ${tenant.id}. No payment, invoice, debt, commission rate or Marketplace row was created.`);
  return { tenantId: tenant.id, marketId: market.id };
}

/** Removal on request: deactivates the fixture's users and cancels its subscription. Rows stay (append-only history). The market stays DRAFT. */
export async function retireTestOnlyPricingFixture(prisma: PrismaClient): Promise<void> {
  const tenant = await prisma.tenant.findFirst({ where: { name: TEST_ONLY_TENANT_NAME } });
  if (!tenant) { console.log("kx-test-only-plan: nothing to retire."); return; }
  const users = await prisma.user.updateMany({ where: { tenantId: tenant.id, deactivatedAt: null }, data: { deactivatedAt: new Date() } });
  await prisma.subscription.updateMany({ where: { tenantId: tenant.id }, data: { status: "CANCELLED" } });
  console.log(`kx-test-only-plan: retired tenant ${tenant.id}: ${users.count} user(s) deactivated, subscription cancelled.`);
}
