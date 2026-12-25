import { Controller, Get, Param, Query, StreamableFile, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiProduces, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import type { JwtUser } from "../auth/jwt-user";
import { requireTenantId } from "../auth/require-tenant";
import { EntitlementGuard } from "../entitlements/entitlement.guard.contract";
import { RequiresEntitlement } from "../entitlements/requires-entitlement.decorator.contract";
import { InvoiceDocumentService } from "./g01-s15a-invoice-document.service";

/** G01 S15: the co-branded invoice and receipt document of one invoice. Same viewers as `GET /invoices/:id`. */
@ApiTags("invoices")
@ApiBearerAuth("bearer")
@Controller("invoices")
@UseGuards(JwtAuthGuard, EntitlementGuard)
@RequiresEntitlement("mod_invoices")
export class InvoiceDocumentController {
  constructor(private readonly docs: InvoiceDocumentService) {}

  @Get(":id/document")
  @ApiOperation({ summary: "Invoice or receipt document model: seller identity, Kiorly line, itemised lines, tax, discount, paid, outstanding, status, reference" })
  @ApiOkResponse({ description: "Document model; status, credited and outstanding are UNAVAILABLE (with a reason) while the invoice lifecycle is off" })
  document(@CurrentUser() user: JwtUser, @Param("id") id: string, @Query("kind") kind?: string) {
    return this.docs.document(requireTenantId(user), user, id, InvoiceDocumentService.parseKind(kind));
  }

  @Get(":id/document.pdf")
  @ApiOperation({ summary: "Invoice or receipt as a PDF in en, ar (right to left), fr or es" })
  @ApiProduces("application/pdf")
  async pdf(@CurrentUser() user: JwtUser, @Param("id") id: string, @Query("lang") lang?: string, @Query("kind") kind?: string) {
    const out = await this.docs.pdf(requireTenantId(user), user, id, InvoiceDocumentService.parseLocale(lang), InvoiceDocumentService.parseKind(kind));
    return new StreamableFile(out.pdf, { type: "application/pdf", disposition: `attachment; filename="${out.filename}"` });
  }
}
