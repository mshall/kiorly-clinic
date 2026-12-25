/**
 * G01 S15 gap 1 (W432): invoice due date and payment terms. Pure rules, no database.
 *
 * `dueDate` is the source of truth. `paymentTermsDays` is kept as the informational "net N" the date was derived from. When only the terms are given,
 * the due date is the issue date plus N whole days. When both are given the explicit due date wins. Neither is required: an invoice with no due date
 * keeps ageing from its issue date (the documented fallback), so nothing about an existing invoice changes.
 */
export const MAX_PAYMENT_TERMS_DAYS = 365;
const DAY_MS = 86_400_000;

export class InvoiceTermsError extends Error {
  constructor(readonly code: "INVALID_DUE_DATE" | "DUE_BEFORE_ISSUE" | "INVALID_TERMS_DAYS", message: string) {
    super(message);
  }
}

export interface ResolvedInvoiceTerms {
  dueDate: Date | null;
  paymentTermsDays: number | null;
}

/** UTC midnight of the calendar day of a date: due dates are whole days, never a time of day. */
export function utcDay(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

export function parseDueDate(raw: string): Date {
  const text = raw.trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T.*)?$/.exec(text);
  if (!m) throw new InvoiceTermsError("INVALID_DUE_DATE", "dueDate must be an ISO date (YYYY-MM-DD)");
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  if (d.getUTCFullYear() !== Number(m[1]) || d.getUTCMonth() !== Number(m[2]) - 1 || d.getUTCDate() !== Number(m[3])) {
    throw new InvoiceTermsError("INVALID_DUE_DATE", "dueDate is not a real calendar date");
  }
  return d;
}

export function resolveInvoiceTerms(input: { issueDate: Date; dueDate?: string | null; paymentTermsDays?: number | null }): ResolvedInvoiceTerms {
  const { issueDate } = input;
  let days: number | null = null;
  if (input.paymentTermsDays !== undefined && input.paymentTermsDays !== null) {
    if (!Number.isInteger(input.paymentTermsDays) || input.paymentTermsDays < 0 || input.paymentTermsDays > MAX_PAYMENT_TERMS_DAYS) {
      throw new InvoiceTermsError("INVALID_TERMS_DAYS", `paymentTermsDays must be a whole number from 0 to ${MAX_PAYMENT_TERMS_DAYS}`);
    }
    days = input.paymentTermsDays;
  }
  if (input.dueDate !== undefined && input.dueDate !== null && input.dueDate.trim() !== "") {
    const due = parseDueDate(input.dueDate);
    if (due.getTime() < utcDay(issueDate).getTime()) throw new InvoiceTermsError("DUE_BEFORE_ISSUE", "dueDate cannot be before the invoice issue date");
    return { dueDate: due, paymentTermsDays: days };
  }
  if (days !== null) return { dueDate: new Date(utcDay(issueDate).getTime() + days * DAY_MS), paymentTermsDays: days };
  return { dueDate: null, paymentTermsDays: null };
}
