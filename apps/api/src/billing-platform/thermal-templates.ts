import { buildBilingualPdf, isolateRtl, type PdfRow, type PdfSection } from "./bilingual-pdf";
import type { ApiLocale } from "../common/api-locale";

/**
 * W2-CL-API: thermal labels in four languages. Arabic and English text is unchanged byte for byte (hash-pinned fixtures). French and Spanish
 * are MACHINE_DRAFT and financial (receipt wording), so a native review is queued (critical-keys.json, pharmacy-receipts / clinic-api);
 * the lines are short enough for 32 characters at the thermal font size without dropping a word. Arabic names inside French or Spanish
 * lines are isolated so the neighbouring text keeps its order.
 */
const THERMAL_LABELS = {
  queueTicket: { ar: "رقم الانتظار", en: "Queue ticket", fr: "Ticket de file d’attente", es: "Turno de espera" },
  paymentReceipt: { ar: "إيصال دفع", en: "Payment receipt", fr: "Reçu de paiement", es: "Recibo de pago" },
  total: { ar: "الإجمالي", en: "Total", fr: "Total", es: "Total" },
  method: { ar: "الطريقة", en: "Method", fr: "Mode", es: "Método" },
} as const;
const ARABIC_SCRIPT = /[\u0600-\u06FF]/;
/** Document language of a thermal print: unknown or missing stays Arabic (existing behaviour). */
function thermalLang(locale: ApiLocale | undefined): ApiLocale {
  return locale === "en" || locale === "fr" || locale === "es" ? locale : "ar";
}
const intlFor: Record<ApiLocale, string> = { ar: "ar-EG", en: "en-GB", fr: "fr", es: "es" };
const latinName = (lang: ApiLocale, text: string): string => (lang !== "ar" && lang !== "en" && ARABIC_SCRIPT.test(text) ? isolateRtl(text) : text);

/** UX-04 — known 80 mm thermal printer profiles (paper width in mm; PDF uses 226.77 pt ≈ 80 mm). */
export const THERMAL_PRINTER_PROFILES = {
  "epson-tm-t20iii": {
    id: "epson-tm-t20iii",
    nameEn: "Epson TM-T20III",
    nameAr: "إبسون TM-T20III",
    paperWidthMm: 80,
    pdfWidthPt: 226.77,
    density: "normal" as const,
  },
  "star-tsp143iii": {
    id: "star-tsp143iii",
    nameEn: "Star TSP143III",
    nameAr: "ستار TSP143III",
    paperWidthMm: 80,
    pdfWidthPt: 226.77,
    density: "normal" as const,
  },
} as const;

export type ThermalPrinterProfileId = keyof typeof THERMAL_PRINTER_PROFILES;

export function listThermalPrinterProfiles() {
  return Object.values(THERMAL_PRINTER_PROFILES);
}

export function resolveThermalProfile(id?: string | null) {
  if (id && id in THERMAL_PRINTER_PROFILES) {
    return THERMAL_PRINTER_PROFILES[id as ThermalPrinterProfileId];
  }
  return THERMAL_PRINTER_PROFILES["epson-tm-t20iii"];
}

export function buildThermalQueueTicketPdf(input: {
  clinicNameEn: string;
  clinicNameAr: string;
  ticketNumber: number;
  patientName?: string;
  locale?: ApiLocale;
}): Buffer {
  const lang = thermalLang(input.locale);
  const ar = lang === "ar";
  const rows: PdfRow[] = [
    { kind: "text", text: ar ? input.clinicNameAr || input.clinicNameEn : input.clinicNameEn, bold: true, size: 12 },
    { kind: "gap", height: 6 },
    { kind: "text", text: THERMAL_LABELS.queueTicket[lang], size: 9 },
    { kind: "text", text: `#${input.ticketNumber}`, bold: true, size: 28 },
    { kind: "gap", height: 4 },
  ];
  if (input.patientName) {
    rows.push({ kind: "text", text: latinName(lang, input.patientName), size: 10 });
  }
  rows.push({ kind: "rule" }, { kind: "text", text: new Date().toLocaleString(intlFor[lang]), size: 8 });

  const section: PdfSection = {
    direction: ar ? "rtl" : "ltr",
    rows,
  };
  return buildBilingualPdf([section], { format: "THERMAL_80" });
}

export function buildThermalPaymentReceiptPdf(input: {
  clinicNameEn: string;
  clinicNameAr: string;
  receiptNumber: string;
  patientName: string;
  lines: { label: string; amount: string }[];
  total: string;
  currency: string;
  method?: string;
  locale?: ApiLocale;
}): Buffer {
  const lang = thermalLang(input.locale);
  const ar = lang === "ar";
  const rows: PdfRow[] = [
    { kind: "text", text: ar ? input.clinicNameAr || input.clinicNameEn : input.clinicNameEn, bold: true, size: 11 },
    { kind: "text", text: THERMAL_LABELS.paymentReceipt[lang], size: 9 },
    { kind: "text", text: input.receiptNumber, size: 8 },
    { kind: "rule" },
    { kind: "text", text: latinName(lang, input.patientName), size: 10 },
    { kind: "gap", height: 4 },
  ];
  for (const line of input.lines) {
    rows.push({ kind: "pair", label: line.label, value: line.amount, size: 9 });
  }
  rows.push(
    { kind: "rule" },
    { kind: "pair", label: THERMAL_LABELS.total[lang], value: `${input.total} ${input.currency}`, bold: true, size: 11 },
  );
  if (input.method) {
    rows.push({ kind: "text", text: `${THERMAL_LABELS.method[lang]}: ${input.method}`, size: 8 });
  }
  rows.push({ kind: "gap", height: 6 }, { kind: "text", text: new Date().toLocaleString(intlFor[lang]), size: 8 });

  return buildBilingualPdf([{ direction: ar ? "rtl" : "ltr", rows }], { format: "THERMAL_80" });
}

/** Extract MediaBox width from a minimal PDF (for printer profile gates). */
export function pdfMediaBoxWidth(pdf: Buffer): number | null {
  const m = pdf.toString("latin1").match(/MediaBox \[0 0 ([\d.]+) /);
  return m ? Number(m[1]) : null;
}
