-- W329 (G01 S05-R009): additive reference from an invoice line to the revenue ledger entry it is collected through.
-- Nothing existing is altered: new table only. Existing invoice lines and revenue entries keep their meaning; a line without a link simply has no
-- linked ledger entry yet (the nullable relation is "zero rows"). Append-only and tenant/branch consistency are enforced here, not only in code.

-- CreateTable
CREATE TABLE "InvoiceLineLedgerLink" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "invoiceLineId" TEXT NOT NULL,
    "revenueEntryId" TEXT NOT NULL,
    "allocatedAmount" DECIMAL(14,2) NOT NULL,
    "source" TEXT NOT NULL,
    "linkKey" TEXT NOT NULL,
    "actorId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InvoiceLineLedgerLink_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "InvoiceLineLedgerLink_tenantId_invoiceId_idx" ON "InvoiceLineLedgerLink"("tenantId", "invoiceId");

-- CreateIndex
CREATE INDEX "InvoiceLineLedgerLink_invoiceLineId_revenueEntryId_idx" ON "InvoiceLineLedgerLink"("invoiceLineId", "revenueEntryId");

-- CreateIndex
CREATE INDEX "InvoiceLineLedgerLink_tenantId_revenueEntryId_idx" ON "InvoiceLineLedgerLink"("tenantId", "revenueEntryId");

-- CreateIndex
CREATE UNIQUE INDEX "InvoiceLineLedgerLink_tenantId_linkKey_key" ON "InvoiceLineLedgerLink"("tenantId", "linkKey");

-- AddForeignKey
ALTER TABLE "InvoiceLineLedgerLink" ADD CONSTRAINT "InvoiceLineLedgerLink_invoiceLineId_fkey" FOREIGN KEY ("invoiceLineId") REFERENCES "InvoiceLine"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InvoiceLineLedgerLink" ADD CONSTRAINT "InvoiceLineLedgerLink_revenueEntryId_fkey" FOREIGN KEY ("revenueEntryId") REFERENCES "RevenueEntry"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Tenant and branch consistency: the line's invoice, the ledger entry and the link must agree (no cross-tenant or cross-branch reference, whatever the caller).
CREATE OR REPLACE FUNCTION invoice_line_ledger_link_consistency() RETURNS trigger AS $$
DECLARE inv_tenant text; inv_clinic text; line_invoice text; ent_tenant text; ent_clinic text;
BEGIN
  SELECT l."invoiceId", i."tenantId", i."clinicId" INTO line_invoice, inv_tenant, inv_clinic
    FROM "InvoiceLine" l JOIN "Invoice" i ON i."id" = l."invoiceId" WHERE l."id" = NEW."invoiceLineId";
  SELECT "tenantId", "clinicId" INTO ent_tenant, ent_clinic FROM "RevenueEntry" WHERE "id" = NEW."revenueEntryId";
  IF line_invoice IS NULL OR ent_tenant IS NULL THEN
    RAISE EXCEPTION 'InvoiceLineLedgerLink: invoice line or revenue entry not found' USING ERRCODE = '23503';
  END IF;
  IF line_invoice <> NEW."invoiceId" OR inv_tenant <> NEW."tenantId" OR ent_tenant <> NEW."tenantId"
     OR inv_clinic <> NEW."clinicId" OR ent_clinic <> NEW."clinicId" THEN
    RAISE EXCEPTION 'InvoiceLineLedgerLink: tenant, branch and invoice must match the line and the ledger entry' USING ERRCODE = '23514';
  END IF;
  IF NEW."source" NOT IN ('SYNC', 'ADJUSTMENT', 'EXPLICIT') THEN
    RAISE EXCEPTION 'InvoiceLineLedgerLink: unknown source %', NEW."source" USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS invoice_line_ledger_link_consistency_trg ON "InvoiceLineLedgerLink";
CREATE TRIGGER invoice_line_ledger_link_consistency_trg BEFORE INSERT ON "InvoiceLineLedgerLink" FOR EACH ROW EXECUTE FUNCTION invoice_line_ledger_link_consistency();

-- Append-only: no UPDATE ever; DELETE only as the cascade of the invoice line or of the ledger entry (invoice or tenant removal), never directly.
CREATE OR REPLACE FUNCTION invoice_line_ledger_link_append_only() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF NOT EXISTS (SELECT 1 FROM "InvoiceLine" WHERE "id" = OLD."invoiceLineId")
       OR NOT EXISTS (SELECT 1 FROM "RevenueEntry" WHERE "id" = OLD."revenueEntryId") THEN
      RETURN OLD; -- cascade from the parent row
    END IF;
    RAISE EXCEPTION 'InvoiceLineLedgerLink is append-only (DELETE refused)' USING ERRCODE = '23000';
  END IF;
  RAISE EXCEPTION 'InvoiceLineLedgerLink is append-only (UPDATE refused; insert an ADJUSTMENT row)' USING ERRCODE = '23000';
END $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS invoice_line_ledger_link_append_only_trg ON "InvoiceLineLedgerLink";
CREATE TRIGGER invoice_line_ledger_link_append_only_trg BEFORE UPDATE OR DELETE ON "InvoiceLineLedgerLink" FOR EACH ROW EXECUTE FUNCTION invoice_line_ledger_link_append_only();
