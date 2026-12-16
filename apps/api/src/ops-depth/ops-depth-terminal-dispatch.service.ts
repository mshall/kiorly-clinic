import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import type { JwtUser } from "../auth/jwt-user";
import { AuditService } from "../audit/audit.service";
import { canHandlePatientMoney } from "../billing/patient-money";
import { SHIFT_STATUS } from "../billing/cashier-shift";
import { fetchClinicScopeIds } from "../common/clinic-scope";
import { FeatureFlagsService } from "../feature-flags/feature-flags-public";
import { PrismaService } from "../prisma/prisma.service";
import type { DevicePickerView } from "./pos-device-picker.core";
import { authorizeTerminalDispatch, refusalStatus } from "./terminal-dispatch-guard.core";

export const TERMINAL_DISPATCH_FLAG = "clinic.terminal_dispatch_guard_v1";

export type TerminalDispatchBody = {
  dispatchId: string;
  clinicId: string;
  /** Optional; when omitted the clinic's open shift is used. */
  shiftId?: string;
  cashierId: string;
  amountMinor: number;
  currency: string;
  deviceId: string;
  registerId: string;
  /** Gateway's device registry snapshot (the product has no device registry yet; hardware proof is out of scope). */
  deviceView: DevicePickerView;
  nowMs?: number;
};

/**
 * Authorises (or refuses with an explicit code) a payment dispatch to a terminal. It never calls a payment provider: a refusal means zero provider calls
 * by construction, and an authorisation is a decision the terminal gateway must present before it charges. Every decision is audited (no card data, no PHI).
 */
@Injectable()
export class OpsDepthTerminalDispatchService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly flags: FeatureFlagsService,
    private readonly audit: AuditService,
  ) {}

  async authorize(user: JwtUser, body: TerminalDispatchBody) {
    if (!user.tenantId) throw new ForbiddenException({ code: "TENANT_MISMATCH", message: "Tenant required" });
    const tenantId = user.tenantId;
    if (!(await this.flags.isEnabled(tenantId, TERMINAL_DISPATCH_FLAG))) throw new ForbiddenException({ code: "FEATURE_DISABLED", flag: TERMINAL_DISPATCH_FLAG });

    // Cross-tenant ids are indistinguishable from unknown ones (no existence leak).
    const clinic = body?.clinicId ? await this.prisma.clinic.findFirst({ where: { id: body.clinicId, tenantId }, select: { id: true, tenantId: true } }) : null;
    if (!clinic) throw new NotFoundException({ code: "CLINIC_NOT_FOUND", message: "Clinic not found" });

    const shift = body.shiftId
      ? await this.prisma.cashierShift.findFirst({ where: { id: body.shiftId, tenantId }, select: { id: true, status: true, clinicId: true, tenantId: true, openedBy: true, currency: true } })
      : await this.prisma.cashierShift.findFirst({ where: { tenantId, clinicId: clinic.id, status: SHIFT_STATUS.OPEN }, select: { id: true, status: true, clinicId: true, tenantId: true, openedBy: true, currency: true } });
    const scope = await fetchClinicScopeIds(this.prisma, tenantId, user);

    const decision = authorizeTerminalDispatch({
      dispatchId: body.dispatchId,
      declaredCashierId: body.cashierId,
      amountMinor: body.amountMinor,
      currency: body.currency,
      principal: { userId: user.userId, tenantId, canHandleMoney: canHandlePatientMoney(user) },
      clinic,
      clinicScopeIds: scope,
      shift,
      device: { view: body.deviceView ?? { devices: [], defaultByCashier: {} }, deviceId: body.deviceId, registerId: body.registerId, nowMs: body.nowMs ?? Date.now() },
    });

    const meta = {
      dispatchId: typeof body.dispatchId === "string" ? body.dispatchId.slice(0, 100) : null,
      shiftId: shift?.id ?? null,
      cashierId: typeof body.cashierId === "string" ? body.cashierId.slice(0, 100) : null,
      deviceId: typeof body.deviceId === "string" ? body.deviceId.slice(0, 100) : null,
      amountMinor: typeof body.amountMinor === "number" && Number.isSafeInteger(body.amountMinor) ? body.amountMinor : null,
      currency: typeof body.currency === "string" ? body.currency.slice(0, 3).toUpperCase() : null,
      providerCalls: 0,
    };
    await this.audit.recordEvent({
      tenantId,
      actorId: user.userId,
      clinicId: clinic.id,
      action: decision.ok ? "TERMINAL_DISPATCH_AUTHORISED" : "TERMINAL_DISPATCH_REFUSED",
      resource: "CashierShift",
      resourceId: shift?.id ?? null,
      metadata: decision.ok ? meta : { ...meta, code: decision.code, stage: decision.stage },
    });

    if (decision.ok) return decision;
    const status = refusalStatus(decision.code);
    const payload = { code: decision.code, stage: decision.stage, message: decision.code, providerCalls: 0 };
    throw status === 400 ? new BadRequestException(payload) : status === 403 ? new ForbiddenException(payload) : new ConflictException(payload);
  }
}
