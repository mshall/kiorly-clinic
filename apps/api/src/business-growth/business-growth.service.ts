import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  BgAcquisitionPriority,
  BgHealthcareVertical,
  BgLeadStatus,
  BgMigrationComplexity,
  BgPartnerStatus,
  BgPartnerTier,
  BgSwitchStage,
  UserRole,
} from "@prisma/client";
import { createHash, randomBytes } from "node:crypto";
import type { JwtUser } from "../auth/jwt-user";
import { hasRole } from "../common/effective-roles";
import { isPlatformSuperAdmin } from "../common/platform-super-admin";
import { PrismaService } from "../prisma/prisma.service";
import { computeClinicBusinessRoi, computePharmacyBusinessRoi, type ClinicBusinessRoiInput, type PharmacyBusinessRoiInput } from "./analytics/business-roi.core";
import { BUSINESS_GROWTH_FLAG } from "./business-growth.constants";
import { buildCommissionLedger } from "./channels/commission-milestones.core";
import { isSelfReferral, normalizeOrgKey, resolveReferralRewardMonths } from "./channels/referral-rewards.core";
import { DEFAULT_COMMERCIAL_PROGRAMS } from "./config/commercial-program-defaults.core";
import { scoreLead } from "./crm/lead-scoring.core";
import { scoreCustomerHealth, type CustomerHealthInput } from "./success/customer-health.core";
import { listConnectors, getConnector } from "./switch/connector-registry.core";
import { assessMigration, canMarkMigrationSuccessful, type SwitchAssessmentInput } from "./switch/migration-assessment.core";

export type CreateLeadInput = {
  organizationName: string;
  organizationNameAr?: string;
  vertical: BgHealthcareVertical;
  specialty?: string;
  city?: string;
  district?: string;
  branchCount?: number;
  employeeCount?: number;
  doctorCount?: number;
  estimatedPatientVolume?: number;
  businessMaturity?: string;
  existingSystem?: string;
  digitalReadiness?: "PAPER" | "EXCEL" | "DESKTOP_LEGACY" | "MODERN_SAAS" | "UNKNOWN";
  migrationComplexity?: BgMigrationComplexity;
  estimatedRevenuePotential?: number;
  marketplaceReadiness?: string;
  source?: string;
  sourceCampaign?: string;
  territoryId?: string;
  ownerSalesRepId?: string;
  contact?: { fullName: string; title?: string; email?: string; phone?: string; isDecisionMaker?: boolean };
  decisionMakerReached?: boolean;
};

@Injectable()
export class BusinessGrowthService {
  constructor(private readonly prisma: PrismaService) {}

  requireCommercialOperator(user: JwtUser) {
    if (isPlatformSuperAdmin(user)) return;
    if (hasRole(user, UserRole.SALES_REP)) return;
    throw new ForbiddenException("Commercial operator role required");
  }

  /** CRM never grants patient/clinical access — operators are platform/sales only. */
  assertNoPhiSurface(): { patientAccess: false; clinicalAccess: false } {
    return { patientAccess: false, clinicalAccess: false };
  }

  async status(user: JwtUser) {
    this.requireCommercialOperator(user);
    const [leads, switchOpen, partners, csAtRisk] = await Promise.all([
      this.prisma.bgLead.count(),
      this.prisma.bgSwitchProject.count({ where: { stage: { notIn: ["COMPLETE", "BLOCKED"] } } }),
      this.prisma.bgPartner.count({ where: { status: BgPartnerStatus.ACTIVE } }),
      this.prisma.bgCustomerSuccessAccount.count({ where: { healthBand: { in: ["AT_RISK", "CRITICAL"] } } }),
    ]);
    return {
      flag: BUSINESS_GROWTH_FLAG,
      phiBoundary: this.assertNoPhiSurface(),
      marketplaceIndependent: true,
      counts: { leads, openSwitchProjects: switchOpen, activePartners: partners, csAtRisk },
      programDefaultsVersion: DEFAULT_COMMERCIAL_PROGRAMS.version,
    };
  }

  async createLead(user: JwtUser, input: CreateLeadInput) {
    this.requireCommercialOperator(user);
    const organizationKey = normalizeOrgKey(input.organizationName);
    if (!organizationKey) throw new BadRequestException("organization_name_required");

    const existing = await this.prisma.bgLead.findUnique({ where: { organizationKey } });
    if (existing) throw new ConflictException({ code: "LEAD_DUPLICATE", leadId: existing.id });

    const scored = scoreLead({
      vertical: input.vertical,
      organizationSizeBand:
        (input.branchCount ?? 1) >= 10 || (input.employeeCount ?? 0) >= 100
          ? "ENTERPRISE"
          : (input.employeeCount ?? 0) >= 30 || (input.branchCount ?? 1) >= 3
            ? "MEDIUM"
            : (input.doctorCount ?? 0) <= 1 && (input.branchCount ?? 1) <= 1
              ? "SOLO"
              : "SMALL",
      digitalReadiness: input.digitalReadiness ?? "UNKNOWN",
      migrationComplexity: input.migrationComplexity ?? "UNKNOWN",
      estimatedMonthlyRevenuePotential: input.estimatedRevenuePotential ?? 0,
      branchCount: input.branchCount ?? 1,
      decisionMakerReached: !!input.decisionMakerReached || !!input.contact?.isDecisionMaker,
      marketplaceInterest:
        input.marketplaceReadiness === "READY"
          ? "OPTIONAL"
          : input.marketplaceReadiness === "REQUIRED"
            ? "REQUIRED_BY_PROSPECT"
            : "UNKNOWN",
    });

    const lead = await this.prisma.bgLead.create({
      data: {
        organizationName: input.organizationName.trim(),
        organizationNameAr: input.organizationNameAr?.trim() ?? "",
        organizationKey,
        vertical: input.vertical,
        specialty: input.specialty ?? "",
        status: BgLeadStatus.IDENTIFIED,
        priority: scored.priority as BgAcquisitionPriority,
        score: scored.score,
        scoreJson: scored,
        territoryId: input.territoryId,
        ownerUserId: user.userId,
        ownerSalesRepId: input.ownerSalesRepId,
        source: input.source ?? "MANUAL",
        sourceCampaign: input.sourceCampaign,
        city: input.city ?? "",
        district: input.district ?? "",
        branchCount: input.branchCount ?? 1,
        employeeCount: input.employeeCount,
        doctorCount: input.doctorCount,
        estimatedPatientVolume: input.estimatedPatientVolume,
        businessMaturity: input.businessMaturity ?? "UNKNOWN",
        existingSystem: input.existingSystem ?? "",
        digitalReadiness: input.digitalReadiness ?? "UNKNOWN",
        migrationComplexity: input.migrationComplexity,
        estimatedRevenuePotential: input.estimatedRevenuePotential,
        marketplaceReadiness: input.marketplaceReadiness ?? "UNKNOWN",
        createdBy: user.userId,
        contacts: input.contact
          ? {
              create: {
                fullName: input.contact.fullName,
                title: input.contact.title ?? "",
                email: input.contact.email,
                phone: input.contact.phone,
                isDecisionMaker: !!input.contact.isDecisionMaker,
              },
            }
          : undefined,
      },
      include: { contacts: true },
    });

    await this.recordAudit(user.userId, "LEAD_CREATED", "BgLead", lead.id, null, { id: lead.id, organizationKey });
    // Domain events for platform CRM are recorded in BgAuditEvent until a non-tenant outbox lane exists
    // (OutboxEvent currently requires a Tenant FK — do not invent a fake tenant).
    return lead;
  }

  async listLeads(user: JwtUser, query: { status?: BgLeadStatus; priority?: BgAcquisitionPriority; mine?: boolean }) {
    this.requireCommercialOperator(user);
    const where: {
      status?: BgLeadStatus;
      priority?: BgAcquisitionPriority;
      OR?: { ownerUserId?: string; ownerSalesRepId?: string }[];
    } = {};
    if (query.status) where.status = query.status;
    if (query.priority) where.priority = query.priority;
    if (query.mine) {
      const rep = await this.prisma.salesRep.findUnique({ where: { userId: user.userId } });
      where.OR = [{ ownerUserId: user.userId }, ...(rep ? [{ ownerSalesRepId: rep.id }] : [])];
    }
    return this.prisma.bgLead.findMany({
      where,
      orderBy: [{ priority: "asc" }, { score: "desc" }, { updatedAt: "desc" }],
      take: 100,
      include: { contacts: { take: 3 }, territory: true },
    });
  }

  async updateLeadStatus(user: JwtUser, leadId: string, status: BgLeadStatus, lostReason?: string) {
    this.requireCommercialOperator(user);
    const lead = await this.prisma.bgLead.findUnique({ where: { id: leadId } });
    if (!lead) throw new NotFoundException("lead_not_found");
    const updated = await this.prisma.bgLead.update({
      where: { id: leadId },
      data: { status, lostReason: status === "LOST" ? lostReason ?? lead.lostReason : lead.lostReason },
    });
    await this.recordAudit(user.userId, "LEAD_STATUS_CHANGED", "BgLead", leadId, { status: lead.status }, { status });
    return updated;
  }

  async addActivity(
    user: JwtUser,
    leadId: string,
    body: { kind: string; subject?: string; body?: string; outcome?: string; scheduledAt?: string },
  ) {
    this.requireCommercialOperator(user);
    const lead = await this.prisma.bgLead.findUnique({ where: { id: leadId } });
    if (!lead) throw new NotFoundException("lead_not_found");
    return this.prisma.bgLeadActivity.create({
      data: {
        leadId,
        kind: body.kind,
        subject: body.subject ?? "",
        body: body.body ?? "",
        outcome: body.outcome ?? "",
        scheduledAt: body.scheduledAt ? new Date(body.scheduledAt) : null,
        createdBy: user.userId,
      },
    });
  }

  async ensureEgyptTerritoryTemplates(user: JwtUser) {
    this.requireCommercialOperator(user);
    if (!isPlatformSuperAdmin(user)) throw new ForbiddenException("Platform admin required");
    const created = [];
    for (const name of DEFAULT_COMMERCIAL_PROGRAMS.egyptTerritoryTemplates) {
      const key = normalizeOrgKey(`eg-template-${name}`);
      const existing = await this.prisma.bgTerritory.findFirst({ where: { nameEn: name, isTemplate: true } });
      if (existing) continue;
      created.push(
        await this.prisma.bgTerritory.create({
          data: {
            countryCode: "EG",
            region: "Egypt",
            city: name,
            nameEn: name,
            nameAr: name,
            isTemplate: true,
            networkTargets: DEFAULT_COMMERCIAL_PROGRAMS.networkReadinessTargets,
          },
        }),
      );
      void key;
    }
    return { created: created.length, templates: DEFAULT_COMMERCIAL_PROGRAMS.egyptTerritoryTemplates };
  }

  async listTerritories(user: JwtUser) {
    this.requireCommercialOperator(user);
    return this.prisma.bgTerritory.findMany({ orderBy: [{ countryCode: "asc" }, { city: "asc" }], take: 200 });
  }

  async createSwitchAssessment(user: JwtUser, body: SwitchAssessmentInput & { organizationName: string; vertical: BgHealthcareVertical; leadId?: string; connectorId?: string }) {
    this.requireCommercialOperator(user);
    const assessment = assessMigration(body);
    const connector = body.connectorId ? getConnector(body.connectorId) : listConnectors({ vertical: body.vertical })[0];
    const project = await this.prisma.bgSwitchProject.create({
      data: {
        leadId: body.leadId,
        organizationName: body.organizationName,
        vertical: body.vertical,
        stage: assessment.recommendedStage as BgSwitchStage,
        complexity: assessment.complexity as BgMigrationComplexity,
        connectorId: connector?.id ?? "",
        assessmentJson: { input: body, result: assessment },
        blockersJson: assessment.blockers,
        authorizedAccessAt: body.authorizedAccessConfirmed ? new Date() : null,
        createdBy: user.userId,
      },
    });
    await this.recordAudit(user.userId, "MIGRATION_ASSESSMENT_COMPLETED", "BgSwitchProject", project.id, null, {
      complexity: project.complexity,
      stage: project.stage,
    });
    return { project, assessment, connector };
  }

  async listSwitchProjects(user: JwtUser) {
    this.requireCommercialOperator(user);
    return this.prisma.bgSwitchProject.findMany({ orderBy: { updatedAt: "desc" }, take: 100 });
  }

  async markSwitchSuccess(user: JwtUser, projectId: string, providerAccepted: boolean) {
    this.requireCommercialOperator(user);
    const project = await this.prisma.bgSwitchProject.findUnique({ where: { id: projectId } });
    if (!project) throw new NotFoundException("switch_project_not_found");
    const gate = canMarkMigrationSuccessful({
      stage: project.stage,
      criticalValidationFailures: project.criticalValidationFailures,
      providerAccepted,
    });
    if (!gate.ok) throw new BadRequestException(gate.reason);
    return this.prisma.bgSwitchProject.update({
      where: { id: projectId },
      data: {
        stage: BgSwitchStage.COMPLETE,
        percentComplete: 100,
        providerAcceptedAt: providerAccepted ? new Date() : project.providerAcceptedAt,
        completedAt: new Date(),
      },
    });
  }

  listConnectors(vertical?: string, sourceKind?: string) {
    return listConnectors({ vertical, sourceKind });
  }

  programDefaults() {
    return DEFAULT_COMMERCIAL_PROGRAMS;
  }

  async publishProgramConfig(user: JwtUser, marketId: string | null, payload: unknown) {
    this.requireCommercialOperator(user);
    if (!isPlatformSuperAdmin(user)) throw new ForbiddenException("Platform admin required");
    const latest = await this.prisma.bgCommercialConfig.findFirst({
      where: { marketId },
      orderBy: { version: "desc" },
    });
    const version = (latest?.version ?? 0) + 1;
    return this.prisma.bgCommercialConfig.create({
      data: {
        marketId,
        version,
        status: "PUBLISHED",
        payloadJson: (payload as object) ?? DEFAULT_COMMERCIAL_PROGRAMS,
        effectiveFrom: new Date(),
        createdBy: user.userId,
      },
    });
  }

  clinicRoi(input: ClinicBusinessRoiInput) {
    return computeClinicBusinessRoi(input);
  }

  pharmacyRoi(input: PharmacyBusinessRoiInput) {
    return computePharmacyBusinessRoi(input);
  }

  async createPartner(user: JwtUser, body: { legalName: string; displayName: string; category: string; contactEmail?: string; territoryId?: string }) {
    this.requireCommercialOperator(user);
    if (!isPlatformSuperAdmin(user)) throw new ForbiddenException("Platform admin required");
    return this.prisma.bgPartner.create({
      data: {
        legalName: body.legalName,
        displayName: body.displayName,
        category: body.category,
        tier: BgPartnerTier.REGISTERED,
        status: BgPartnerStatus.APPLIED,
        contactEmail: body.contactEmail,
        territoryId: body.territoryId,
        createdBy: user.userId,
      },
    });
  }

  async createAmbassador(user: JwtUser, body: { fullName: string; profession: string; territoryId?: string; tenantId?: string }) {
    this.requireCommercialOperator(user);
    if (!isPlatformSuperAdmin(user)) throw new ForbiddenException("Platform admin required");
    const referralCode = `AMB-${randomBytes(4).toString("hex").toUpperCase()}`;
    return this.prisma.bgAmbassador.create({
      data: {
        fullName: body.fullName,
        profession: body.profession,
        territoryId: body.territoryId,
        tenantId: body.tenantId,
        referralCode,
        createdBy: user.userId,
      },
    });
  }

  async attributeAcquisitionReferral(
    user: JwtUser,
    body: { referrerCode: string; referredOrgName: string; referrerTenantId?: string; referredLeadId?: string },
  ) {
    this.requireCommercialOperator(user);
    const referredOrgKey = normalizeOrgKey(body.referredOrgName);
    if (!referredOrgKey) throw new BadRequestException("referred_org_required");
    if (body.referrerTenantId && isSelfReferral(body.referrerTenantId, referredOrgKey)) {
      throw new BadRequestException("self_referral_forbidden");
    }
    try {
      return await this.prisma.bgAcquisitionReferral.create({
        data: {
          referrerCode: body.referrerCode,
          referrerTenantId: body.referrerTenantId,
          referredOrgName: body.referredOrgName,
          referredOrgKey,
          referredLeadId: body.referredLeadId,
          attributionExpiresAt: new Date(Date.now() + 90 * 86_400_000),
        },
      });
    } catch {
      throw new ConflictException("referral_duplicate");
    }
  }

  async activateAcquisitionReferral(user: JwtUser, referralId: string, activatedCountForReferrer: number) {
    this.requireCommercialOperator(user);
    const reward = resolveReferralRewardMonths({ qualifiedActivatedReferrals: activatedCountForReferrer });
    return this.prisma.bgAcquisitionReferral.update({
      where: { id: referralId },
      data: {
        status: "ACTIVATED",
        activatedAt: new Date(),
        rewardMonths: reward.freeMonths,
        rewardStatus: reward.freeMonths > 0 ? "PENDING_APPROVAL" : "NONE",
      },
    });
  }

  async planCommission(
    user: JwtUser,
    body: {
      totalCommissionMinor: number;
      opportunityId?: string;
      tenantId?: string;
      beneficiarySalesRepId?: string;
      events?: { key: "FIRST_PAYMENT" | "ACTIVATION" | "DAY_90_RETAINED"; occurredAt: string }[];
    },
  ) {
    this.requireCommercialOperator(user);
    const lines = buildCommissionLedger({
      totalCommissionMinor: body.totalCommissionMinor,
      events: (body.events ?? []).map((e) => ({ key: e.key, occurredAt: new Date(e.occurredAt) })),
    });
    const created = [];
    for (const line of lines) {
      created.push(
        await this.prisma.bgCommissionEntry.create({
          data: {
            opportunityId: body.opportunityId,
            tenantId: body.tenantId,
            beneficiarySalesRepId: body.beneficiarySalesRepId,
            milestoneKey: line.key,
            portionPercent: line.portionPercent,
            amountMinor: line.amountMinor,
            status: line.status === "EARNED" ? "EARNED" : "PENDING",
            earnedAt: line.earnedAt,
          },
        }),
      );
    }
    return created;
  }

  async upsertCustomerSuccess(user: JwtUser, tenantId: string, healthInput: CustomerHealthInput, csmUserId?: string) {
    this.requireCommercialOperator(user);
    if (!isPlatformSuperAdmin(user)) throw new ForbiddenException("Platform admin required");
    const health = scoreCustomerHealth(healthInput);
    return this.prisma.bgCustomerSuccessAccount.upsert({
      where: { tenantId },
      create: {
        tenantId,
        csmUserId,
        healthScore: health.score,
        healthBand: health.band,
        healthSignalsJson: health.signals,
        atRiskSince: health.band === "AT_RISK" || health.band === "CRITICAL" ? new Date() : null,
      },
      update: {
        csmUserId,
        healthScore: health.score,
        healthBand: health.band,
        healthSignalsJson: health.signals,
        atRiskSince: health.band === "AT_RISK" || health.band === "CRITICAL" ? new Date() : null,
      },
    });
  }

  async analyticsSummary(user: JwtUser) {
    this.requireCommercialOperator(user);
    const [byStatus, byVertical, switchByStage, commissionsPending] = await Promise.all([
      this.prisma.bgLead.groupBy({ by: ["status"], _count: true }),
      this.prisma.bgLead.groupBy({ by: ["vertical"], _count: true }),
      this.prisma.bgSwitchProject.groupBy({ by: ["stage"], _count: true }),
      this.prisma.bgCommissionEntry.aggregate({
        where: { status: { in: ["PENDING", "EARNED", "APPROVED"] } },
        _sum: { amountMinor: true },
      }),
    ]);
    return {
      leadsByStatus: byStatus,
      leadsByVertical: byVertical,
      switchByStage,
      commissionLiabilityMinor: commissionsPending._sum.amountMinor ?? 0,
      definitions: {
        registeredProvider: "BgLead or Tenant signup",
        activatedProvider: "OnboardingProgress.activatedAt set",
        payingProvider: "Subscription ACTIVE with successful payment",
        marketplaceEnabledProvider: "Optional Kiorly marketplace flag — independent of Business CRM",
      },
    };
  }

  publicSwitchLandingCopy() {
    return {
      brand: "Kiorly for Business",
      product: "Kiorly Switch",
      headlineEn: "Switch your system. Keep your business running.",
      headlineAr: "انقل شغلك لكيورلي، من غير ما تبدأ من الصفر.",
      bodyEn:
        "Kiorly Switch assesses your legacy system, migrates authorised data safely, trains your team, and keeps cutover under your control. Marketplace stays optional.",
      bodyAr: "كيورلي سويتش يقيّم نظامك الحالي وينقل بياناتك المصرّح بها بأمان ويدرب فريقك مع بقاء التحكم لديك. المشاركة في السوق اختيارية.",
      ctas: [
        { id: "assessment", en: "Request Free System Assessment", ar: "اطلب تقييماً مجانياً للنظام" },
        { id: "demo", en: "Book a Demo", ar: "احجز عرضاً توضيحياً" },
        { id: "migration", en: "Start Your Migration", ar: "ابدأ النقل" },
        { id: "roi", en: "Calculate Your ROI", ar: "احسب العائد" },
        { id: "specialist", en: "Talk to a Migration Specialist", ar: "تحدث مع أخصائي النقل" },
      ],
      disclaimers: [
        "Standard migration eligibility is configurable and requires lawful exports or authorised access.",
        "No patient databases via public marketing forms.",
        "Estimated ROI is not a guarantee.",
      ],
    };
  }

  async publicQualification(body: {
    organizationName: string;
    vertical: BgHealthcareVertical;
    city?: string;
    contactName?: string;
    contactPhone?: string;
    existingSystem?: string;
  }) {
    // Public form: minimal business fields only — never accept patient DB uploads here.
    const organizationKey = normalizeOrgKey(body.organizationName) || `public-${createHash("sha256").update(body.organizationName).digest("hex").slice(0, 12)}`;
    const existing = await this.prisma.bgLead.findUnique({ where: { organizationKey } });
    if (existing) return { leadId: existing.id, duplicate: true };

    const scored = scoreLead({
      vertical: body.vertical,
      organizationSizeBand: "UNKNOWN",
      digitalReadiness: "UNKNOWN",
      migrationComplexity: "UNKNOWN",
      estimatedMonthlyRevenuePotential: 0,
      branchCount: 1,
      decisionMakerReached: false,
      marketplaceInterest: "UNKNOWN",
    });

    const lead = await this.prisma.bgLead.create({
      data: {
        organizationName: body.organizationName.trim(),
        organizationKey,
        vertical: body.vertical,
        status: BgLeadStatus.IDENTIFIED,
        priority: scored.priority as BgAcquisitionPriority,
        score: scored.score,
        scoreJson: scored,
        city: body.city ?? "",
        existingSystem: body.existingSystem ?? "",
        source: "PUBLIC_SWITCH_FORM",
        createdBy: "public",
        contacts: body.contactName
          ? { create: { fullName: body.contactName, phone: body.contactPhone, contactPermission: "FORM_SUBMITTED" } }
          : undefined,
      },
    });
    return { leadId: lead.id, duplicate: false };
  }

  private async recordAudit(
    actorUserId: string,
    action: string,
    entityType: string,
    entityId: string,
    beforeJson: unknown,
    afterJson: unknown,
  ) {
    await this.prisma.bgAuditEvent.create({
      data: {
        actorUserId,
        action,
        entityType,
        entityId,
        beforeJson: beforeJson as object | undefined,
        afterJson: afterJson as object | undefined,
      },
    });
  }
}
