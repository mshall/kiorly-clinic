import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { providers } from "@kiorly/engines";
import { UserRole } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import type { JwtUser } from "../auth/jwt-user";
import { hasAnyRoleInSet } from "../common/effective-roles";
import { PrismaService } from "../prisma/prisma.service";
import { ClinicProviderHost } from "./provider-host.service";

/**
 * E34 Insurance and Claims: eligibility check and claim submission through the shared insurance port. OFF by default (PROVIDER_INSURANCE_ENABLED, routes 404).
 * ADDITIVE and ADVISORY: the Clinic's own claim batches (MN-05) are not read or changed; nothing here writes a claim or invoice row. Every answer carries its
 * provenance: with no provider configured it is the deterministic fixture and says SIMULATED, so a SIMULATED approval must never be shown as a real one.
 * FIXTURE_TESTED only: no insurer connection exists until a signed integration (insurer contract) is configured per organisation.
 */
const ROLES: ReadonlySet<UserRole> = new Set([UserRole.GROUP_ADMIN, UserRole.CLINIC_ADMIN, UserRole.FINANCE_OFFICER, UserRole.BRANCH_MANAGER]);
const REF = /^[A-Za-z0-9._:-]{1,64}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export type EligibilityBody = { payerCompanyId: string; memberId: string; serviceDate: string };
export type SubmitClaimBody = EligibilityBody & { claimRef: string; items: Array<{ code: string; amountMinor: number }> };

@Injectable()
export class InsuranceProviderService {
  constructor(private readonly host: ClinicProviderHost, private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  private async ctx(user: JwtUser, b: EligibilityBody) {
    const tenantId = user.tenantId;
    if (!tenantId) throw new ForbiddenException("Organisation context required");
    if (!hasAnyRoleInSet(user, ROLES)) throw new ForbiddenException("Not allowed to use insurance services");
    if (!REF.test(String(b?.memberId ?? "")) || !DATE.test(String(b?.serviceDate ?? ""))) throw new BadRequestException("memberId and serviceDate (YYYY-MM-DD) are required");
    const payer = await this.prisma.payerCompany.findFirst({ where: { id: String(b.payerCompanyId ?? ""), tenantId, active: true }, select: { id: true } });
    if (!payer) throw new NotFoundException("Payer not found");
    return { tenantId, payerRef: payer.id };
  }

  async eligibility(user: JwtUser, b: EligibilityBody) {
    const { tenantId, payerRef } = await this.ctx(user, b);
    const key = `elig-${payerRef}-${b.memberId}-${b.serviceDate}`;
    const r = await this.host.host.call(providers.insurance.insuranceFamily, { orgId: tenantId, actor: user.userId }, "checkEligibility", (p) => p.checkEligibility({ idempotencyKey: key, payerRef, memberId: b.memberId, serviceDate: b.serviceDate }), { idempotencyKey: key });
    await this.audit.recordEvent({ tenantId, actorId: user.userId, clinicId: null, action: "INSURANCE_ELIGIBILITY_CHECKED", resource: "PayerCompany", resourceId: payerRef, metadata: { eligible: r.value.eligible, provenance: r.provenance, adapter: r.adapterId } });
    return { ...r.value, provenance: r.provenance, adapterId: r.adapterId, mode: r.mode };
  }

  async submitClaim(user: JwtUser, b: SubmitClaimBody) {
    const { tenantId, payerRef } = await this.ctx(user, b);
    if (!REF.test(String(b.claimRef ?? ""))) throw new BadRequestException("claimRef is required");
    const items = Array.isArray(b.items) ? b.items : [];
    if (!items.length || items.length > 200 || items.some((i) => typeof i?.code !== "string" || !REF.test(i.code) || !Number.isInteger(i.amountMinor) || i.amountMinor <= 0)) throw new BadRequestException("items must be 1-200 lines with a code and a positive whole amountMinor");
    const key = `claim-${b.claimRef}`; // the caller's business key: a retry of the same claim never submits twice
    const r = await this.host.host.call(providers.insurance.insuranceFamily, { orgId: tenantId, actor: user.userId }, "submitClaim", (p) => p.submitClaim({ idempotencyKey: key, payerRef, memberId: b.memberId, claimRef: b.claimRef, currency: "EGP", serviceDate: b.serviceDate, items }), { idempotencyKey: key });
    await this.audit.recordEvent({ tenantId, actorId: user.userId, clinicId: null, action: "INSURANCE_CLAIM_SUBMITTED", resource: "PayerCompany", resourceId: payerRef, metadata: { claimRef: b.claimRef, status: r.value.status, provenance: r.provenance, adapter: r.adapterId, lines: items.length } });
    return { ...r.value, provenance: r.provenance, adapterId: r.adapterId, mode: r.mode };
  }
}
