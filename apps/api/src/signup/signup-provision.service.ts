import { BadRequestException, Injectable } from "@nestjs/common";
import {
  BillingInterval,
  ClinicalSpecialty,
  EmploymentType,
  MessageChannel,
  PlanKey,
  Prisma,
  Profession,
  ServiceLocation,
  SubscriptionStatus,
  TenantStatus,
  UserRole,
} from "@prisma/client";
import * as bcrypt from "bcryptjs";
import {
  DEFAULT_CLINIC_CLOSING_TIME,
  DEFAULT_CLINIC_OPENING_TIME,
  assertValidClinicHours,
  normalizeClinicTime,
} from "../common/clinic-hours";
import { isBaseCurrency } from "../common/base-currencies";
import { defaultCurrencyForCountry } from "../common/country-default-currency";
import { isClinicalSpecialty } from "../common/clinical-specialties";
import { PLAN_NAV_TAB_PRESETS } from "../entitlements/plans-matrix";
import { DEFAULT_HOME_TRAVEL_BUFFER_MIN } from "../home-visits/home-visit-rules";
import { NURSE_SERVICE_CATALOGUE } from "../nurse/nurse-services";
import { MarketsService } from "../markets/markets.service";
import { clinicInvoiceDefaultsFromTenant, tenantCreateDefaultsFromMarket } from "../markets/market-tax-pack";
import { assertTenantDeploymentCellMatchesMarket } from "../markets/data-cells";
import { PrismaService } from "../prisma/prisma.service";
import { addBillingPeriod } from "../subscriptions/subscription-period";
import { TrialEngineService } from "../subscriptions/trial-engine.service";
import { defaultAppointmentTypesForSpecialty, seedFeeAmount } from "./signup-appointment-types";
import { availabilityWeekFromClinicHours } from "./signup-availability";
import { isDisposableEmail } from "./signup-disposable-email";
import { ensureOnboardingProgress } from "../onboarding/onboarding-progress.provision";
import { LegalAcceptanceService } from "../legal/legal-acceptance.service";
import { CohortService } from "../cohorts/cohort.service";
import { ReferralAttributionService } from "../growth/referral-attribution.service";
import { ReferralCodeService } from "../growth/referral-code.service";

const MESSAGE_TEMPLATE_SEEDS: { key: string; channel: MessageChannel; bodyEn: string; bodyAr: string }[] = [
  {
    key: "appointment_confirm",
    channel: MessageChannel.WHATSAPP,
    bodyEn: "Hello {{name}}, your appointment at {{clinic}} is confirmed for {{time}}.",
    bodyAr: "مرحباً {{name}}، تم تأكيد موعدك في {{clinic}} الساعة {{time}}.",
  },
  {
    key: "appointment_reminder_24h",
    channel: MessageChannel.SMS,
    bodyEn: "Reminder: appointment tomorrow at {{time}}. Reply CONFIRM or CANCEL.",
    bodyAr: "تذكير: موعدكم غداً {{time}}. أرسل تأكيد أو إلغاء.",
  },
  {
    key: "appointment_reminder_whatsapp",
    channel: MessageChannel.WHATSAPP,
    bodyEn: "Hello {{name}}, this is a reminder from {{clinic}}: your appointment is on {{time}}.",
    bodyAr: "مرحباً {{name}}، تذكير من {{clinic}}: موعدكم {{time}}.",
  },
];

export type SignupProvisionResult = {
  userId: string;
  tenantId: string;
  clinicId: string;
  planKey: PlanKey;
  marketCode: string;
  specialty: ClinicalSpecialty;
  phone: string;
  salesRepCode: string | null;
  referralCode: string | null;
  edition: "CLINIC" | "NURSE";
};

export type SignupProvisionInput = {
  phone: string;
  marketId: string;
  profile: { displayName: string; email: string; password: string };
  specialty: string;
  clinic: {
    nameEn: string;
    nameAr?: string;
    city: string;
    addressEn?: string;
    addressAr?: string;
    locationUrl?: string;
  };
  planKey: string;
  salesRepCode?: string;
  referralCode?: string;
  legalAcceptances?: { document: string; version: string }[];
  /** ADR-031 / KNED01 — NURSE = Kiorly Nurse sign-up (plan NURSE_*; `nurseKind` SOLO = organization of one, AGENCY = 5..200 nurses). Default CLINIC. */
  edition?: "CLINIC" | "NURSE";
  nurseKind?: "SOLO" | "AGENCY";
  /** ON-07 — field rep creating the tenant; tenant stays PENDING_OWNER and legal is accepted at owner confirmation. */
  onBehalfOfSalesRepId?: string;
};

@Injectable()
export class SignupProvisionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly markets: MarketsService,
    private readonly legal: LegalAcceptanceService,
    private readonly cohorts: CohortService,
    private readonly referralCodes: ReferralCodeService,
    private readonly referralAttribution: ReferralAttributionService,
  ) {}

  async provision(input: SignupProvisionInput): Promise<SignupProvisionResult> {
    const email = input.profile.email.normalize("NFKC").trim().toLowerCase();
    if (!email.includes("@")) throw new BadRequestException("Valid email is required");
    if (isDisposableEmail(email)) throw new BadRequestException("Disposable email addresses are not allowed");
    const password = input.profile.password;
    if (!password || password.length < 8) throw new BadRequestException("Password must be at least 8 characters");
    const displayName = input.profile.displayName?.trim();
    if (!displayName) throw new BadRequestException("Name is required");
    const edition: "CLINIC" | "NURSE" = input.edition === "NURSE" ? "NURSE" : "CLINIC";
    const nurseKind = edition === "NURSE" ? (input.nurseKind === "AGENCY" ? "AGENCY" : "SOLO") : null;
    // The Nurse edition has no medical specialty: the storage default is GENERAL_MEDICINE and scope of practice (profession NURSE) decides what the user may do.
    const specialtyInput = edition === "NURSE" ? ClinicalSpecialty.GENERAL_MEDICINE : input.specialty;
    if (!isClinicalSpecialty(specialtyInput)) throw new BadRequestException("Invalid specialty");
    const specialty = specialtyInput as ClinicalSpecialty;

    const planRaw = input.planKey?.trim().toUpperCase();
    const allowed: string[] = edition === "NURSE" ? [PlanKey.NURSE_LITE, PlanKey.NURSE_PRO, PlanKey.NURSE_AGENCY] : [PlanKey.PRO, PlanKey.LITE];
    const planKey = planRaw && allowed.includes(planRaw) ? (planRaw as PlanKey) : null;
    if (!planKey) throw new BadRequestException(edition === "NURSE" ? "planKey must be NURSE_LITE, NURSE_PRO or NURSE_AGENCY" : "planKey must be LITE or PRO");
    if (edition === "NURSE" && nurseKind === "SOLO" && planKey === PlanKey.NURSE_AGENCY) throw new BadRequestException("Nurse Agency is for agencies; choose Agency");
    if (edition === "NURSE" && nurseKind === "AGENCY" && planKey !== PlanKey.NURSE_AGENCY) throw new BadRequestException("Agencies sign up on Nurse Agency");

    if (!input.onBehalfOfSalesRepId) this.legal.assertSignupLegal(planKey, input.legalAcceptances);

    const market = await this.markets.assertMarketForNewTenant(input.marketId);
    const packDefaults = tenantCreateDefaultsFromMarket(market);
    assertTenantDeploymentCellMatchesMarket({ deploymentCell: packDefaults.deploymentCell }, market);

    const clinicNameEn = input.clinic.nameEn.trim();
    const clinicNameAr = input.clinic.nameAr?.trim() || clinicNameEn;
    const city = input.clinic.city.trim();
    if (!clinicNameEn || !city) throw new BadRequestException("Clinic name and city are required");

    const tenantName = clinicNameEn;
    const tenantNameAr = clinicNameAr;

    const openingTime = normalizeClinicTime(undefined, DEFAULT_CLINIC_OPENING_TIME);
    const closingTime = normalizeClinicTime(undefined, DEFAULT_CLINIC_CLOSING_TIME);
    assertValidClinicHours(openingTime, closingTime);

    const weekendDays = Array.isArray(market.weekendDays)
      ? (market.weekendDays as number[]).filter((n) => Number.isInteger(n))
      : [5, 6];
    const timezone = market.defaultTimezone?.trim() || "Africa/Cairo";
    const country = market.defaultPhoneRegion?.trim() || market.code;
    const defaultCurrency =
      isBaseCurrency(market.defaultCurrency?.trim() ?? "")
        ? market.defaultCurrency.trim()
        : defaultCurrencyForCountry(country) || "EGP";

    const result = await this.prisma.$transaction(async (tx) => {
      const clash = await tx.user.findFirst({ where: { email } });
      if (clash) throw new BadRequestException("Email already in use");

      const tenant = await tx.tenant.create({
        data: {
          name: tenantName,
          nameAr: tenantNameAr,
          marketId: market.id,
          deploymentCell: packDefaults.deploymentCell,
          baseCurrency: market.defaultCurrency?.trim() || defaultCurrency,
          defaultLocale: market.defaultLocale || "ar",
          edition,
          nurseTenantKind: nurseKind,
          defaultVisitFee: packDefaults.defaultVisitFee,
          defaultInvoiceVatPercent: packDefaults.defaultInvoiceVatPercent,
          defaultTaxRegistrationNumber: packDefaults.defaultTaxRegistrationNumber,
          salesRepCode: input.salesRepCode?.trim() || null,
          erxRequireVerifiedPrescriber: "ENFORCE",
          // ADR-040: a self-serve organisation starts STANDALONE and joins the Kiorly marketplace only through the Connect to Kiorly wizard
          providerSettings: { kiorexConnect: { status: "STANDALONE", startedAt: new Date().toISOString() } },
          ...(input.onBehalfOfSalesRepId
            ? { status: TenantStatus.PENDING_OWNER, createdBySalesRepId: input.onBehalfOfSalesRepId }
            : {}),
        },
      });

      const passwordHash = bcrypt.hashSync(password, 10);
      const user = await tx.user.create({
        data: {
          tenantId: tenant.id,
          email,
          displayName,
          passwordHash,
          // Clinician logins are role PHYSICIAN + a profession (PRSOP): a solo nurse owner is PHYSICIAN-role with profession NURSE;
          // an agency owner is an administrator (not a clinician) and is never listed or sent to a visit.
          role: edition === "NURSE" && nurseKind === "AGENCY" ? UserRole.CLINIC_ADMIN : UserRole.PHYSICIAN,
          additionalRoles: edition === "NURSE" && nurseKind === "AGENCY" ? [UserRole.GROUP_ADMIN] : [UserRole.GROUP_ADMIN],
          isTenantOwner: true,
          ...(edition === "NURSE" && nurseKind === "SOLO" ? { profession: Profession.NURSE } : {}),
        },
      });

      const clinicTax = clinicInvoiceDefaultsFromTenant(market, tenant);
      const addressEn = input.clinic.addressEn?.trim() || city;
      const addressAr = input.clinic.addressAr?.trim() || city;
      const locationUrl = input.clinic.locationUrl?.trim() || "https://maps.google.com/";
      const openedAt = new Date();
      openedAt.setHours(0, 0, 0, 0);

      const clinic = await tx.clinic.create({
        data: {
          tenantId: tenant.id,
          nameEn: clinicNameEn,
          nameAr: clinicNameAr,
          country,
          city,
          addressEn,
          addressAr,
          locationUrl,
          phone: input.phone,
          email,
          licenseNumber: "SELF-SERVE-PENDING",
          defaultCurrency,
          clinicalSpecialty: specialty,
          taxRegistrationNumber: clinicTax.taxRegistrationNumber,
          invoiceVatPercent: clinicTax.invoiceVatPercent,
          openingTime,
          closingTime,
          timezone,
          weekendDays: weekendDays as unknown as Prisma.InputJsonValue,
          operatingPeriods: { create: { startDate: openedAt } },
        },
      });

      await tx.employee.create({
        data: {
          tenantId: tenant.id,
          clinicId: clinic.id,
          employeeNumber: "OWNER-001",
          firstNameEn: displayName.split(/\s+/)[0] ?? displayName,
          lastNameEn: displayName.split(/\s+/).slice(1).join(" ") || "Owner",
          firstNameAr: displayName,
          lastNameAr: displayName,
          email,
          phone: input.phone,
          jobTitle: edition === "NURSE" ? (nurseKind === "AGENCY" ? "Agency owner" : "Nurse") : "Physician",
          employmentType: EmploymentType.FULL_TIME,
          clinicalSpecialty: specialty,
          hireDate: openedAt,
          salaryBase: 0,
          salaryCurrency: tenant.baseCurrency,
          userId: user.id,
        },
      });

      await tx.creditWallet.create({
        data: { tenantId: tenant.id, balance: 0, currency: tenant.baseCurrency, version: 0 },
      });

      const plan = await tx.plan.findUnique({ where: { key: planKey } });
      if (!plan) throw new BadRequestException("Plan not available in this environment");

      const interval = BillingInterval.MONTHLY;
      const price = await tx.planPrice.findFirst({
        where: { planId: plan.id, marketId: market.id, interval, validTo: null },
        orderBy: { priceVersion: "desc" },
      });

      const now = new Date();
      const periodEnd = addBillingPeriod(now, interval);
      const paidTrial = planKey === PlanKey.PRO || planKey === PlanKey.CLINIC || planKey === PlanKey.NURSE_PRO || planKey === PlanKey.NURSE_AGENCY;
      const trialPlan = paidTrial
        ? await tx.plan.findUnique({ where: { key: planKey === PlanKey.CLINIC || edition === "NURSE" ? planKey : PlanKey.PRO } })
        : null;

      let status: SubscriptionStatus = SubscriptionStatus.ACTIVE;
      let trialStartsAt: Date | null = null;
      let trialEndsAt: Date | null = null;
      let trialPlanId: string | null = null;
      if (paidTrial && trialPlan) {
        status = SubscriptionStatus.TRIALING;
        trialStartsAt = now;
        trialEndsAt = TrialEngineService.trialEndsAtForNewSignup(now, market.featureDefaults, null);
        trialPlanId = trialPlan.id;
      }

      const sub = await tx.subscription.create({
        data: {
          tenantId: tenant.id,
          planId: plan.id,
          planPriceId: price?.id ?? null,
          status,
          interval,
          clinicianSeats: 1,
          salesRepCode: tenant.salesRepCode,
          trialStartsAt,
          trialEndsAt,
          trialPlanId,
          activatedAt: status === SubscriptionStatus.ACTIVE ? now : null,
          currentPeriodStart: now,
          currentPeriodEnd: periodEnd,
        },
      });
      await tx.subscriptionEvent.create({
        data: {
          subscriptionId: sub.id,
          type: "created",
          toJson: { status, planKey, interval, source: input.onBehalfOfSalesRepId ? "sales_rep" : "public_signup" } as Prisma.InputJsonValue,
        },
      });

      await this.referralCodes.ensureForTenant(tenant.id, tx);
      await this.referralAttribution.attachAtSignup(tx, tenant.id, sub.id, input.referralCode);

      if (paidTrial) {
        await this.cohorts.tryAssignFounding(tx, {
          marketId: market.id,
          subscriptionId: sub.id,
          at: now,
        });
      }

      const visitFee = Number(tenant.defaultVisitFee);
      if (edition === "NURSE") {
        // KNSVC01/02: the service catalogue as HOME visit types with 30/30 travel buffers. They cannot be BOOKED until clinic.home_visits is effective (gates GHV1+GHV2).
        for (const svc of NURSE_SERVICE_CATALOGUE) {
          await tx.appointmentType.create({
            data: {
              tenantId: tenant.id,
              clinicId: clinic.id,
              nameEn: svc.nameEn,
              nameAr: svc.nameAr,
              durationMinutes: svc.durationMinutes,
              feeAmount: Math.round(visitFee * svc.feeFactor * 100) / 100,
              serviceLocation: ServiceLocation.HOME,
              bufferBeforeMin: DEFAULT_HOME_TRAVEL_BUFFER_MIN,
              bufferAfterMin: DEFAULT_HOME_TRAVEL_BUFFER_MIN,
            },
          });
        }
      }
      const typeSeeds = edition === "NURSE" ? [] : defaultAppointmentTypesForSpecialty(specialty);
      for (const seed of typeSeeds) {
        await tx.appointmentType.create({
          data: {
            tenantId: tenant.id,
            clinicId: clinic.id,
            nameEn: seed.nameEn,
            nameAr: seed.nameAr,
            durationMinutes: seed.durationMinutes,
            feeAmount: seedFeeAmount(seed, visitFee),
          },
        });
      }

      const weekJson = availabilityWeekFromClinicHours(openingTime, closingTime, weekendDays, timezone);
      await tx.clinicianAvailabilityTemplate.create({
        data: {
          tenantId: tenant.id,
          clinicId: clinic.id,
          clinicianId: user.id,
          weekJson,
          blockedJson: [],
        },
      });

      for (const t of MESSAGE_TEMPLATE_SEEDS) {
        await tx.messageTemplate.upsert({
          where: { tenantId_key_channel: { tenantId: tenant.id, key: t.key, channel: t.channel } },
          create: {
            tenantId: tenant.id,
            key: t.key,
            channel: t.channel,
            bodyEn: t.bodyEn,
            bodyAr: t.bodyAr,
          },
          update: {},
        });
      }

      const navPreset = PLAN_NAV_TAB_PRESETS[planKey];
      for (const role of [UserRole.GROUP_ADMIN, UserRole.PHYSICIAN, ...(edition === "NURSE" ? [UserRole.CLINIC_ADMIN, UserRole.RECEPTIONIST] : [])]) {
        await tx.tenantRoleNavTabGrant.create({
          data: {
            tenantId: tenant.id,
            role,
            tabKeys: [...navPreset] as unknown as Prisma.InputJsonValue,
          },
        });
      }
      await tx.userNavTabGrant.create({
        data: {
          tenantId: tenant.id,
          userId: user.id,
          tabKeys: [...navPreset] as unknown as Prisma.InputJsonValue,
        },
      });

      await ensureOnboardingProgress(tx, tenant.id);

      return {
        userId: user.id,
        tenantId: tenant.id,
        clinicId: clinic.id,
        planKey,
        marketCode: market.code,
        specialty,
        phone: input.phone,
        salesRepCode: tenant.salesRepCode,
        referralCode: tenant.referralCode,
        edition,
      };
    });
    if (input.legalAcceptances?.length) {
      await this.legal.recordMany(result.tenantId, result.userId, input.legalAcceptances);
    }
    return result;
  }
}