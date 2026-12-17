import { Controller, Get, Query, StreamableFile, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import type { JwtUser } from "../auth/jwt-user";
import { requireTenantId } from "../auth/require-tenant";
import { RequiresSubscriptionAccess } from "../subscriptions/requires-subscription-access.decorator.contract";
import { SubscriptionAccessAction } from "../subscriptions/subscription-access-policy.contract";
import { SubscriptionAccessGuard } from "../subscriptions/subscription-access.guard.contract";
import { AccountantExportService } from "./accountant-export.service";

/** CM10 (clinic.accountant_export, OFF): the accountant file for one branch and month. New route only; nothing is sent to any authority (ADR-011). */
@ApiTags("reports")
@ApiBearerAuth("bearer")
@Controller("reports/accountant-export")
@UseGuards(JwtAuthGuard, SubscriptionAccessGuard)
export class AccountantExportController {
  constructor(private readonly exports: AccountantExportService) {}

  @Get()
  @RequiresSubscriptionAccess(SubscriptionAccessAction.EXPORT)
  @ApiOperation({ summary: "CM10: ledger export (invoices, credit notes, payments, VAT lines, tax numbers) as CSV or XLSX" })
  async download(@CurrentUser() u: JwtUser, @Query("clinicId") clinicId: string, @Query("month") month: string, @Query("format") format?: string) {
    const r = await this.exports.export(requireTenantId(u), u, { clinicId: clinicId ?? "", month: month ?? "", format });
    return new StreamableFile(r.body, { type: r.contentType, disposition: `attachment; filename="${r.filename}"` });
  }
}
