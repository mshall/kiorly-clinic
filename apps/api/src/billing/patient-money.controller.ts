import { BadRequestException, Body, Controller, ForbiddenException, Get, Param, Post, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { PaymentMethod } from "@prisma/client";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import type { JwtUser } from "../auth/jwt-user";
import { requireTenantId } from "../auth/require-tenant";
import { EntitlementGuard } from "../entitlements/entitlement.guard";
import { RequiresEntitlement } from "../entitlements/requires-entitlement.decorator";
import { DepositSettlementService } from "./deposit-settlement.service";
import { MarketplaceDepositsService } from "./kiorly-deposits.service";
import { canHandlePatientMoney } from "./patient-money";
import {
  PatientMoneyService,
  type CreateRefundBody,
  type SellPackageBody,
  type TakeDepositBody,
} from "./patient-money.service";
import { PatientMoneyApproveRefundBodyDto, PatientMoneyRejectRefundBodyDto, PatientMoneyConsumePackageBodyDto, PatientMoneyCancelPackageBodyDto, PatientMoneyApplyDepositBodyDto, PatientMoneyReleaseDepositBodyDto, PatientMoneyMarkDepositPaidBodyDto } from "./patient-money.controller.dto";

/** MN-01 — refunds, credit notes, prepaid packages and deposits (Pro+). */
@ApiTags("billing")
@ApiBearerAuth("bearer")
@UseGuards(JwtAuthGuard, EntitlementGuard)
@RequiresEntitlement("mod_invoices")
@Controller()
export class PatientMoneyController {
  constructor(
    private readonly money: PatientMoneyService,
    private readonly kiorly: MarketplaceDepositsService,
    private readonly settlement: DepositSettlementService,
  ) {}

  @Post("billing/refunds")
  @ApiOperation({ summary: "Refund collected revenue or a payment (approval above the market threshold)" })
  createRefund(@CurrentUser() user: JwtUser, @Body() body: CreateRefundBody) {
    return this.money.createRefund(requireTenantId(user), user, body);
  }

  @Get("billing/refunds")
  listRefunds(@CurrentUser() user: JwtUser, @Query("status") status?: string, @Query("clinicId") clinicId?: string) {
    return this.money.listRefunds(requireTenantId(user), user, status, clinicId);
  }

  @Post("billing/refunds/:id/approve")
  approveRefund(@CurrentUser() user: JwtUser, @Param("id") id: string, @Body() body: PatientMoneyApproveRefundBodyDto) {
    return this.money.decideRefund(requireTenantId(user), user, id, "approve", body?.note);
  }

  @Post("billing/refunds/:id/reject")
  rejectRefund(@CurrentUser() user: JwtUser, @Param("id") id: string, @Body() body: PatientMoneyRejectRefundBodyDto) {
    return this.money.decideRefund(requireTenantId(user), user, id, "reject", body?.note);
  }

  @Post("billing/packages")
  @ApiOperation({ summary: "Sell a prepaid package of N sessions (liability until consumed)" })
  sellPackage(@CurrentUser() user: JwtUser, @Body() body: SellPackageBody) {
    return this.money.sellPackage(requireTenantId(user), user, body);
  }

  @Post("billing/packages/:id/consume")
  consumePackage(@CurrentUser() user: JwtUser, @Param("id") id: string, @Body() body: PatientMoneyConsumePackageBodyDto) {
    return this.money.consumePackage(requireTenantId(user), user, id, body ?? {});
  }

  @Post("billing/packages/:id/cancel")
  cancelPackage(
    @CurrentUser() user: JwtUser,
    @Param("id") id: string,
    @Body() body: PatientMoneyCancelPackageBodyDto,
  ) {
    return this.money.cancelPackage(requireTenantId(user), user, id, body);
  }

  @Post("billing/deposits")
  @ApiOperation({ summary: "Take a deposit (held as a liability until applied or released)" })
  takeDeposit(@CurrentUser() user: JwtUser, @Body() body: TakeDepositBody) {
    return this.money.takeDeposit(requireTenantId(user), user, body);
  }

  @Post("billing/deposits/:id/apply")
  applyDeposit(@CurrentUser() user: JwtUser, @Param("id") id: string, @Body() body: PatientMoneyApplyDepositBodyDto) {
    return this.money.applyDeposit(requireTenantId(user), user, id, body ?? {});
  }

  @Post("billing/deposits/:id/release")
  releaseDeposit(
    @CurrentUser() user: JwtUser,
    @Param("id") id: string,
    @Body() body: PatientMoneyReleaseDepositBodyDto,
  ) {
    return this.money.releaseDeposit(requireTenantId(user), user, id, body);
  }

  @Post("billing/deposits/:id/mark-paid")
  @ApiOperation({ summary: "Desk confirms a payment-link deposit was paid (transfer reference required unless cash) (FS-04)" })
  markDepositPaid(
    @CurrentUser() user: JwtUser,
    @Param("id") id: string,
    @Body() body: PatientMoneyMarkDepositPaidBodyDto,
  ) {
    if (!canHandlePatientMoney(user)) throw new ForbiddenException("Front desk or finance role required");
    const method = this.money.parseDeskMethod(body?.method);
    const reference = body?.reference?.trim() || null;
    if (method !== PaymentMethod.CASH && !reference) {
      throw new BadRequestException({ message: "A payment reference is required", code: "DEPOSIT_REFERENCE_REQUIRED" });
    }
    return this.settlement.markLinkPaid(requireTenantId(user), user.userId, id, {
      method,
      externalRef: reference ? reference.slice(0, 120) : null,
    });
  }

  @Get("billing/kiorly-payouts")
  @ApiOperation({ summary: "Deposits collected by Kiorly vs payouts received by the clinic (KX-07)" })
  kiorlyPayouts(
    @CurrentUser() user: JwtUser,
    @Query("from") from?: string,
    @Query("to") to?: string,
    @Query("clinicId") clinicId?: string,
  ) {
    return this.kiorly.payoutReport(requireTenantId(user), user, { from, to, clinicId });
  }

  @Get("patients/:id/balances")
  @ApiOperation({ summary: "Deposits held, package balances, refunds and credit notes for a patient" })
  balances(@CurrentUser() user: JwtUser, @Param("id") id: string) {
    return this.money.patientBalances(requireTenantId(user), user, id);
  }
}
