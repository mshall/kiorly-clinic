import { Body, Controller, Get, Headers, Param, Post, Put, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import type { JwtUser } from "../auth/jwt-user";
import { requireTenantId } from "../auth/require-tenant";
import { EntitlementGuard } from "../entitlements/entitlement.guard";
import { RequiresEntitlement } from "../entitlements/requires-entitlement.decorator";
import { type SplitPaymentBody, SplitPaymentService } from "./split-payment.service";
import { ResolveOverpaymentBodyDto, SetOverpaymentPolicyBodyDto, SplitPaymentsSetScheduleBodyDto } from "./split-payments.controller.dto";

/** MN-06 — split payments and installment schedules. */
@ApiTags("billing")
@ApiBearerAuth("bearer")
@UseGuards(JwtAuthGuard, EntitlementGuard)
@RequiresEntitlement("mod_invoices")
@Controller("billing")
export class SplitPaymentsController {
  constructor(private readonly split: SplitPaymentService) {}

  @Post("split-payments")
  @ApiOperation({ summary: "Pay a visit balance, an operation (installments) or a service across several methods; one revenue row per method. Optional Idempotency-Key header: a retry returns the first result and posts nothing; the same key with a different request is a 409." })
  record(@CurrentUser() user: JwtUser, @Body() body: SplitPaymentBody, @Headers("idempotency-key") idem?: string) {
    return this.split.record(requireTenantId(user), user, body, idem);
  }

  @Get("overpayment-policy")
  @ApiOperation({ summary: "Clinic overpayment policy (REJECT | CREDIT_ON_ACCOUNT | REFUND_PENDING); effective policy is REJECT while clinic.overpayment_policy_v1 is OFF" })
  overpaymentPolicy(@CurrentUser() user: JwtUser, @Query("clinicId") clinicId: string) {
    return this.split.getOverpaymentPolicy(requireTenantId(user), user, clinicId);
  }

  @Put("overpayment-policy")
  @ApiOperation({ summary: "Set a clinic's overpayment policy (finance approver; flag clinic.overpayment_policy_v1 required)" })
  setOverpaymentPolicy(@CurrentUser() user: JwtUser, @Body() body: SetOverpaymentPolicyBodyDto) {
    return this.split.setOverpaymentPolicy(requireTenantId(user), user, body);
  }

  @Get("overpayments")
  @ApiOperation({ summary: "Open credit on account and refunds pending approval, per currency" })
  overpayments(@CurrentUser() user: JwtUser, @Query("clinicId") clinicId?: string, @Query("patientId") patientId?: string) {
    return this.split.overpaymentBalances(requireTenantId(user), user, { clinicId, patientId });
  }

  @Post("overpayments/:id/resolve")
  @ApiOperation({ summary: "Resolve an open overpayment (APPLY or REFUND). Needs an approver who did not take the payment; replay returns the original resolution" })
  resolveOverpayment(@CurrentUser() user: JwtUser, @Param("id") id: string, @Body() body: ResolveOverpaymentBodyDto) {
    return this.split.resolveOverpayment(requireTenantId(user), user, id, body);
  }

  @Get("split-payments/:paymentId/receipt")
  @ApiOperation({ summary: "Receipt for a recorded payment: received, applied, excess and how the excess is held" })
  receipt(@CurrentUser() user: JwtUser, @Param("paymentId") paymentId: string) {
    return this.split.receipt(requireTenantId(user), user, paymentId);
  }

  @Get("installments")
  @ApiOperation({ summary: "Installment schedule (status=OPEN|OVERDUE|DUE_SOON)" })
  installments(
    @CurrentUser() user: JwtUser,
    @Query("clinicId") clinicId?: string,
    @Query("operationId") operationId?: string,
    @Query("status") status?: string,
  ) {
    return this.split.listInstallments(requireTenantId(user), user, { clinicId, operationId, status });
  }

  @Put("operations/:operationId/installments")
  @ApiOperation({ summary: "Replace the unpaid installments of an operation" })
  setSchedule(@CurrentUser() user: JwtUser, @Param("operationId") operationId: string, @Body() body: SplitPaymentsSetScheduleBodyDto) {
    return this.split.setSchedule(requireTenantId(user), user, operationId, body?.rows ?? []);
  }
}
