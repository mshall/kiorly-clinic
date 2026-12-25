import { Body, Controller, Get, Param, Post, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import type { JwtUser } from "../auth/jwt-user";
import { requireTenantId } from "../auth/require-tenant";
import { EntitlementGuard } from "../entitlements/entitlement.guard.contract";
import { RequiresEntitlement } from "../entitlements/requires-entitlement.decorator.contract";
import { CreateSupplierBillDto, PaySupplierBillDto, ReverseSupplierPaymentDto, VoidSupplierBillDto } from "./g01-w521-supplier-payables.dto";
import { SupplierPayablesService } from "./g01-w521-supplier-payables.service";

/** G01 S15 FG-04: supplier bills and payments. Internal management records (no ledger entry, no cash movement). Same entitlement as expenses. */
@ApiTags("supplier-bills")
@ApiBearerAuth("bearer")
@Controller("supplier-bills")
@UseGuards(JwtAuthGuard, EntitlementGuard)
@RequiresEntitlement("mod_expenses")
export class SupplierPayablesController {
  constructor(private readonly bills: SupplierPayablesService) {}

  @Post()
  @ApiOperation({ summary: "Record a supplier bill (one currency, never converted); a duplicate supplier and bill number is refused" })
  create(@CurrentUser() user: JwtUser, @Body() body: CreateSupplierBillDto) {
    return this.bills.create(requireTenantId(user), user, body);
  }

  @Get()
  @ApiOperation({ summary: "List supplier bills, newest bill date first, keyset paginated; branch scoped" })
  @ApiOkResponse({ description: "{ items, nextCursor }" })
  list(
    @CurrentUser() user: JwtUser,
    @Query("clinicId") clinicId?: string,
    @Query("status") status?: string,
    @Query("currency") currency?: string,
    @Query("supplier") supplier?: string,
    @Query("limit") limit?: string,
    @Query("cursor") cursor?: string,
  ) {
    return this.bills.list(requireTenantId(user), user, { clinicId, status, currency, supplier, limit, cursor });
  }

  @Get("aging")
  @ApiOperation({ summary: "Open supplier bills as of a day for one currency, aged by due date (else bill date)" })
  aging(@CurrentUser() user: JwtUser, @Query("asOf") asOf?: string, @Query("currency") currency?: string, @Query("clinicId") clinicId?: string) {
    return this.bills.aging(requireTenantId(user), user, { asOf, currency, clinicId });
  }

  @Get(":id")
  @ApiOperation({ summary: "One supplier bill with its payments" })
  getOne(@CurrentUser() user: JwtUser, @Param("id") id: string) {
    return this.bills.getOne(requireTenantId(user), user, id);
  }

  @Post(":id/payments")
  @ApiOperation({ summary: "Record a payment against a bill (records only; no money moves). Refuses more than the open balance; a repeated idempotencyKey records once" })
  pay(@CurrentUser() user: JwtUser, @Param("id") id: string, @Body() body: PaySupplierBillDto) {
    return this.bills.pay(requireTenantId(user), user, id, body);
  }

  @Post(":id/payments/:paymentId/reversal")
  @ApiOperation({ summary: "Reverse a wrong supplier payment by appending a negative reversal row (original payment untouched, at most one reversal per payment)" })
  reversePayment(@CurrentUser() user: JwtUser, @Param("id") id: string, @Param("paymentId") paymentId: string, @Body() body: ReverseSupplierPaymentDto) {
    return this.bills.reversePayment(requireTenantId(user), user, id, paymentId, body);
  }

  @Post(":id/void")
  @ApiOperation({ summary: "Void a bill that has no payments (kept with who, when and why)" })
  voidBill(@CurrentUser() user: JwtUser, @Param("id") id: string, @Body() body: VoidSupplierBillDto) {
    return this.bills.voidBill(requireTenantId(user), user, id, body);
  }
}
