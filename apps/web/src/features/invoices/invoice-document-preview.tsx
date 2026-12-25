import { useTranslation } from "react-i18next";
import { KiorlyMark } from "@/brand/ui-kit";
import type { InvoiceDto } from "@/lib/api-types";
import type { InvoiceDocumentDto } from "@/lib/invoice-document-types";
import { buildInvoiceDocumentView, SELLER_MISSING_KEYS, type MoneyCell } from "@/lib/invoice-document-view";
import { invoiceBackgroundHex } from "@/lib/invoice-config";
import { formatMoneyAmount } from "@/lib/money-display";
import { localeForLanguage } from "@/lib/locale-display";
import { cn } from "@/lib/utils";
import { computeVatInclusiveBreakdown } from "@/lib/vat-breakdown";

type InvoiceDocumentPreviewProps = {
  invoice: InvoiceDto;
  language: string;
  className?: string;
  logoUrl?: string | null;
  /**
   * FG-06: the document read model of this invoice (`GET /invoices/:id/document`). When present, the totals block shows the API's own figures plus
   * status, discount, paid and outstanding and the Kiorly line; when absent (still loading, or the endpoint is refused) the preview renders as before.
   */
  document?: InvoiceDocumentDto | null;
};

/** Status pill colours: a state is never conveyed by colour alone (the label is always printed). */
const STATUS_TONE: Record<string, string> = {
  ISSUED: "border-border bg-muted text-foreground",
  PART_PAID: "border-amber-500/50 bg-amber-500/10 text-amber-900 dark:text-amber-200",
  PAID: "border-emerald-600/50 bg-emerald-600/10 text-emerald-900 dark:text-emerald-200",
  OVERPAID: "border-sky-600/50 bg-sky-600/10 text-sky-900 dark:text-sky-200",
  CREDITED: "border-slate-500/50 bg-slate-500/10 text-slate-900 dark:text-slate-200",
};

export function InvoiceDocumentPreview({ invoice, language, className, logoUrl, document: doc }: InvoiceDocumentPreviewProps) {
  const { t } = useTranslation();
  const view = doc ? buildInvoiceDocumentView(doc) : null;
  const locale = localeForLanguage(language);
  const rtl = language === "ar";
  const bg = invoiceBackgroundHex(invoice.backgroundColor);
  const sections = new Set(invoice.sections);
  const resolvedLogo = logoUrl ?? null;
  const vatPercent = invoice.vatPercent ?? 5;
  const taxLines =
    invoice.subtotalExVat != null && invoice.vatAmount != null
      ? { subtotalExVat: invoice.subtotalExVat, vatAmount: invoice.vatAmount }
      : computeVatInclusiveBreakdown(invoice.totalAmount, vatPercent);

  const cellText = (c: MoneyCell) =>
    c.kind === "money" ? formatMoneyAmount(c.minor / 100, invoice.currency, locale) : t("invoices.doc.notAvailable", "Not available");
  const cellTitle = (c: MoneyCell) => (c.kind === "unavailable" ? c.reason : undefined);

  return (
    <div
      className={cn("mx-auto w-full max-w-[210mm] rounded-md border shadow-xs print:shadow-none", className)}
      style={{ backgroundColor: bg }}
      dir={rtl ? "rtl" : "ltr"}
    >
      <div className="space-y-6 p-6 text-sm sm:p-8">
        {sections.has("clinicHeader") ? (
          <header className="flex flex-col gap-4 border-b border-border/60 pb-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-1">
              <h2 className="text-lg font-bold">{rtl ? invoice.clinicNameAr : invoice.clinicNameEn}</h2>
              <p className="text-muted-foreground">{rtl ? invoice.clinicAddressAr : invoice.clinicAddressEn}</p>
              <p className="text-muted-foreground ltr-nums">
                {invoice.clinicPhone} · {invoice.clinicEmail}
              </p>
              {invoice.clinicTaxRegistrationNumber ? (
                <p className="text-muted-foreground ltr-nums">
                  {rtl
                    ? invoice.clinicTaxRegistrationLabelAr ?? "رقم التسجيل لدى جهة الضرائب"
                    : invoice.clinicTaxRegistrationLabelEn ?? "Tax authority registration number"}
                  : {invoice.clinicTaxRegistrationNumber}
                </p>
              ) : null}
              <p className="text-muted-foreground ltr-nums">
                {rtl ? invoice.clinicLicenseLabelAr ?? "رقم ترخيص المنشأة" : invoice.clinicLicenseLabelEn ?? "Facility license number"}
                : {invoice.clinicLicenseNumber}
              </p>
            </div>
            {resolvedLogo ? (
              <img
                src={resolvedLogo}
                alt=""
                className="h-16 max-w-[180px] object-contain"
                onError={(e) => {
                  (e.target as HTMLImageElement).style.display = "none";
                }}
              />
            ) : null}
          </header>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          {sections.has("patientDetails") ? (
            <section className="rounded-md border border-border/50 bg-background/40 p-4">
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {rtl ? "بيانات المريض" : "Patient details"}
              </h3>
              <p className="font-medium">{invoice.patientName}</p>
              {invoice.patientMrn ? (
                <p className="text-muted-foreground ltr-nums">
                  {rtl ? "رقم الملف" : "MRN"}: {invoice.patientMrn}
                </p>
              ) : null}
            </section>
          ) : null}

          {sections.has("invoiceMeta") ? (
            <section className="rounded-md border border-border/50 bg-background/40 p-4 sm:text-end">
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {rtl ? "بيانات الفاتورة" : "Invoice details"}
              </h3>
              <p>
                <span className="text-muted-foreground">{rtl ? "رقم الفاتورة" : "Invoice #"}: </span>
                <span className="font-mono font-medium ltr-nums">{invoice.invoiceNumber}</span>
              </p>
              <p>
                <span className="text-muted-foreground">{rtl ? "التاريخ" : "Date"}: </span>
                <span className="ltr-nums">{new Date(invoice.issueDate).toLocaleDateString(locale)}</span>
              </p>
              <p>
                <span className="text-muted-foreground">{rtl ? "العملة" : "Currency"}: </span>
                <span className="ltr-nums">{invoice.currency}</span>
              </p>
              {view ? (
                <p className="mt-1" data-testid="invoice-doc-status">
                  <span className="text-muted-foreground">{t("invoices.doc.statusLabel", "Status")}: </span>
                  {view.statusKey ? (
                    <span className={cn("inline-block rounded-full border px-2 py-0.5 text-xs font-semibold", STATUS_TONE[view.statusKey])}>
                      {t(`invoices.doc.status.${view.statusKey}`, view.statusKey)}
                    </span>
                  ) : (
                    <span className="text-muted-foreground" title={doc && typeof doc.payment.status === "object" ? doc.payment.status.reason : undefined}>
                      {t("invoices.doc.notAvailable", "Not available")}
                    </span>
                  )}
                </p>
              ) : null}
            </section>
          ) : null}
        </div>

        {sections.has("lineItems") ? (
          <section>
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-border bg-background/50">
                  <th className="px-3 py-2 text-start font-semibold">{rtl ? "#" : "#"}</th>
                  <th className="px-3 py-2 text-start font-semibold">{rtl ? "الغرض / الخدمة" : "Purpose / service"}</th>
                  {view?.showDiscount ? <th className="px-3 py-2 text-end font-semibold">{t("invoices.doc.discount", "Discount")}</th> : null}
                  <th className="px-3 py-2 text-end font-semibold">{rtl ? "المبلغ المدفوع" : "Amount paid"}</th>
                </tr>
              </thead>
              <tbody>
                {invoice.lines.map((line, idx) => (
                  <tr key={line.id} className="border-b border-border/60">
                    <td className="px-3 py-2 ltr-nums">{idx + 1}</td>
                    <td className="px-3 py-2">{line.purpose}</td>
                    {view?.showDiscount ? (
                      <td className="px-3 py-2 text-end ltr-nums">
                        {view.lineDiscounts[idx] === null || view.lineDiscounts[idx] === undefined
                          ? t("invoices.doc.notAvailable", "Not available")
                          : view.lineDiscounts[idx] === 0
                            ? "—"
                            : formatMoneyAmount(view.lineDiscounts[idx]! / 100, invoice.currency, locale)}
                      </td>
                    ) : null}
                    <td className="px-3 py-2 text-end ltr-nums">
                      {formatMoneyAmount(line.amountPaid, invoice.currency, locale)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ) : null}

        {sections.has("totals") ? (
          <section className="flex justify-end">
            <div className="min-w-[240px] space-y-2 rounded-md border border-border/60 bg-background/50 p-4 text-sm">
              <div className="flex items-center justify-between gap-4">
                <span className="text-muted-foreground">{rtl ? "المجموع قبل الضريبة" : "Subtotal (excl. VAT)"}</span>
                <span className="ltr-nums">{view ? cellText(view.totals.subtotalExTax) : formatMoneyAmount(taxLines.subtotalExVat, invoice.currency, locale)}</span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="text-muted-foreground">
                  {rtl ? `ضريبة القيمة المضافة (${view?.totals.taxPercent ?? vatPercent}%)` : `VAT (${view?.totals.taxPercent ?? vatPercent}%)`}
                </span>
                <span className="ltr-nums">{view ? cellText(view.totals.tax) : formatMoneyAmount(taxLines.vatAmount, invoice.currency, locale)}</span>
              </div>
              {view?.totals.discount ? (
                <div className="flex items-center justify-between gap-4" data-testid="invoice-doc-discount-total">
                  <span className="text-muted-foreground">{t("invoices.doc.discountTotal", "Discount given")}</span>
                  <span className="ltr-nums">{cellText(view.totals.discount)}</span>
                </div>
              ) : null}
              <div className="flex items-center justify-between gap-4 border-t border-border/60 pt-2 font-semibold">
                <span>{rtl ? "الإجمالي شامل الضريبة" : "Total (incl. VAT)"}</span>
                <span className="ltr-nums">{view ? cellText(view.totals.total) : formatMoneyAmount(invoice.totalAmount, invoice.currency, locale)}</span>
              </div>
              {view ? (
                <div className="space-y-2 border-t border-border/60 pt-2" data-testid="invoice-doc-payment">
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-muted-foreground">{t("invoices.doc.paid", "Paid")}</span>
                    <span className="ltr-nums" data-testid="invoice-doc-paid">{cellText(view.paid)}</span>
                  </div>
                  {view.credited ? (
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-muted-foreground">{t("invoices.doc.credited", "Credited")}</span>
                      <span className="ltr-nums">{cellText(view.credited)}</span>
                    </div>
                  ) : null}
                  <div className="flex items-center justify-between gap-4 font-semibold">
                    <span>{t("invoices.doc.outstanding", "Outstanding")}</span>
                    <span className="ltr-nums" data-testid="invoice-doc-outstanding" title={cellTitle(view.outstanding)}>{cellText(view.outstanding)}</span>
                  </div>
                  {view.paidFromLines ? <p className="text-xs text-muted-foreground">{t("invoices.doc.paidFromLines", "Amount paid as recorded on the invoice lines.")}</p> : null}
                </div>
              ) : null}
              {view && view.showDiscount && !view.discountComplete ? (
                <p className="text-xs text-muted-foreground" data-testid="invoice-doc-discount-partial">
                  {t("invoices.doc.discountPartial", "Some discounts have no unit price and are not itemised.")}
                </p>
              ) : null}
            </div>
          </section>
        ) : null}

        {view && (view.sellerMissing.length > 0 || view.sellerReviewPending) ? (
          <section className="rounded-md border border-amber-500/50 bg-amber-500/10 p-3 text-xs print:border-border" role="note" data-testid="invoice-doc-seller-note">
            {view.sellerMissing.length > 0 ? (
              <p>
                {t("invoices.doc.sellerMissing", "Seller details still missing on this invoice")}:{" "}
                {view.sellerMissing.map((m) => (SELLER_MISSING_KEYS[m] ? t(SELLER_MISSING_KEYS[m]!, m) : m)).join(" · ")}
              </p>
            ) : null}
            {view.sellerReviewPending ? (
              <p>{t("invoices.doc.sellerReview", "Seller identity and local invoice requirements are pending qualified review.")}</p>
            ) : null}
          </section>
        ) : null}

        {sections.has("footer") ? (
          <footer className="border-t border-border/60 pt-4 text-center text-xs text-muted-foreground">
            <p>{rtl ? "شكراً لثقتكم بنا" : "Thank you for choosing our clinic."}</p>
            <p className="mt-1 ltr-nums">
              {rtl ? "ترخيص" : "License"}: {invoice.clinicLicenseNumber}
            </p>
            {doc ? (
              <p className="mt-2 flex items-center justify-center gap-2" data-testid="invoice-doc-brand">
                <KiorlyMark size={16} />
                <span>{t("invoices.doc.issuedThrough", "Issued through Kiorly")}</span>
              </p>
            ) : null}
          </footer>
        ) : null}
      </div>
    </div>
  );
}
