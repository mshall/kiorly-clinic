/**
 * P07 universal receipts: pure model, views, totals and renderers. Money is integer minor units everywhere.
 * A receipt is a frozen snapshot of what was posted. Rendering it again never collects money and never mints access.
 */
import type { V2Locale } from "./passport-v2-g3.constants";

export type Vertical = "CLINIC" | "DENTAL" | "PHARMACY" | "LAB" | "RADIOLOGY" | "NURSING";
export type ReceiptKind = "PAYMENT" | "REFUND";
export type PaymentState = "UNPAID" | "PARTIALLY_PAID" | "PAID" | "PARTIALLY_REFUNDED" | "REFUNDED";
export type Paper = "A4" | "T58" | "T80";

export type ReceiptLine = { description: string; quantity: number; unitMinor: number; discountMinor: number; taxMinor: number; sensitive?: boolean };
export type ReceiptPayment = { method: string; amountMinor: number; at: string; reference?: string };
export type ReceiptRefund = { amountMinor: number; at: string; reference?: string; reasonCode?: string };
export type ReceiptInstallment = { index: number; dueOn: string; amountMinor: number; paidMinor: number };
export type ReceiptProvider = { legalName: string; legalNameAr?: string; brandName?: string; address: string; phone: string; email?: string; licenseNumber: string; taxRegistrationNumber?: string | null; branchId: string; branchName: string; logoUrl?: string | null };

export type ReceiptInput = {
  kind: ReceiptKind;
  receiptNumber: string;
  issuedAt: string;
  currency: string;
  vertical: Vertical;
  provider: ReceiptProvider;
  /** Branding is shown only when the organisation permitted it; the legal name is always shown. */
  brandingPermitted: boolean;
  reference: string;
  patient: { displayName: string; mrn?: string | null };
  payer?: { displayName: string; relation: string } | null;
  lines: ReceiptLine[];
  payments: ReceiptPayment[];
  refunds: ReceiptRefund[];
  installments?: ReceiptInstallment[];
  supportPhone?: string | null;
  rebookUrl?: string | null;
  /** Present only on the first issue or an explicit, audited re-issue of the claim. Never on a plain reprint. */
  claimUrl?: string | null;
  /** For a REFUND receipt: the original receipt number, whose amounts stay untouched. */
  originalReceiptNumber?: string | null;
};

export const lineTotalMinor = (l: ReceiptLine): number => Math.max(0, Math.round(l.quantity * l.unitMinor) - l.discountMinor) + l.taxMinor;

export type Totals = { subtotalMinor: number; discountMinor: number; taxMinor: number; totalMinor: number; paidMinor: number; refundedMinor: number; netPaidMinor: number; balanceMinor: number };
export function computeTotals(i: Pick<ReceiptInput, "lines" | "payments" | "refunds">): Totals {
  const subtotalMinor = i.lines.reduce((s, l) => s + Math.round(l.quantity * l.unitMinor), 0);
  const discountMinor = i.lines.reduce((s, l) => s + l.discountMinor, 0);
  const taxMinor = i.lines.reduce((s, l) => s + l.taxMinor, 0);
  const totalMinor = i.lines.reduce((s, l) => s + lineTotalMinor(l), 0);
  const paidMinor = i.payments.reduce((s, p) => s + p.amountMinor, 0);
  const refundedMinor = i.refunds.reduce((s, r) => s + r.amountMinor, 0);
  const netPaidMinor = paidMinor - refundedMinor;
  return { subtotalMinor, discountMinor, taxMinor, totalMinor, paidMinor, refundedMinor, netPaidMinor, balanceMinor: Math.max(0, totalMinor - netPaidMinor) };
}

export function paymentState(t: Totals): PaymentState {
  if (t.refundedMinor > 0 && t.netPaidMinor <= 0) return "REFUNDED";
  if (t.refundedMinor > 0) return "PARTIALLY_REFUNDED";
  if (t.paidMinor <= 0) return "UNPAID";
  return t.paidMinor >= t.totalMinor ? "PAID" : "PARTIALLY_PAID";
}

/** A refund can never exceed what was paid; the receipt keeps the original posted amounts and shows the refund beside them. */
export function validateRefund(t: Totals, refundMinor: number): { ok: true } | { ok: false; reason: "NOT_POSITIVE" | "EXCEEDS_NET_PAID" } {
  if (!Number.isInteger(refundMinor) || refundMinor <= 0) return { ok: false, reason: "NOT_POSITIVE" };
  if (refundMinor > t.netPaidMinor) return { ok: false, reason: "EXCEEDS_NET_PAID" };
  return { ok: true };
}

/** Installment plan: exact split, the remainder goes to the first instalments so the sum is always the total. */
export function splitInstallments(totalMinor: number, count: number, firstDue: string, everyDays = 30): ReceiptInstallment[] {
  if (!Number.isInteger(count) || count < 1 || count > 36) throw new RangeError("INSTALLMENT_COUNT");
  const base = Math.floor(totalMinor / count);
  let rem = totalMinor - base * count;
  const start = new Date(`${firstDue}T00:00:00Z`);
  return Array.from({ length: count }, (_, k) => {
    const extra = rem > 0 ? 1 : 0;
    rem -= extra;
    const d = new Date(start.getTime() + k * everyDays * 86_400_000);
    return { index: k + 1, dueOn: d.toISOString().slice(0, 10), amountMinor: base + extra, paidMinor: 0 };
  });
}
/** Allocates settled money to the instalments in order. Never allocates more than is due. */
export function allocateToInstallments(plan: ReceiptInstallment[], paidMinor: number): ReceiptInstallment[] {
  let left = Math.max(0, paidMinor);
  return plan.map((p) => { const put = Math.min(left, p.amountMinor); left -= put; return { ...p, paidMinor: put }; });
}

const mask = (mrn?: string | null): string | null => (mrn ? `***${mrn.slice(-3)}` : null);
export type ReceiptView = "PATIENT" | "PAYER";
export type ReceiptModel = { view: ReceiptView; copy: number; input: ReceiptInput; totals: Totals; state: PaymentState; displayLines: { description: string; totalMinor: number; quantity: number }[]; patientLabel: string; mrnMasked: string | null };

/**
 * PATIENT view: service names, masked record number. PAYER view: generic wording for sensitive lines, no record number, no service names at all
 * for a family payer without clinical rights. Neither view ever carries a diagnosis, result or note: the input type has no such field.
 */
export function buildModel(input: ReceiptInput, view: ReceiptView, copy = 0): ReceiptModel {
  const totals = computeTotals(input);
  const generic = view === "PAYER";
  const displayLines = input.lines.map((l) => ({ description: generic ? GENERIC_LINE[input.vertical] : l.description, totalMinor: lineTotalMinor(l), quantity: l.quantity }));
  return { view, copy, input, totals, state: paymentState(totals), displayLines, patientLabel: generic ? (input.patient.displayName.split(/\s+/)[0] ?? "") : input.patient.displayName, mrnMasked: generic ? null : mask(input.patient.mrn) };
}
const GENERIC_LINE: Record<Vertical, string> = { CLINIC: "Medical service", DENTAL: "Dental service", PHARMACY: "Pharmacy items", LAB: "Laboratory service", RADIOLOGY: "Imaging service", NURSING: "Nursing service" };

type Dict = Record<string, string>;
const L: Record<V2Locale, Dict> = {
  en: { receipt: "Receipt", refundReceipt: "Refund receipt", ref: "Reference", date: "Date", patient: "Patient", payer: "Payer", item: "Item", qty: "Qty", amount: "Amount", subtotal: "Subtotal", discount: "Discount", tax: "Tax", total: "Total", paid: "Paid", refunded: "Refunded", net: "Net paid", balance: "Balance due", state: "Status", UNPAID: "Unpaid", PARTIALLY_PAID: "Partially paid", PAID: "Paid", PARTIALLY_REFUNDED: "Partially refunded", REFUNDED: "Refunded", installments: "Instalments", due: "Due", copy: "COPY", copyNote: "Reprint. This is not a payment request and grants no access.", claim: "Scan to add this receipt to your Kiorly Passport. Receipts never unlock medical records.", support: "Support", rebook: "Book again", powered: "Powered by Kiorly", original: "Original receipt", branch: "Branch", license: "License", taxId: "Tax no." },
  ar: { receipt: "إيصال", refundReceipt: "إيصال استرداد", ref: "المرجع", date: "التاريخ", patient: "المريض", payer: "الدافع", item: "البند", qty: "الكمية", amount: "المبلغ", subtotal: "الإجمالي الفرعي", discount: "الخصم", tax: "الضريبة", total: "الإجمالي", paid: "المدفوع", refunded: "المسترد", net: "صافي المدفوع", balance: "المتبقي", state: "الحالة", UNPAID: "غير مدفوع", PARTIALLY_PAID: "مدفوع جزئيا", PAID: "مدفوع", PARTIALLY_REFUNDED: "مسترد جزئيا", REFUNDED: "مسترد", installments: "الأقساط", due: "الاستحقاق", copy: "نسخة", copyNote: "إعادة طباعة. ليست طلب دفع ولا تمنح أي صلاحية.", claim: "امسح الرمز لإضافة هذا الإيصال إلى جواز كيورلي. الإيصال لا يفتح السجل الطبي.", support: "الدعم", rebook: "احجز مرة أخرى", powered: "بدعم من كيورلي", original: "الإيصال الأصلي", branch: "الفرع", license: "الترخيص", taxId: "الرقم الضريبي" },
  fr: { receipt: "Reçu", refundReceipt: "Reçu de remboursement", ref: "Référence", date: "Date", patient: "Patient", payer: "Payeur", item: "Article", qty: "Qté", amount: "Montant", subtotal: "Sous-total", discount: "Remise", tax: "Taxe", total: "Total", paid: "Payé", refunded: "Remboursé", net: "Net payé", balance: "Solde dû", state: "Statut", UNPAID: "Impayé", PARTIALLY_PAID: "Partiellement payé", PAID: "Payé", PARTIALLY_REFUNDED: "Partiellement remboursé", REFUNDED: "Remboursé", installments: "Échéances", due: "Échéance", copy: "COPIE", copyNote: "Réimpression. Ceci n'est pas une demande de paiement et n'ouvre aucun accès.", claim: "Scannez pour ajouter ce reçu à votre Passeport Kiorly. Un reçu n'ouvre jamais le dossier médical.", support: "Assistance", rebook: "Reprendre rendez-vous", powered: "Propulsé par Kiorly", original: "Reçu d'origine", branch: "Site", license: "Licence", taxId: "N° fiscal" },
  es: { receipt: "Recibo", refundReceipt: "Recibo de reembolso", ref: "Referencia", date: "Fecha", patient: "Paciente", payer: "Pagador", item: "Concepto", qty: "Cant.", amount: "Importe", subtotal: "Subtotal", discount: "Descuento", tax: "Impuesto", total: "Total", paid: "Pagado", refunded: "Reembolsado", net: "Neto pagado", balance: "Saldo pendiente", state: "Estado", UNPAID: "Sin pagar", PARTIALLY_PAID: "Pago parcial", PAID: "Pagado", PARTIALLY_REFUNDED: "Reembolso parcial", REFUNDED: "Reembolsado", installments: "Cuotas", due: "Vence", copy: "COPIA", copyNote: "Reimpresión. No es una solicitud de pago y no concede acceso.", claim: "Escanee para añadir este recibo a su Pasaporte Kiorly. Un recibo nunca abre la historia clínica.", support: "Soporte", rebook: "Reservar de nuevo", powered: "Con tecnología de Kiorly", original: "Recibo original", branch: "Sucursal", license: "Licencia", taxId: "N.º fiscal" },
};
export const receiptStrings = (l: V2Locale): Dict => L[l];

const GROUP: Record<string, number> = { EGP: 2, AED: 2, SAR: 2, USD: 2, EUR: 2, KWD: 3, JOD: 3, BHD: 3, OMR: 3 };
/** Minor units to a decimal string with the currency's own number of places. Latin digits in every locale so a thermal printer and a scanner agree. */
export function formatMinor(minor: number, currency: string): string {
  const places = GROUP[currency] ?? 2;
  const f = Math.pow(10, places);
  const neg = minor < 0;
  const abs = Math.abs(minor) * (f / 100);
  const s = (Math.round(abs) / f).toFixed(places);
  return `${neg ? "-" : ""}${s}`;
}

export const escapeHtml = (s: string): string => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
const isRtl = (l: V2Locale): boolean => l === "ar";
/** Bidi isolation so a Latin number, phone or reference inside Arabic text keeps its order on every printer and viewer. */
const iso = (s: string): string => `⁨${s}⁩`;
export const PAPER_MM: Record<Paper, number> = { A4: 210, T58: 58, T80: 80 };
export const PRINTABLE_MM: Record<Paper, number> = { A4: 180, T58: 48, T80: 72 };
export const TEXT_COLUMNS: Record<Paper, number> = { A4: 96, T58: 32, T80: 48 };

/** QR sizing check: a scan needs about 0.4 mm per module on thermal paper. Returns the module size for the printable width. */
export function qrModuleMm(modules: number, paper: Paper, qrWidthMm?: number): number {
  const w = qrWidthMm ?? Math.min(PRINTABLE_MM[paper] * 0.6, 40);
  return w / (modules + 8);
}
export const MIN_MODULE_MM = 0.4;

export function renderHtml(m: ReceiptModel, locale: V2Locale, paper: Paper, qrSvg?: string | null): string {
  const s = L[locale];
  const i = m.input;
  const cur = i.currency;
  const dir = isRtl(locale) ? "rtl" : "ltr";
  const f = (n: number) => iso(formatMinor(n, cur));
  const title = i.kind === "REFUND" ? s.refundReceipt : s.receipt;
  const legal = isRtl(locale) && i.provider.legalNameAr ? i.provider.legalNameAr : i.provider.legalName;
  const brand = i.brandingPermitted && i.provider.brandName ? `<div class="brand">${escapeHtml(i.provider.brandName)}</div>` : "";
  const rows = m.displayLines.map((l) => `<tr><td>${escapeHtml(l.description)}</td><td class="n">${iso(String(l.quantity))}</td><td class="n">${f(l.totalMinor)}</td></tr>`).join("");
  const pay = i.payments.map((p) => `<tr><td>${escapeHtml(p.method)} ${p.reference ? iso(escapeHtml(p.reference)) : ""}</td><td class="n">${iso(p.at.slice(0, 10))}</td><td class="n">${f(p.amountMinor)}</td></tr>`).join("");
  const ref = i.refunds.map((p) => `<tr><td>${s.refunded}${p.reference ? " " + iso(escapeHtml(p.reference)) : ""}</td><td class="n">${iso(p.at.slice(0, 10))}</td><td class="n">-${f(p.amountMinor)}</td></tr>`).join("");
  const inst = (i.installments ?? []).length ? `<h3>${s.installments}</h3><table>${(i.installments ?? []).map((x) => `<tr><td>${iso(String(x.index))}</td><td>${s.due} ${iso(x.dueOn)}</td><td class="n">${f(x.paidMinor)} / ${f(x.amountMinor)}</td></tr>`).join("")}</table>` : "";
  const copy = m.copy > 0 ? `<div class="copy"><strong>${s.copy} ${iso(String(m.copy))}</strong><br>${escapeHtml(s.copyNote)}</div>` : "";
  const payer = i.payer ? `<div>${s.payer}: ${escapeHtml(i.payer.displayName)}</div>` : "";
  const qr = qrSvg && i.claimUrl ? `<div class="qr">${qrSvg}<div>${escapeHtml(s.claim)}</div></div>` : "";
  const support = i.supportPhone ? `<div>${s.support}: ${iso(escapeHtml(i.supportPhone))}</div>` : "";
  const rebook = i.rebookUrl ? `<div>${s.rebook}: ${iso(escapeHtml(i.rebookUrl))}</div>` : "";
  const orig = i.originalReceiptNumber ? `<div>${s.original}: ${iso(escapeHtml(i.originalReceiptNumber))}</div>` : "";
  const width = paper === "A4" ? "210mm" : `${PAPER_MM[paper]}mm`;
  const css = `@page{size:${paper === "A4" ? "A4" : `${PAPER_MM[paper]}mm auto`};margin:${paper === "A4" ? "12mm" : "3mm"}}body{font-family:system-ui,"Noto Naskh Arabic","Noto Sans Arabic",Arial,sans-serif;font-size:${paper === "A4" ? "11pt" : "9pt"};width:${width};margin:0;color:#000}table{width:100%;border-collapse:collapse}td{padding:1mm 0;overflow-wrap:anywhere;word-break:break-word;vertical-align:top}td.n{text-align:end;white-space:nowrap}.brand{font-weight:700}.copy{border:1px solid #000;padding:1mm;margin:2mm 0}.qr svg{width:${Math.min(PRINTABLE_MM[paper] * 0.6, 40)}mm;height:auto}h1{font-size:1.2em;margin:1mm 0}h3{font-size:1em;margin:2mm 0 0}.foot{margin-top:3mm;font-size:.85em}`;
  return `<!doctype html><html lang="${locale}" dir="${dir}"><head><meta charset="utf-8"><meta name="robots" content="noindex"><meta name="referrer" content="no-referrer"><title>${escapeHtml(title)} ${escapeHtml(i.receiptNumber)}</title><style>${css}</style></head><body>`
    + `${brand}<div>${escapeHtml(legal)}</div><div>${s.branch}: ${escapeHtml(i.provider.branchName)}</div><div>${escapeHtml(i.provider.address)}</div><div>${iso(escapeHtml(i.provider.phone))}</div><div>${s.license}: ${iso(escapeHtml(i.provider.licenseNumber))}${i.provider.taxRegistrationNumber ? ` / ${s.taxId}: ${iso(escapeHtml(i.provider.taxRegistrationNumber))}` : ""}</div>`
    + `<h1>${escapeHtml(title)} ${iso(escapeHtml(i.receiptNumber))}</h1>${copy}<div>${s.date}: ${iso(i.issuedAt.slice(0, 10))}</div><div>${s.ref}: ${iso(escapeHtml(i.reference))}</div>${orig}<div>${s.patient}: ${escapeHtml(m.patientLabel)}${m.mrnMasked ? ` ${iso(m.mrnMasked)}` : ""}</div>${payer}`
    + `<table><tr><th>${s.item}</th><th>${s.qty}</th><th>${s.amount}</th></tr>${rows}</table>`
    + `<table><tr><td>${s.subtotal}</td><td class="n">${f(m.totals.subtotalMinor)}</td></tr><tr><td>${s.discount}</td><td class="n">-${f(m.totals.discountMinor)}</td></tr><tr><td>${s.tax}</td><td class="n">${f(m.totals.taxMinor)}</td></tr><tr><td><strong>${s.total}</strong></td><td class="n"><strong>${f(m.totals.totalMinor)} ${escapeHtml(cur)}</strong></td></tr></table>`
    + `<table>${pay}${ref}</table><table><tr><td>${s.net}</td><td class="n">${f(m.totals.netPaidMinor)}</td></tr><tr><td>${s.balance}</td><td class="n">${f(m.totals.balanceMinor)}</td></tr><tr><td>${s.state}</td><td class="n">${escapeHtml(s[m.state] ?? m.state)}</td></tr></table>${inst}${qr}`
    + `<div class="foot">${support}${rebook}${i.brandingPermitted ? "" : ""}<div>${escapeHtml(s.powered)}</div></div></body></html>`;
}

/** Display width in terminal columns: Arabic and Latin letters count 1, combining marks and bidi controls count 0. */
export function cols(s: string): number {
  let n = 0;
  for (const ch of s) { const c = ch.codePointAt(0)!; if ((c >= 0x0300 && c <= 0x036f) || (c >= 0x064b && c <= 0x065f) || (c >= 0x2066 && c <= 0x2069) || c === 0x200e || c === 0x200f) continue; n++; }
  return n;
}
export function wrap(text: string, width: number): string[] {
  const out: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    let w = word;
    while (cols(w) > width) { const head = [...w].slice(0, width).join(""); if (line) { out.push(line); line = ""; } out.push(head); w = [...w].slice(width).join(""); }
    if (!line) line = w; else if (cols(line) + 1 + cols(w) <= width) line += ` ${w}`; else { out.push(line); line = w; }
  }
  if (line) out.push(line);
  return out;
}
const pad2 = (a: string, b: string, width: number): string[] => { const room = width - cols(b) - 1; if (cols(a) <= room) return [`${a}${" ".repeat(width - cols(a) - cols(b))}${b}`]; const w = wrap(a, width); return [...w, `${" ".repeat(Math.max(0, width - cols(b)))}${b}`]; };
/** Plain text for thermal printers: fixed columns (32 on 58 mm, 48 on 80 mm), words wrapped, amounts right aligned. Arabic is emitted in logical order and each line is wrapped in a right-to-left embedding by the caller's driver. */
export function renderText(m: ReceiptModel, locale: V2Locale, paper: Paper): string {
  const s = L[locale];
  const w = TEXT_COLUMNS[paper];
  const i = m.input;
  const cur = i.currency;
  const out: string[] = [];
  const legal = isRtl(locale) && i.provider.legalNameAr ? i.provider.legalNameAr : i.provider.legalName;
  if (i.brandingPermitted && i.provider.brandName) out.push(...wrap(i.provider.brandName, w));
  out.push(...wrap(legal, w), ...wrap(`${s.branch}: ${i.provider.branchName}`, w), ...wrap(i.provider.address, w), i.provider.phone);
  out.push("-".repeat(w), ...wrap(`${i.kind === "REFUND" ? s.refundReceipt : s.receipt} ${i.receiptNumber}`, w));
  if (m.copy > 0) out.push(...wrap(`*** ${s.copy} ${m.copy} *** ${s.copyNote}`, w));
  out.push(`${s.date}: ${i.issuedAt.slice(0, 10)}`, ...wrap(`${s.ref}: ${i.reference}`, w));
  if (i.originalReceiptNumber) out.push(...wrap(`${s.original}: ${i.originalReceiptNumber}`, w));
  out.push(...wrap(`${s.patient}: ${m.patientLabel}${m.mrnMasked ? ` ${m.mrnMasked}` : ""}`, w));
  if (i.payer) out.push(...wrap(`${s.payer}: ${i.payer.displayName}`, w));
  out.push("-".repeat(w));
  for (const l of m.displayLines) out.push(...pad2(`${l.quantity} x ${l.description}`, formatMinor(l.totalMinor, cur), w));
  out.push("-".repeat(w));
  out.push(...pad2(s.total, `${formatMinor(m.totals.totalMinor, cur)} ${cur}`, w));
  for (const p of i.payments) out.push(...pad2(`${p.method} ${p.at.slice(0, 10)}`, formatMinor(p.amountMinor, cur), w));
  for (const r of i.refunds) out.push(...pad2(`${s.refunded} ${r.at.slice(0, 10)}`, `-${formatMinor(r.amountMinor, cur)}`, w));
  out.push(...pad2(s.net, formatMinor(m.totals.netPaidMinor, cur), w), ...pad2(s.balance, formatMinor(m.totals.balanceMinor, cur), w), ...pad2(s.state, s[m.state] ?? m.state, w));
  for (const x of i.installments ?? []) out.push(...pad2(`#${x.index} ${x.dueOn}`, `${formatMinor(x.paidMinor, cur)}/${formatMinor(x.amountMinor, cur)}`, w));
  if (i.claimUrl) out.push("-".repeat(w), ...wrap(s.claim, w), "[QR]");
  if (i.supportPhone) out.push(`${s.support}: ${i.supportPhone}`);
  if (i.rebookUrl) out.push(...wrap(`${s.rebook}: ${i.rebookUrl}`, w));
  out.push(s.powered);
  return out.join("\n");
}

/** Minimal single-font PDF for Latin-script locales (en, fr, es). Arabic needs an embedded Arabic font that this repository does not ship: that locale throws PDF_FONT_REQUIRED and the caller serves the print HTML instead. */
export class PdfFontRequired extends Error { constructor() { super("PDF_FONT_REQUIRED"); } }
export function renderPdf(m: ReceiptModel, locale: V2Locale): Buffer {
  if (isRtl(locale)) throw new PdfFontRequired();
  const lines = renderText(m, locale, "A4").split("\n").flatMap((l) => (cols(l) > 96 ? wrap(l, 96) : [l]));
  const esc = (t: string): string => Buffer.from(t.replace(/[⁦-⁩‎‏]/g, ""), "latin1").toString("latin1").replace(/[\\()]/g, (c) => `\\${c}`);
  const perPage = 58;
  const pages: string[][] = [];
  for (let k = 0; k < lines.length; k += perPage) pages.push(lines.slice(k, k + perPage));
  if (pages.length === 0) pages.push([""]);
  const objs: string[] = [];
  const kids = pages.map((_, k) => `${4 + k * 2} 0 R`).join(" ");
  objs.push("<< /Type /Catalog /Pages 2 0 R >>", `<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`, "<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>");
  pages.forEach((pl, k) => {
    const stream = `BT /F1 9 Tf 40 800 Td 13 TL ${pl.map((t) => `(${esc(t)}) Tj T*`).join(" ")} ET`;
    objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + k * 2} 0 R >>`, `<< /Length ${Buffer.byteLength(stream, "latin1")} >>\nstream\n${stream}\nendstream`);
  });
  let pdf = "%PDF-1.4\n";
  const offs: number[] = [];
  objs.forEach((o, k) => { offs.push(Buffer.byteLength(pdf, "latin1")); pdf += `${k + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = Buffer.byteLength(pdf, "latin1");
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offs.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(pdf, "latin1");
}
