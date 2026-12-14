import { ForbiddenException, Injectable } from "@nestjs/common";
import { UserRole } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { effectiveRoles, hasRole } from "../common/effective-roles";
import { FeatureFlagsService } from "../feature-flags/feature-flags-public";
import { approve, invalidateOnMaterialEdit, requiresChecker, type ApprovalRequest, type ThresholdPolicy } from "../enterprise/maker-checker.core";
import { recoveryNetAndDue } from "../enterprise/financial-integrity.core";
import { applyMarketingOptOut } from "./crm-opt-out.core";
import { partialDispense, pickFefoLot } from "./pharmacy-dispense.core";
import { listSelectable, resolveCheckoutDevice, type DevicePickerView } from "./pos-device-picker.core";
import { evaluateOp, type OutageState, type Op } from "./standalone-resilience.core";
import { estimateAdmission } from "./waiting-estimate.core";
import type { RecoveryEvent } from "./recovery-queue.core";
import { OPS_DEPTH_FLAG } from "./ops-depth-daily-close.service";

const FINANCE_ROLES: readonly string[] = [UserRole.GROUP_ADMIN, UserRole.FINANCE_OFFICER, UserRole.CLINIC_ADMIN];

/**
 * Stateless Enterprise Launch V2 fixture evaluators (synthetic bodies only — no DB writes).
 */
@Injectable()
export class OpsDepthLaunchFixturesService {
  constructor(private readonly flags: FeatureFlagsService) {}

  private tenantId(user: JwtUser): string {
    if (!user.tenantId) throw new ForbiddenException("Tenant required");
    return user.tenantId;
  }

  private assertFinance(user: JwtUser) {
    if (!effectiveRoles(user).some((r) => FINANCE_ROLES.includes(r as UserRole))) {
      throw new ForbiddenException("Finance role required");
    }
  }

  private assertAdmin(user: JwtUser) {
    if (!hasRole(user, UserRole.GROUP_ADMIN) && !hasRole(user, UserRole.CLINIC_ADMIN)) {
      throw new ForbiddenException("Admin role required");
    }
  }

  private async requireEnabled(tenantId: string) {
    if (!(await this.flags.isEnabled(tenantId, OPS_DEPTH_FLAG))) {
      throw new ForbiddenException({ code: "FEATURE_DISABLED", flag: OPS_DEPTH_FLAG });
    }
  }

  async evaluatePharmacyDispense(user: JwtUser, body: {
    sku: string;
    requestedQty: number;
    lots: Array<{ lotId: string; qtyOnHand: number; recalled: boolean; expiryMs: number }>;
    nowMs?: number;
  }) {
    this.assertAdmin(user);
    await this.requireEnabled(this.tenantId(user));
    const nowMs = body.nowMs ?? Date.now();
    let n = 0;
    return {
      fefo: pickFefoLot(body.lots, nowMs),
      dispense: partialDispense({
        sku: body.sku,
        requestedQty: body.requestedQty,
        lots: body.lots,
        nowMs,
        movementSeq: () => `syn-mv-${++n}`,
      }),
    };
  }

  async evaluatePosDevices(user: JwtUser, body: {
    view: DevicePickerView;
    kind: Parameters<typeof resolveCheckoutDevice>[1];
    cashierId: string;
    explicitDeviceId?: string | null;
    nowMs?: number;
  }) {
    this.assertAdmin(user);
    await this.requireEnabled(this.tenantId(user));
    const nowMs = body.nowMs ?? Date.now();
    return {
      selectable: listSelectable(body.view, body.kind, nowMs),
      resolved: resolveCheckoutDevice(body.view, body.kind, body.cashierId, body.explicitDeviceId ?? null, nowMs),
    };
  }

  async evaluateResilience(user: JwtUser, body: { state: OutageState; op: Op }) {
    this.assertAdmin(user);
    await this.requireEnabled(this.tenantId(user));
    return evaluateOp(body.state, body.op);
  }

  async evaluateCrmOptOut(
    user: JwtUser,
    body: {
      consent: Parameters<typeof applyMarketingOptOut>[0];
      queue: Parameters<typeof applyMarketingOptOut>[1];
      ledger: Parameters<typeof applyMarketingOptOut>[2];
    },
  ) {
    this.assertAdmin(user);
    await this.requireEnabled(this.tenantId(user));
    return applyMarketingOptOut(body.consent, body.queue, body.ledger);
  }

  async evaluateWaiting(
    user: JwtUser,
    body: {
      bookedTimeMs: number;
      samples: Array<{ bookedAtMs: number; admittedAtMs: number }>;
      nowMs: number;
      minimumSamples?: number;
    },
  ) {
    this.assertAdmin(user);
    await this.requireEnabled(this.tenantId(user));
    return estimateAdmission(body);
  }

  async evaluateIntegrity(user: JwtUser, body: { events: RecoveryEvent[] }) {
    this.assertFinance(user);
    await this.requireEnabled(this.tenantId(user));
    return recoveryNetAndDue(body.events);
  }

  async evaluateMakerChecker(user: JwtUser, body: {
    policy: ThresholdPolicy;
    action: ApprovalRequest["action"];
    amountMinor: number;
    currency: string;
    request?: ApprovalRequest;
    checkerUserId?: string;
    newPayloadHash?: string;
  }) {
    this.assertFinance(user);
    await this.requireEnabled(this.tenantId(user));
    const needs = requiresChecker(body.policy, body.action, body.amountMinor, body.currency);
    let request = body.request;
    if (request && body.checkerUserId) {
      request = approve(request, body.checkerUserId);
    }
    if (request && body.newPayloadHash) {
      request = invalidateOnMaterialEdit(request, body.newPayloadHash);
    }
    return { requiresChecker: needs, request: request ?? null };
  }
}
