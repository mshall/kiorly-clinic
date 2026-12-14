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
import {
  isSelfReferral,
  normalizeOrgKey,
  normalizeReferrerCode,
  resolveReferralRewardMonths,
} from "./channels/referral-rewards.core";
import { DEFAULT_COMMERCIAL_PROGRAMS } from "./config/commercial-program-defaults.core";
import { buildSectorUndercutMatrix, EG_MARKET_SCAN_SEED_2026_12_14 } from "./config/egypt-undercut.core";
import { assertLeadAccess, leadListScope } from "./crm/lead-access.core";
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

  private async commercialSubject(user: JwtUser) {
    const rep = await this.prisma.salesRep.findUnique({ where: { userId: user.userId } });
    return {
      userId: user.userId,
      salesRepId: rep?.id ?? null,
      isPlatformSuperAdmin: isPlatformSuperAdmin(user),
    };
  }

  private async requireLeadAccess(user: JwtUser, leadId: string) {
    const lead = await this.prisma.bgLead.findUnique({ where: { id: leadId } });
    if (!lead) throw new NotFoundException("lead_not_found");
    const subject = await this.commercialSubject(user);
    const access = assertLeadAccess(subject, lead);
    if (!access.ok) throw new NotFoundException("lead_not_found");
    return lead;
  }

  async listLeads(
    user: JwtUser,
    query: { status?: BgLeadStatus; priority?: BgAcquisitionPriority; mine?: boolean; allPortfolios?: boolean },
  ) {
    this.requireCommercialOperator(user);
    const subject = await this.commercialSubject(user);
    // SEC-01: default to assigned portfolio. Platform may pass allPortfolios=true.
    const scope = leadListScope(subject, {
      allPortfolios: !!query.allPortfolios && subject.isPlatformSuperAdmin,
    });
    const where: {
      status?: BgLeadStatus;
      priority?: BgAcquisitionPriority;
      OR?: { ownerUserId?: string; ownerSalesRepId?: string }[];
    } = {};
    if (query.status) where.status = query.status;
    if (query.priority) where.priority = query.priority;
    if (!scope.unrestricted) {
      where.OR = [
        { ownerUserId: subject.userId },
        ...(subject.salesRepId ? [{ ownerSalesRepId: subject.salesRepId }] : []),
      ];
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
    const lead = await this.requireLeadAccess(user, leadId);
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
    await this.requireLeadAccess(user, leadId);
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
    if (body.leadId) await this.requireLeadAccess(user, body.leadId);
    const assessment = assessMigration(body);
    const connector = body.connectorId ? getConnector(body.connectorId) : listConnectors({ vertical: body.vertical })[0];
    // SEC-02: never stamp authorizedAccessAt from a client boolean — require durable attestation later.
    const project = await this.prisma.bgSwitchProject.create({
      data: {
        leadId: body.leadId,
        organizationName: body.organizationName,
        vertical: body.vertical,
        stage: assessment.recommendedStage as BgSwitchStage,
        complexity: assessment.complexity as BgMigrationComplexity,
        connectorId: connector?.id ?? "",
        assessmentJson: {
          input: { ...body, authorizedAccessConfirmed: false },
          result: assessment,
          clientClaimedAuthorization: !!body.authorizedAccessConfirmed,
        },
        blockersJson: assessment.blockers,
        authorizedAccessAt: null,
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
    if (isPlatformSuperAdmin(user)) {
      return this.prisma.bgSwitchProject.findMany({ orderBy: { updatedAt: "desc" }, take: 100 });
    }
    return this.prisma.bgSwitchProject.findMany({
      where: { createdBy: user.userId },
      orderBy: { updatedAt: "desc" },
      take: 100,
    });
  }

  async attestSwitchAuthorization(user: JwtUser, projectId: string) {
    this.requireCommercialOperator(user);
    const project = await this.requireSwitchProjectAccess(user, projectId);
    return this.prisma.bgSwitchProject.update({
      where: { id: project.id },
      data: { authorizedAccessAt: new Date() },
    });
  }

  async recordSwitchValidationEvidence(
    user: JwtUser,
    projectId: string,
    body: { criticalValidationFailures?: number },
  ) {
    this.requireCommercialOperator(user);
    if (!isPlatformSuperAdmin(user)) throw new ForbiddenException("validation_evidence_requires_platform_admin");
    await this.requireSwitchProjectAccess(user, projectId);
    return this.prisma.bgSwitchProject.update({
      where: { id: projectId },
      data: {
        validationEvidenceAt: new Date(),
        criticalValidationFailures: Math.max(0, Math.trunc(body.criticalValidationFailures ?? 0)),
      },
    });
  }

  private async requireSwitchProjectAccess(user: JwtUser, projectId: string) {
    const project = await this.prisma.bgSwitchProject.findUnique({ where: { id: projectId } });
    if (!project) throw new NotFoundException("switch_project_not_found");
    if (isPlatformSuperAdmin(user)) return project;
    if (project.createdBy === user.userId) return project;
    throw new NotFoundException("switch_project_not_found");
  }

  async markSwitchSuccess(user: JwtUser, projectId: string, providerAccepted: boolean) {
    this.requireCommercialOperator(user);
    const project = await this.requireSwitchProjectAccess(user, projectId);
    // Body boolean alone is insufficient: require stored authorization + validation evidence.
    if (!providerAccepted) throw new BadRequestException("provider_acceptance_required");
    const gate = canMarkMigrationSuccessful({
      stage: project.stage,
      criticalValidationFailures: project.criticalValidationFailures,
      providerAccepted: true,
      validationEvidencePresent: !!project.validationEvidenceAt,
      authorizedAccessRecordPresent: !!project.authorizedAccessAt,
    });
    if (!gate.ok) throw new BadRequestException(gate.reason);
    return this.prisma.bgSwitchProject.update({
      where: { id: projectId },
      data: {
        stage: BgSwitchStage.COMPLETE,
        percentComplete: 100,
        providerAcceptedAt: new Date(),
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

  /** §08A — read-only undercut matrix. Does NOT publish PlanPrice. */
  egyptUndercutMatrix() {
    return {
      cohortKey: "TEST_EG_UNDERCUT_20",
      published: false as const,
      rule: "floor(reference_minor * 80 / 100); free/trial excluded; grandfathered planPriceId frozen",
      matrix: buildSectorUndercutMatrix(EG_MARKET_SCAN_SEED_2026_12_14),
      candidates: EG_MARKET_SCAN_SEED_2026_12_14,
    };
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

  async listPartners(user: JwtUser) {
    this.requireCommercialOperator(user);
    // Platform + sales-scoped read: commercial operators may list partner orgs (no PHI).
    return this.prisma.bgPartner.findMany({
      orderBy: { createdAt: "desc" },
      take: 200,
      select: {
        id: true,
        legalName: true,
        displayName: true,
        category: true,
        tier: true,
        status: true,
        contactEmail: true,
        territoryId: true,
        createdAt: true,
      },
    });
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

  async listAmbassadors(user: JwtUser) {
    this.requireCommercialOperator(user);
    return this.prisma.bgAmbassador.findMany({
      orderBy: { createdAt: "desc" },
      take: 200,
      select: {
        id: true,
        fullName: true,
        profession: true,
        status: true,
        referralCode: true,
        territoryId: true,
        tenantId: true,
        createdAt: true,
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

  async listCustomerSuccessAccounts(user: JwtUser) {
    this.requireCommercialOperator(user);
    if (!isPlatformSuperAdmin(user)) throw new ForbiddenException("Platform admin required");
    return this.prisma.bgCustomerSuccessAccount.findMany({
      orderBy: [{ healthBand: "asc" }, { healthScore: "asc" }],
      take: 200,
      select: {
        id: true,
        tenantId: true,
        csmUserId: true,
        healthScore: true,
        healthBand: true,
        atRiskSince: true,
        renewalAt: true,
        updatedAt: true,
      },
    });
  }

  async attributeAcquisitionReferral(
    user: JwtUser,
    body: { referrerCode: string; referredOrgName: string; referrerTenantId?: string; referredLeadId?: string },
  ) {
    this.requireCommercialOperator(user);
    const referrerCode = normalizeReferrerCode(body.referrerCode);
    if (!referrerCode) throw new BadRequestException("referrer_code_required");
    const referredOrgKey = normalizeOrgKey(body.referredOrgName);
    if (!referredOrgKey) throw new BadRequestException("referred_org_required");
    // Anti-self-referral already present: same org cannot refer itself when referrerTenantId is set.
    if (body.referrerTenantId && isSelfReferral(body.referrerTenantId, referredOrgKey)) {
      throw new BadRequestException("self_referral_forbidden");
    }
    try {
      return await this.prisma.bgAcquisitionReferral.create({
        data: {
          referrerCode,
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

  async activateAcquisitionReferral(user: JwtUser, referralId: string, _ignoredClientCount?: number) {
    this.requireCommercialOperator(user);
    const referral = await this.prisma.bgAcquisitionReferral.findUnique({ where: { id: referralId } });
    if (!referral) throw new NotFoundException("referral_not_found");
    // SEC-04: derive activated count from authoritative DB rows — ignore client-supplied counts.
    const activatedCount = await this.prisma.bgAcquisitionReferral.count({
      where: {
        referrerCode: referral.referrerCode,
        status: { in: ["ACTIVATED", "REWARDED"] },
      },
    });
    // This activation will increment the count by 1 once updated.
    const reward = resolveReferralRewardMonths({ qualifiedActivatedReferrals: activatedCount + 1 });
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
    // SEC-04: client milestone events never mark lines EARNED — plan PENDING only.
    // Authoritative billing/activation workers earn milestones later.
    void body.events;
    const lines = buildCommissionLedger({
      totalCommissionMinor: body.totalCommissionMinor,
      events: [],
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
            status: "PENDING",
            earnedAt: null,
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
    const subject = await this.commercialSubject(user);
    const leadWhere = subject.isPlatformSuperAdmin
      ? {}
      : {
          OR: [
            { ownerUserId: subject.userId },
            ...(subject.salesRepId ? [{ ownerSalesRepId: subject.salesRepId }] : []),
          ],
        };
    const switchWhere = subject.isPlatformSuperAdmin ? {} : { createdBy: user.userId };
    const [byStatus, byVertical, switchByStage, commissionsPending] = await Promise.all([
      this.prisma.bgLead.groupBy({ by: ["status"], where: leadWhere, _count: true }),
      this.prisma.bgLead.groupBy({ by: ["vertical"], where: leadWhere, _count: true }),
      this.prisma.bgSwitchProject.groupBy({ by: ["stage"], where: switchWhere, _count: true }),
      this.prisma.bgCommissionEntry.aggregate({
        where: {
          status: { in: ["PENDING", "EARNED", "APPROVED"] },
          ...(subject.isPlatformSuperAdmin || !subject.salesRepId
            ? {}
            : { beneficiarySalesRepId: subject.salesRepId }),
        },
        _sum: { amountMinor: true },
      }),
    ]);
    return {
      leadsByStatus: byStatus,
      leadsByVertical: byVertical,
      switchByStage,
      commissionLiabilityMinor: commissionsPending._sum.amountMinor ?? 0,
      scope: subject.isPlatformSuperAdmin ? "platform" : "portfolio",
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
    branchCount?: number;
    approxRecordCount?: number;
    exportAvailable?: string;
    proposedWindow?: string;
    callbackPreference?: string;
  }) {
    // Public migration assessment: business fields only — never accept patient DB uploads here.
    const organizationKey = normalizeOrgKey(body.organizationName) || `public-${createHash("sha256").update(body.organizationName).digest("hex").slice(0, 12)}`;
    const existing = await this.prisma.bgLead.findUnique({ where: { organizationKey } });
    if (existing) return { leadId: existing.id, duplicate: true };

    const branchCount = Math.max(1, Math.min(500, body.branchCount ?? 1));
    const scored = scoreLead({
      vertical: body.vertical,
      organizationSizeBand: "UNKNOWN",
      digitalReadiness: "UNKNOWN",
      migrationComplexity: "UNKNOWN",
      estimatedMonthlyRevenuePotential: 0,
      branchCount,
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
        branchCount,
        estimatedPatientVolume: body.approxRecordCount ?? undefined,
        attributionJson: {
          assessmentKind: "MIGRATION_ASSESSMENT",
          exportAvailable: body.exportAvailable ?? "UNKNOWN",
          proposedWindow: body.proposedWindow ?? "",
          callbackPreference: body.callbackPreference ?? "",
          sourceSoftware: body.existingSystem ?? "",
        },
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
