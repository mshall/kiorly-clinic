import { BadRequestException, Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import type { JwtUser } from "../auth/jwt-user";
import type { InvoiceDto } from "./dto/invoice.dto";
import type { UpdateInvoiceTermsDto } from "./g01-w432-invoice-terms.dto";
import { InvoiceTermsError, resolveInvoiceTerms } from "./g01-w432-invoice-terms.core";
import { InvoicesService } from "./invoices.service";

/**
 * G01 S15 gap 1 (W432): change an invoice's due date / payment terms after it was issued. Visibility and role rules are exactly those of reading
 * the invoice (`getOne` answers 404 for an invoice the viewer may not see, in another organisation or outside the viewer's branches). The change and
 * its audit row commit together. The issue date, lines and totals are never touched.
 */
@Injectable()
export class InvoiceTermsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly invoices: InvoicesService,
  ) {}

  async update(tenantId: string, id: string, dto: UpdateInvoiceTermsDto, viewer: JwtUser): Promise<InvoiceDto> {
    const current = await this.invoices.getOne(tenantId, id, viewer); // access and scope check (404 when not visible)
    if (dto.dueDate === undefined && dto.paymentTermsDays === undefined) {
      throw new BadRequestException({ code: "NOTHING_TO_UPDATE", message: "Provide dueDate and/or paymentTermsDays (null clears them)" });
    }
    const issueDate = new Date(current.issueDate);
    let next: ReturnType<typeof resolveInvoiceTerms>;
    try {
      next = resolveInvoiceTerms({ issueDate, dueDate: dto.dueDate, paymentTermsDays: dto.paymentTermsDays });
    } catch (e) {
      if (e instanceof InvoiceTermsError) throw new BadRequestException({ code: e.code, message: e.message });
      throw e;
    }
    await this.prisma.$transaction(async (tx) => {
      const res = await tx.invoice.updateMany({ where: { id, tenantId }, data: { dueDate: next.dueDate, paymentTermsDays: next.paymentTermsDays } });
      if (res.count !== 1) throw new BadRequestException("Invoice not found");
      await tx.auditLog.create({
        data: {
          tenantId,
          actorId: viewer.userId,
          clinicId: current.clinicId,
          action: "INVOICE_TERMS_UPDATE",
          resource: "Invoice",
          resourceId: id,
          patientId: current.patientId,
          metadata: {
            method: "PATCH",
            path: `invoices/${id}/terms`,
            before: { dueDate: current.dueDate, paymentTermsDays: current.paymentTermsDays },
            after: { dueDate: next.dueDate ? next.dueDate.toISOString() : null, paymentTermsDays: next.paymentTermsDays },
          },
        },
      });
    });
    return this.invoices.getOne(tenantId, id, viewer);
  }
}
