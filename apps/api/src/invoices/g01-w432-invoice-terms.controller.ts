import { Body, Controller, Param, Patch, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import type { JwtUser } from "../auth/jwt-user";
import { requireTenantId } from "../auth/require-tenant";
import { EntitlementGuard } from "../entitlements/entitlement.guard.contract";
import { RequiresEntitlement } from "../entitlements/requires-entitlement.decorator.contract";
import { InvoiceDto } from "./dto/invoice.dto";
import { UpdateInvoiceTermsDto } from "./g01-w432-invoice-terms.dto";
import { InvoiceTermsService } from "./g01-w432-invoice-terms.service";

/** G01 S15 gap 1: set or clear an invoice's due date and payment terms. Same entitlement, roles and branch scope as reading the invoice. */
@ApiTags("invoices")
@ApiBearerAuth("bearer")
@Controller()
@UseGuards(JwtAuthGuard, EntitlementGuard)
@RequiresEntitlement("mod_invoices")
export class InvoiceTermsController {
  constructor(private readonly terms: InvoiceTermsService) {}

  @Patch("invoices/:id/terms")
  @ApiOperation({ summary: "Set or clear the due date and payment terms of an invoice (aging uses the due date when present)" })
  @ApiOkResponse({ type: InvoiceDto })
  update(@CurrentUser() user: JwtUser, @Param("id") id: string, @Body() body: UpdateInvoiceTermsDto) {
    return this.terms.update(requireTenantId(user), id, body, user);
  }
}
