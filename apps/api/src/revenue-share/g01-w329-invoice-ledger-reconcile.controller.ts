import { BadRequestException, Controller, Get, HttpCode, Param, Post, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import type { JwtUser } from "../auth/jwt-user";
import { requireTenantId } from "../auth/require-tenant";
import { EntitlementGuard } from "../entitlements/entitlement.guard.contract";
import { RequiresEntitlement } from "../entitlements/requires-entitlement.decorator.contract";
import { InvoiceLedgerReconcileService } from "./g01-w329-invoice-ledger-reconcile.service";

/** G01 S05/S15: invoice, ledger and statement reconciled through the invoice-line to ledger-entry reference. Owners, admins and finance. */
@ApiTags("revenue-share")
@ApiBearerAuth("bearer")
@UseGuards(JwtAuthGuard, EntitlementGuard)
@RequiresEntitlement("mod_revenue")
@Controller("revenue-share/invoice-ledger")
export class InvoiceLedgerReconcileController {
  constructor(private readonly svc: InvoiceLedgerReconcileService) {}

  @Get("period")
  @ApiOperation({ summary: "Statement, invoice and ledger for a month (YYYY-MM), per ledger entry, every difference explicit" })
  period(@CurrentUser() user: JwtUser, @Query("period") period?: string) {
    return this.svc.reconcilePeriod(requireTenantId(user), user, period);
  }

  @Get("invoices/:id")
  @ApiOperation({ summary: "Expected vs collected per invoice line with drill-down to the ledger entries" })
  invoice(@CurrentUser() user: JwtUser, @Param("id") id: string) {
    return this.svc.reconcileInvoice(requireTenantId(user), user, id);
  }

  @Get("receivables")
  @ApiOperation({ summary: "Patient receivables from invoices (expected minus collected), aged by issue date; invoices with missing references are listed apart" })
  receivables(@CurrentUser() user: JwtUser, @Query("clinicId") clinicId?: string, @Query("asOf") asOf?: string) {
    const when = asOf ? new Date(asOf) : undefined;
    if (when && Number.isNaN(when.getTime())) throw new BadRequestException("asOf must be an ISO date");
    return this.svc.receivables(requireTenantId(user), user, { clinicId: clinicId?.trim() || undefined, asOf: when });
  }

  @Post("invoices/:id/sync")
  @HttpCode(200)
  @ApiOperation({ summary: "Append the missing invoice-line references for this invoice's visit (idempotent), then reconcile" })
  sync(@CurrentUser() user: JwtUser, @Param("id") id: string) {
    return this.svc.refreshInvoice(requireTenantId(user), user, id);
  }
}
